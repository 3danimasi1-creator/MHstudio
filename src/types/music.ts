export type TrackSource = 'youtube' | 'local' | 'open';

export type ActiveTab = 'home' | 'search' | 'library' | 'settings';

export type RepeatMode = 'off' | 'all' | 'one';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number; // seconds, 0 if unknown/live
  source: TrackSource;
  youtubeId?: string;
  audiusId?: string;
  streamUrl?: string;
  providerLabel?: string;
  allowOffline?: boolean;
  offlineCached?: boolean;
  savedOfflineAt?: number;
  artworkUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  addedAt: number;
  lastPlayedAt?: number;
  isFavorite?: boolean;
  isCurated?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  coverUrl?: string;
}

export interface YouTubeSearchItem {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  durationText: string;
  thumbnailUrl: string;
}

export interface OpenAudioSearchItem {
  id: string;
  title: string;
  artist: string;
  duration: number;
  durationText: string;
  artworkUrl?: string;
  provider: 'audius';
  allowOffline: boolean;
}

export interface EqPreset {
  id: string;
  label: string;
  gains: [number, number, number, number, number];
}

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const EQ_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', label: 'Datar', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Dalam', gains: [6, 4, 0, 1, 2] },
  { id: 'vocal', label: 'Vokal Jernih', gains: [-2, 0, 4, 3, 1] },
  { id: 'acoustic', label: 'Akustik', gains: [2, 1, 1, 3, 4] },
  { id: 'night', label: 'Malam Tenang', gains: [3, 1, -1, -2, -1] },
];
