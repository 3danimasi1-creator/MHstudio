export interface ParsedAudioMeta {
  title: string;
  artist: string;
  album?: string;
  duration: number;
  artworkDataUrl?: string;
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length < 2) return '';
  const encoding = bytes[0];
  const payload = bytes.subarray(1);

  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(payload).replace(/\0+$/g, '').trim();
    }
    if (encoding === 1) {
      return new TextDecoder('utf-16').decode(payload).replace(/\0+$/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(payload).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

function syncsafeToInt(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
}

function readUint32BE(b: Uint8Array, offset: number): number {
  return (
    ((b[offset] << 24) >>> 0) +
    ((b[offset + 1] << 16) >>> 0) +
    ((b[offset + 2] << 8) >>> 0) +
    b[offset + 3]
  );
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string | undefined {
  if (bytes.length === 0 || bytes.length > 750_000) return undefined;
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function parseId3v2(file: File): Promise<Partial<ParsedAudioMeta>> {
  const result: Partial<ParsedAudioMeta> = {};
  try {
    const headerSlice = await file.slice(0, 10).arrayBuffer();
    const h = new Uint8Array(headerSlice);
    if (h.length < 10 || h[0] !== 0x49 || h[1] !== 0x44 || h[2] !== 0x33) {
      return result;
    }

    const version = h[3];
    const tagSize = Math.min(syncsafeToInt(h[6], h[7], h[8], h[9]), 1_200_000);
    if (tagSize <= 0) return result;

    const tagBuf = await file.slice(10, 10 + tagSize).arrayBuffer();
    const data = new Uint8Array(tagBuf);
    let pos = 0;

    while (pos + 10 < data.length) {
      const id = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2], data[pos + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;

      const frameSize =
        version === 4
          ? syncsafeToInt(data[pos + 4], data[pos + 5], data[pos + 6], data[pos + 7])
          : readUint32BE(data, pos + 4);

      if (frameSize <= 0 || pos + 10 + frameSize > data.length) break;

      const payload = data.subarray(pos + 10, pos + 10 + frameSize);
      if (id === 'TIT2') result.title = decodeTextFrame(payload);
      else if (id === 'TPE1') result.artist = decodeTextFrame(payload);
      else if (id === 'TALB') result.album = decodeTextFrame(payload);
      else if (id === 'APIC' && !result.artworkDataUrl) {
        const encoding = payload[0];
        let cursor = 1;
        while (cursor < payload.length && payload[cursor] !== 0) cursor++;
        const mimeRaw = new TextDecoder('iso-8859-1').decode(payload.subarray(1, cursor)).trim().toLowerCase();
        const mime = mimeRaw === 'image/png' || mimeRaw === 'image/webp' ? mimeRaw : 'image/jpeg';
        cursor += 2; // skip null + picture type byte
        if (encoding === 1 || encoding === 2) {
          while (cursor + 1 < payload.length && !(payload[cursor] === 0 && payload[cursor + 1] === 0)) {
            cursor += 2;
          }
          cursor += 2;
        } else {
          while (cursor < payload.length && payload[cursor] !== 0) cursor++;
          cursor += 1;
        }
        if (cursor < payload.length) {
          result.artworkDataUrl = bytesToDataUrl(payload.subarray(cursor), mime);
        }
      }

      pos += 10 + frameSize;
    }
  } catch {
    // Gracefully fall back to filename parsing
  }
  return result;
}

function parseFilenameFallback(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '').replace(/_/g, ' ').trim();
  const dashSplit = base.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim() || 'Artis Lokal',
      title: dashSplit.slice(1).join(' - ').trim() || base,
    };
  }
  return {
    title: base || 'Trek Lokal',
    artist: 'Musik Lokal',
  };
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.src = '';
      URL.revokeObjectURL(url);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 5000);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export async function extractLocalAudioMetadata(file: File): Promise<ParsedAudioMeta> {
  const fallback = parseFilenameFallback(file.name);
  const [id3, duration] = await Promise.all([parseId3v2(file), readAudioDuration(file)]);

  return {
    title: (id3.title && id3.title.trim()) || fallback.title,
    artist: (id3.artist && id3.artist.trim()) || fallback.artist,
    album: id3.album && id3.album.trim() ? id3.album.trim() : undefined,
    duration,
    artworkDataUrl: id3.artworkDataUrl,
  };
}
