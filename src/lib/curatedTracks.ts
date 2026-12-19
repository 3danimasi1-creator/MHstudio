import type { Playlist, Track } from '../types/music';

export const HERO_BANNER_URL = '/src/assets/images/hero_audio_studio_1797654770572.jpg';

export const CURATED_COVERS = {
  vinyl: '/src/assets/images/cover_midnight_vinyl_1797654771504.jpg',
  piano: '/src/assets/images/cover_acoustic_piano_1797654772003.jpg',
  rain: '/src/assets/images/cover_rain_window_1797654772099.jpg',
  headphone: '/src/assets/images/cover_studio_headphone_1797654772925.jpg',
};

const NOW = Date.now();

export const STARTER_TRACKS: Track[] = [
  {
    id: 'yt-jfKfPfyJRdk',
    title: 'Lofi Hip Hop Radio — Beats to Relax/Study',
    artist: 'Lofi Girl',
    album: 'Sesi Malam',
    duration: 0,
    source: 'youtube',
    youtubeId: 'jfKfPfyJRdk',
    artworkUrl: CURATED_COVERS.rain,
    addedAt: NOW - 400000,
    isFavorite: true,
    isCurated: true,
  },
  {
    id: 'yt-9E6b3swbnWg',
    title: 'Nocturne Op. 9 No. 2 (Piano Solo)',
    artist: 'Frédéric Chopin',
    album: 'Klasik Malam',
    duration: 270,
    source: 'youtube',
    youtubeId: '9E6b3swbnWg',
    artworkUrl: CURATED_COVERS.piano,
    addedAt: NOW - 300000,
    isFavorite: true,
    isCurated: true,
  },
  {
    id: 'yt-Dx5qFachd3A',
    title: 'Midnight Jazz & Soft Vinyl Crackle',
    artist: 'Relaxing Jazz',
    album: 'Ruang Dengar',
    duration: 0,
    source: 'youtube',
    youtubeId: 'Dx5qFachd3A',
    artworkUrl: CURATED_COVERS.vinyl,
    addedAt: NOW - 200000,
    isCurated: true,
  },
  {
    id: 'yt-4xDzrJKXOOY',
    title: 'Synthwave & Chill Beats — Focus Session',
    artist: 'Lofi Girl Synthwave',
    album: 'Fokus Malam',
    duration: 0,
    source: 'youtube',
    youtubeId: '4xDzrJKXOOY',
    artworkUrl: CURATED_COVERS.headphone,
    addedAt: NOW - 100000,
    isCurated: true,
  },
];

export const STARTER_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-malam',
    name: 'Pilihan Tengah Malam',
    description: 'Musik tenang untuk fokus, membaca, atau bersantai.',
    trackIds: ['yt-jfKfPfyJRdk', 'yt-9E6b3swbnWg', 'yt-Dx5qFachd3A'],
    createdAt: NOW - 350000,
    coverUrl: CURATED_COVERS.piano,
  },
  {
    id: 'pl-fokus',
    name: 'Fokus Studio',
    description: 'Ritme stabil dan instrumental tanpa distraksi vokal.',
    trackIds: ['yt-4xDzrJKXOOY', 'yt-jfKfPfyJRdk'],
    createdAt: NOW - 250000,
    coverUrl: CURATED_COVERS.headphone,
  },
];
