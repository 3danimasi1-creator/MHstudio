import type { Playlist, Track } from '../types/music';

const DB_NAME = 'sona-audio-db';
const DB_VERSION = 1;
const STORE_BLOBS = 'local_blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(trackId);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCachedBlobIds(): Promise<string[]> {
  try {
    const db = await openDb();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).getAllKeys();
      req.onsuccess = () => resolve((req.result || []).map((k) => String(k)));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getLocalStorageBytes(): Promise<number> {
  try {
    const db = await openDb();
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).openCursor();
      let total = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as Blob | undefined;
          if (val && typeof val.size === 'number') total += val.size;
          cursor.continue();
        } else {
          resolve(total);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return 0;
  }
}

const KEYS = {
  tracks: 'sona_tracks_v1',
  playlists: 'sona_playlists_v1',
  eqGains: 'sona_eq_gains_v1',
  eqPreset: 'sona_eq_preset_v1',
  volume: 'sona_volume_v1',
  playbackRate: 'sona_rate_v1',
};

export function loadStoredTracks(): Track[] | null {
  try {
    const raw = localStorage.getItem(KEYS.tracks);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredTracks(tracks: Track[]): void {
  try {
    // Strip ephemeral blob: URLs before serializing local tracks
    const clean = tracks.map((t) =>
      t.artworkUrl && t.artworkUrl.startsWith('blob:') ? { ...t, artworkUrl: undefined } : t
    );
    localStorage.setItem(KEYS.tracks, JSON.stringify(clean));
  } catch {
    // Ignore quota issues cleanly
  }
}

export function loadStoredPlaylists(): Playlist[] | null {
  try {
    const raw = localStorage.getItem(KEYS.playlists);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredPlaylists(playlists: Playlist[]): void {
  try {
    localStorage.setItem(KEYS.playlists, JSON.stringify(playlists));
  } catch {
    // Ignore quota errors
  }
}

export function loadStoredEq(): { gains: [number, number, number, number, number]; presetId: string } {
  try {
    const rawGains = localStorage.getItem(KEYS.eqGains);
    const presetId = localStorage.getItem(KEYS.eqPreset) || 'flat';
    if (rawGains) {
      const parsed = JSON.parse(rawGains);
      if (Array.isArray(parsed) && parsed.length === 5) {
        return {
          gains: parsed.map((n) => Math.max(-12, Math.min(12, Number(n) || 0))) as [
            number,
            number,
            number,
            number,
            number,
          ],
          presetId,
        };
      }
    }
  } catch {
    // Fall back to flat
  }
  return { gains: [0, 0, 0, 0, 0], presetId: 'flat' };
}

export function saveStoredEq(gains: [number, number, number, number, number], presetId: string): void {
  try {
    localStorage.setItem(KEYS.eqGains, JSON.stringify(gains));
    localStorage.setItem(KEYS.eqPreset, presetId);
  } catch {
    // Ignore
  }
}

export function loadStoredVolume(): number {
  try {
    const val = Number.parseFloat(localStorage.getItem(KEYS.volume) || '0.85');
    return Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 0.85;
  } catch {
    return 0.85;
  }
}

export function saveStoredVolume(v: number): void {
  try {
    localStorage.setItem(KEYS.volume, String(Math.max(0, Math.min(1, v))));
  } catch {
    // Ignore
  }
}

export function loadStoredRate(): number {
  try {
    const val = Number.parseFloat(localStorage.getItem(KEYS.playbackRate) || '1');
    return Number.isFinite(val) && val >= 0.5 && val <= 2 ? val : 1;
  } catch {
    return 1;
  }
}

export function saveStoredRate(rate: number): void {
  try {
    localStorage.setItem(KEYS.playbackRate, String(rate));
  } catch {
    // Ignore
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}
