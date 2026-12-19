import React from 'react';
import { Heart, Pause, Play, Plus, Trash2 } from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime } from '../lib/youtube';
import { ArtworkImage } from './ArtworkImage';

interface TrackRowProps {
  track: Track;
  index?: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: (track: Track) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist?: (track: Track) => void;
  onRemove?: (trackId: string) => void;
  removeLabel?: string;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isActive,
  isPlaying,
  onPlay,
  onToggleFavorite,
  onAddToPlaylist,
  onRemove,
  removeLabel = 'Hapus dari koleksi',
}) => {
  const sourceLabel = track.source === 'youtube' ? 'YouTube' : 'Lokal';
  const durationLabel = track.duration > 0 ? formatTime(track.duration) : track.source === 'youtube' ? 'Live / Stream' : '--:--';

  return (
    <div
      className={`group flex items-center gap-3 px-2 sm:px-3 min-h-[64px] rounded-xl transition-colors duration-150 ${
        isActive ? 'bg-[#151412]' : 'hover:bg-white/[0.04]'
      }`}
    >
      {/* Clickable primary play zone */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        className="flex flex-1 min-w-0 items-center gap-3.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] rounded-lg"
        aria-label={`Putar ${track.title} oleh ${track.artist}`}
      >
        {typeof index === 'number' && (
          <span className="hidden sm:flex w-6 justify-center text-xs font-mono tabular-nums text-[#6E6C66] shrink-0">
            {isActive && isPlaying ? (
              <span className="text-[#E5C78E] font-medium">›</span>
            ) : (
              String(index + 1).padStart(2, '0')
            )}
          </span>
        )}

        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/[0.06]">
          <ArtworkImage src={track.artworkUrl} alt={track.title} className="h-full w-full" iconSize={18} />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity duration-150 ${
              isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isActive && isPlaying ? (
              <Pause size={16} className="text-[#E5C78E] fill-[#E5C78E]" />
            ) : (
              <Play size={16} className="text-[#E5C78E] fill-[#E5C78E] ml-0.5" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={`truncate text-[14.5px] font-medium tracking-[0.005em] ${
              isActive ? 'text-[#E5C78E]' : 'text-[#F4F3EF]'
            }`}
          >
            {track.title}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#9A9891] truncate">
            <span className="truncate">{track.artist}</span>
            <span aria-hidden="true" className="text-[#56544F]">
              ·
            </span>
            <span className="shrink-0">{sourceLabel}</span>
            {track.album && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-[#56544F]">
                  ·
                </span>
                <span className="hidden sm:inline truncate">{track.album}</span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Duration & functional affordances */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <span className="hidden md:inline-block mr-2 text-xs font-mono tabular-nums text-[#6E6C66] whitespace-nowrap">
          {durationLabel}
        </span>

        <button
          type="button"
          onClick={() => onToggleFavorite(track.id)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[#9A9891] hover:text-[#E5C78E] hover:bg-white/[0.05] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A]"
          aria-label={track.isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
        >
          <Heart
            size={17}
            className={track.isFavorite ? 'text-[#D4AF6A] fill-[#D4AF6A]' : ''}
          />
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.05] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A]"
            aria-label={`Tambahkan ${track.title} ke playlist`}
          >
            <Plus size={17} />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(track.id)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#6E6C66] hover:text-red-400 hover:bg-white/[0.05] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A]"
            aria-label={removeLabel}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
};
