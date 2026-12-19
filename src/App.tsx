import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderPlus,
  Globe,
  Heart,
  Home,
  Library,
  Link2,
  ListMusic,
  Loader2,
  Moon,
  Play,
  Plus,
  Search,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { ApkGuidePanel } from './components/ApkGuidePanel';
import { ArtworkImage } from './components/ArtworkImage';
import { EqualizerPanel } from './components/EqualizerPanel';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { PlaylistModal } from './components/PlaylistModal';
import { TrackRow } from './components/TrackRow';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  deleteAudioBlob,
  formatBytes,
  getAudioBlob,
  getLocalStorageBytes,
  listCachedBlobIds,
  loadStoredEq,
  loadStoredPlaylists,
  loadStoredRate,
  loadStoredTracks,
  loadStoredVolume,
  saveAudioBlob,
  saveStoredEq,
  saveStoredPlaylists,
  saveStoredRate,
  saveStoredTracks,
  saveStoredVolume,
} from './lib/audioDb';
import { buildApiUrl } from './lib/api';
import { HERO_BANNER_URL, STARTER_PLAYLISTS, STARTER_TRACKS } from './lib/curatedTracks';
import { extractLocalAudioMetadata } from './lib/id3Parser';
import {
  deriveTitleFromAudioUrl,
  getOpenAudioStreamPath,
  isAudioElementTrack,
  isDirectAudioUrl,
} from './lib/openAudio';
import { extractYouTubeId, formatTime, loadYouTubeIframeAPI } from './lib/youtube';
import {
  EQ_FREQUENCIES,
  type ActiveTab,
  type OpenAudioSearchItem,
  type Playlist,
  type RepeatMode,
  type Track,
  type YouTubeSearchItem,
} from './types/music';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];
const SLEEP_OPTIONS = [0, 15, 30, 45, 60];

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Persistent library state
  const [tracks, setTracks] = useState<Track[]>(() => loadStoredTracks() ?? STARTER_TRACKS);
  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadStoredPlaylists() ?? STARTER_PLAYLISTS);
  const [storageBytes, setStorageBytes] = useState(0);

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [homeFilter, setHomeFilter] = useState<'all' | 'offline' | 'open' | 'youtube' | 'local'>('all');
  const [libraryFilter, setLibraryFilter] = useState<
    'all' | 'offline' | 'local' | 'open' | 'youtube' | 'favorites' | 'playlists'
  >('all');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  // Player state
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() => loadStoredVolume());
  const [playbackRate, setPlaybackRate] = useState<number>(() => loadStoredRate());
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [videoSlotRect, setVideoSlotRect] = useState<DOMRect | null>(null);

  // Equalizer state
  const [eqState, setEqState] = useState(() => loadStoredEq());

  // Sleep timer
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Search & import (Open Audio Offline + YouTube)
  const [searchMode, setSearchMode] = useState<'open' | 'youtube'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [openResults, setOpenResults] = useState<OpenAudioSearchItem[]>([]);
  const [isSearchingOpen, setIsSearchingOpen] = useState(false);
  const [directUrlInput, setDirectUrlInput] = useState('');
  const [isImportingDirect, setIsImportingDirect] = useState(false);
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(() => new Set());
  const [ytResults, setYtResults] = useState<YouTubeSearchItem[]>([]);
  const [isSearchingYt, setIsSearchingYt] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [ytUrlInput, setYtUrlInput] = useState('');
  const [isImportingYt, setIsImportingYt] = useState(false);
  const [isImportingLocal, setIsImportingLocal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Dialog & toast
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<Track | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Engine refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const currentBlobUrlRef = useRef<string | null>(null);

  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef(false);
  const pendingYtIdRef = useRef<string | null>(null);

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const currentTrackRef = useRef<Track | null>(null);
  const queueIdsRef = useRef(queueIds);
  queueIdsRef.current = queueIds;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? null,
    [tracks, currentTrackId]
  );
  currentTrackRef.current = currentTrack;

  const queueTracks = useMemo(
    () =>
      queueIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [queueIds, tracks]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist library changes
  useEffect(() => {
    saveStoredTracks(tracks);
  }, [tracks]);

  useEffect(() => {
    saveStoredPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    saveStoredEq(eqState.gains, eqState.presetId);
    filtersRef.current.forEach((filter, idx) => {
      if (filter) filter.gain.value = eqState.gains[idx];
    });
  }, [eqState]);

  useEffect(() => {
    saveStoredVolume(volume);
    if (audioRef.current) audioRef.current.volume = volume;
    if (ytReadyRef.current && ytPlayerRef.current?.setVolume) {
      try {
        ytPlayerRef.current.setVolume(Math.round(volume * 100));
      } catch {
        // Ignore
      }
    }
  }, [volume]);

  useEffect(() => {
    saveStoredRate(playbackRate);
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
    if (ytReadyRef.current && ytPlayerRef.current?.setPlaybackRate) {
      try {
        ytPlayerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // Ignore
      }
    }
  }, [playbackRate]);

  // Refresh IndexedDB storage size
  const refreshStorageBytes = useCallback(async () => {
    const bytes = await getLocalStorageBytes();
    setStorageBytes(bytes);
  }, []);

  useEffect(() => {
    refreshStorageBytes();
    // Reconcile offlineCached flags for open-audio tracks against IndexedDB on startup
    listCachedBlobIds().then((ids) => {
      const idSet = new Set(ids);
      setTracks((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.source !== 'open') return t;
          const cached = idSet.has(t.id);
          if (Boolean(t.offlineCached) !== cached) {
            changed = true;
            return { ...t, offlineCached: cached };
          }
          return t;
        });
        return changed ? next : prev;
      });
    });
  }, [refreshStorageBytes]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepRemainingSec(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
      setSleepRemainingSec(rem);
      if (rem <= 0) {
        setSleepEndAt(null);
        setIsPlaying(false);
        audioRef.current?.pause();
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {
          // Ignore
        }
        showToast('Timer tidur selesai. Pemutaran dijeda.');
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, showToast]);

  // Setup Web Audio API EQ pipeline for local audio element
  const ensureAudioGraph = useCallback(() => {
    if (audioCtxRef.current || !audioRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioRef.current);

      const filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        if (idx === 0) filter.type = 'lowshelf';
        else if (idx === EQ_FREQUENCIES.length - 1) filter.type = 'highshelf';
        else {
          filter.type = 'peaking';
          filter.Q.value = 1.1;
        }
        filter.frequency.value = freq;
        filter.gain.value = eqState.gains[idx];
        return filter;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      let node: AudioNode = source;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      filtersRef.current = filters;
      analyserRef.current = analyser;
      setAnalyserNode(analyser);
    } catch {
      // Fallback: plain <audio> playback without EQ if blocked
    }
  }, [eqState.gains]);

  // Track selection & playback launcher
  const playTrackRef = useRef<(track: Track, list?: Track[]) => void>(() => {});

  const handleTrackEnded = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active) return;

    if (repeatModeRef.current === 'one') {
      if (isAudioElementTrack(active) && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      } else if (active.source === 'youtube' && ytPlayerRef.current?.seekTo) {
        ytPlayerRef.current.seekTo(0, true);
        ytPlayerRef.current.playVideo?.();
      }
      return;
    }

    const q = queueIdsRef.current;
    if (q.length === 0) return;

    const currentIdx = q.indexOf(active.id);
    let nextId: string | undefined;

    if (shuffleRef.current && q.length > 1) {
      const others = q.filter((id) => id !== active.id);
      nextId = others[Math.floor(Math.random() * others.length)];
    } else if (currentIdx >= 0 && currentIdx < q.length - 1) {
      nextId = q[currentIdx + 1];
    } else if (repeatModeRef.current === 'all') {
      nextId = q[0];
    }

    if (nextId) {
      const target = tracksRef.current.find((t) => t.id === nextId);
      if (target) playTrackRef.current(target);
    } else {
      setIsPlaying(false);
    }
  }, []);

  // Ensure YouTube IFrame Player is initialized lazily on first YouTube play
  const ensureYouTubePlayer = useCallback(async (videoId: string) => {
    if (ytReadyRef.current && ytPlayerRef.current?.loadVideoById) {
      try {
        ytPlayerRef.current.setVolume(Math.round(volumeRef.current * 100));
        ytPlayerRef.current.loadVideoById(videoId);
        return;
      } catch {
        // Re-init below
      }
    }

    pendingYtIdRef.current = videoId;
    if (ytPlayerRef.current) return;

    try {
      const YT = await loadYouTubeIframeAPI();
      if (!ytMountRef.current || ytPlayerRef.current) return;

      ytPlayerRef.current = new YT.Player(ytMountRef.current, {
        width: '100%',
        height: '100%',
        videoId: pendingYtIdRef.current || videoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (ev: any) => {
            ytReadyRef.current = true;
            ev.target.setVolume(Math.round(volumeRef.current * 100));
            if (rateRef.current !== 1 && ev.target.setPlaybackRate) {
              ev.target.setPlaybackRate(rateRef.current);
            }
            if (pendingYtIdRef.current) {
              ev.target.loadVideoById(pendingYtIdRef.current);
              pendingYtIdRef.current = null;
            }
          },
          onStateChange: (ev: any) => {
            const state = ev.data;
            if (currentTrackRef.current?.source !== 'youtube') return;
            if (state === 1) {
              setIsPlaying(true);
              setIsBuffering(false);
              const d = ev.target.getDuration?.() || 0;
              if (d > 0) setDuration(d);
            } else if (state === 2) {
              setIsPlaying(false);
              setIsBuffering(false);
            } else if (state === 3) {
              setIsBuffering(true);
            } else if (state === 0) {
              handleTrackEnded();
            }
          },
          onError: () => {
            setIsBuffering(false);
            setIsPlaying(false);
            showToast('Video YouTube ini membatasi pemutaran sematan.');
          },
        },
      });
    } catch {
      setIsBuffering(false);
      setIsPlaying(false);
      showToast('Gagal memuat pemutar YouTube. Periksa koneksi Anda.');
    }
  }, [handleTrackEnded, showToast]);

  // Poll YouTube playback time while playing
  useEffect(() => {
    if (!isPlaying || currentTrack?.source !== 'youtube') return;
    const id = window.setInterval(() => {
      if (!ytReadyRef.current || !ytPlayerRef.current?.getCurrentTime) return;
      try {
        const t = ytPlayerRef.current.getCurrentTime();
        const d = ytPlayerRef.current.getDuration();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // Ignore
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack?.source]);

  const playTrack = useCallback(
    async (track: Track, listForQueue?: Track[]) => {
      if (listForQueue && listForQueue.length > 0) {
        setQueueIds(listForQueue.map((t) => t.id));
      } else if (!queueIdsRef.current.includes(track.id)) {
        setQueueIds((prev) => [track.id, ...prev]);
      }

      // Clicking the active track toggles play/pause
      if (currentTrackRef.current?.id === track.id) {
        if (isAudioElementTrack(track) && audioRef.current) {
          if (audioRef.current.paused) {
            ensureAudioGraph();
            audioCtxRef.current?.resume().catch(() => {});
            audioRef.current.play().catch(() => {});
          } else {
            audioRef.current.pause();
          }
          return;
        }
        if (track.source === 'youtube' && ytReadyRef.current && ytPlayerRef.current) {
          const state = ytPlayerRef.current.getPlayerState?.();
          if (state === 1) ytPlayerRef.current.pauseVideo?.();
          else ytPlayerRef.current.playVideo?.();
          return;
        }
      }

      setCurrentTrackId(track.id);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      setIsBuffering(true);
      setTracks((prev) =>
        prev.map((t) => (t.id === track.id ? { ...t, lastPlayedAt: Date.now() } : t))
      );

      if (track.source === 'local' || track.source === 'open') {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {
          // Ignore
        }
        setVideoMode(false);

        const cachedBlob = await getAudioBlob(track.id).catch(() => null);
        if (!audioRef.current) return;

        let targetSrc: string | null = null;
        if (cachedBlob) {
          if (currentBlobUrlRef.current) {
            URL.revokeObjectURL(currentBlobUrlRef.current);
          }
          const blobUrl = URL.createObjectURL(cachedBlob);
          currentBlobUrlRef.current = blobUrl;
          targetSrc = blobUrl;
        } else if (track.source === 'local') {
          setIsBuffering(false);
          setIsPlaying(false);
          showToast('File audio lokal tidak ditemukan. Silakan impor ulang.');
          return;
        } else {
          if (!navigator.onLine) {
            setIsBuffering(false);
            setIsPlaying(false);
            showToast('Lagu ini belum disimpan offline. Hubungkan internet lalu tekan Simpan Offline.');
            return;
          }
          targetSrc = getOpenAudioStreamPath(track, false);
          if (!targetSrc) {
            setIsBuffering(false);
            setIsPlaying(false);
            showToast('Tautan aliran audio tidak valid.');
            return;
          }
        }

        ensureAudioGraph();
        if (audioCtxRef.current?.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        audioRef.current.src = targetSrc;
        audioRef.current.volume = volumeRef.current;
        audioRef.current.playbackRate = rateRef.current;
        audioRef.current
          .play()
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch(() => {
            setIsBuffering(false);
            setIsPlaying(false);
            showToast(
              cachedBlob
                ? 'Tekan tombol putar sekali lagi untuk memulai audio.'
                : 'Gagal memutar aliran audio. Coba simpan offline atau periksa koneksi.'
            );
          });
      } else if (track.youtubeId) {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
        }
        await ensureYouTubePlayer(track.youtubeId);
      }
    },
    [ensureAudioGraph, ensureYouTubePlayer, showToast]
  );
  playTrackRef.current = playTrack;

  const handleTogglePlay = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active) {
      if (tracksRef.current.length > 0) {
        playTrack(tracksRef.current[0], tracksRef.current);
      }
      return;
    }
    if (isAudioElementTrack(active) && audioRef.current) {
      if (audioRef.current.paused) {
        ensureAudioGraph();
        audioCtxRef.current?.resume().catch(() => {});
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    } else if (active.source === 'youtube' && ytReadyRef.current && ytPlayerRef.current) {
      const state = ytPlayerRef.current.getPlayerState?.();
      if (state === 1) ytPlayerRef.current.pauseVideo?.();
      else ytPlayerRef.current.playVideo?.();
    } else if (active.source === 'youtube' && active.youtubeId) {
      ensureYouTubePlayer(active.youtubeId);
    }
  }, [ensureAudioGraph, ensureYouTubePlayer, playTrack]);

  const handleSeek = useCallback((time: number) => {
    setCurrentTime(time);
    const active = currentTrackRef.current;
    if (!active) return;
    if (isAudioElementTrack(active) && audioRef.current) {
      audioRef.current.currentTime = time;
    } else if (active.source === 'youtube' && ytReadyRef.current && ytPlayerRef.current?.seekTo) {
      ytPlayerRef.current.seekTo(time, true);
    }
  }, []);

  const handlePrev = useCallback(() => {
    if (currentTime > 4) {
      handleSeek(0);
      return;
    }
    const active = currentTrackRef.current;
    const q = queueIdsRef.current;
    if (!active || q.length === 0) return;
    const idx = q.indexOf(active.id);
    const prevIdx = idx > 0 ? idx - 1 : q.length - 1;
    const target = tracksRef.current.find((t) => t.id === q[prevIdx]);
    if (target) playTrack(target);
  }, [currentTime, handleSeek, playTrack]);

  const handleNext = useCallback(() => {
    const active = currentTrackRef.current;
    const q = queueIdsRef.current;
    if (!active || q.length === 0) return;
    let nextId: string;
    if (shuffleRef.current && q.length > 1) {
      const others = q.filter((id) => id !== active.id);
      nextId = others[Math.floor(Math.random() * others.length)];
    } else {
      const idx = q.indexOf(active.id);
      nextId = q[(idx + 1) % q.length];
    }
    const target = tracksRef.current.find((t) => t.id === nextId);
    if (target) playTrack(target);
  }, [playTrack]);

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const handleCycleSpeed = useCallback(() => {
    setPlaybackRate((prev) => {
      const idx = SPEED_OPTIONS.indexOf(prev);
      return SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    });
  }, []);

  // Media Session API for Android lock-screen & notification controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'Sona',
        artwork: currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', handleTogglePlay);
      navigator.mediaSession.setActionHandler('pause', handleTogglePlay);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
    } catch {
      // Safe fallback for older WebViews
    }
  }, [currentTrack, isPlaying, handleTogglePlay, handlePrev, handleNext]);

  // Local audio file import (picker + drag & drop)
  const importLocalFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|ogg|aac|opus)$/i.test(f.name)
      );
      if (files.length === 0) {
        showToast('Pilih file audio seperti MP3, FLAC, WAV, M4A, atau OGG.');
        return;
      }

      setIsImportingLocal(true);
      let imported = 0;
      const newTracks: Track[] = [];

      for (const file of files) {
        try {
          const meta = await extractLocalAudioMetadata(file);
          const id = `loc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          await saveAudioBlob(id, file);
          newTracks.push({
            id,
            title: meta.title,
            artist: meta.artist,
            album: meta.album,
            duration: meta.duration,
            source: 'local',
            artworkUrl: meta.artworkDataUrl,
            fileName: file.name,
            fileSize: file.size,
            mimeType: file.type || 'audio/mpeg',
            addedAt: Date.now(),
          });
          imported++;
        } catch {
          // Skip unreadable file safely
        }
      }

      if (newTracks.length > 0) {
        setTracks((prev) => [...newTracks, ...prev]);
        await refreshStorageBytes();
        showToast(`${imported} lagu lokal berhasil ditambahkan ke koleksi.`);
        if (!currentTrackRef.current) {
          playTrack(newTracks[0], [...newTracks, ...tracksRef.current]);
        }
      }
      setIsImportingLocal(false);
    },
    [playTrack, refreshStorageBytes, showToast]
  );

  // Import YouTube URL via backend oEmbed
  const handleImportYouTubeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = ytUrlInput.trim();
    const videoId = extractYouTubeId(raw);
    if (!videoId) {
      showToast('Tautan YouTube tidak valid. Gunakan link youtube.com atau youtu.be.');
      return;
    }

    const existing = tracks.find((t) => t.source === 'youtube' && t.youtubeId === videoId);
    if (existing) {
      setYtUrlInput('');
      playTrack(existing, tracks);
      showToast('Lagu sudah ada di koleksi — langsung diputar.');
      return;
    }

    setIsImportingYt(true);
    try {
      const res = await fetch(buildApiUrl(`/api/youtube/oembed?url=${encodeURIComponent(raw)}`));
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Gagal mengambil info video YouTube.');
        return;
      }

      const newTrack: Track = {
        id: `yt-${data.videoId}`,
        title: data.title,
        artist: data.artist,
        duration: 0,
        source: 'youtube',
        youtubeId: data.videoId,
        artworkUrl: data.thumbnailUrl,
        addedAt: Date.now(),
      };
      setTracks((prev) => [newTrack, ...prev]);
      setYtUrlInput('');
      showToast('Ditambahkan dari YouTube.');
      playTrack(newTrack, [newTrack, ...tracks]);
    } catch {
      showToast('Koneksi gagal saat membaca tautan YouTube.');
    } finally {
      setIsImportingYt(false);
    }
  };

  // Search YouTube live via backend
  const handleSearchYouTube = async (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? searchQuery).trim();
    if (q.length < 2) {
      setSearchError('Ketik minimal 2 karakter untuk mencari di YouTube.');
      return;
    }
    setSearchError(null);
    setIsSearchingYt(true);
    try {
      const res = await fetch(buildApiUrl(`/api/youtube/search?q=${encodeURIComponent(q)}`));
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Pencarian YouTube tidak tersedia.');
        setYtResults([]);
      } else {
        setYtResults(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      setSearchError('Gagal terhubung ke server pencarian.');
      setYtResults([]);
    } finally {
      setIsSearchingYt(false);
    }
  };

  const handlePlayYtSearchItem = (item: YouTubeSearchItem, saveOnly = false) => {
    const existing = tracks.find((t) => t.source === 'youtube' && t.youtubeId === item.videoId);
    if (existing) {
      if (saveOnly) showToast('Sudah tersimpan di koleksi Anda.');
      else playTrack(existing, tracks);
      return;
    }

    const track: Track = {
      id: `yt-${item.videoId}`,
      title: item.title,
      artist: item.artist,
      duration: item.duration || 0,
      source: 'youtube',
      youtubeId: item.videoId,
      artworkUrl: item.thumbnailUrl,
      addedAt: Date.now(),
    };
    setTracks((prev) => [track, ...prev]);
    if (saveOnly) showToast('Disimpan ke koleksi YouTube.');
    else playTrack(track, [track, ...tracks]);
  };

  // Search open-audio catalog (Audius downloadable tracks)
  const handleSearchOpenAudio = async (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? searchQuery).trim();
    if (q.length < 2) {
      setSearchError('Ketik minimal 2 karakter untuk mencari di katalog terbuka.');
      return;
    }
    setSearchError(null);
    setIsSearchingOpen(true);
    try {
      const res = await fetch(buildApiUrl(`/api/open-audio/search?q=${encodeURIComponent(q)}`));
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Katalog musik terbuka tidak tersedia.');
        setOpenResults([]);
      } else {
        const items = Array.isArray(data.items) ? data.items : [];
        setOpenResults(items);
        if (items.length === 0) {
          setSearchError('Tidak ditemukan trek unduh bebas untuk kata kunci ini. Coba kata kunci lain.');
        }
      }
    } catch {
      setSearchError('Gagal terhubung ke server katalog musik terbuka.');
      setOpenResults([]);
    } finally {
      setIsSearchingOpen(false);
    }
  };

  // Save an open-audio track permanently into IndexedDB for offline playback
  const handleSaveTrackOffline = useCallback(
    async (track: Track) => {
      if (track.source !== 'open' || !track.allowOffline) return;
      const downloadUrl = getOpenAudioStreamPath(track, true);
      if (!downloadUrl) {
        showToast('Tautan unduhan offline tidak valid.');
        return;
      }

      setDownloadingIds((prev) => new Set(prev).add(track.id));
      try {
        const res = await fetch(downloadUrl);
        if (!res.ok) {
          let errMsg = 'Gagal menyimpan lagu untuk offline.';
          try {
            const payload = await res.json();
            if (payload?.error) errMsg = payload.error;
          } catch {
            // Ignore JSON parse fallback
          }
          showToast(errMsg);
          return;
        }

        const blob = await res.blob();
        if (!blob || blob.size === 0) {
          showToast('File audio kosong, tidak bisa disimpan offline.');
          return;
        }

        await saveAudioBlob(track.id, blob);
        setTracks((prev) => {
          const exists = prev.some((t) => t.id === track.id);
          const updated: Track = {
            ...track,
            offlineCached: true,
            fileSize: blob.size,
            mimeType: blob.type || 'audio/mpeg',
            savedOfflineAt: Date.now(),
          };
          return exists ? prev.map((t) => (t.id === track.id ? updated : t)) : [updated, ...prev];
        });
        await refreshStorageBytes();
        showToast(`Tersimpan offline (${formatBytes(blob.size)}).`);
      } catch {
        showToast('Koneksi gagal saat menyimpan lagu offline.');
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [refreshStorageBytes, showToast]
  );

  const handleRemoveOfflineCache = useCallback(
    async (trackId: string) => {
      await deleteAudioBlob(trackId).catch(() => {});
      setTracks((prev) =>
        prev.map((t) =>
          t.id === trackId ? { ...t, offlineCached: false, savedOfflineAt: undefined } : t
        )
      );
      await refreshStorageBytes();
      showToast('Simpanan offline dihapus dari perangkat.');
    },
    [refreshStorageBytes, showToast]
  );

  const handleOpenAudioSearchItem = async (
    item: OpenAudioSearchItem,
    action: 'play' | 'save' | 'offline'
  ) => {
    const id = `open-aud-${item.id}`;
    const existing = tracks.find((t) => t.id === id);
    const track: Track =
      existing || {
        id,
        title: item.title,
        artist: item.artist,
        duration: item.duration || 0,
        source: 'open',
        audiusId: item.id,
        providerLabel: 'Audius',
        allowOffline: item.allowOffline,
        artworkUrl: item.artworkUrl,
        addedAt: Date.now(),
      };

    if (!existing) {
      setTracks((prev) => [track, ...prev]);
    }

    if (action === 'offline') {
      if (track.offlineCached) {
        showToast('Lagu ini sudah tersimpan offline.');
      } else {
        await handleSaveTrackOffline(track);
      }
      return;
    }

    if (action === 'save') {
      showToast(existing ? 'Sudah ada di koleksi Anda.' : 'Ditambahkan ke koleksi.');
      return;
    }

    playTrack(track, existing ? tracks : [track, ...tracks]);
  };

  // Import direct legal audio URL (user's own server or Creative Commons MP3/M4A/WAV/OGG)
  const handleImportDirectAudioUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = directUrlInput.trim();
    if (!isDirectAudioUrl(raw)) {
      showToast('Masukkan tautan HTTP/HTTPS file audio publik yang valid.');
      return;
    }

    const existing = tracks.find((t) => t.source === 'open' && t.streamUrl === raw);
    if (existing) {
      setDirectUrlInput('');
      playTrack(existing, tracks);
      showToast('Tautan audio sudah ada di koleksi.');
      return;
    }

    setIsImportingDirect(true);
    try {
      const id = `open-url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const title = deriveTitleFromAudioUrl(raw);
      const hostname = new URL(raw).hostname.replace(/^www\./, '');
      const track: Track = {
        id,
        title,
        artist: hostname,
        duration: 0,
        source: 'open',
        streamUrl: raw,
        providerLabel: 'URL Audio',
        allowOffline: true,
        addedAt: Date.now(),
      };
      setTracks((prev) => [track, ...prev]);
      setDirectUrlInput('');
      showToast('Tautan audio ditambahkan. Sedang menyimpan offline...');
      await handleSaveTrackOffline(track);
    } finally {
      setIsImportingDirect(false);
    }
  };

  const handleToggleFavorite = useCallback((trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, isFavorite: !t.isFavorite } : t))
    );
  }, []);

  const handleRemoveTrack = useCallback(
    async (trackId: string) => {
      const target = tracksRef.current.find((t) => t.id === trackId);
      if (target && (target.source === 'local' || target.offlineCached)) {
        await deleteAudioBlob(trackId).catch(() => {});
        refreshStorageBytes();
      }
      if (currentTrackRef.current?.id === trackId) {
        audioRef.current?.pause();
        ytPlayerRef.current?.pauseVideo?.();
        setIsPlaying(false);
        setCurrentTrackId(null);
      }
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }))
      );
      showToast('Trek dihapus dari koleksi.');
    },
    [refreshStorageBytes, showToast]
  );

  const handleCreatePlaylist = (name: string, initialTrackId?: string) => {
    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      trackIds: initialTrackId ? [initialTrackId] : [],
      createdAt: Date.now(),
      coverUrl: initialTrackId ? tracks.find((t) => t.id === initialTrackId)?.artworkUrl : undefined,
    };
    setPlaylists((prev) => [newPl, ...prev]);
    showToast(`Playlist "${name}" dibuat.`);
  };

  const handleToggleTrackInPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(trackId);
        const trackIds = exists
          ? pl.trackIds.filter((id) => id !== trackId)
          : [...pl.trackIds, trackId];
        return {
          ...pl,
          trackIds,
          coverUrl: pl.coverUrl || tracks.find((t) => t.id === trackId)?.artworkUrl,
        };
      })
    );
  };

  const handleDeletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null);
    showToast('Playlist dihapus.');
  };

  // Computed views
  const localCount = useMemo(() => tracks.filter((t) => t.source === 'local').length, [tracks]);
  const openCount = useMemo(() => tracks.filter((t) => t.source === 'open').length, [tracks]);
  const offlineReadyCount = useMemo(
    () => tracks.filter((t) => t.source === 'local' || t.offlineCached).length,
    [tracks]
  );
  const ytCount = useMemo(() => tracks.filter((t) => t.source === 'youtube').length, [tracks]);
  const favCount = useMemo(() => tracks.filter((t) => t.isFavorite).length, [tracks]);

  const homeTracks = useMemo(() => {
    if (homeFilter === 'all') return tracks;
    if (homeFilter === 'offline') return tracks.filter((t) => t.source === 'local' || t.offlineCached);
    return tracks.filter((t) => t.source === homeFilter);
  }, [tracks, homeFilter]);

  const localMatchingSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album && t.album.toLowerCase().includes(q))
    );
  }, [tracks, searchQuery]);

  const libraryTracks = useMemo(() => {
    if (selectedPlaylistId) {
      const pl = playlists.find((p) => p.id === selectedPlaylistId);
      if (!pl) return [];
      return pl.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
    }
    if (libraryFilter === 'offline') return tracks.filter((t) => t.source === 'local' || t.offlineCached);
    if (libraryFilter === 'local') return tracks.filter((t) => t.source === 'local');
    if (libraryFilter === 'open') return tracks.filter((t) => t.source === 'open');
    if (libraryFilter === 'youtube') return tracks.filter((t) => t.source === 'youtube');
    if (libraryFilter === 'favorites') return tracks.filter((t) => t.isFavorite);
    return tracks;
  }, [tracks, playlists, libraryFilter, selectedPlaylistId]);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Beranda', icon: <Home size={20} strokeWidth={1.8} /> },
    { id: 'search', label: 'Cari', icon: <Search size={20} strokeWidth={1.8} /> },
    { id: 'library', label: 'Koleksi', icon: <Library size={20} strokeWidth={1.8} /> },
    { id: 'settings', label: 'APK & EQ', icon: <Settings size={20} strokeWidth={1.8} /> },
  ];

  // Persistent YouTube iframe overlay style (moves without ever reloading!)
  const ytContainerStyle: React.CSSProperties =
    nowPlayingOpen && videoMode && currentTrack?.source === 'youtube' && videoSlotRect
      ? {
          position: 'fixed',
          top: videoSlotRect.top,
          left: videoSlotRect.left,
          width: videoSlotRect.width,
          height: videoSlotRect.height,
          zIndex: 60,
          borderRadius: 16,
          overflow: 'hidden',
          opacity: 1,
          pointerEvents: 'auto',
        }
      : {
          position: 'fixed',
          width: 220,
          height: 124,
          bottom: -240,
          right: -240,
          opacity: 0,
          pointerEvents: 'none',
          zIndex: -1,
        };

  return (
    <div
      className="min-h-screen bg-[#050505] text-[#F4F3EF] flex flex-col lg:flex-row"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files?.length) {
          importLocalFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden local audio element & file input */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (isAudioElementTrack(currentTrackRef.current) && audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (isAudioElementTrack(currentTrackRef.current) && audioRef.current) {
            const d = audioRef.current.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }
        }}
        onPlay={() => {
          if (isAudioElementTrack(currentTrackRef.current)) {
            setIsPlaying(true);
            setIsBuffering(false);
          }
        }}
        onPause={() => {
          if (isAudioElementTrack(currentTrackRef.current)) setIsPlaying(false);
        }}
        onError={() => {
          if (isAudioElementTrack(currentTrackRef.current)) {
            setIsBuffering(false);
            setIsPlaying(false);
            showToast('Aliran audio tidak dapat dimuat. Simpan offline saat terhubung internet.');
          }
        }}
        onEnded={handleTrackEnded}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.opus"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            importLocalFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Persistent YouTube IFrame container */}
      <div style={ytContainerStyle} className="bg-black shadow-2xl">
        <div ref={ytMountRef} className="h-full w-full" />
      </div>

      {/* Drag & drop overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-[#D4AF6A] bg-[#111113] px-10 py-12 text-center">
            <Upload size={36} className="text-[#E5C78E]" />
            <div className="text-lg font-semibold text-[#F4F3EF]">Lepaskan file audio di sini</div>
            <p className="text-xs text-[#9A9891]">MP3, FLAC, WAV, M4A, atau OGG — disimpan offline</p>
          </div>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[244px] lg:shrink-0 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-[#08080A] border-r border-white/[0.06] px-4 py-6 z-20">
        <div className="px-2">
          <span className="font-display text-2xl font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap">
            Sona
          </span>
        </div>

        <nav className="mt-8 space-y-1" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'library') setSelectedPlaylistId(null);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 h-11 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/[0.07] text-[#E5C78E]'
                    : 'text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.04]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-7 px-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImportingLocal}
            className="flex w-full h-11 items-center justify-center gap-2 rounded-xl bg-[#D4AF6A] text-xs font-semibold text-[#09090B] hover:bg-[#E5C78E] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {isImportingLocal ? <Loader2 size={15} className="animate-spin" /> : <FolderPlus size={15} />}
            Impor Musik Lokal
          </button>
        </div>

        {/* Sidebar playlists */}
        <div className="mt-8 flex-1 min-h-0 flex flex-col border-t border-white/[0.06] pt-5">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-xs font-medium text-[#6E6C66]">Playlist</span>
            <button
              type="button"
              onClick={() => {
                setPlaylistModalTrack(null);
                setPlaylistModalOpen(true);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.06]"
              aria-label="Buat playlist baru"
            >
              <Plus size={15} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {playlists.map((pl) => {
              const active = activeTab === 'library' && selectedPlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setActiveTab('library');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 h-9 text-left text-xs transition-colors ${
                    active ? 'text-[#E5C78E] bg-white/[0.05]' : 'text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="ml-2 font-mono tabular-nums text-[10px] text-[#6E6C66]">
                    {pl.trackIds.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Install action in sidebar if available */}
        {!isInstalled && isInstallable && (
          <button
            type="button"
            onClick={install}
            className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] text-xs font-medium text-[#D4D2CC] hover:bg-white/[0.05] transition-colors whitespace-nowrap"
          >
            <Download size={14} />
            Pasang Aplikasi
          </button>
        )}
      </aside>

      {/* Mobile Compact Top Header (<= 48px) */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-4 px-4 h-12 pt-safe bg-[#050505]/90 backdrop-blur-xl border-b border-white/[0.06]">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="font-display text-lg font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0"
        >
          Sona
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.07] px-3 text-xs font-medium text-[#E5C78E] whitespace-nowrap shrink-0"
        >
          <Upload size={13} />
          Impor Audio
        </button>
      </header>

      {/* Main Content Area */}
      <main
        className={`flex-1 lg:pl-[244px] w-full ${
          currentTrack ? 'pb-36 lg:pb-28' : 'pb-24 lg:pb-12'
        }`}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 py-6 lg:py-9">
          {/* Offline notice */}
          {!isOnline && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-[#1A160E] border border-[#D4AF6A]/30 px-4 py-3 text-xs text-[#E5C78E]">
              <WifiOff size={15} className="shrink-0" />
              <span>Sedang offline — musik lokal tetap bisa diputar penuh.</span>
            </div>
          )}

          {/* TAB 1: BERANDA */}
          {activeTab === 'home' && (
            <div className="space-y-9">
              {/* Hero Spotlight */}
              <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0B0B0D]">
                <div className="relative aspect-[16/10] sm:aspect-[21/9] lg:aspect-[24/9] w-full">
                  <ArtworkImage
                    src={HERO_BANNER_URL}
                    alt="Ruang dengar musik gelap minimalis"
                    className="h-full w-full"
                    iconSize={48}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/55 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#050505]/85 via-[#050505]/30 to-transparent" />

                  <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 lg:p-10 max-w-2xl">
                    <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#F4F3EF] leading-[1.12]">
                      Dengarkan musik tanpa gangguan
                    </h1>
                    <p className="mt-2.5 text-xs sm:text-sm text-[#B8B6AF] leading-relaxed max-w-lg">
                      Satukan siaran YouTube dan koleksi audio lokal offline dalam satu pemutar hitam elegan siap dipasang di Android.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (tracks.length > 0) playTrack(tracks[0], tracks);
                        }}
                        className="flex h-11 items-center gap-2 rounded-xl bg-[#D4AF6A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C78E] transition-colors whitespace-nowrap"
                      >
                        <Play size={16} className="fill-current" />
                        Putar Sekarang
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-11 items-center gap-2 rounded-xl border border-white/[0.16] bg-black/40 backdrop-blur-md px-4 text-sm font-medium text-[#F4F3EF] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                      >
                        <Upload size={15} />
                        Tambah Musik Lokal
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Featured Playlists */}
              <section>
                <div className="flex items-end justify-between mb-4">
                  <h2 className="text-xl font-semibold text-[#F4F3EF]">Playlist Pilihan</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryFilter('playlists');
                      setSelectedPlaylistId(null);
                      setActiveTab('library');
                    }}
                    className="text-xs font-medium text-[#9A9891] hover:text-[#E5C78E] transition-colors whitespace-nowrap"
                  >
                    Lihat semua
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {playlists.slice(0, 4).map((pl) => {
                    const plTracks = pl.trackIds
                      .map((id) => tracks.find((t) => t.id === id))
                      .filter((t): t is Track => Boolean(t));
                    const cover = pl.coverUrl || plTracks[0]?.artworkUrl;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          if (plTracks.length > 0) playTrack(plTracks[0], plTracks);
                          else {
                            setSelectedPlaylistId(pl.id);
                            setActiveTab('library');
                          }
                        }}
                        className="group text-left rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3 hover:bg-[#131316] transition-colors"
                      >
                        <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/[0.05]">
                          <ArtworkImage
                            src={cover}
                            alt={pl.name}
                            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                            iconSize={28}
                          />
                        </div>
                        <div className="mt-3 truncate text-sm font-medium text-[#F4F3EF]">
                          {pl.name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#9A9891] font-mono tabular-nums">
                          {plTracks.length} trek
                        </div>
                      </button>
                    );
                  })}

                  {/* Quick jump to YouTube Search */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('search')}
                    className="flex flex-col justify-between text-left rounded-2xl bg-[#0D0D0F] border border-dashed border-white/[0.12] p-4 hover:border-[#D4AF6A]/50 transition-colors min-h-[180px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D4AF6A]/12 text-[#E5C78E]">
                      <Search size={20} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#F4F3EF]">Cari di YouTube</div>
                      <div className="mt-1 text-xs text-[#9A9891]">
                        Temukan lagu atau tempel tautan YouTube
                      </div>
                    </div>
                  </button>

                  {/* Quick jump to APK guide */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="flex flex-col justify-between text-left rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-4 hover:bg-[#131316] transition-colors min-h-[180px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] text-[#D4D2CC]">
                      <Smartphone size={20} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#F4F3EF]">Android APK &amp; EQ</div>
                      <div className="mt-1 text-xs text-[#9A9891]">
                        Equalizer 5-band dan panduan build Capacitor
                      </div>
                    </div>
                  </button>
                </div>
              </section>

              {/* Unified Track Feed */}
              <section>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-xl font-semibold text-[#F4F3EF]">Daftar Putar Anda</h2>
                    <span className="text-xs font-mono tabular-nums text-[#6E6C66]">
                      {homeTracks.length} trek
                    </span>
                  </div>

                  {/* Interactive source filter */}
                  <div className="inline-flex items-center gap-1 self-start rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-1 overflow-x-auto no-scrollbar max-w-full">
                    {([
                      ['all', 'Semua'],
                      ['offline', 'Offline'],
                      ['open', 'Terbuka'],
                      ['youtube', 'YouTube'],
                      ['local', 'Lokal'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setHomeFilter(key)}
                        className={`h-8 rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          homeFilter === key
                            ? 'bg-white/[0.1] text-[#E5C78E]'
                            : 'text-[#9A9891] hover:text-[#F4F3EF]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {homeTracks.length === 0 ? (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] px-6 py-12 text-center">
                    <p className="text-sm text-[#9A9891]">
                      Belum ada musik{' '}
                      {homeFilter === 'local'
                        ? 'lokal'
                        : homeFilter === 'offline'
                          ? 'tersimpan offline'
                          : homeFilter === 'open'
                            ? 'katalog terbuka'
                            : 'YouTube'}{' '}
                      di koleksi.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (homeFilter === 'local') {
                          fileInputRef.current?.click();
                        } else {
                          setSearchMode(homeFilter === 'youtube' ? 'youtube' : 'open');
                          setActiveTab('search');
                        }
                      }}
                      className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#D4AF6A] px-4 text-xs font-semibold text-[#09090B] hover:bg-[#E5C78E]"
                    >
                      {homeFilter === 'local'
                        ? 'Impor File Audio'
                        : homeFilter === 'youtube'
                          ? 'Cari Lagu YouTube'
                          : 'Cari Musik Terbuka (Offline)'}
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.04]">
                    {homeTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isDownloadingOffline={downloadingIds.has(track.id)}
                        onPlay={(t) => playTrack(t, homeTracks)}
                        onToggleFavorite={handleToggleFavorite}
                        onSaveOffline={handleSaveTrackOffline}
                        onRemoveOffline={handleRemoveOfflineCache}
                        onAddToPlaylist={(t) => {
                          setPlaylistModalTrack(t);
                          setPlaylistModalOpen(true);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: CARI (KATALOG TERBUKA OFFLINE & YOUTUBE) */}
          {activeTab === 'search' && (
            <div className="space-y-7">
              <div className="flex flex-col gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF]">
                    {searchMode === 'open' ? 'Cari Musik Terbuka (Offline)' : 'Cari & Tambah YouTube'}
                  </h1>
                  <p className="mt-1.5 text-sm text-[#9A9891]">
                    {searchMode === 'open'
                      ? 'Temukan lagu dari katalog terbuka (Audius) yang mengizinkan unduhan, lalu simpan ke perangkat untuk diputar offline.'
                      : 'Cari lagu langsung dari YouTube (hanya online) atau tempel tautan video.'}
                  </p>
                </div>

                {/* Source mode switcher */}
                <div className="inline-flex items-center gap-1 self-start rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchMode('open');
                      setSearchError(null);
                    }}
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                      searchMode === 'open'
                        ? 'bg-[#D4AF6A] text-[#09090B]'
                        : 'text-[#9A9891] hover:text-[#F4F3EF]'
                    }`}
                  >
                    <Download size={14} />
                    Katalog Terbuka (Offline)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchMode('youtube');
                      setSearchError(null);
                    }}
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                      searchMode === 'youtube'
                        ? 'bg-[#D4AF6A] text-[#09090B]'
                        : 'text-[#9A9891] hover:text-[#F4F3EF]'
                    }`}
                  >
                    <Globe size={14} />
                    YouTube (Online)
                  </button>
                </div>
              </div>

              {/* Search form */}
              <form
                onSubmit={searchMode === 'open' ? handleSearchOpenAudio : handleSearchYouTube}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <div className="relative flex-1">
                  <Search
                    size={17}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E6C66]"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      searchMode === 'open'
                        ? 'Cari judul atau genre (contoh: piano, lofi, jazz)...'
                        : 'Ketik judul lagu, artis, atau album...'
                    }
                    className="h-12 w-full rounded-xl bg-[#0D0D0F] border border-white/[0.1] pl-10 pr-10 text-sm text-[#F4F3EF] placeholder:text-[#6E6C66] focus:border-[#D4AF6A] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setOpenResults([]);
                        setYtResults([]);
                        setSearchError(null);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-[#6E6C66] hover:text-[#F4F3EF]"
                      aria-label="Hapus pencarian"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={searchMode === 'open' ? isSearchingOpen : isSearchingYt}
                  className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF6A] px-6 text-sm font-semibold text-[#09090B] hover:bg-[#E5C78E] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {(searchMode === 'open' ? isSearchingOpen : isSearchingYt) && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  {searchMode === 'open' ? 'Cari Katalog' : 'Cari YouTube'}
                </button>
              </form>

              {/* Direct URL import */}
              {searchMode === 'open' ? (
                <form
                  onSubmit={handleImportDirectAudioUrl}
                  className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4 sm:p-5"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#D4D2CC] mb-2.5">
                    <Link2 size={14} className="text-[#E5C78E]" />
                    <span>Tempel Tautan Audio Langsung (Server Pribadi / Creative Commons)</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="url"
                      value={directUrlInput}
                      onChange={(e) => setDirectUrlInput(e.target.value)}
                      placeholder="https://contoh-domain.com/musik/lagu.mp3"
                      className="h-11 flex-1 rounded-xl bg-[#050505] border border-white/[0.1] px-3.5 text-sm text-[#F4F3EF] placeholder:text-[#6E6C66] focus:border-[#D4AF6A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isImportingDirect || !directUrlInput.trim()}
                      className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D4AF6A]/45 px-5 text-xs font-semibold text-[#E5C78E] hover:bg-[#D4AF6A]/10 disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      {isImportingDirect ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Download size={14} />
                      )}
                      Simpan Offline
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-[#6E6C66]">
                    Mendukung MP3, M4A, WAV, OGG, FLAC, atau AAC publik (maks. 30 MB per lagu).
                  </p>
                </form>
              ) : (
                <form
                  onSubmit={handleImportYouTubeUrl}
                  className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4 sm:p-5"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#D4D2CC] mb-2.5">
                    <Link2 size={14} className="text-[#E5C78E]" />
                    <span>Tempel Tautan atau ID Video YouTube</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={ytUrlInput}
                      onChange={(e) => setYtUrlInput(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                      className="h-11 flex-1 rounded-xl bg-[#050505] border border-white/[0.1] px-3.5 text-sm text-[#F4F3EF] placeholder:text-[#6E6C66] focus:border-[#D4AF6A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isImportingYt || !ytUrlInput.trim()}
                      className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D4AF6A]/45 px-5 text-xs font-semibold text-[#E5C78E] hover:bg-[#D4AF6A]/10 disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      {isImportingYt && <Loader2 size={14} className="animate-spin" />}
                      Tambahkan &amp; Putar
                    </button>
                  </div>
                </form>
              )}

              {/* Search error */}
              {searchError && (
                <div className="rounded-xl bg-[#1A1212] border border-red-500/25 px-4 py-3 text-xs text-red-300">
                  {searchError}
                </div>
              )}

              {/* Matching library tracks */}
              {localMatchingSearch.length > 0 && (
                <section>
                  <h2 className="text-base font-semibold text-[#F4F3EF] mb-2">
                    Cocok di Koleksi Anda ({localMatchingSearch.length})
                  </h2>
                  <div className="divide-y divide-white/[0.04]">
                    {localMatchingSearch.map((track) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isDownloadingOffline={downloadingIds.has(track.id)}
                        onPlay={(t) => playTrack(t, localMatchingSearch)}
                        onToggleFavorite={handleToggleFavorite}
                        onSaveOffline={handleSaveTrackOffline}
                        onRemoveOffline={handleRemoveOfflineCache}
                        onAddToPlaylist={(t) => {
                          setPlaylistModalTrack(t);
                          setPlaylistModalOpen(true);
                        }}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Open Audio search results */}
              {searchMode === 'open' && openResults.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-base font-semibold text-[#F4F3EF]">
                      Hasil Katalog Terbuka ({openResults.length})
                    </h2>
                    <span className="text-xs text-[#9A9891]">Siap disimpan offline</span>
                  </div>
                  <div className="divide-y divide-white/[0.05]">
                    {openResults.map((item) => {
                      const trackId = `open-aud-${item.id}`;
                      const savedTrack = tracks.find((t) => t.id === trackId);
                      const isCached = Boolean(savedTrack?.offlineCached);
                      const isDownloading = downloadingIds.has(trackId);
                      const isActive = currentTrack?.id === trackId;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenAudioSearchItem(item, 'play')}
                            className="flex flex-1 min-w-0 items-center gap-3.5 text-left"
                          >
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/[0.06]">
                              <ArtworkImage
                                src={item.artworkUrl}
                                alt={item.title}
                                className="h-full w-full"
                                iconSize={18}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`line-clamp-1 text-sm font-medium ${
                                  isActive ? 'text-[#E5C78E]' : 'text-[#F4F3EF]'
                                }`}
                              >
                                {item.title}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#9A9891] truncate">
                                <span className="truncate">{item.artist}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {item.durationText}
                                </span>
                                {isCached && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#E5C78E] shrink-0">Offline</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            disabled={isDownloading}
                            onClick={() => handleOpenAudioSearchItem(item, 'offline')}
                            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                              isCached
                                ? 'bg-[#D4AF6A]/15 text-[#E5C78E]'
                                : 'bg-white/[0.06] text-[#F4F3EF] hover:bg-[#D4AF6A] hover:text-[#09090B]'
                            }`}
                            aria-label={`Simpan offline ${item.title}`}
                          >
                            {isDownloading ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : isCached ? (
                              <CheckCircle2 size={14} />
                            ) : (
                              <Download size={14} />
                            )}
                            <span className="hidden sm:inline">
                              {isDownloading ? 'Menyimpan...' : isCached ? 'Tersimpan' : 'Simpan Offline'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenAudioSearchItem(item, 'save')}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#9A9891] hover:text-[#E5C78E] hover:bg-white/[0.06]"
                            aria-label={`Tambahkan ${item.title} ke koleksi`}
                          >
                            <Plus size={17} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* YouTube search results */}
              {searchMode === 'youtube' && ytResults.length > 0 && (
                <section>
                  <h2 className="text-base font-semibold text-[#F4F3EF] mb-3">
                    Hasil Pencarian YouTube
                  </h2>
                  <div className="divide-y divide-white/[0.05]">
                    {ytResults.map((item) => {
                      const isActive = currentTrack?.youtubeId === item.videoId;
                      return (
                        <div
                          key={item.videoId}
                          className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => handlePlayYtSearchItem(item, false)}
                            className="flex flex-1 min-w-0 items-center gap-3.5 text-left"
                          >
                            <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-white/[0.06]">
                              <ArtworkImage
                                src={item.thumbnailUrl}
                                alt={item.title}
                                className="h-full w-full"
                                iconSize={18}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`line-clamp-1 text-sm font-medium ${
                                  isActive ? 'text-[#E5C78E]' : 'text-[#F4F3EF]'
                                }`}
                              >
                                {item.title}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#9A9891] truncate">
                                <span className="truncate">{item.artist}</span>
                                {item.durationText && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums shrink-0">
                                      {item.durationText}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePlayYtSearchItem(item, true)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#9A9891] hover:text-[#E5C78E] hover:bg-white/[0.06]"
                            aria-label={`Simpan ${item.title}`}
                          >
                            <Plus size={18} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Quick genre suggestions when idle */}
              {((searchMode === 'open' && openResults.length === 0 && !isSearchingOpen) ||
                (searchMode === 'youtube' && ytResults.length === 0 && !isSearchingYt)) &&
                !searchError && (
                  <section>
                    <h2 className="text-sm font-medium text-[#9A9891] mb-3">
                      {searchMode === 'open'
                        ? 'Coba Cari Musik Bebas Unduh'
                        : 'Coba Pencarian Cepat'}
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {(searchMode === 'open'
                        ? [
                            'piano instrumental',
                            'lofi chill',
                            'acoustic guitar',
                            'ambient rain',
                            'jazz lounge',
                          ]
                        : [
                            'Akustik Indonesia santai',
                            'Lofi chill beats malam',
                            'Piano klasik Chopin',
                            'Jazz instrumental coffee shop',
                            'Gitar fingerstyle tenang',
                          ]
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setSearchQuery(preset);
                            if (searchMode === 'open') {
                              handleSearchOpenAudio(undefined, preset);
                            } else {
                              handleSearchYouTube(undefined, preset);
                            }
                          }}
                          className="h-10 rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-4 text-xs font-medium text-[#D4D2CC] hover:border-[#D4AF6A]/45 hover:text-[#E5C78E] transition-colors whitespace-nowrap"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
            </div>
          )}

          {/* TAB 3: KOLEKSI */}
          {activeTab === 'library' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF]">
                    {selectedPlaylist ? selectedPlaylist.name : 'Koleksi Musik'}
                  </h1>
                  <p className="mt-1 text-xs text-[#9A9891] font-mono tabular-nums">
                    {offlineReadyCount} siap offline ({localCount} lokal) · {openCount} terbuka · {ytCount} YouTube · {favCount} favorit · Penyimpanan {formatBytes(storageBytes)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedPlaylist && (
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(null)}
                      className="h-10 rounded-xl border border-white/[0.12] px-3.5 text-xs font-medium text-[#D4D2CC] hover:bg-white/[0.05] whitespace-nowrap"
                    >
                      Semua Koleksi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isImportingLocal}
                    className="flex h-10 items-center gap-2 rounded-xl bg-[#D4AF6A] px-4 text-xs font-semibold text-[#09090B] hover:bg-[#E5C78E] transition-colors whitespace-nowrap"
                  >
                    <Upload size={14} />
                    Impor Lokal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaylistModalTrack(null);
                      setPlaylistModalOpen(true);
                    }}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 text-xs font-medium text-[#F4F3EF] hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                  >
                    <Plus size={15} />
                    Playlist
                  </button>
                </div>
              </div>

              {/* Filter tabs */}
              {!selectedPlaylist && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {([
                    ['all', 'Semua Trek'],
                    ['offline', 'Tersimpan Offline'],
                    ['open', 'Katalog Terbuka'],
                    ['local', 'Musik Lokal'],
                    ['youtube', 'YouTube'],
                    ['favorites', 'Favorit'],
                    ['playlists', 'Playlist'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLibraryFilter(key)}
                      className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        libraryFilter === key
                          ? 'bg-[#D4AF6A] text-[#09090B]'
                          : 'bg-[#0D0D0F] text-[#9A9891] hover:text-[#F4F3EF] border border-white/[0.06]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {/* Playlists grid */}
              {libraryFilter === 'playlists' && !selectedPlaylist ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {playlists.map((pl) => {
                    const count = pl.trackIds.filter((id) => tracks.some((t) => t.id === id)).length;
                    return (
                      <div
                        key={pl.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPlaylistId(pl.id)}
                          className="flex flex-1 min-w-0 items-center gap-3.5 text-left"
                        >
                          <ArtworkImage
                            src={pl.coverUrl}
                            alt={pl.name}
                            className="h-14 w-14 rounded-xl shrink-0"
                            iconSize={20}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#F4F3EF]">
                              {pl.name}
                            </div>
                            <div className="mt-0.5 text-xs font-mono tabular-nums text-[#9A9891]">
                              {count} trek
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePlaylist(pl.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-[#6E6C66] hover:text-red-400 hover:bg-white/[0.05]"
                          aria-label={`Hapus playlist ${pl.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : libraryTracks.length === 0 ? (
                <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/[0.12] px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-[#D4AF6A]">
                    {libraryFilter === 'favorites' ? <Heart size={22} /> : <ListMusic size={22} />}
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-[#F4F3EF]">
                    {libraryFilter === 'local'
                      ? 'Belum ada musik lokal tersimpan'
                      : libraryFilter === 'offline'
                        ? 'Belum ada lagu tersimpan offline'
                        : libraryFilter === 'open'
                          ? 'Belum ada lagu katalog terbuka'
                          : libraryFilter === 'favorites'
                            ? 'Belum ada lagu favorit'
                            : 'Daftar ini masih kosong'}
                  </h2>
                  <p className="mt-1.5 text-xs text-[#9A9891] max-w-sm mx-auto leading-relaxed">
                    {libraryFilter === 'local'
                      ? 'Impor file MP3, FLAC, WAV, atau M4A dari perangkat Anda. Semua lagu disimpan offline di memori browser/aplikasi.'
                      : libraryFilter === 'offline' || libraryFilter === 'open'
                        ? 'Buka tab Cari → Katalog Terbuka untuk menemukan lagu bebas unduh, lalu tekan Simpan Offline agar bisa diputar tanpa internet.'
                        : 'Tambahkan lagu dari tab Cari atau tekan tombol hati pada lagu yang Anda sukai.'}
                  </p>
                  {libraryFilter === 'local' ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#D4AF6A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C78E]"
                    >
                      <FolderPlus size={16} />
                      Pilih File Audio
                    </button>
                  ) : (libraryFilter === 'offline' || libraryFilter === 'open') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode('open');
                        setActiveTab('search');
                      }}
                      className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#D4AF6A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C78E]"
                    >
                      <Download size={16} />
                      Cari Musik Offline
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {libraryTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isActive={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isDownloadingOffline={downloadingIds.has(track.id)}
                      onPlay={(t) => playTrack(t, libraryTracks)}
                      onToggleFavorite={handleToggleFavorite}
                      onSaveOffline={handleSaveTrackOffline}
                      onRemoveOffline={handleRemoveOfflineCache}
                      onAddToPlaylist={(t) => {
                        setPlaylistModalTrack(t);
                        setPlaylistModalOpen(true);
                      }}
                      onRemove={
                        selectedPlaylist
                          ? (id) => handleToggleTrackInPlaylist(selectedPlaylist.id, id)
                          : handleRemoveTrack
                      }
                      removeLabel={selectedPlaylist ? 'Keluarkan dari playlist' : 'Hapus dari koleksi'}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PENGATURAN, EQ & ANDROID APK */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF]">
                  Pengaturan, Audio &amp; APK
                </h1>
                <p className="mt-1.5 text-sm text-[#9A9891]">
                  Sesuaikan karakter suara, timer tidur, dan siapkan paket Android APK dengan Capacitor.
                </p>
              </div>

              <EqualizerPanel
                gains={eqState.gains}
                presetId={eqState.presetId}
                isLocalPlaying={isAudioElementTrack(currentTrack) && isPlaying}
                onChangeBand={(idx, val) => {
                  setEqState((prev) => {
                    const next = [...prev.gains] as [number, number, number, number, number];
                    next[idx] = val;
                    return { gains: next, presetId: 'custom' };
                  });
                }}
                onSelectPreset={(presetId, gains) => setEqState({ gains, presetId })}
                onReset={() => setEqState({ gains: [0, 0, 0, 0, 0], presetId: 'flat' })}
              />

              {/* Sleep timer */}
              <section className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#E5C78E]">
                      <Moon size={18} />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#F4F3EF]">Timer Tidur</h2>
                      <p className="mt-0.5 text-xs text-[#9A9891]">
                        {sleepRemainingSec !== null
                          ? `Pemutaran otomatis berhenti dalam ${formatTime(sleepRemainingSec)}.`
                          : 'Hentikan pemutaran musik secara otomatis setelah durasi tertentu.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {SLEEP_OPTIONS.map((mins) => {
                    const active = mins === 0 ? sleepEndAt === null : false;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          if (mins === 0) {
                            setSleepEndAt(null);
                            showToast('Timer tidur dimatikan.');
                          } else {
                            setSleepEndAt(Date.now() + mins * 60_000);
                            showToast(`Timer tidur disetel ${mins} menit.`);
                          }
                        }}
                        className={`min-h-[40px] rounded-xl px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white/[0.12] text-[#F4F3EF]'
                            : 'bg-white/[0.05] text-[#D4D2CC] hover:bg-[#D4AF6A] hover:text-[#09090B]'
                        }`}
                      >
                        {mins === 0 ? 'Nonaktif' : `${mins} menit`}
                      </button>
                    );
                  })}
                </div>
              </section>

              <ApkGuidePanel />
            </div>
          )}
        </div>
      </main>

      {/* Bottom Dock: MiniPlayer + Mobile Bottom Nav */}
      <div className="fixed bottom-0 left-0 right-0 lg:left-[244px] z-40">
        {currentTrack && (
          <MiniPlayer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            onExpand={() => setNowPlayingOpen(true)}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onVolumeChange={setVolume}
          />
        )}

        {/* Mobile Bottom Navigation Bar */}
        <nav
          className="lg:hidden grid grid-cols-4 items-center h-14 pb-safe bg-[#08080A]/95 backdrop-blur-xl border-t border-white/[0.08]"
          aria-label="Navigasi bawah"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'library') setSelectedPlaylistId(null);
                }}
                className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors ${
                  active ? 'text-[#E5C78E]' : 'text-[#84827C]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Full-screen Now Playing sheet */}
      <NowPlayingSheet
        isOpen={nowPlayingOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        playbackRate={playbackRate}
        shuffle={shuffle}
        repeatMode={repeatMode}
        queue={queueTracks}
        sleepRemainingSec={sleepRemainingSec}
        videoMode={videoMode}
        analyser={analyserNode}
        isDownloadingOffline={Boolean(currentTrack && downloadingIds.has(currentTrack.id))}
        onClose={() => setNowPlayingOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={setVolume}
        onCycleSpeed={handleCycleSpeed}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={handleCycleRepeat}
        onToggleFavorite={handleToggleFavorite}
        onSaveOffline={handleSaveTrackOffline}
        onRemoveOffline={handleRemoveOfflineCache}
        onAddToPlaylist={(t) => {
          setPlaylistModalTrack(t);
          setPlaylistModalOpen(true);
        }}
        onToggleVideoMode={setVideoMode}
        onSelectQueueTrack={(t) => playTrack(t)}
        onOpenSleepSettings={() => {
          setNowPlayingOpen(false);
          setActiveTab('settings');
        }}
        onVideoSlotRectChange={setVideoSlotRect}
      />

      {/* Playlist Modal */}
      <PlaylistModal
        isOpen={playlistModalOpen}
        track={playlistModalTrack}
        playlists={playlists}
        onClose={() => setPlaylistModalOpen(false)}
        onCreatePlaylist={handleCreatePlaylist}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
      />

      {/* Non-intrusive Toast */}
      {toast && (
        <div
          className="fixed bottom-24 lg:bottom-24 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] rounded-xl bg-[#1A1916] border border-[#D4AF6A]/35 px-4 py-2.5 text-xs font-medium text-[#F4F3EF] shadow-xl text-center"
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
