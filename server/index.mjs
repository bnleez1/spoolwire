import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import dns from 'node:dns/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const DATA_DIR = process.env.SPOOLWIRE_DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'spoolwire.db');
const MIN_TOKEN_LENGTH = 8;

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS sync_profiles (
    account_key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sync_devices (
    account_key TEXT NOT NULL,
    device_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    last_seen_at INTEGER NOT NULL,
    current_episode_title TEXT,
    PRIMARY KEY (account_key, device_name)
  );
`);

const stmtGet = db.prepare('SELECT payload, updated_at FROM sync_profiles WHERE account_key = ?');
const stmtUpsert = db.prepare(`
  INSERT INTO sync_profiles (account_key, payload, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(account_key) DO UPDATE SET
    payload = excluded.payload,
    updated_at = excluded.updated_at
`);
const stmtUpsertDevice = db.prepare(`
  INSERT INTO sync_devices (account_key, device_name, platform, last_seen_at, current_episode_title)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(account_key, device_name) DO UPDATE SET
    platform = excluded.platform,
    last_seen_at = excluded.last_seen_at,
    current_episode_title = excluded.current_episode_title
`);
const stmtListDevices = db.prepare(`
  SELECT device_name, platform, last_seen_at, current_episode_title
  FROM sync_devices
  WHERE account_key = ?
  ORDER BY last_seen_at DESC
`);

/** @type {Map<string, Set<http.ServerResponse>>} */
const sseClientsByAccount = new Map();

function broadcastSyncUpdate(accountKey, eventData) {
  const clients = sseClientsByAccount.get(accountKey);
  if (!clients || clients.size === 0) return;
  const frame = `event: sync_updated\ndata: ${JSON.stringify(eventData)}\n\n`;
  for (const client of clients) {
    try {
      client.write(frame);
    } catch {
      clients.delete(client);
    }
  }
}

function getLanUrls() {
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const [ifaceName, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        const url = `http://${addr.address}:${PORT}`;
        if (!urls.includes(url)) {
          if (ifaceName.startsWith('tailscale') || addr.address.startsWith('100.')) {
            urls.unshift(url);
          } else {
            urls.push(url);
          }
        }
      }
    }
  }
  return urls;
}

function extractToken(req, queryToken) {
  const auth = req.headers.authorization || '';
  const bearer = auth.replace(/^Bearer\s+/i, '').trim();
  const token = bearer || (queryToken ? queryToken.trim() : '');
  return token;
}

function hashAccountKey(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function setSecurityAndCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Type, Content-Range');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

function sendJson(res, status, data) {
  setSecurityAndCorsHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  const cleaned = ip.toLowerCase().replace(/^::ffff:/, '');

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // Private RFC1918
    if (a === 192 && b === 168) return true; // Private RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Tailscale
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    if (
      cleaned === '::' ||
      cleaned === '::1' ||
      cleaned.startsWith('fc') ||
      cleaned.startsWith('fd') ||
      cleaned.startsWith('fe80') ||
      cleaned.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

async function assertSafeExternalUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Private/local hostnames are disallowed');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private/reserved IP addresses are disallowed');
    }
    return parsed.toString();
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve hostname');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Resolved address is private or reserved');
    }
  }
  return parsed.toString();
}

async function safeExternalFetch(rawUrl, headers, maxRedirects = 5) {
  let currentUrl = await assertSafeExternalUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const response = await fetch(currentUrl, { headers, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) return response;
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafeExternalUrl(nextUrl);
      continue;
    }
    return response;
  }
  throw new Error('Too many redirects');
}

async function readBodyJson(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  setSecurityAndCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // Health & Server Info (devices only returned when authenticated with valid token)
  if ((reqUrl.pathname === '/api/health' || reqUrl.pathname === '/api/info') && req.method === 'GET') {
    const token = extractToken(req, reqUrl.searchParams.get('token'));
    let devices = [];
    if (token.length >= MIN_TOKEN_LENGTH) {
      const key = hashAccountKey(token);
      devices = stmtListDevices.all(key).map((d) => ({
        deviceName: String(d.device_name),
        platform: String(d.platform),
        lastSeenAt: Number(d.last_seen_at),
        currentEpisodeTitle: d.current_episode_title ? String(d.current_episode_title) : undefined,
      }));
    }
    return sendJson(res, 200, {
      status: 'ok',
      service: 'spoolwire-sync',
      version: '1.1.0',
      port: PORT,
      lanUrls: getLanUrls(),
      devices,
      timestamp: Date.now(),
    });
  }

  // Real-time Server-Sent Events stream (requires valid sync token)
  if (reqUrl.pathname === '/api/sync/events' && req.method === 'GET') {
    const token = extractToken(req, reqUrl.searchParams.get('token'));
    if (token.length < MIN_TOKEN_LENGTH) {
      return sendJson(res, 401, { error: 'A sync token of at least 8 characters is required' });
    }
    const key = hashAccountKey(token);
    setSecurityAndCorsHeaders(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, timestamp: Date.now() })}\n\n`);

    if (!sseClientsByAccount.has(key)) {
      sseClientsByAccount.set(key, new Set());
    }
    const set = sseClientsByAccount.get(key);
    set.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      set.delete(res);
      if (set.size === 0) sseClientsByAccount.delete(key);
    });
    return;
  }

  // Pull sync payload (requires valid sync token)
  if (reqUrl.pathname === '/api/sync' && req.method === 'GET') {
    const token = extractToken(req, reqUrl.searchParams.get('token'));
    if (token.length < MIN_TOKEN_LENGTH) {
      return sendJson(res, 401, { error: 'A sync token of at least 8 characters is required' });
    }
    const key = hashAccountKey(token);
    const row = stmtGet.get(key);
    if (!row) {
      return sendJson(res, 200, { payload: null, updatedAt: null });
    }
    return sendJson(res, 200, {
      payload: JSON.parse(String(row.payload)),
      updatedAt: Number(row.updated_at),
    });
  }

  // Push sync payload + notify other connected devices immediately via SSE
  if (reqUrl.pathname === '/api/sync' && req.method === 'POST') {
    const token = extractToken(req, reqUrl.searchParams.get('token'));
    if (token.length < MIN_TOKEN_LENGTH) {
      return sendJson(res, 401, { error: 'A sync token of at least 8 characters is required' });
    }
    try {
      const body = await readBodyJson(req);
      if (!body || !body.payload || body.payload.version !== 1) {
        return sendJson(res, 400, { error: 'Missing valid Spoolwire v1 sync payload' });
      }
      const key = hashAccountKey(token);
      const now = Date.now();
      const payload = body.payload;

      // Never persist the plaintext sync token inside the stored payload
      if (payload.settings && typeof payload.settings === 'object') {
        payload.settings = { ...payload.settings, syncToken: '' };
      }

      stmtUpsert.run(key, JSON.stringify(payload), now);
      stmtUpsertDevice.run(
        key,
        String(payload.deviceName || 'Spoolwire Device'),
        String(payload.platform || 'unknown'),
        now,
        payload.currentEpisodeTitle ? String(payload.currentEpisodeTitle) : null
      );

      broadcastSyncUpdate(key, {
        sourceDevice: payload.deviceName || 'Another Device',
        updatedAt: now,
      });

      const devices = stmtListDevices.all(key).map((d) => ({
        deviceName: String(d.device_name),
        platform: String(d.platform),
        lastSeenAt: Number(d.last_seen_at),
        currentEpisodeTitle: d.current_episode_title ? String(d.current_episode_title) : undefined,
      }));

      return sendJson(res, 200, { ok: true, updatedAt: now, devices });
    } catch (err) {
      return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Bad request' });
    }
  }

  // CORS-free RSS / JSON feed proxy (with DNS + redirect SSRF protection)
  if (reqUrl.pathname === '/api/rss' && req.method === 'GET') {
    const target = reqUrl.searchParams.get('url');
    if (!target) {
      return sendJson(res, 400, { error: 'Missing feed URL' });
    }
    try {
      const upstream = await safeExternalFetch(target, {
        'User-Agent': 'Spoolwire-SyncProxy/1.1',
        Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
      });
      const text = await upstream.text();
      setSecurityAndCorsHeaders(res);
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/xml; charset=utf-8',
      });
      res.end(text);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Upstream fetch failed' });
    }
    return;
  }

  // CORS-free audio download proxy (with DNS + redirect SSRF protection)
  if (reqUrl.pathname === '/api/audio' && req.method === 'GET') {
    const target = reqUrl.searchParams.get('url');
    if (!target) {
      return sendJson(res, 400, { error: 'Missing audio URL' });
    }
    try {
      const headers = { 'User-Agent': 'Spoolwire-SyncProxy/1.1' };
      if (req.headers.range) headers.Range = req.headers.range;
      const upstream = await safeExternalFetch(target, headers);
      const resHeaders = {
        'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
      };
      if (upstream.headers.get('content-length')) {
        resHeaders['Content-Length'] = upstream.headers.get('content-length');
      }
      if (upstream.headers.get('content-range')) {
        resHeaders['Content-Range'] = upstream.headers.get('content-range');
      }
      setSecurityAndCorsHeaders(res);
      res.writeHead(upstream.status, resHeaders);
      if (upstream.body) {
        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      }
      res.end();
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Audio proxy failed' });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  const lan = getLanUrls();
  console.log(`Spoolwire Sync & RSS Proxy Server v1.1 running at http://${HOST}:${PORT}`);
  if (lan.length > 0) {
    console.log(`LAN / Tailscale URLs for your phone: ${lan.join(', ')}`);
  }
  console.log(`SQLite database: ${DB_PATH}`);
});
