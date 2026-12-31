# Privacy Policy & Legal Notice

**Last updated:** December 2026

## 1. Zero Telemetry & Local-First Design

**Spoolwire** is designed from the ground up as a private, local-first podcast client:

- **No accounts required** and no developer-operated cloud servers.
- **No analytics, telemetry, crash trackers, or advertising SDKs.**
- Your subscriptions, playback positions, Up Next queue, bookmarks, downloaded episodes, settings, and listening stats are stored **exclusively on your own device** (IndexedDB / local storage).
- Exported JSON backups automatically strip your sync token so backups do not expose credentials.

## 2. Network Requests Made by Spoolwire

Spoolwire only makes network connections directly required by features you choose to use:

1. **Podcast RSS Feeds & Audio Hosts**: When you subscribe to a podcast, refresh feeds, stream audio, or download episodes, Spoolwire connects directly to the third-party podcast publishers and CDNs defined in those RSS feeds. Those third-party hosts may log standard HTTP metadata (such as your IP address and user agent) under their own privacy policies.
2. **Podcast Directory Search (Discover)**: When you enter a search query in the **Discover** tab, Spoolwire queries the public Apple iTunes Search API (`itunes.apple.com`) to return matching public RSS feeds. No personal account information is sent.
3. **Self-Hosted Sync Server (Optional, Off by Default)**: If you explicitly enable sync in **Settings → Sync & Backup**, Spoolwire communicates only with the Sync Server URL you specify (for example, your own PC on your home LAN or Tailscale network). Sync profiles are keyed by a SHA-256 hash of your sync token, and plaintext sync tokens are never stored in the SQLite payload.

## 3. Third-Party Podcast Content & Copyright

Spoolwire is an open-source RSS podcast client and does not host, own, or distribute any podcast audio, show notes, or artwork. All podcast feeds, episodes, and cover images belong to their respective creators and publishers and are fetched directly from their publicly published RSS feeds for personal, non-commercial listening.

## 4. Trademarks

**Spoolwire™** and the Spoolwire logo are trademarks of the Spoolwire Project; see [TRADEMARKS.md](./TRADEMARKS.md) for usage guidelines.

All third-party product and company names referenced in documentation (including Android, Apple, iTunes, Pocket Casts, AntennaPod, Overcast, Castro, CachyOS, Arch Linux, and Tailscale) are trademarks™ or registered® trademarks of their respective holders. Use of them does not imply any affiliation with or endorsement by them.
