import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { Playlist, Track } from '../types/music';

interface PlaylistModalProps {
  isOpen: boolean;
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onCreatePlaylist: (name: string, initialTrackId?: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isOpen,
  track,
  playlists,
  onClose,
  onCreatePlaylist,
  onToggleTrackInPlaylist,
}) => {
  const [newName, setNewName] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) return;
    onCreatePlaylist(cleaned, track?.id);
    setNewName('');
    if (!track) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Kelola playlist"
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111113] border border-white/[0.08] p-5 sm:p-6 pb-safe animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#F4F3EF]">
              {track ? 'Simpan ke Playlist' : 'Playlist Baru'}
            </h2>
            {track && (
              <p className="mt-0.5 truncate text-xs text-[#9A9891]">{track.title}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#9A9891] hover:bg-white/[0.06] hover:text-[#F4F3EF]"
            aria-label="Tutup dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama playlist baru..."
            maxLength={60}
            className="flex-1 min-w-0 h-11 rounded-xl bg-[#050505] border border-white/[0.1] px-3.5 text-sm text-[#F4F3EF] placeholder:text-[#6E6C66] focus:border-[#D4AF6A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#D4AF6A] px-4 text-xs font-semibold text-[#09090B] hover:bg-[#E5C78E] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Plus size={15} />
            Buat
          </button>
        </form>

        {track && (
          <div className="mt-4 max-h-60 overflow-y-auto space-y-1 border-t border-white/[0.07] pt-3">
            {playlists.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#6E6C66]">
                Belum ada playlist. Buat yang pertama di atas.
              </p>
            ) : (
              playlists.map((pl) => {
                const included = pl.trackIds.includes(track.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onToggleTrackInPlaylist(pl.id, track.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 min-h-[48px] text-left hover:bg-white/[0.05] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#F4F3EF]">{pl.name}</div>
                      <div className="text-xs font-mono tabular-nums text-[#6E6C66]">
                        {pl.trackIds.length} trek
                      </div>
                    </div>
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        included
                          ? 'border-[#D4AF6A] bg-[#D4AF6A] text-[#09090B]'
                          : 'border-white/[0.2] text-transparent'
                      }`}
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
