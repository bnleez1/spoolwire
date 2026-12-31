# Spoolwire User Guide — PC & Android Installation & Reference

Welcome to **Spoolwire**, a local-first, cross-platform podcast client built for **CachyOS / Linux PCs**, **Windows/macOS desktops**, and **Android phones & tablets**, featuring the full suite of playback, automation, and audio DSP settings found in top podcast apps.

![Spoolwire Home Screen](./images/spoolwire-home.png)

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Installing on a PC (CachyOS / Arch Linux, Linux, Windows, macOS)](#2-installing-on-a-pc)
3. [Installing on an Android Phone or Tablet](#3-installing-on-an-android-phone-or-tablet)
4. [Setting Up Multi-Device Sync (PC ↔ Laptop ↔ Android)](#4-setting-up-multi-device-sync)
5. [Importing Existing Subscriptions (OPML & Full Backup)](#5-importing-existing-subscriptions)
6. [Using Spoolwire & Pro Settings Reference](#6-using-spoolwire--pro-settings-reference)
7. [Desktop Keyboard Shortcuts](#7-desktop-keyboard-shortcuts)
8. [Troubleshooting & FAQ](#8-troubleshooting--faq)

---

## 1. System Requirements

- **PC (Build / Run from source)**:
  - [Node.js 22+](https://nodejs.org/) and `npm`
  - Git
- **Android APK Build (Optional — only required on the build PC)**:
  - JDK 21 (`jdk21-openjdk` on CachyOS/Arch)
  - Android Studio **or** Android SDK command-line tools
  - Android 8.0+ phone or tablet
- **Sync Server (Optional)**:
  - Any always-on PC, laptop, or home server running Node.js 22+ (uses Node's built-in `node:sqlite`, zero external database required)

---

## 2. Installing on a PC

### Option A: CachyOS / Arch Linux — Native Package (Recommended)

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/bnleez1/spoolwire.git
   cd spoolwire
   npm install
   ```

2. **Approve build/desktop binaries (if using npm 12+):**
   ```bash
   npm install-scripts approve esbuild electron
   ```

3. **Build native Linux installers:**
   ```bash
   npm run build:electron
   ```
   This generates ready-to-install packages inside `release/`:
   - **Arch / CachyOS native package**: `release/spoolwire-1.0.0.pacman`
   - **Portable AppImage**: `release/Spoolwire-1.0.0.AppImage`
   - **Portable Archive**: `release/spoolwire-1.0.0.tar.gz`

4. **Install on CachyOS / Arch Linux:**
   - **Using `pacman`:**
     ```bash
     sudo pacman -U release/*.pacman
     ```
     Spoolwire will appear directly in your application launcher (KDE Plasma / GNOME / Hyprland / Wofi / Rofi) under **Multimedia / Audio**.
   - **Or run the AppImage directly (no install required):**
     ```bash
     chmod +x release/Spoolwire-*.AppImage
     ./release/Spoolwire-*.AppImage
     ```

### Option B: Run Directly in Desktop Dev Mode (Fastest for PCs & Laptops)

If you want to launch the native Electron desktop app right away without building an installer:
```bash
npm run dev:electron
```
Or launch the web UI + self-hosted sync server together:
```bash
npm run dev:all
```
Then open `http://localhost:5173` in any browser.

### Option C: Windows or macOS PC

1. Install Node.js 22+ and Git.
2. Clone the repository and run `npm install`.
3. Run `npm run dev:electron` to launch immediately, or build a native installer with:
   ```bash
   npm run build
   npx electron-builder --win   # Windows (.exe / NSIS)
   npx electron-builder --mac   # macOS (.dmg)
   ```

> **Linux Media Keys & System Tray**: Spoolwire integrates with MPRIS on Linux (KDE Plasma, GNOME, Waybar, Hyprland) so your laptop keyboard media keys and Bluetooth headphones control playback automatically. You can also enable **Settings → Appearance & UI → Minimize to System Tray on Close** to keep audio playing in the background.

---

## 3. Installing on an Android Phone or Tablet

Spoolwire includes a pre-configured **Capacitor Android project** (`android/`) with `CapacitorHttp` enabled (so Android fetches any RSS feed natively without CORS issues) and full media/LAN permissions.

### Method 1: Build & Install via Android Studio (Easiest)

1. **Install Android Studio on CachyOS / Arch Linux** (or Windows/macOS):
   ```bash
   paru -S android-studio jdk21-openjdk
   ```
   Open Android Studio once and finish the SDK setup wizard (install the latest Android SDK Platform and Build-Tools).

2. **Build and sync the web app into the Android project:**
   ```bash
   npm run android:sync
   ```

3. **Open the native Android project in Android Studio:**
   ```bash
   npm run android:open
   ```

4. **Install directly to your phone:**
   - On your Android phone, open **Settings → About phone** and tap **Build number** 7 times to unlock Developer options.
   - Go to **Settings → System → Developer options** and enable **USB debugging** (or **Wireless debugging**).
   - Connect your phone via USB (or pair wirelessly in Android Studio), select your phone from the top device dropdown, and click **Run (▶)**.

5. **Or export a standalone APK to share/sideload:**
   - In Android Studio, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - The generated APK is located at:
     ```
     android/app/build/outputs/apk/debug/app-debug.apk
     ```

### Method 2: Command-Line APK Build & `adb` Install (No GUI)

If you have the Android SDK (`ANDROID_HOME`) and JDK 21 installed:
```bash
npm run android:sync
cd android
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### Method 3: Sideloading the APK on Your Android Phone

1. Transfer `app-debug.apk` (or a signed release APK) to your Android phone via USB, KDE Connect, LocalSend, or cloud drive.
2. Tap the `.apk` file in your Android Files app.
3. If prompted, tap **Settings → Allow from this source** to permit installing the app, then tap **Install**.
4. Open **Spoolwire** from your Android app drawer!

### Method 4: Instant Zero-Build PWA Install (Android Phone or Tablet)

If you don't want to compile an APK right now, you can install Spoolwire directly as a Progressive Web App (PWA) from your PC's dev/LAN server:
1. On your PC, start Spoolwire exposed to your local network:
   ```bash
   npm run dev:server &
   npx vite --host
   ```
2. On your Android phone/tablet (on the same Wi-Fi or Tailscale network), open Chrome or Brave and navigate to `http://<your-pc-ip>:5173`.
3. Tap the browser menu (**⋮**) → **Add to Home screen** → **Install**.

---

## 4. Setting Up Multi-Device Sync

Keep subscriptions, playback timestamps, Up Next queue, bookmarks, per-podcast settings, global settings, and listening stats synced across your CachyOS PC, CachyOS laptop, and Android phone using the included lightweight SQLite server.

### Step 1: Run the Sync Server on One PC (or Home Server)

**Manual launch:**
```bash
npm run dev:server
```

**Persistent background service on CachyOS / Arch Linux (`systemd --user`):**
```bash
mkdir -p ~/.config/systemd/user
cp server/spoolwire-sync.service ~/.config/systemd/user/
# Edit paths inside ~/.config/systemd/user/spoolwire-sync.service if cloned elsewhere
systemctl --user daemon-reload
systemctl --user enable --now spoolwire-sync.service
systemctl --user status spoolwire-sync.service
```

If you have a firewall (`ufw` / `firewalld`) active on your CachyOS PC, allow port `8787` on your LAN/Tailscale interface:
```bash
# Example for ufw:
sudo ufw allow 8787/tcp
```

### Step 2: Pair Your Phone & PC in Seconds (QR Code or Pairing Code)

1. On your **PC**, open **Spoolwire → Settings → Sync & Backup**.
2. Click **Generate Token** (this creates a private secret token and enables live sync).
3. Spoolwire automatically detects your PC's LAN / Tailscale IP addresses and generates a **Pairing QR Code** and **Copy Pairing Code** button.
4. On your **Android phone** (or second PC/laptop), open **Spoolwire → Settings → Sync & Backup**:
   - Paste the **Pairing Code** into **"Have a Pairing Code from your PC or Phone?"** and tap **Pair & Sync** (or scan the QR code and paste the result).
5. Both devices now appear under **Synced Devices** with a green **Live** badge!

### What Syncs Automatically in Real Time (Phone ↔ PC)

- **Subscriptions & Unsubscribes** (including deletion tombstones so unsubscribing on your phone also removes it on your PC)
- **Active Episode Playback Handoff**: Pause an episode on your Android phone and sit down at your PC — your PC's bottom player automatically loads that exact episode at the exact timestamp!
- **All Episode Progress, Played, Starred & Archived States** (auto-synced every 25s during playback, immediately on pause/seek, and when switching windows)
- **Up Next Queue Order & Bookmarks**
- **Per-Podcast Settings** (custom speed, trim silence, voice boost, intro/outro skip) & **Global Settings** (theme, accent color, skip intervals, speed, audio DSP)
- **Listening Statistics** (total time listened, time saved by speed & trim silence, episodes completed)

---

## 5. Importing Existing Subscriptions

### From Pocket Casts, AntennaPod, Overcast, Castro, or Apple Podcasts (OPML)
1. Export your subscriptions as an `.opml` file from your current podcast app.
2. In Spoolwire, click **+ Add RSS / OPML** in the sidebar (or go to **Settings → Sync & Backup → Import OPML File**).
3. Select your `.opml` file — Spoolwire automatically subscribes and pulls the latest episodes for every feed.

### Full Snapshot Backup & Restore (JSON)
Go to **Settings → Sync & Backup**:
- **Export Full Backup (JSON)** saves all subscriptions, episode playback positions, played/starred flags, queue, bookmarks, stats, per-podcast settings, and global settings to a single `.json` file.
- **Restore Full Backup (JSON)** restores everything on a fresh device in one click.

---

## 6. Using Spoolwire & Pro Settings Reference

![Spoolwire Settings Screen](./images/spoolwire-settings.png)

### Playback & Audio Effects (`Settings → Playback & Audio`)
- **Default Playback Speed**: `0.50×` to `3.00×` in `0.05×` steps, with one-tap presets.
- **Skip Backward / Forward Intervals**: Independently configurable from `5s` to `60s` (defaults: `15s` back / `30s` forward).
- **Trim Silence**: `Off`, `Mild`, `Medium`, or `Aggressive` — detects dead air in real time and accelerates through pauses while tracking exact time saved in **Stats**.
- **Voice Boost & Volume Normalization**: High-pass rumble filter + vocal presence EQ + dynamic range compressor so quiet hosts and loud guests sound balanced.
- **Smart Resume (Auto-Rewind)**: Rewinds `3–15` seconds automatically when resuming after a pause.
- **Default Intro & Outro Skip**: Automatically skip recurring intros or end-roll credits (can be customized per podcast).
- **Sleep Timer**: Available inside the Full Player (tap the bottom player bar) with `5–60 min`, `End of Episode`, `End of Chapter`, `+5 min` extension, and optional 10-second gentle fade-out.
- **Chapters & Clickable Show Notes**: Supports Podcasting 2.0 JSON chapters, Podlove chapters, and timestamped show notes — click any timestamp like `12:34` to jump right to that moment.

### Per-Podcast Overrides
Open any subscribed podcast and click **Podcast Settings** to override global rules just for that show:
- Custom playback speed, Trim Silence, and Voice Boost
- Custom Intro Skip & Outro Skip seconds
- Custom Auto-Add to Queue (`Off` / `Play Next` / `Add to Bottom`)
- Custom Auto-Download and New Episode Notifications
- Episode sort (`Newest First` / `Oldest First`) and filter (`All` / `Unplayed` / `In Progress` / `Downloaded`)

### Offline Downloads & Storage (`Settings → Downloads & Storage`)
- **Auto-Download**: `Off`, `Latest 1`, `Latest 3`, or `All New` episodes on refresh.
- **Wi-Fi / Unmetered Only**: Prevents large cellular downloads.
- **Auto-Delete Played Downloads**: `Immediately`, `After 24 hours`, or `Never`.
- **Keep Downloads per Podcast**: Retention cap (`Unlimited`, `1`, `3`, `5`, `10`, `20`).

### Themes & Adaptive Interface (`Settings → Appearance & UI`)
- **Themes**: `System Auto`, `Dark Slate`, `OLED True Black` (pure `#000000` for AMOLED Android phones), and `Light`.
- **Accent Colors**: Indigo, Coral, Emerald, Amber, Violet, Rose.
- **Adaptive Layout**: Bottom tab bar + slide-up full player on Android phones; navigation rail on tablets; full sidebar + persistent bottom player bar + queue drawer on PCs.

---

## 7. Desktop Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Skip Backward / Forward |
| `[` / `]` | Decrease / Increase Playback Speed (`±0.1×`) |
| `↑` / `↓` | Volume Up / Down |
| `M` | Mute / Unmute |
| `Q` | Toggle Up Next Queue Drawer |

---

## 8. Troubleshooting & FAQ

- **`npm install` warned about blocked install scripts (`esbuild` / `electron`)**:
  npm 12+ requires explicit approval for binary install scripts. Run:
  ```bash
  npm install-scripts approve esbuild electron
  ```
- **A podcast feed fails to load in a regular web browser due to CORS**:
  Use the Electron desktop app (`npm run dev:electron`), the Capacitor Android app, or run `npm run dev:all` so the built-in CORS-free RSS proxy (`server/index.mjs`) fetches feeds automatically.
- **Android phone cannot reach my CachyOS PC sync server**:
  Ensure both devices are on the same Wi-Fi or Tailscale network, check that port `8787` is open in your PC firewall, and verify `http://<your-pc-ip>:8787/api/health` loads in your phone's browser.
- **Audio DSP (Voice Boost / Trim Silence) behavior on strict CDNs**:
  If a remote podcast CDN blocks CORS headers on streaming MP3s, Spoolwire seamlessly falls back to standard audio streaming so playback never fails. Downloading the episode for offline playback always enables full Web Audio DSP (Voice Boost + Trim Silence).
