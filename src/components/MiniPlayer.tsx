import React from 'react';
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, Maximize2 } from 'lucide-react';
import type { Track } from '../types/music';
import { getTrackSourceLabel } from '../lib/openAudio';
import { formatTime } from '../lib/youtube';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerProps {
  track: Track;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  onExpand: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  onExpand,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
}) => {
  const effectiveDuration = duration > 0 ? duration : track.duration || 0;
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;

  return (
    <div className="relative bg-[#0D0D0F]/95 backdrop-blur-xl border-t border-white/[0.08]">
      {/* Subtle top progress indicator */}
      <div className="absolute left-0 right-0 top-0 h-[2px] bg-white/[0.06]">
        <div
          className="h-full bg-[#D4AF6A] transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-3 sm:px-5 h-[62px] lg:h-[78px]">
        {/* Track info trigger */}
        <button
          type="button"
          onClick={onExpand}
          className="flex min-w-0 flex-1 lg:flex-[0.35] items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] rounded-lg"
          aria-label="Buka layar sedang diputar"
        >
          <ArtworkImage
            src={track.artworkUrl}
            alt={track.title}
            className="h-10 w-10 lg:h-12 lg:w-12 rounded-lg shrink-0 border border-white/[0.06]"
            iconSize={18}
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-[#F4F3EF]">{track.title}</div>
            <div className="truncate text-xs text-[#9A9891]">
              {track.artist} · {getTrackSourceLabel(track)}
            </div>
          </div>
        </button>

        {/* Desktop center controls */}
        <div className="hidden lg:flex flex-[0.4] flex-col items-center justify-center gap-1.5 max-w-md">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onPrev}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#9A9891] hover:text-[#F4F3EF] transition-colors"
              aria-label="Sebelumnya"
            >
              <SkipBack size={18} className="fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D4AF6A] text-[#09090B] hover:bg-[#E5C78E] transition-colors"
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
            >
              {isPlaying ? <Pause size={18} className="fill-current" /> : <Play size={18} className="fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#9A9891] hover:text-[#F4F3EF] transition-colors"
              aria-label="Berikutnya"
            >
              <SkipForward size={18} className="fill-current" />
            </button>
          </div>

          <div className="flex w-full items-center gap-2.5 text-[10px] font-mono tabular-nums text-[#6E6C66]">
            <span className="w-8 text-right">{formatTime(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 100}
              step={1}
              disabled={effectiveDuration <= 0}
              value={effectiveDuration > 0 ? Math.min(currentTime, effectiveDuration) : 0}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Cari posisi lagu"
              className="sona-range flex-1 disabled:opacity-40"
            />
            <span className="w-8">{effectiveDuration > 0 ? formatTime(effectiveDuration) : 'Live'}</span>
          </div>
        </div>

        {/* Mobile compact controls */}
        <div className="flex lg:hidden items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D4AF6A] text-[#09090B]"
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
          >
            {isPlaying ? <Pause size={18} className="fill-current" /> : <Play size={18} className="fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onNext}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#D4D2CC]"
            aria-label="Berikutnya"
          >
            <SkipForward size={19} className="fill-current" />
          </button>
        </div>

        {/* Desktop right volume + expand */}
        <div className="hidden lg:flex flex-[0.25] items-center justify-end gap-3">
          <div className="flex items-center gap-2 w-28">
            <button
              type="button"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
              className="text-[#9A9891] hover:text-[#F4F3EF]"
              aria-label="Volume"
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
              aria-label="Pengatur volume"
              className="sona-range w-full"
            />
          </div>
          <button
            type="button"
            onClick={onExpand}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.06] transition-colors"
            aria-label="Layar penuh"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
