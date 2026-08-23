# 🎬 Tubelive v4.1

**YouTube Live Stream Manager** — Windows desktop app to automate live streaming via FFmpeg + RTMP.

Built with **Electron** — by **PBMjayabaru**.

---

## ✨ Features (54 Fitur)

### Core (v3.0 — F1–F17)

| Feature | Description |
|---|---|
| 🚀 **Simulcast (F1)** | Stream ke banyak platform sekaligus (YouTube, Twitch, dll) |
| 📋 **Playlist (F2)** | Video queue yang dimainkan otomatis berurutan |
| 🎨 **Overlay (F3)** | Watermark PNG, running text, timestamp via FFmpeg |
| 💓 **Auto-Reconnect (F4)** | Watchdog + reconnect otomatis saat stream putus |
| 📊 **History (F5)** | Riwayat stream dengan SQLite |
| 📈 **Bitrate Monitor (F6)** | Parse bitrate/fps realtime dari stderr FFmpeg |
| 🖥 **System Monitor (F7)** | Grafik CPU + RAM rolling 2 menit |
| 🎙 **Audio Mixer (F8)** | Mix file audio + microphone (DirectShow, Windows) |
| 🖼 **Thumbnail Gen (F9)** | Ekstrak frame video sebagai JPEG thumbnail |
| ⏳ **Countdown (F10)** | Overlay countdown sebelum stream dimulai |
| ▶ **YouTube API (F11)** | OAuth2 + buat broadcast/stream via API |
| 🔔 **Notifikasi (F12)** | Telegram Bot + Discord Webhook notification |
| 🔗 **Webhooks (F13)** | HTTP POST ke custom URL saat stream events |
| 💾 **Templates (F14)** | Simpan/load/export/import konfigurasi stream |
| 🔄 **Auto-Update (F15)** | electron-updater — update otomatis via GitHub Releases |
| 🌙 **Dark/Light Theme (F16)** | Toggle tema dengan CSS variables |
| ⌨ **Global Hotkeys (F17)** | Start/stop stream via keyboard shortcut global |

### Power Features (v4.0 — F18–F31)

| Feature | Description |
|---|---|
| ⏺ **Recording (F18)** | Rekam lokal + streaming sekaligus via FFmpeg tee muxer |
| 🖥 **Screen Capture (F19)** | Stream layar/window langsung tanpa file video (gdigrab) |
| 🎵 **BGM (F20)** | Background music — mix MP3 ke stream via FFmpeg amix |
| 🎬 **Scene Switcher (F21)** | Simpan preset konfigurasi, switch scene dalam sekejap |
| 🟢 **Chroma Key (F22)** | Green screen removal via FFmpeg chromakey filter |
| 👁 **Preview (F23)** | Preview video sebelum go live via ffplay/Electron window |
| 💬 **Chat Overlay (F24)** | Tampilkan YouTube Live Chat di stream via API polling |
| 📝 **Subtitle Burn-in (F25)** | Bakar subtitle .srt/.ass ke dalam video stream |
| ✂ **Clip Saver (F26)** | "Save that moment!" — simpan N menit terakhir sebagai MP4 |
| 🔀 **RTMP Relay (F27)** | Terima stream dari OBS, re-broadcast ke multiple platform |
| 📊 **Data Ticker (F28)** | Tampilkan data live (crypto/weather/custom) di stream |
| 🔍 **Bandwidth Test (F29)** | Uji kecepatan encode sebelum streaming |
| 🎚 **Multi-bitrate Simulcast (F30)** | Tiap channel simulcast bisa punya quality berbeda |
| 👁 **Viewer Count (F31)** | Lihat jumlah penonton live di app tanpa buka browser |

### Advanced Features (v4.1 — F32–F54)

| Feature | Description |
|---|---|
| 📅 **Scheduler (F32)** | Jadwalkan stream otomatis berdasarkan waktu/cron |
| 📊 **Analytics Enhanced (F33)** | Grafik streams/hari, heatmap jam, top channels |
| 🌐 **Local REST API (F34)** | HTTP API lokal untuk kontrol stream dari luar |
| 🎞 **Intro/Outro Fade (F35)** | Fade in/out video intro & outro otomatis |
| 🔍 **Platform Detect (F36)** | Deteksi otomatis platform dari RTMP URL |
| ⚠ **Bitrate Alerts (F37)** | Alert otomatis saat bitrate/FPS di bawah threshold |
| 📄 **Desc Templates (F38)** | Template deskripsi stream dengan token dinamis |
| 🖼 **Overlay Editor (F39)** | Editor visual overlay langsung di UI |
| 🔄 **Adaptive Bitrate (F43)** | ABR otomatis sesuai kondisi jaringan |
| 🤖 **Chatbot (F44)** | Bot pembalas chat YouTube otomatis |
| 📊 **Poll Overlay (F45)** | Tampilkan polling di stream |
| 🔔 **Alert Overlay (F46)** | Tampilkan alert/notifikasi di stream |
| ❤ **Stream Health (F47)** | Dashboard kesehatan stream realtime (Chart.js) |
| 📋 **Post-Stream Report (F48)** | Laporan otomatis setelah stream selesai |
| 📺 **Multi-stream Dashboard (F49)** | Monitor semua stream aktif dalam satu tampilan |
| 📱 **Remote Control (F50)** | Kontrol stream dari perangkat lain via WebSocket |
| 🔌 **Plugin System (F51)** | Ekstensi custom via plugin JavaScript |
| ☁ **Cloud Backup (F52)** | Backup settings ke cloud |
| 🎞 **Auto Highlight (F53)** | Deteksi & simpan momen highlight otomatis |
| 📷 **Multi-Camera (F54)** | Support multi-kamera dengan switcher |

---

## 🖥️ Requirements

- **Windows 10/11** (64-bit)
- **Node.js** >= 18 + **npm**
- **FFmpeg** — harus diinstall atau atur path di Settings

### Install FFmpeg (Windows)
```
winget install Gyan.FFmpeg
```
atau download dari https://ffmpeg.org/download.html dan atur PATH.

---

## 🚀 Quick Start (Development)

```bash
# 1. Clone / extract project
cd livestream

# 2. Install dependencies
npm install

# 3. Run in dev mode
npm start

# 4. Run with DevTools
npm start -- --dev
```

---

## 📦 Build (Windows Installer)

```bash
# Build NSIS installer + portable EXE
npm run build

# Portable only
npm run build:portable
```

Output ada di folder `dist/`. Lihat [`BUILD-INSTRUCTIONS.md`](BUILD-INSTRUCTIONS.md) untuk detail lengkap.

---

## 🔧 How to Use

### 1. Tambah Channel
1. Klik **+ TAMBAH CHANNEL** di Dashboard
2. Isi nama channel, RTMP URL, dan Stream Key dari YouTube Studio
3. Klik **Simpan**

### 2. Mulai Stream
1. Pilih channel dari dropdown
2. Isi judul live & pilih file video (atau pilih Desktop/Window mode)
3. (Opsional) Atur Overlay Settings — watermark, crawl text, subtitle, chroma key
4. (Opsional) Aktifkan BGM, Data Ticker, Recording
5. Pilih aspect ratio & kualitas
6. Klik **START LIVE** 🟢

### 3. Simulcast (F1 + F30)
1. Buka halaman **Streams**
2. Centang channels yang ingin dituju
3. (F30) Set quality per-channel dari dropdown di samping nama channel
4. Klik **START SIMULCAST**

### 4. Scheduler (F32)
1. Buka halaman **Scheduler**
2. Klik **+ Tambah Jadwal**
3. Pilih channel, video, waktu, dan durasi
4. Stream akan dimulai otomatis sesuai jadwal

### 5. Stream Health Dashboard (F47)
1. Buka halaman **Health**
2. Pilih stream aktif dari dropdown
3. Monitor bitrate, FPS, latency, CPU, dan health score realtime

### 6. Recording (F18)
1. Di Create Stream, buka collapsible **⏺ Record Lokal**
2. Centang toggle, pilih folder output dan format (MP4/MKV/TS)
3. Stream akan tersimpan otomatis sambil tetap live

### 7. Clip Saver (F26)
- Buffer 5 menit terakhir stream direkam otomatis saat streaming
- Klik **✂ Save Clip** → masukkan durasi → clip tersimpan di Videos/Tubelive/Clips

### 8. RTMP Relay (F27)
1. Buka **Streams** → kartu **RTMP Relay**
2. Set port (default: 1935) dan stream key
3. Centang channel target di Simulcast grid di atas
4. Klik **▶ Mulai Relay** → copy URL ingest → paste ke OBS

---

## 📁 Project Structure

```
livestream/
├── main.js              # Electron main process (~2520 lines)
├── preload.js           # Context bridge (IPC layer) (~421 lines)
├── index.html           # UI structure (54 fitur) (~1931 lines)
├── styles.css           # Dark/light theme styles (~2042 lines)
├── renderer.js          # UI logic lengkap (~5600 lines)
├── src/
│   ├── simulcast.js     # F1 + F30
│   ├── playlist.js      # F2
│   ├── overlay.js       # F3 + F22 + F25
│   ├── healthmon.js     # F4: Watchdog + auto-reconnect
│   ├── history.js       # F5: SQLite history
│   ├── bitratemon.js    # F6: Bitrate/FPS parser
│   ├── sysmon.js        # F7: CPU/RAM monitor
│   ├── audio.js         # F8 + F20
│   ├── thumbgen.js      # F9
│   ├── countdown.js     # F10
│   ├── ytapi.js         # F11 + F31
│   ├── notifier.js      # F12
│   ├── webhook.js       # F13
│   ├── templates.js     # F14
│   ├── updater.js       # F15
│   ├── hotkeys.js       # F17
│   ├── recorder.js      # F18
│   ├── screencap.js     # F19
│   ├── bwtest.js        # F29
│   ├── scene.js         # F21
│   ├── preview.js       # F23
│   ├── ytchat.js        # F24
│   ├── clipsaver.js     # F26
│   ├── relay.js         # F27
│   ├── dataticker.js    # F28
│   ├── scheduler.js     # F32
│   ├── analytics.js     # F33
│   ├── localapi.js      # F34
│   ├── introfade.js     # F35
│   ├── platformdetect.js# F36
│   ├── desctemplate.js  # F38
│   ├── overlayeditor.js # F39
│   ├── adaptivebitrate.js # F43
│   ├── chatbot.js       # F44
│   ├── polloverlay.js   # F45
│   ├── alertoverlay.js  # F46
│   ├── streamhealth.js  # F47
│   ├── poststreamreport.js # F48
│   ├── multidash.js     # F49
│   ├── remotecontrol.js # F50
│   ├── plugins.js       # F51
│   ├── cloudbackup.js   # F52
│   ├── autohighlight.js # F53
│   ├── multicamera.js   # F54
│   ├── i18n.js          # Multi-language (id/en)
│   ├── onboarding.js    # Onboarding wizard
│   ├── recovery.js      # Auto-reconnect + backup + crash recovery
│   ├── notifications.js # v4.1 notification system
│   ├── qualitypresets.js# Quality preset manager
│   ├── portchannel.js   # MessagePort IPC
│   └── logger.js        # Pino logger
├── locales/
│   ├── id.json          # Terjemahan Indonesia
│   └── en.json          # Terjemahan English
├── assets/
│   ├── icon.png         # App icon (512x512)
│   └── vendor/
│       └── chart.umd.min.js  # Chart.js offline fallback
└── package.json
```

---

## 🎨 Tech Stack

- **Electron 28** — Desktop framework
- **Vanilla JS/HTML/CSS** — No frontend framework dependency
- **FFmpeg** — Video encoding & RTMP streaming (all features)
- **sql.js** — Pure-JS SQLite (no native build required)
- **Chart.js 4.4** — Health dashboard charts
- **electron-updater** — Auto-update via GitHub Releases
- **electron-builder** — Windows packaging (NSIS + portable)
- **Pino** — Fast JSON logger

---

## 📝 Notes

- Data disimpan di: `%APPDATA%\tubelive\`
- Stream Keys tersimpan lokal dan tidak pernah dikirim ke server
- Untuk 4K streaming, pastikan upload speed >= 20 Mbps
- Watermark overlay membutuhkan file PNG transparan
- Clip buffer tersimpan sementara di `%TEMP%\tubelive-clipbuf\`
- Ticker & Chat overlay menggunakan file temp di `%TEMP%\`
- Chart.js dimuat dari CDN, fallback ke `assets/vendor/chart.umd.min.js` jika offline

---

*Tubelive v4.1 — by PBMjayabaru*
