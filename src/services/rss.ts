import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  DEFAULT_PODCAST_SETTINGS,
  type Chapter,
  type Episode,
  type Podcast,
} from '../types/podcast';
import {
  extractChaptersFromDescription,
  parseDurationString,
  stableId,
} from '../utils/format';

export interface ParsedFeed {
  podcast: Podcast;
  episodes: Episode[];
}

export async function fetchTextWithFallback(
  url: string,
  proxyBaseUrl?: string
): Promise<string> {
  // 1. Electron main process (no CORS restrictions)
  if (typeof window !== 'undefined' && window.spoolwireElectron) {
    const res = await window.spoolwireElectron.fetchUrl(url);
    if (res.ok && res.text) return res.text;
    throw new Error(res.error || `Electron fetch failed (${res.status})`);
  }

  // 2. Capacitor Native Android HTTP (no CORS restrictions)
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: {
        'User-Agent': 'Spoolwire/1.0 (Podcast Client)',
        Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
      },
      responseType: 'text',
    });
    if (res.status >= 200 && res.status < 300) {
      return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    }
    throw new Error(`HTTP ${res.status} fetching feed`);
  }

  // 3. Same-origin or configured sync server RSS proxy (works seamlessly in Vite dev + web)
  const proxyUrls: string[] = [];
  if (proxyBaseUrl) {
    const cleanBase = proxyBaseUrl.replace(/\/$/, '');
    proxyUrls.push(`${cleanBase}/api/rss?url=${encodeURIComponent(url)}`);
  }
  proxyUrls.push(`/api/rss?url=${encodeURIComponent(url)}`);

  for (const pUrl of proxyUrls) {
    try {
      const res = await fetch(pUrl);
      if (res.ok) {
        const text = await res.text();
        if (text && (text.includes('<rss') || text.includes('<feed') || text.trim().startsWith('{'))) {
          return text;
        }
      }
    } catch {
      // Try next transport
    }
  }

  // 4. Direct browser fetch (works for CORS-enabled feeds)
  const direct = await fetch(url);
  if (direct.ok) {
    return direct.text();
  }
  throw new Error(`Could not fetch feed (HTTP ${direct.status}). Start the local sync proxy or run in Electron/Android.`);
}

export async function fetchBinaryWithProgress(
  url: string,
  proxyBaseUrl?: string,
  onProgress?: (received: number, total: number) => void
): Promise<{ blob: Blob; contentType: string }> {
  // Electron main process fallback for CORS-restricted media hosts
  if (typeof window !== 'undefined' && window.spoolwireElectron) {
    try {
      const res = await fetch(url);
      if (res.ok && res.body) {
        return readStreamToBlob(res, onProgress);
      }
    } catch {
      // Fall back to IPC binary download
    }
    const ipcRes = await window.spoolwireElectron.fetchBinary(url);
    if (ipcRes.ok && ipcRes.data) {
      const contentType = ipcRes.contentType || 'audio/mpeg';
      const blob = new Blob([ipcRes.data], { type: contentType });
      onProgress?.(blob.size, blob.size);
      return { blob, contentType };
    }
    throw new Error(ipcRes.error || 'Failed to download audio');
  }

  // Try direct streaming fetch first (supports progress reporting)
  try {
    const res = await fetch(url);
    if (res.ok) {
      return readStreamToBlob(res, onProgress);
    }
  } catch {
    // Fall back to proxy if direct fails due to CORS
  }

  const base = proxyBaseUrl ? proxyBaseUrl.replace(/\/$/, '') : '';
  const proxyUrl = `${base}/api/audio?url=${encodeURIComponent(url)}`;
  const proxyRes = await fetch(proxyUrl);
  if (!proxyRes.ok) {
    throw new Error(`Audio download failed (HTTP ${proxyRes.status})`);
  }
  return readStreamToBlob(proxyRes, onProgress);
}

async function readStreamToBlob(
  res: Response,
  onProgress?: (received: number, total: number) => void
): Promise<{ blob: Blob; contentType: string }> {
  const contentType = res.headers.get('content-type') || 'audio/mpeg';
  const total = Number(res.headers.get('content-length') || 0);

  if (!res.body) {
    const blob = await res.blob();
    onProgress?.(blob.size, total || blob.size);
    return { blob, contentType };
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
      copy.set(value);
      chunks.push(copy);
      received += value.byteLength;
      onProgress?.(received, total);
    }
  }

  const blob = new Blob(chunks, { type: contentType });
  onProgress?.(blob.size, total || blob.size);
  return { blob, contentType };
}

function getTagText(parent: Element, localNames: string[]): string {
  for (const name of localNames) {
    const els = parent.getElementsByTagName(name);
    if (els.length > 0 && els[0].textContent) {
      return els[0].textContent.trim();
    }
    // Check namespace localName fallback
    for (const child of Array.from(parent.children)) {
      if (child.localName?.toLowerCase() === name.toLowerCase() && child.textContent) {
        return child.textContent.trim();
      }
    }
  }
  return '';
}

function getDirectChildText(parent: Element, localNames: string[]): string {
  for (const name of localNames) {
    const lower = name.toLowerCase();
    for (const child of Array.from(parent.children)) {
      if (
        child.tagName.toLowerCase() === lower ||
        child.localName?.toLowerCase() === lower
      ) {
        if (child.textContent?.trim()) {
          return child.textContent.trim();
        }
      }
    }
  }
  return '';
}

function getArtworkFromElement(el: Element): string {
  // <itunes:image href="..." />
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'itunes:image' || (child.localName === 'image' && child.getAttribute('href'))) {
      const href = child.getAttribute('href');
      if (href) return href.trim();
    }
    if (tag === 'media:thumbnail' || tag === 'media:content') {
      const url = child.getAttribute('url');
      if (url && /\.(jpg|jpeg|png|webp)/i.test(url)) return url.trim();
    }
  }
  // Standard RSS <image><url>...</url></image>
  const img = Array.from(el.children).find((c) => c.tagName.toLowerCase() === 'image');
  if (img) {
    const urlEl = Array.from(img.children).find((c) => c.tagName.toLowerCase() === 'url');
    if (urlEl?.textContent?.trim()) return urlEl.textContent.trim();
  }
  return '';
}

function parsePodloveChapters(item: Element): Chapter[] {
  const chapters: Chapter[] = [];
  const all = Array.from(item.getElementsByTagName('*'));
  for (const el of all) {
    if (el.localName === 'chapter' && el.getAttribute('start')) {
      const start = parseDurationString(el.getAttribute('start'));
      const title = el.getAttribute('title') || '';
      if (title) {
        chapters.push({
          startTime: start,
          title,
          img: el.getAttribute('image') || undefined,
          url: el.getAttribute('href') || undefined,
        });
      }
    }
  }
  return chapters.sort((a, b) => a.startTime - b.startTime);
}

export function parsePodcastRss(xmlText: string, feedUrl: string, existingPodcast?: Podcast): ParsedFeed {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Invalid RSS/XML feed format');
  }

  const channel = doc.querySelector('channel') || doc.querySelector('feed');
  if (!channel) {
    throw new Error('No RSS <channel> or Atom <feed> found in document');
  }

  const now = Date.now();
  const normalizedUrl = feedUrl.trim();
  const podcastId = existingPodcast?.id || `pod_${stableId(normalizedUrl)}`;

  const title = getDirectChildText(channel, ['title']) || 'Untitled Podcast';
  const author =
    getDirectChildText(channel, ['itunes:author', 'author', 'dc:creator', 'managingEditor']) ||
    'Unknown Creator';
  const description =
    getDirectChildText(channel, ['itunes:summary', 'description', 'subtitle']) || '';
  const artworkUrl = getArtworkFromElement(channel) || existingPodcast?.artworkUrl || '';
  const link = getDirectChildText(channel, ['link']);
  const language = getDirectChildText(channel, ['language']);
  const explicitRaw = getDirectChildText(channel, ['itunes:explicit']).toLowerCase();
  const explicit = explicitRaw === 'yes' || explicitRaw === 'true' || explicitRaw === 'explicit';

  const categories: string[] = [];
  for (const child of Array.from(channel.children)) {
    if (child.tagName.toLowerCase() === 'itunes:category' || child.localName === 'category') {
      const text = child.getAttribute('text') || child.textContent?.trim();
      if (text && !categories.includes(text)) {
        categories.push(text);
      }
    }
  }

  const items = Array.from(channel.querySelectorAll('item, entry'));
  const episodes: Episode[] = [];
  let latestEpisodeDate = 0;

  for (const item of items) {
    // Find audio enclosure
    let audioUrl = '';
    let audioType = 'audio/mpeg';
    let audioLengthBytes = 0;

    const enclosure = Array.from(item.children).find((c) => c.tagName.toLowerCase() === 'enclosure');
    if (enclosure) {
      audioUrl = enclosure.getAttribute('url') || '';
      audioType = enclosure.getAttribute('type') || 'audio/mpeg';
      audioLengthBytes = Number(enclosure.getAttribute('length') || 0);
    } else {
      // Atom <link rel="enclosure" href="..." /> or media:content
      for (const child of Array.from(item.children)) {
        if (child.tagName.toLowerCase() === 'link' && child.getAttribute('rel') === 'enclosure') {
          audioUrl = child.getAttribute('href') || '';
          audioType = child.getAttribute('type') || 'audio/mpeg';
          audioLengthBytes = Number(child.getAttribute('length') || 0);
          break;
        }
        if (child.tagName.toLowerCase() === 'media:content' && child.getAttribute('url')) {
          const type = child.getAttribute('type') || '';
          if (type.startsWith('audio/') || /\.(mp3|m4a|ogg|opus|wav)/i.test(child.getAttribute('url') || '')) {
            audioUrl = child.getAttribute('url') || '';
            audioType = type || 'audio/mpeg';
            audioLengthBytes = Number(child.getAttribute('fileSize') || 0);
            break;
          }
        }
      }
    }

    if (!audioUrl) continue;

    const epTitle = getDirectChildText(item, ['title', 'itunes:title']) || 'Untitled Episode';
    const guid = getDirectChildText(item, ['guid', 'id']) || audioUrl;
    const epId = `${podcastId}::${stableId(guid)}`;

    const pubDateRaw = getDirectChildText(item, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedPub = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
    const publishedAt = Number.isNaN(parsedPub) ? now : parsedPub;
    if (publishedAt > latestEpisodeDate) latestEpisodeDate = publishedAt;

    const durationRaw = getDirectChildText(item, ['itunes:duration', 'duration']);
    const duration = parseDurationString(durationRaw);

    const epDescription =
      getDirectChildText(item, ['content:encoded', 'description', 'itunes:summary', 'summary', 'content']) ||
      getTagText(item, ['content:encoded', 'description']);

    const epArtwork = getArtworkFromElement(item) || undefined;
    const seasonRaw = getDirectChildText(item, ['itunes:season', 'podcast:season']);
    const epNumRaw = getDirectChildText(item, ['itunes:episode', 'podcast:episode']);
    const epTypeRaw = getDirectChildText(item, ['itunes:episodeType']).toLowerCase();
    const epExplicitRaw = getDirectChildText(item, ['itunes:explicit']).toLowerCase();

    // Podcasting 2.0 JSON chapters URL
    let chaptersUrl: string | undefined;
    for (const child of Array.from(item.children)) {
      if (child.tagName.toLowerCase() === 'podcast:chapters') {
        chaptersUrl = child.getAttribute('url') || undefined;
        break;
      }
    }

    const podloveChapters = parsePodloveChapters(item);
    const chapters =
      podloveChapters.length > 0 ? podloveChapters : extractChaptersFromDescription(epDescription);

    episodes.push({
      id: epId,
      podcastId,
      guid,
      title: epTitle,
      description: epDescription,
      audioUrl: audioUrl.trim(),
      audioType,
      audioLengthBytes: audioLengthBytes || undefined,
      artworkUrl: epArtwork,
      publishedAt,
      duration,
      season: seasonRaw ? Number(seasonRaw) || undefined : undefined,
      episodeNumber: epNumRaw ? Number(epNumRaw) || undefined : undefined,
      episodeType:
        epTypeRaw === 'trailer' || epTypeRaw === 'bonus' ? epTypeRaw : 'full',
      explicit: epExplicitRaw === 'yes' || epExplicitRaw === 'true',
      chaptersUrl,
      chapters,
      position: 0,
      played: false,
      starred: false,
      archived: false,
      downloaded: false,
      updatedAt: now,
    });
  }

  episodes.sort((a, b) => b.publishedAt - a.publishedAt);

  const podcast: Podcast = {
    id: podcastId,
    feedUrl: normalizedUrl,
    title,
    author,
    description,
    artworkUrl,
    link: link || undefined,
    categories,
    language: language || undefined,
    explicit,
    subscribedAt: existingPodcast?.subscribedAt ?? now,
    lastRefreshedAt: now,
    latestEpisodeDate: latestEpisodeDate || existingPodcast?.latestEpisodeDate || now,
    settings: existingPodcast?.settings ?? { ...DEFAULT_PODCAST_SETTINGS },
    updatedAt: now,
  };

  return { podcast, episodes };
}

export async function fetchAndParsePodcast(
  feedUrl: string,
  proxyBaseUrl?: string,
  existingPodcast?: Podcast
): Promise<ParsedFeed> {
  const xmlText = await fetchTextWithFallback(feedUrl, proxyBaseUrl);
  return parsePodcastRss(xmlText, feedUrl, existingPodcast);
}

export async function fetchPodcast2Chapters(
  chaptersUrl: string,
  proxyBaseUrl?: string
): Promise<Chapter[]> {
  try {
    const text = await fetchTextWithFallback(chaptersUrl, proxyBaseUrl);
    const json = JSON.parse(text) as {
      chapters?: Array<{ startTime?: number; title?: string; img?: string; url?: string }>;
    };
    if (!Array.isArray(json.chapters)) return [];
    return json.chapters
      .filter((c) => typeof c.startTime === 'number' && typeof c.title === 'string')
      .map((c) => ({
        startTime: c.startTime!,
        title: c.title!,
        img: c.img,
        url: c.url,
      }))
      .sort((a, b) => a.startTime - b.startTime);
  } catch {
    return [];
  }
}
