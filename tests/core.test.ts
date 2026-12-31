import { describe, it, expect } from 'vitest';
import {
  extractChaptersFromDescription,
  formatBytes,
  formatDurationHuman,
  formatTime,
  parseDurationString,
} from '../src/utils/format';
import { sanitizeShowNotes } from '../src/utils/sanitize';
import { parsePodcastRss } from '../src/services/rss';
import { exportPodcastsToOpml, parseOpml } from '../src/services/opml';
import { decodePairingCode, encodePairingCode, mergeSyncPayloads } from '../src/services/sync';
import {
  createDefaultSettings,
  createDefaultStats,
  DEFAULT_PODCAST_SETTINGS,
  type SyncPayload,
} from '../src/types/podcast';

describe('Spoolwire Core Format & Chapter Utilities', () => {
  it('formats durations and timestamps cleanly', () => {
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3661)).toBe('1:01:01');
    expect(formatDurationHuman(3720)).toBe('1h 2m');
    expect(formatBytes(1024 * 1024 * 25)).toBe('25.0 MB');
  });

  it('parses iTunes duration formats', () => {
    expect(parseDurationString('125')).toBe(125);
    expect(parseDurationString('12:34')).toBe(754);
    expect(parseDurationString('1:02:03')).toBe(3723);
  });

  it('extracts chapters from show notes timestamps', () => {
    const notes = `
      00:00 Welcome & Intro
      (05:30) CachyOS Kernel Optimizations
      1:02:15 - Q&A and Wrap Up
    `;
    const chapters = extractChaptersFromDescription(notes);
    expect(chapters).toHaveLength(3);
    expect(chapters[0]).toEqual({ startTime: 0, title: 'Welcome & Intro' });
    expect(chapters[1]).toEqual({ startTime: 330, title: 'CachyOS Kernel Optimizations' });
    expect(chapters[2]).toEqual({ startTime: 3735, title: 'Q&A and Wrap Up' });
  });

  it('sanitizes unsafe HTML and converts timestamps to seek buttons', () => {
    const dirty = `<p>Jump to 12:34 for news <script>alert(1)</script><a href="https://example.com" onclick="evil()">Link</a></p>`;
    const clean = sanitizeShowNotes(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('data-seek-seconds="754"');
    expect(clean).toContain('href="https://example.com"');
  });
});

describe('RSS Parser & OPML Import/Export', () => {
  const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
    <channel>
      <title>CachyCast</title>
      <itunes:author>Ben</itunes:author>
      <description>A show about Linux &amp; Audio</description>
      <itunes:image href="https://example.com/art.jpg" />
      <itunes:category text="Technology" />
      <item>
        <title>Episode 1: Getting Started</title>
        <guid>ep-1</guid>
        <pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate>
        <itunes:duration>45:30</itunes:duration>
        <itunes:season>1</itunes:season>
        <itunes:episode>1</itunes:episode>
        <description>00:00 Intro\n10:00 Deep Dive</description>
        <enclosure url="https://example.com/ep1.mp3" length="42000000" type="audio/mpeg" />
      </item>
    </channel>
  </rss>`;

  it('parses RSS 2.0 + iTunes metadata + chapters', () => {
    const parsed = parsePodcastRss(sampleRss, 'https://example.com/feed.xml');
    expect(parsed.podcast.title).toBe('CachyCast');
    expect(parsed.podcast.author).toBe('Ben');
    expect(parsed.podcast.artworkUrl).toBe('https://example.com/art.jpg');
    expect(parsed.podcast.categories).toContain('Technology');
    expect(parsed.episodes).toHaveLength(1);
    expect(parsed.episodes[0].duration).toBe(2730);
    expect(parsed.episodes[0].season).toBe(1);
    expect(parsed.episodes[0].chapters).toHaveLength(2);
  });

  it('round-trips subscriptions through OPML 2.0', () => {
    const parsed = parsePodcastRss(sampleRss, 'https://example.com/feed.xml');
    const opml = exportPodcastsToOpml([parsed.podcast]);
    expect(opml).toContain('opml version="2.0"');
    const imported = parseOpml(opml);
    expect(imported).toHaveLength(1);
    expect(imported[0].feedUrl).toBe('https://example.com/feed.xml');
    expect(imported[0].title).toBe('CachyCast');
  });
});

describe('Multi-Device Sync Merge', () => {
  it('merges playback progress and keeps latest updatedAt per episode while preserving local sync credentials', () => {
    const localSettings = {
      ...createDefaultSettings('CachyOS Laptop'),
      syncEnabled: true,
      syncServerUrl: 'http://192.168.1.50:8787',
      syncToken: 'secret-token',
      playbackSpeed: 1.5,
      updatedAt: 1000,
    };
    const remoteSettings = {
      ...createDefaultSettings('Android Phone'),
      syncEnabled: false,
      syncServerUrl: 'http://other',
      syncToken: 'other-token',
      playbackSpeed: 1.75,
      updatedAt: 2000,
    };

    const local: SyncPayload = {
      version: 1,
      exportedAt: 1000,
      deviceName: 'CachyOS Laptop',
      podcasts: [],
      episodeStates: [
        { id: 'ep1', podcastId: 'p1', position: 120, played: false, starred: false, archived: false, updatedAt: 1000 },
        { id: 'ep2', podcastId: 'p1', position: 300, played: false, starred: true, archived: false, updatedAt: 3000 },
      ],
      queue: ['ep2'],
      queueUpdatedAt: 3000,
      bookmarks: [],
      settings: localSettings,
      stats: { ...createDefaultStats(), totalListeningSeconds: 500, episodesCompleted: 2 },
    };

    const remote: SyncPayload = {
      version: 1,
      exportedAt: 2000,
      deviceName: 'Android Phone',
      podcasts: [],
      episodeStates: [
        { id: 'ep1', podcastId: 'p1', position: 480, played: true, starred: false, archived: false, updatedAt: 2500 },
        { id: 'ep2', podcastId: 'p1', position: 50, played: false, starred: false, archived: false, updatedAt: 1500 },
      ],
      queue: ['ep1'],
      queueUpdatedAt: 2000,
      bookmarks: [],
      settings: remoteSettings,
      stats: { ...createDefaultStats(), totalListeningSeconds: 900, episodesCompleted: 1 },
    };

    const merged = mergeSyncPayloads(local, remote);
    const ep1 = merged.episodeStates.find((e) => e.id === 'ep1');
    const ep2 = merged.episodeStates.find((e) => e.id === 'ep2');
    expect(ep1?.position).toBe(480);
    expect(ep1?.played).toBe(true);
    expect(ep2?.position).toBe(300);
    expect(ep2?.starred).toBe(true);
    expect(merged.queue).toEqual(['ep2']);
    expect(merged.settings.playbackSpeed).toBe(1.75);
    expect(merged.settings.syncToken).toBe('secret-token');
    expect(merged.settings.deviceName).toBe('CachyOS Laptop');
    expect(merged.stats.totalListeningSeconds).toBe(900);
    expect(merged.stats.episodesCompleted).toBe(2);
  });

  it('honors unsubscribe deletion tombstones and active episode handoff between Phone and PC', () => {
    const podA = {
      id: 'pod_a',
      feedUrl: 'https://example.com/a.xml',
      title: 'Show A',
      author: 'Host A',
      description: '',
      artworkUrl: '',
      categories: [],
      subscribedAt: 1000,
      lastRefreshedAt: 1000,
      latestEpisodeDate: 1000,
      settings: { ...DEFAULT_PODCAST_SETTINGS },
      updatedAt: 1000,
    };

    const pcLocal: SyncPayload = {
      version: 1,
      exportedAt: 1000,
      deviceName: 'CachyOS Desktop',
      currentEpisodeId: 'ep_old',
      currentEpisodeUpdatedAt: 1500,
      podcasts: [podA],
      deletedPodcastIds: {},
      episodeStates: [],
      queue: [],
      queueUpdatedAt: 1000,
      bookmarks: [],
      deletedBookmarkIds: {},
      settings: createDefaultSettings('CachyOS Desktop'),
      stats: createDefaultStats(),
    };

    const phoneRemote: SyncPayload = {
      version: 1,
      exportedAt: 3000,
      deviceName: 'Android Phone',
      currentEpisodeId: 'ep_phone_active',
      currentEpisodeTitle: 'Episode from Phone',
      currentEpisodeUpdatedAt: 3000,
      podcasts: [],
      deletedPodcastIds: { pod_a: 2500 }, // Unsubscribed on phone AFTER PC's podA.updatedAt (1000)
      episodeStates: [],
      queue: [],
      queueUpdatedAt: 1000,
      bookmarks: [],
      deletedBookmarkIds: {},
      settings: createDefaultSettings('Android Phone'),
      stats: createDefaultStats(),
    };

    const merged = mergeSyncPayloads(pcLocal, phoneRemote);
    expect(merged.podcasts).toHaveLength(0);
    expect(merged.deletedPodcastIds?.pod_a).toBe(2500);
    expect(merged.currentEpisodeId).toBe('ep_phone_active');
    expect(merged.currentEpisodeTitle).toBe('Episode from Phone');
  });

  it('encodes and decodes pairing codes and QR URLs cleanly', () => {
    const code = encodePairingCode('http://192.168.1.50:8787/', 'my-secret-token');
    expect(code.startsWith('spoolwire-pair:')).toBe(true);
    expect(decodePairingCode(code)).toEqual({
      serverUrl: 'http://192.168.1.50:8787',
      syncToken: 'my-secret-token',
    });
    expect(
      decodePairingCode(`http://192.168.1.50:5173/?pair=${encodeURIComponent(code)}`)
    ).toEqual({
      serverUrl: 'http://192.168.1.50:8787',
      syncToken: 'my-secret-token',
    });
  });
});
