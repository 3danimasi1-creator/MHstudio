import React from 'react';
import { RotateCcw } from 'lucide-react';
import { EQ_LABELS, EQ_PRESETS } from '../types/music';

interface EqualizerPanelProps {
  gains: [number, number, number, number, number];
  presetId: string;
  isLocalPlaying: boolean;
  onChangeBand: (index: number, value: number) => void;
  onSelectPreset: (presetId: string, gains: [number, number, number, number, number]) => void;
  onReset: () => void;
}

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({
  gains,
  presetId,
  isLocalPlaying,
  onChangeBand,
  onSelectPreset,
  onReset,
}) => {
  return (
    <section className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F4F3EF]">Equalizer 5-Band</h2>
          <p className="mt-1 text-xs text-[#9A9891] leading-relaxed">
            {isLocalPlaying
              ? 'Aktif secara real-time untuk audio lokal yang sedang diputar.'
              : 'Berlaku penuh pada musik lokal (MP3, FLAC, WAV, M4A). YouTube diatur oleh pemain bawaan YouTube.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#9A9891] hover:text-[#F4F3EF] hover:bg-white/[0.05] transition-colors whitespace-nowrap"
        >
          <RotateCcw size={14} />
          Atur Ulang
        </button>
      </div>

      {/* Interactive preset selector */}
      <div className="mt-5 flex flex-wrap gap-2">
        {EQ_PRESETS.map((preset) => {
          const active = presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id, [...preset.gains] as [number, number, number, number, number])}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#D4AF6A] text-[#09090B]'
                  : 'bg-white/[0.05] text-[#D4D2CC] hover:bg-white/[0.09]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Vertical EQ sliders */}
      <div className="mt-7 grid grid-cols-5 gap-3 sm:gap-5">
        {gains.map((gain, idx) => {
          const formatted = `${gain > 0 ? '+' : ''}${gain}`;
          return (
            <div key={EQ_LABELS[idx]} className="flex flex-col items-center gap-3">
              <span className="text-[11px] font-mono tabular-nums text-[#E5C78E]">
                {formatted} dB
              </span>
              <div className="relative flex h-36 w-full items-center justify-center">
                <div className="h-full w-[2px] rounded-full bg-white/[0.08]" />
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={gain}
                  aria-label={`Equalizer ${EQ_LABELS[idx]}`}
                  onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                  className="sona-range absolute w-32 -rotate-90 origin-center"
                />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#9A9891] whitespace-nowrap">
                {EQ_LABELS[idx]}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
