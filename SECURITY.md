# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Spoolwire, please report it privately using **GitHub Security Advisories**:

- https://github.com/bnleez1/spoolwire/security/advisories/new

Please do not open public GitHub issues for undisclosed security vulnerabilities.

## Built-In Security Practices

- **Electron Hardening**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, external link protocol checks (`http:` / `https:` only), and blocked unexpected `will-navigate` transitions.
- **Show Notes Sanitization**: All RSS HTML show notes are sanitized through an explicit tag/attribute allowlist (`src/utils/sanitize.ts`), stripping `<script>`, `<iframe>`, event handlers, and non-HTTP(S) links.
- **Android Backup Protection**: `android:allowBackup="false"` prevents local sync tokens from being automatically uploaded to third-party cloud device backups.
- **Credential-Free Backups**: Full JSON backup exports automatically strip `syncToken` before writing to disk.
- **Sync Server Protections (`server/index.mjs`)**:
  - Requires a sync token of at least 8 characters (`Authorization: Bearer <token>`) for `/api/sync` and `/api/sync/events`, and gates `/api/info` device lists behind token authentication.
  - Hashes account keys with SHA-256 and strips plaintext `syncToken` before writing sync payloads to SQLite.
  - Applies DNS-resolving SSRF checks across every redirect hop on `/api/rss` and `/api/audio` to block loopback, RFC1918 private LAN, link-local/cloud metadata (`169.254.0.0/16`), CGNAT (`100.64.0.0/10`), and IPv6 private/link-local targets.
  - Sends standard security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).

## Self-Hosted Sync Server Deployment Guidelines

1. **Keep Sync Private (LAN or VPN)**: Run `server/index.mjs` on your trusted home LAN or over an encrypted mesh VPN such as **Tailscale** or **WireGuard**.
2. **Use HTTPS If Exposing Over the Internet**: Never expose raw HTTP (`http://`) sync directly to the public internet. If remote internet access is desired without a VPN, place `server/index.mjs` behind an HTTPS reverse proxy (e.g., Caddy or Nginx with TLS) and set `ALLOWED_ORIGIN` to your specific app origin.
3. **Use Generated Tokens**: Always use the built-in **Generate Token** button in **Settings → Sync & Backup** (144-bit random hex token) rather than short or reused passwords.
