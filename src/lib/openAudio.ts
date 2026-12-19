import type { Track } from '../types/music';
import { buildApiUrl } from './api';

export function isAudioElementTrack(track: Track | null | undefined): boolean {
  return Boolean(track && (track.source === 'local' || track.source === 'open'));
}

export function isDirectAudioUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  return true;
}

export function deriveTitleFromAudioUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const lastSeg = parsed.pathname.split('/').filter(Boolean).pop() || '';
    const decoded = decodeURIComponent(lastSeg);
    const stripped = decoded.replace(/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i, '');
    const cleaned = stripped.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 2) return cleaned.slice(0, 140);
  } catch {
    // Fallback below
  }
  return 'Trek Audio Langsung';
}

export function getOpenAudioStreamPath(
  track: Pick<Track, 'source' | 'audiusId' | 'streamUrl'>,
  download = false
): string | null {
  if (track.source !== 'open') return null;
  if (track.audiusId && /^[a-zA-Z0-9]{1,24}$/.test(track.audiusId)) {
    const suffix = download ? '?download=1' : '';
    return buildApiUrl(`/api/open-audio/audius/${encodeURIComponent(track.audiusId)}/stream${suffix}`);
  }
  if (track.streamUrl && isDirectAudioUrl(track.streamUrl)) {
    const dl = download ? '&download=1' : '';
    return buildApiUrl(`/api/open-audio/proxy-url?url=${encodeURIComponent(track.streamUrl)}${dl}`);
  }
  return null;
}

export function getTrackSourceLabel(track: Track): string {
  if (track.source === 'youtube') return 'YouTube';
  if (track.source === 'local') return 'Lokal';
  if (track.offlineCached) return 'Terbuka · Offline';
  return track.providerLabel || 'Terbuka';
}
