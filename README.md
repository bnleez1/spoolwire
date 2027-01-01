# Spoolwire — Cross-Platform Podcast Client

A local-first, cross-platform podcast client for **Android phones & tablets** and **PCs / laptops (CachyOS Linux, Arch, Linux, Windows, macOS)** featuring the complete playback, audio DSP, download, and customization settings of top podcast apps, plus a built-in zero-dependency self-hosted sync server.

![Spoolwire Desktop Home](./docs/images/spoolwire-home.png)

> **Looking for step-by-step installation instructions for PC and Android?**  
> Read the **[Comprehensive User Guide](./docs/USER_GUIDE.md)**!

---

## Key Features & Standard Pro Settings

- **Playback & Web Audio DSP**:
  - Variable playback speed (`0.5×` – `3.0×` in `0.05×` steps) — global + per-podcast overrides
  - Real-time **Trim Silence** (`Off` / `Mild` / `Medium` / `Aggressive`) via Web Audio RMS analysis
  - **Voice Boost & Volume Normalization** (high-pass filter + vocal presence EQ + dynamic range compressor)
  - Custom skip backward/forward intervals (`5s–60s`), **Smart Resume** auto-rewind, **Intro & Outro Skip** (global & per-podcast), continuous playback (automatically advancing through your Up Next queue or the next most recent unplayed episode), mark-as-played threshold (`90–100%`), and **Sleep Timer** (`5–60m`, `End of Episode`, `End of Chapter`, gentle 10s fade-out)
  - Full **Media Session API** support (Linux MPRIS / KDE Plasma / Waybar / Hyprland media keys + Android lock screen & Bluetooth headset controls)
- **Discovery, Chapters & Show Notes**:
  - Live iTunes Podcast Directory search, category browsing, and direct RSS/Atom URL subscription
  - Podcasting 2.0 JSON chapters, Podlove chapters, show-note timestamp extraction, sanitized HTML show notes with clickable seek timestamps, and timestamped Bookmarks
- **Up Next Queue & Smart Filters**:
  - Reorderable Up Next queue (`Play Next` / `Add to Bottom`), auto-add new episodes, auto-remove played
  - Smart Filters: **New Releases**, **In Progress**, **Downloaded**, **Starred**, and **Played History**
- **Offline Downloads & Storage Management**:
  - Local IndexedDB audio caching with live progress bars, Wi-Fi-only guard, auto-download rules, auto-delete played downloads (`Immediately` / `After 24h` / `Never`), per-podcast retention limits, and storage usage inspector
- **Adaptive UI & Themes**:
  - **Dark Slate**, **OLED True Black**, **Light**, and **System Auto** themes + 6 accent color palettes
  - Responsive layout: Android phone bottom nav + slide-up player, tablet rail, and desktop sidebar + persistent player bar + keyboard shortcuts + system tray
- **Real-Time Phone ↔ PC Sync & Data Portability**:
  - Live Server-Sent Events (SSE) push sync across your Android phone, laptop, and PCs: syncs subscriptions & unsubscribes, exact playback position, **active episode handoff**, Up Next queue, bookmarks, per-podcast overrides, theme/accent, all settings, and stats
  - One-click **QR Code & Pairing Code** setup with automatic LAN/Tailscale IP detection and a live **Synced Devices** list
  - **OPML 2.0** import/export and **Full JSON Backup/Restore**
  - Included self-hosted **SQLite Sync & RSS Proxy Server** (`server/index.mjs`, using Node 22's built-in `node:sqlite`)

![Spoolwire Pro Settings](./docs/images/spoolwire-settings.png)

---

## Quick Start

### PC (CachyOS / Arch Linux, Linux, Windows, macOS)

```bash
git clone https://github.com/bnleez1/spoolwire.git
cd spoolwire
npm install
npm install-scripts approve esbuild electron   # if prompted by npm 12+

# Launch native desktop app immediately:
npm run dev:electron

# Or build native CachyOS/Linux packages (.pacman, AppImage, tar.gz):
npm run build:electron
```

### Android Phone & Tablet (Capacitor)

```bash
# Sync web bundle into the included native android/ Gradle project
npm run android:sync

# Open in Android Studio to install via USB/Wi-Fi or export an APK
npm run android:open
```

### Self-Hosted Sync Server (Optional)

```bash
npm run dev:server
```
Or install as a background `systemd --user` service on CachyOS using [server/spoolwire-sync.service](./server/spoolwire-sync.service).

See the full **[User Guide](./docs/USER_GUIDE.md)** for detailed installation steps on PC and Android, sideloading APKs, PWA install, Tailscale/LAN sync setup, keyboard shortcuts, and troubleshooting.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Zustand, Lucide Icons, IndexedDB (`idb`)
- **Desktop**: Electron 35 + `electron-builder` (`.pacman`, `AppImage`, `tar.gz`)
- **Mobile**: Capacitor 7 (`CapacitorHttp` native RSS fetching)
- **Sync Server**: Node.js 22 built-in `node:http` + `node:sqlite` (zero external dependencies)
- **Testing**: Vitest + jsdom (`npm test`)

## Privacy, Security & Legal

- **Privacy**: Spoolwire™ is 100% local-first with zero telemetry, analytics, or ads. See [PRIVACY.md](./PRIVACY.md).
- **Security**: Includes sanitized RSS HTML show notes, Electron sandboxing, SSRF-protected feed proxy, and token-authenticated sync. See [SECURITY.md](./SECURITY.md).
- **Trademarks**: **Spoolwire™** and the Spoolwire logo are trademarks of the Spoolwire Project. The MIT License applies to the source code only and does not grant trademark rights for modified forks or derivative apps. See [TRADEMARKS.md](./TRADEMARKS.md) and [NOTICE](./NOTICE).
- **Third-Party Content**: Podcast audio, feeds, and artwork belong to their respective creators and are fetched directly from public RSS feeds. Third-party app and platform names mentioned in documentation are trademarks of their respective owners.

## License

Source code is released under the [MIT License](./LICENSE). Trademarks are reserved as described in [TRADEMARKS.md](./TRADEMARKS.md).
