# Sona — Pemutar Musik YouTube & Lokal

Aplikasi pemutar musik dark OLED dengan sumber musik lokal offline (IndexedDB + Equalizer 5-band) dan integrasi YouTube.

## 1. Build APK Android Otomatis via GitHub Actions

Repository ini sudah dilengkapi workflow `.github/workflows/build-android-apk.yml`.

1. Push proyek ini ke GitHub melalui panel **GitHub** di AI Studio.
2. Buka repositori di GitHub → tab **Actions**.
3. Workflow **Build Android APK** akan berjalan otomatis (atau klik **Run workflow** secara manual).
4. Setelah selesai (centang hijau), buka hasil run tersebut → bagian **Artifacts** → unduh **`sona-android-apk`**.
5. Ekstrak file zip lalu instal **`app-debug.apk`** di HP Android.

## 2. Mengaktifkan Pencarian YouTube di Dalam APK (Opsional)

File APK bersifat statis. Agar pencarian dan impor link YouTube berfungsi dari dalam APK:

1. Deploy server backend Node.js aplikasi ini ke hosting pilihan (misalnya Cloud Run, Railway, atau Render) dengan perintah build `npm run build` dan perintah start `NODE_ENV=production npx tsx server.ts`.
2. Di repositori GitHub, buka **Settings → Secrets and variables → Actions → Variables**.
3. Tambahkan variable baru bernama **`API_BASE_URL`** berisi URL server backend (contoh: `https://sona.domainkamu.com`).
4. Jalankan ulang workflow **Build Android APK** dari tab **Actions**.

## 3. Pengembangan Lokal

```bash
npm install
npm run dev
```

Build produksi web:

```bash
npm run build
NODE_ENV=production npx tsx server.ts
```

## Variabel Lingkungan (`.env`)

- `YOUTUBE_API_KEY` *(opsional)*: API key YouTube Data API v3. Jika kosong, server memakai pencarian publik YouTube.
- `VITE_API_BASE_URL` *(opsional)*: URL server backend untuk build Android APK. Kosongkan untuk pemakaian web biasa.
