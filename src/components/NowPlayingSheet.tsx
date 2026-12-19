import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Heart,
  ListMusic,
  Loader2,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  Disc3,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { getTrackSourceLabel } from '../lib/openAudio';
import { formatTime } from '../lib/youtube';
import { ArtworkImage } from './ArtworkImage';

interface NowPlayingSheetProps {
  isOpen: boolean;
  track: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  queue: Track[];
  sleepRemainingSec: number | null;
  videoMode: boolean;
  analyser: AnalyserNode | null;
  isDownloadingOffline?: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onCycleSpeed: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onSaveOffline?: (track: Track) => void;
  onRemoveOffline?: (trackId: string) => void;
  onToggleVideoMode: (enabled: boolean) => void;
  onSelectQueueTrack: (track: Track) => void;
  onOpenSleepSettings: () => void;
  onVideoSlotRectChange: (rect: DOMRect | null) => void;
}

export const NowPlayingSheet: React.FC<NowPlayingSheetProps> = ({
  isOpen,
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  playbackRate,
  shuffle,
  repeatMode,
  queue,
  sleepRemainingSec,
  videoMode,
  analyser,
  isDownloadingOffline = false,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onCycleSpeed,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onAddToPlaylist,
  onSaveOffline,
  onRemoveOffline,
  onToggleVideoMode,
  onSelectQueueTrack,
  onOpenSleepSettings,
  onVideoSlotRectChange,
}) => {
  const [showQueue, setShowQueue] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [seekDraft, setSeekDraft] = useState(0);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isYouTube = track?.source === 'youtube';
  const effectiveDuration = duration > 0 ? duration : track?.duration || 0;
  const displayTime = isSeeking ? seekDraft : currentTime;

  // Report video slot geometry so persistent YouTube iframe overlays seamlessly without reloading
  useEffect(() => {
    if (!isOpen || !isYouTube || !videoMode || showQueue) {
      onVideoSlotRectChange(null);
      return;
    }

    const report = () => {
      if (videoSlotRef.current) {
        onVideoSlotRectChange(videoSlotRef.current.getBoundingClientRect());
      }
    };

    const rafId = requestAnimationFrame(report);
    const timer = window.setTimeout(report, 240);
    window.addEventListener('resize', report);
    window.addEventListener('scroll', report, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('resize', report);
      window.removeEventListener('scroll', report, true);
      onVideoSlotRectChange(null);
    };
  }, [isOpen, isYouTube, videoMode, showQueue, onVideoSlotRectChange]);

  // Subtle champagne-gold spectrum visualizer for local audio playback
  useEffect(() => {
    if (!isOpen || showQueue || (isYouTube && videoMode)) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const bars = 36;
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const draw = (time: number) => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const gap = width / bars;
      const barW = Math.max(2, gap * 0.42);

      for (let i = 0; i < bars; i++) {
        let ratio = 0.08;
        if (isPlaying && analyser && dataArray && !isYouTube) {
          analyser.getByteFrequencyData(dataArray);
          const idx = Math.floor((i / bars) * (dataArray.length * 0.65));
          ratio = Math.max(0.08, dataArray[idx] / 255);
        } else if (isPlaying) {
          const wave = Math.sin(time * 0.0045 + i * 0.48) * 0.5 + 0.5;
          const wave2 = Math.cos(time * 0.0028 - i * 0.25) * 0.5 + 0.5;
          ratio = 0.14 + wave * wave2 * 0.48;
        }
        const barH = Math.max(3, ratio * (height - 4));
        const x = i * gap + (gap - barW) / 2;
        const y = (height - barH) / 2;
        ctx.fillStyle = isPlaying ? `rgba(229, 199, 142, ${0.28 + ratio * 0.65})` : 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, isPlaying, analyser, isYouTube, videoMode, showQueue]);

  if (!isOpen || !track) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050505] animate-sheet-up"
      role="dialog"
      aria-modal="true"
      aria-label="Pemutar musik penuh"
    >
      {/* Ambient dark radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(212, 175, 106, 0.10), transparent 55%)',
        }}
      />

      {/* Top sheet bar */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-safe h-16 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[#D4D2CC] hover:bg-white/[0.06] transition-colors"
          aria-label="Tutup pemutar"
        >
          <ChevronDown size={24} />
        </button>

        <div className="text-center min-w-0 px-3">
          <div className="text-xs font-medium text-[#9A9891] truncate">
            {track.source === 'youtube' ? 'Sumber YouTube' : getTrackSourceLabel(track)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowQueue((q) => !q)}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
            showQueue ? 'bg-[#D4AF6A]/15 text-[#E5C78E]' : 'text-[#D4D2CC] hover:bg-white/[0.06]'
          }`}
          aria-label="Tampilkan antrean"
        >
          <ListMusic size={20} />
        </button>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-5 sm:px-8 pb-safe">
        <div className="mx-auto flex h-full w-full max-w-md flex-col justify-between py-2 pb-6">
          {showQueue ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#F4F3EF]">Antrean Putar</h2>
                <span className="text-xs font-mono tabular-nums text-[#9A9891]">
                  {queue.length} trek
                </span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                {queue.map((item, idx) => {
                  const active = item.id === track.id;
                  return (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        onSelectQueueTrack(item);
                        setShowQueue(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                        active ? 'bg-[#171613]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <ArtworkImage
                        src={item.artworkUrl}
                        alt={item.title}
                        className="h-11 w-11 rounded-lg shrink-0"
                        iconSize={16}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-sm font-medium ${
                            active ? 'text-[#E5C78E]' : 'text-[#F4F3EF]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="truncate text-xs text-[#9A9891]">
                          {item.artist} · {getTrackSourceLabel(item)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {/* Media mode switch for YouTube */}
              {isYouTube ? (
                <div className="flex justify-center mb-4">
                  <div className="inline-flex items-center gap-1 rounded-xl bg-white/[0.05] p-1">
                    <button
                      type="button"
                      onClick={() => onToggleVideoMode(false)}
                      className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                        !videoMode ? 'bg-[#1D1C18] text-[#E5C78E]' : 'text-[#9A9891] hover:text-[#F4F3EF]'
                      }`}
                    >
                      <Disc3 size={14} />
                      Sampul
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleVideoMode(true)}
                      className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                        videoMode ? 'bg-[#1D1C18] text-[#E5C78E]' : 'text-[#9A9891] hover:text-[#F4F3EF]'
                      }`}
                    >
                      <Video size={14} />
                      Video
                    </button>
                  </div>
                </div>
              ) : (
                <div className="h-3" />
              )}

              {/* Artwork or YouTube Video Slot */}
              <div className="my-auto flex flex-col items-center">
                {isYouTube && videoMode ? (
                  <div
                    ref={videoSlotRef}
                    className="aspect-video w-full rounded-2xl border border-white/[0.08] bg-[#0B0B0D] overflow-hidden"
                    aria-label="Area pemutar video YouTube"
                  />
                ) : (
                  <div className="relative aspect-square w-full max-w-[310px] overflow-hidden rounded-3xl border border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                    <ArtworkImage
                      src={track.artworkUrl}
                      alt={track.title}
                      className="h-full w-full"
                      iconSize={56}
                    />
                  </div>
                )}

                {/* Minimal visualizer */}
                {!(isYouTube && videoMode) && (
                  <canvas
                    ref={canvasRef}
                    width={320}
                    height={36}
                    className="mt-5 w-full max-w-[290px] h-9"
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Metadata + actions */}
              <div className="mt-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="truncate text-xl sm:text-2xl font-semibold tracking-tight text-[#F4F3EF]">
                      {track.title}
                    </h1>
                    <p className="mt-1 truncate text-sm text-[#9A9891]">
                      {track.artist}
                      {track.album ? ` · ${track.album}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center shrink-0">
                    {track.source === 'open' && track.allowOffline && (onSaveOffline || onRemoveOffline) && (
                      <button
                        type="button"
                        disabled={isDownloadingOffline}
                        onClick={() => {
                          if (track.offlineCached) onRemoveOffline?.(track.id);
                          else onSaveOffline?.(track);
                        }}
                        className={`flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/[0.05] disabled:opacity-60 ${
                          track.offlineCached ? 'text-[#E5C78E]' : 'text-[#9A9891] hover:text-[#E5C78E]'
                        }`}
                        aria-label={track.offlineCached ? 'Hapus simpanan offline' : 'Simpan offline'}
                        title={track.offlineCached ? 'Tersimpan offline' : 'Simpan offline'}
                      >
                        {isDownloadingOffline ? (
                          <Loader2 size={19} className="animate-spin text-[#E5C78E]" />
                        ) : track.offlineCached ? (
                          <CheckCircle2 size={20} />
                        ) : (
                          <Download size={20} />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[#9A9891] hover:text-[#E5C78E] hover:bg-white/[0.05]"
                      aria-label="Favoritkan trek"
                    >
                      <Heart
                        size={20}
                        className={track.isFavorite ? 'text-[#D4AF6A] fill-[#D4AF6A]' : ''}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(track)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.05]"
                      aria-label="Tambahkan ke playlist"
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </div>

                {/* Progress scrubber */}
                <div className="mt-5">
                  <input
                    type="range"
                    min={0}
                    max={effectiveDuration > 0 ? effectiveDuration : 100}
                    step={0.5}
                    disabled={effectiveDuration <= 0}
                    value={effectiveDuration > 0 ? Math.min(displayTime, effectiveDuration) : 0}
                    onMouseDown={() => {
                      setIsSeeking(true);
                      setSeekDraft(currentTime);
                    }}
                    onTouchStart={() => {
                      setIsSeeking(true);
                      setSeekDraft(currentTime);
                    }}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSeekDraft(val);
                      if (!isSeeking) onSeek(val);
                    }}
                    onMouseUp={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      setIsSeeking(false);
                      onSeek(val);
                    }}
                    onTouchEnd={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      setIsSeeking(false);
                      onSeek(val);
                    }}
                    aria-label="Posisi pemutaran"
                    className="sona-range w-full disabled:opacity-40"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9A9891]">
                    <span>{formatTime(displayTime)}</span>
                    <span>
                      {isBuffering
                        ? 'Memuat...'
                        : effectiveDuration > 0
                          ? formatTime(effectiveDuration)
                          : 'Siaran langsung'}
                    </span>
                  </div>
                </div>

                {/* Primary transport controls */}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                      shuffle ? 'text-[#E5C78E]' : 'text-[#9A9891] hover:text-[#F4F3EF]'
                    }`}
                    aria-label="Acak antrean"
                  >
                    <Shuffle size={19} />
                  </button>

                  <button
                    type="button"
                    onClick={onPrev}
                    className="flex h-12 w-12 items-center justify-center rounded-full text-[#F4F3EF] hover:bg-white/[0.06] transition-colors"
                    aria-label="Trek sebelumnya"
                  >
                    <SkipBack size={24} className="fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePlay}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-[#D4AF6A] text-[#09090B] shadow-[0_8px_28px_rgba(212,175,106,0.28)] hover:bg-[#E5C78E] active:scale-[0.97] transition-all"
                    aria-label={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? (
                      <Pause size={26} className="fill-current" />
                    ) : (
                      <Play size={26} className="fill-current ml-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNext}
                    className="flex h-12 w-12 items-center justify-center rounded-full text-[#F4F3EF] hover:bg-white/[0.06] transition-colors"
                    aria-label="Trek berikutnya"
                  >
                    <SkipForward size={24} className="fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onCycleRepeat}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                      repeatMode !== 'off' ? 'text-[#E5C78E]' : 'text-[#9A9891] hover:text-[#F4F3EF]'
                    }`}
                    aria-label="Mode ulangi"
                  >
                    {repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
                  </button>
                </div>

                {/* Secondary utilities: Volume, Speed, Sleep */}
                <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/[0.07] pt-4">
                  <div className="flex flex-1 items-center gap-2.5 max-w-[170px]">
                    <button
                      type="button"
                      onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
                      className="text-[#9A9891] hover:text-[#F4F3EF]"
                      aria-label={volume === 0 ? 'Bunyikan' : 'Bisukan'}
                    >
                      {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={volume}
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      aria-label="Volume"
                      className="sona-range w-full"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onCycleSpeed}
                      className="flex h-9 items-center rounded-lg bg-white/[0.05] px-2.5 text-xs font-mono tabular-nums text-[#D4D2CC] hover:bg-white/[0.1] whitespace-nowrap"
                      aria-label="Kecepatan putar"
                    >
                      {playbackRate}x
                    </button>

                    <button
                      type="button"
                      onClick={onOpenSleepSettings}
                      className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        sleepRemainingSec !== null
                          ? 'bg-[#D4AF6A]/15 text-[#E5C78E]'
                          : 'bg-white/[0.05] text-[#9A9891] hover:text-[#F4F3EF]'
                      }`}
                      aria-label="Atur timer tidur"
                    >
                      <Moon size={13} />
                      <span className="font-mono tabular-nums">
                        {sleepRemainingSec !== null ? formatTime(sleepRemainingSec) : 'Timer'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
