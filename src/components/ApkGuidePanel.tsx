import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, Share2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const CAPACITOR_CONFIG_JSON = `{
  "appId": "com.sona.musicplayer",
  "appName": "Sona",
  "webDir": "dist",
  "backgroundColor": "#050505",
  "server": {
    "androidScheme": "https"
  },
  "android": {
    "backgroundColor": "#050505",
    "allowMixedContent": false
  },
  "plugins": {
    "SplashScreen": {
      "launchShowDuration": 1200,
      "backgroundColor": "#050505",
      "showSpinner": false
    },
    "StatusBar": {
      "style": "DARK",
      "backgroundColor": "#050505"
    }
  }
}`;

const BUILD_COMMANDS = `npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android`;

export const ApkGuidePanel: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const handleCopyCommands = async () => {
    try {
      await navigator.clipboard.writeText(BUILD_COMMANDS);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Fallback ignored cleanly
    }
  };

  const handleDownloadConfig = () => {
    const blob = new Blob([CAPACITOR_CONFIG_JSON], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'capacitor.config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Direct PWA install card */}
      <section className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4AF6A]/12 text-[#E5C78E]">
              <Smartphone size={20} strokeWidth={1.7} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#F4F3EF]">Pasang di Ponsel</h2>
              <p className="mt-1 text-xs text-[#9A9891] leading-relaxed max-w-lg">
                {isInstalled
                  ? 'Sona sudah berjalan sebagai aplikasi mandiri di perangkat Anda.'
                  : 'Pasang langsung sebagai aplikasi web mandiri (offline-ready) di Android atau desktop tanpa menunggu build APK.'}
              </p>
            </div>
          </div>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF6A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C78E] transition-colors whitespace-nowrap"
            >
              <Download size={16} />
              Pasang Aplikasi
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide((v) => !v)}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.12] px-4 text-sm font-medium text-[#F4F3EF] hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              <Share2 size={16} />
              Panduan iOS
            </button>
          )}
        </div>

        {showIOSGuide && (
          <div className="mt-4 rounded-xl bg-white/[0.04] p-4 text-xs text-[#D4D2CC] leading-relaxed">
            1. Tekan tombol <strong className="text-[#F4F3EF]">Bagikan</strong> di bilah Safari.
            <br />
            2. Pilih <strong className="text-[#F4F3EF]">Tambahkan ke Layar Utama</strong>.
          </div>
        )}
      </section>

      {/* Android APK Capacitor Architecture */}
      <section className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#F4F3EF]">Rancangan Build Android APK</h2>
            <p className="mt-1 text-xs text-[#9A9891] leading-relaxed max-w-2xl">
              File <span className="font-mono text-[#D4D2CC]">capacitor.config.json</span> dan ikon Android
              sudah disiapkan di root proyek. Gunakan Capacitor di komputer lokal dengan Android Studio
              untuk mengemas aplikasi ini menjadi file APK bertanda tangan.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadConfig}
            className="flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D4AF6A]/40 px-4 text-xs font-medium text-[#E5C78E] hover:bg-[#D4AF6A]/10 transition-colors whitespace-nowrap"
          >
            <Download size={15} />
            Unduh Konfigurasi
          </button>
        </div>

        {/* Architecture layers */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-white/[0.07] pt-5">
          <div>
            <div className="text-xs font-mono text-[#E5C78E]">01</div>
            <h3 className="mt-1 text-sm font-semibold text-[#F4F3EF]">Antarmuka &amp; PWA</h3>
            <p className="mt-1 text-xs text-[#9A9891] leading-relaxed">
              React + Tailwind dark OLED, kontrol sentuh minimal 44px, dan Media Session API untuk tombol kunci layar Android.
            </p>
          </div>
          <div>
            <div className="text-xs font-mono text-[#E5C78E]">02</div>
            <h3 className="mt-1 text-sm font-semibold text-[#F4F3EF]">Mesin Audio Ganda</h3>
            <p className="mt-1 text-xs text-[#9A9891] leading-relaxed">
              Lagu lokal tersimpan permanen di IndexedDB dengan Web Audio EQ 5-band. Sumber YouTube diputar lewat IFrame Player resmi.
            </p>
          </div>
          <div>
            <div className="text-xs font-mono text-[#E5C78E]">03</div>
            <h3 className="mt-1 text-sm font-semibold text-[#F4F3EF]">Izin Android Manifest</h3>
            <p className="mt-1 text-xs text-[#9A9891] leading-relaxed">
              Tambahkan <span className="font-mono text-[#D4D2CC]">INTERNET</span>,{' '}
              <span className="font-mono text-[#D4D2CC]">READ_MEDIA_AUDIO</span>, dan{' '}
              <span className="font-mono text-[#D4D2CC]">FOREGROUND_SERVICE_MEDIA_PLAYBACK</span> pada{' '}
              <span className="font-mono text-[#D4D2CC]">AndroidManifest.xml</span>.
            </p>
          </div>
        </div>

        {/* Copyable terminal commands */}
        <div className="mt-6 rounded-xl bg-[#050505] border border-white/[0.07] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07]">
            <span className="text-xs font-medium text-[#9A9891]">Perintah Build (Capacitor Android)</span>
            <button
              type="button"
              onClick={handleCopyCommands}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#E5C78E] hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              {copiedCmd ? <Check size={13} /> : <Copy size={13} />}
              {copiedCmd ? 'Disalin' : 'Salin'}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono text-[#D4D2CC] overflow-x-auto leading-relaxed">
            {BUILD_COMMANDS}
          </pre>
        </div>

        <p className="mt-4 text-xs text-[#6E6C66] leading-relaxed">
          Catatan platform: Untuk pemutaran musik lokal di latar belakang (layar mati), aktifkan foreground media service pada proyek Android. Pemutaran video YouTube IFrame resmi mengikuti kebijakan layar aktif YouTube.
        </p>
      </section>
    </div>
  );
};
