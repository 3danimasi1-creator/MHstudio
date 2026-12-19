import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import { Readable } from 'node:stream';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  assertPublicDnsResolution,
  isAllowedAudioContentType,
  isValidAudiusId,
  validatePublicHttpUrl,
} from './server/urlSafety.ts';

dotenv.config();

const MAX_OFFLINE_BYTES = 30 * 1024 * 1024; // 30 MB per track
const MAX_REDIRECTS = 3;

function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function fetchSafePublicAudio(
  rawUrl: string,
  headers: Record<string, string>,
  timeoutMs = 15000
): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = validatePublicHttpUrl(rawUrl);
  if (!currentUrl) {
    throw new Error('URL audio tidak valid atau mengarah ke jaringan lokal.');
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicDnsResolution(currentUrl.hostname);
    const response = await fetchWithTimeout(
      currentUrl.toString(),
      {
        headers,
        redirect: 'manual',
      },
      timeoutMs
    );

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirect audio tidak valid.');
      }
      const nextUrl = validatePublicHttpUrl(new URL(location, currentUrl).toString());
      if (!nextUrl) {
        throw new Error('Redirect audio diarahkan ke alamat tidak diizinkan.');
      }
      currentUrl = nextUrl;
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new Error('Terlalu banyak redirect saat memuat audio.');
}

async function sendUpstreamAudioResponse(
  req: express.Request,
  res: express.Response,
  upstream: Response,
  finalPathname: string,
  isDownload: boolean
): Promise<void> {
  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status === 404 ? 404 : 502).json({
      error: 'Sumber audio sedang tidak tersedia atau tidak ditemukan.',
    });
    return;
  }

  const contentType = upstream.headers.get('content-type');
  if (!isAllowedAudioContentType(contentType, finalPathname)) {
    upstream.body?.cancel().catch(() => {});
    res.status(415).json({ error: 'Tautan tidak mengarah ke file audio yang didukung.' });
    return;
  }

  const rawLength = Number.parseInt(upstream.headers.get('content-length') || '', 10);
  if (isDownload && Number.isFinite(rawLength) && rawLength > MAX_OFFLINE_BYTES) {
    upstream.body?.cancel().catch(() => {});
    res.status(413).json({ error: 'Ukuran file audio melebihi batas simpan offline (30 MB).' });
    return;
  }

  if (!upstream.body) {
    res.status(502).json({ error: 'Respons audio kosong.' });
    return;
  }

  const safeContentType = (contentType || 'audio/mpeg').split(';')[0].trim();

  if (isDownload) {
    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_OFFLINE_BYTES) {
            await reader.cancel().catch(() => {});
            res.status(413).json({ error: 'Ukuran file audio melebihi batas simpan offline (30 MB).' });
            return;
          }
          chunks.push(value);
        }
      }
    } catch {
      res.status(502).json({ error: 'Gagal mengunduh audio untuk disimpan offline.' });
      return;
    }

    res.setHeader('Content-Type', safeContentType);
    res.setHeader('Content-Length', String(totalBytes));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(Buffer.concat(chunks.map((c) => Buffer.from(c))));
    return;
  }

  res.status(upstream.status === 206 ? 206 : 200);
  res.setHeader('Content-Type', safeContentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) res.setHeader('Content-Range', contentRange);
  if (Number.isFinite(rawLength) && rawLength >= 0) res.setHeader('Content-Length', String(rawLength));

  const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
  req.on('close', () => {
    nodeStream.destroy();
  });
  nodeStream.on('error', () => {
    if (!res.headersSent) res.status(502).end();
    else res.end();
  });
  nodeStream.pipe(res);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  if (host.includes('youtu.be')) {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_REGEX.test(seg) ? seg : null;
  }

  const vParam = parsed.searchParams.get('v');
  if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
    return YOUTUBE_ID_REGEX.test(parts[1]) ? parts[1] : null;
  }

  return null;
}

function parseDurationTextToSeconds(text: string): number {
  if (!text) return 0;
  const parts = text
    .split(/[:.]/)
    .map((p) => Number.parseInt(p.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 0);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

interface SearchItem {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  durationText: string;
  thumbnailUrl: string;
}

function extractVideosFromYtInitialData(html: string): SearchItem[] {
  const results: SearchItem[] = [];
  const marker = 'var ytInitialData = ';
  const startIdx = html.indexOf(marker);
  if (startIdx === -1) return results;

  const jsonStart = startIdx + marker.length;
  const endIdx = html.indexOf(';</script>', jsonStart);
  if (endIdx === -1) return results;

  let data: any;
  try {
    data = JSON.parse(html.slice(jsonStart, endIdx));
  } catch {
    return results;
  }

  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  for (const section of sections) {
    const items = section?.itemSectionRenderer?.contents || [];
    for (const entry of items) {
      const vr = entry?.videoRenderer;
      if (!vr || typeof vr.videoId !== 'string' || !YOUTUBE_ID_REGEX.test(vr.videoId)) continue;

      const title =
        vr.title?.runs?.map((r: any) => r?.text || '').join('') ||
        vr.title?.simpleText ||
        '';
      const artist =
        vr.ownerText?.runs?.[0]?.text ||
        vr.longBylineText?.runs?.[0]?.text ||
        'YouTube';
      const durationText =
        vr.lengthText?.simpleText ||
        vr.lengthText?.runs?.map((r: any) => r?.text || '').join('') ||
        '';
      const thumbs = vr.thumbnail?.thumbnails;
      const thumbnailUrl =
        (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '') ||
        `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;

      if (!title) continue;

      results.push({
        videoId: vr.videoId,
        title: title.slice(0, 180),
        artist: artist.slice(0, 120),
        duration: parseDurationTextToSeconds(durationText),
        durationText: durationText || 'Live',
        thumbnailUrl: thumbnailUrl.startsWith('https://')
          ? thumbnailUrl
          : `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
      });

      if (results.length >= 16) return results;
    }
  }

  return results;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  const port = Number.parseInt(process.env.PORT || '3000', 10);

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/youtube', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/youtube/oembed', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const videoId = extractYouTubeId(rawUrl);
    if (!videoId) {
      res.status(400).json({ error: 'Tautan atau ID YouTube tidak valid.' });
      return;
    }

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembedEndpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;

    try {
      const response = await fetchWithTimeout(oembedEndpoint, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        res.status(404).json({ error: 'Video YouTube tidak ditemukan atau tidak tersedia untuk diputar.' });
        return;
      }
      const payload: any = await response.json();
      res.json({
        videoId,
        title: typeof payload.title === 'string' ? payload.title.slice(0, 180) : `YouTube Track (${videoId})`,
        artist: typeof payload.author_name === 'string' ? payload.author_name.slice(0, 120) : 'YouTube',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungi layanan YouTube. Periksa koneksi internet Anda.' });
    }
  });

  app.get('/api/youtube/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery || rawQuery.length < 2) {
      res.status(400).json({ error: 'Masukkan minimal 2 karakter kata kunci pencarian.' });
      return;
    }
    const query = rawQuery.slice(0, 120);

    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (apiKey) {
      try {
        const apiUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        apiUrl.searchParams.set('part', 'snippet');
        apiUrl.searchParams.set('type', 'video');
        apiUrl.searchParams.set('videoEmbeddable', 'true');
        apiUrl.searchParams.set('videoCategoryId', '10');
        apiUrl.searchParams.set('maxResults', '14');
        apiUrl.searchParams.set('q', query);
        apiUrl.searchParams.set('key', apiKey);

        const apiRes = await fetchWithTimeout(apiUrl.toString());
        if (apiRes.ok) {
          const data: any = await apiRes.json();
          const items: SearchItem[] = (data?.items || [])
            .filter((it: any) => YOUTUBE_ID_REGEX.test(it?.id?.videoId || ''))
            .map((it: any) => ({
              videoId: it.id.videoId,
              title: String(it.snippet?.title || '').slice(0, 180),
              artist: String(it.snippet?.channelTitle || 'YouTube').slice(0, 120),
              duration: 0,
              durationText: '',
              thumbnailUrl: `https://i.ytimg.com/vi/${it.id.videoId}/hqdefault.jpg`,
            }));
          res.json({ items, source: 'official-api' });
          return;
        }
      } catch {
        // Fall through to public search fallback
      }
    }

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D`;
      const response = await fetchWithTimeout(searchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
      if (!response.ok) {
        res.status(502).json({ error: 'Pencarian YouTube sedang tidak tersedia.' });
        return;
      }
      const html = await response.text();
      const items = extractVideosFromYtInitialData(html);
      res.json({ items, source: 'youtube-public' });
    } catch {
      res.status(502).json({ error: 'Tidak dapat memuat hasil pencarian YouTube saat ini.' });
    }
  });

  app.use('/api/open-audio', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/open-audio/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery || rawQuery.length < 2) {
      res.status(400).json({ error: 'Masukkan minimal 2 karakter kata kunci pencarian.' });
      return;
    }
    const query = rawQuery.slice(0, 120);

    try {
      const apiUrl = new URL('https://api.audius.co/v1/tracks/search');
      apiUrl.searchParams.set('query', query);
      apiUrl.searchParams.set('limit', '24');
      apiUrl.searchParams.set('only_downloadable', 'true');
      apiUrl.searchParams.set('app_name', 'sona');

      const response = await fetchWithTimeout(apiUrl.toString(), {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        res.status(502).json({ error: 'Katalog musik terbuka sedang tidak tersedia.' });
        return;
      }

      const payload: any = await response.json();
      const items = (Array.isArray(payload?.data) ? payload.data : [])
        .filter((t: any) => {
          const id = typeof t?.id === 'string' ? t.id : '';
          const duration = Number(t?.duration) || 0;
          const allowDownload = Boolean(t?.access?.download || t?.is_downloadable);
          return (
            isValidAudiusId(id) &&
            t?.is_streamable !== false &&
            allowDownload &&
            duration > 0 &&
            duration <= 900
          );
        })
        .slice(0, 16)
        .map((t: any) => {
          const duration = Number(t.duration) || 0;
          const rawArt =
            (typeof t?.artwork?.['480x480'] === 'string' && t.artwork['480x480']) ||
            (typeof t?.artwork?.['150x150'] === 'string' && t.artwork['150x150']) ||
            '';
          return {
            id: String(t.id),
            title: String(t.title || 'Tanpa Judul').slice(0, 180),
            artist: String(t?.user?.name || 'Kreator Audius').slice(0, 120),
            duration,
            durationText: formatDurationSeconds(duration),
            artworkUrl: rawArt.startsWith('https://') ? rawArt : undefined,
            provider: 'audius' as const,
            allowOffline: true,
          };
        });

      res.json({ items, source: 'audius' });
    } catch {
      res.status(502).json({ error: 'Gagal memuat hasil dari katalog musik terbuka.' });
    }
  });

  app.get('/api/open-audio/audius/:trackId/stream', async (req, res) => {
    const trackId = typeof req.params.trackId === 'string' ? req.params.trackId.trim() : '';
    if (!isValidAudiusId(trackId)) {
      res.status(400).json({ error: 'ID trek audio terbuka tidak valid.' });
      return;
    }

    const isDownload = req.query.download === '1';
    const headers: Record<string, string> = {};
    if (!isDownload && typeof req.headers.range === 'string') {
      headers.Range = req.headers.range;
    }

    try {
      const upstreamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=sona`;
      const { response, finalUrl } = await fetchSafePublicAudio(
        upstreamUrl,
        headers,
        isDownload ? 30000 : 12000
      );
      await sendUpstreamAudioResponse(req, res, response, finalUrl.pathname, isDownload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat aliran audio.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/open-audio/proxy-url', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = validatePublicHttpUrl(rawUrl);
    if (!parsed) {
      res.status(400).json({ error: 'Masukkan tautan HTTP/HTTPS audio publik yang valid.' });
      return;
    }

    const isDownload = req.query.download === '1';
    const headers: Record<string, string> = {};
    if (!isDownload && typeof req.headers.range === 'string') {
      headers.Range = req.headers.range;
    }

    try {
      const { response, finalUrl } = await fetchSafePublicAudio(
        parsed.toString(),
        headers,
        isDownload ? 30000 : 12000
      );
      await sendUpstreamAudioResponse(req, res, response, finalUrl.pathname, isDownload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengambil file audio dari tautan tersebut.';
      res.status(400).json({ error: msg });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // Prevent Vite's dev client from opening a dead HMR WebSocket behind the reverse proxy,
    // while keeping CSS injection (updateStyle/removeStyle) and createHotContext working.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Sona server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sona server:', err);
  process.exit(1);
});
