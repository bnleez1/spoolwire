import { describe, it, expect, vi, beforeEach } from 'vitest';
import { findNextMostRecentEpisode } from '../src/utils/playback';
import {
  createDefaultSettings,
  DEFAULT_PODCAST_SETTINGS,
  type Episode,
  type Podcast,
} from '../src/types/podcast';

vi.mock('../src/services/db', () => ({
  db: {
    saveQueue: vi.fn().mockResolvedValue(undefined),
    saveEpisode: vi.fn().mockResolvedValue(undefined),
    saveStats: vi.fn().mockResolvedValue(undefined),
    saveLastPlayingEpisodeId: vi.fn().mockResolvedValue(undefined),
    saveSyncTombstones: vi.fn().mockResolvedValue(undefined),
    getDownload: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../src/services/audioEngine', () => ({
  audioEngine: {
    init: vi.fn(),
    loadAndPlay: vi.fn().mockResolvedValue(undefined),
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    seek: vi.fn(),
    setSpeed: vi.fn(),
    setVolume: vi.fn(),
    setVoiceBoost: vi.fn(),
    setTrimSilence: vi.fn(),
    setFadeMultiplier: vi.fn(),
    getCurrentTime: vi.fn().mockReturnValue(0),
    getDuration: vi.fn().mockReturnValue(0),
  },
}));

import { usePodcastStore } from '../src/store/usePodcastStore';
import { audioEngine } from '../src/services/audioEngine';

function makePodcast(id: string, title: string): Podcast {
  return {
    id,
    feedUrl: `https://example.com/${id}.xml`,
    title,
    author: 'Host',
    description: '',
    artworkUrl: '',
    categories: [],
    subscribedAt: 1000,
    lastRefreshedAt: 1000,
    latestEpisodeDate: 5000,
    settings: { ...DEFAULT_PODCAST_SETTINGS },
    updatedAt: 1000,
  };
}

function makeEpisode(
  id: string,
  podcastId: string,
  publishedAt: number,
  overrides: Partial<Episode> = {}
): Episode {
  return {
    id,
    podcastId,
    guid: id,
    title: `Episode ${id}`,
    description: '',
    audioUrl: `https://example.com/${id}.mp3`,
    publishedAt,
    duration: 1800,
    chapters: [],
    position: 0,
    played: false,
    starred: false,
    archived: false,
    downloaded: false,
    updatedAt: publishedAt,
    ...overrides,
  };
}

describe('findNextMostRecentEpisode', () => {
  const podA = makePodcast('pod_a', 'Show A');
  const podB = makePodcast('pod_b', 'Show B');
  const podcasts = { [podA.id]: podA, [podB.id]: podB };

  it('picks the next most recent unplayed episode regardless of podcast', () => {
    const episodes: Record<string, Episode> = {
      a3: makeEpisode('a3', 'pod_a', 5000),
      b2: makeEpisode('b2', 'pod_b', 4000),
      a2: makeEpisode('a2', 'pod_a', 3000),
      b1: makeEpisode('b1', 'pod_b', 2000),
    };

    const next = findNextMostRecentEpisode(episodes, 'a3', { podcasts });
    expect(next?.id).toBe('b2');
  });

  it('continues downward in newest-first order when finishing a middle episode', () => {
    const episodes: Record<string, Episode> = {
      ep5: makeEpisode('ep5', 'pod_a', 5000),
      ep4: makeEpisode('ep4', 'pod_b', 4000),
      ep3: makeEpisode('ep3', 'pod_a', 3000),
      ep2: makeEpisode('ep2', 'pod_b', 2000),
      ep1: makeEpisode('ep1', 'pod_a', 1000),
    };

    const next = findNextMostRecentEpisode(episodes, 'ep3', { podcasts });
    expect(next?.id).toBe('ep2');
  });

  it('falls back to the newest unplayed episode when finishing the oldest episode', () => {
    const episodes: Record<string, Episode> = {
      ep5: makeEpisode('ep5', 'pod_a', 5000),
      ep4: makeEpisode('ep4', 'pod_b', 4000),
      ep1: makeEpisode('ep1', 'pod_a', 1000),
    };

    const next = findNextMostRecentEpisode(episodes, 'ep1', { podcasts });
    expect(next?.id).toBe('ep5');
  });

  it('skips played, archived, and orphaned episodes', () => {
    const episodes: Record<string, Episode> = {
      ep5: makeEpisode('ep5', 'pod_a', 5000),
      ep4: makeEpisode('ep4', 'pod_b', 4000, { played: true }),
      ep3: makeEpisode('ep3', 'pod_a', 3000, { archived: true }),
      ep2: makeEpisode('ep2', 'unsubscribed_pod', 2500),
      ep1: makeEpisode('ep1', 'pod_b', 2000),
    };

    const next = findNextMostRecentEpisode(episodes, 'ep5', { podcasts });
    expect(next?.id).toBe('ep1');
  });

  it('orders episodes with identical publishedAt deterministically without skipping', () => {
    const episodes: Record<string, Episode> = {
      ep_a: makeEpisode('ep_a', 'pod_a', 5000),
      ep_b: makeEpisode('ep_b', 'pod_b', 5000),
      ep_c: makeEpisode('ep_c', 'pod_a', 4000),
    };

    expect(findNextMostRecentEpisode(episodes, 'ep_a', { podcasts })?.id).toBe('ep_b');
    expect(findNextMostRecentEpisode(episodes, 'ep_b', { podcasts })?.id).toBe('ep_c');
  });

  it('honors requireDownloaded when streaming is restricted', () => {
    const episodes: Record<string, Episode> = {
      ep3: makeEpisode('ep3', 'pod_a', 5000, { downloaded: true }),
      ep2: makeEpisode('ep2', 'pod_b', 4000, { downloaded: false }),
      ep1: makeEpisode('ep1', 'pod_a', 3000, { downloaded: true }),
    };

    const next = findNextMostRecentEpisode(episodes, 'ep3', {
      podcasts,
      requireDownloaded: true,
    });
    expect(next?.id).toBe('ep1');
  });

  it('returns null when no other unplayed episodes exist', () => {
    const episodes: Record<string, Episode> = {
      ep1: makeEpisode('ep1', 'pod_a', 5000),
      ep2: makeEpisode('ep2', 'pod_b', 4000, { played: true }),
    };

    expect(findNextMostRecentEpisode(episodes, 'ep1', { podcasts })).toBeNull();
  });
});

describe('usePodcastStore.playNextInQueue auto-queue behavior', () => {
  const podA = makePodcast('pod_a', 'Show A');
  const podB = makePodcast('pod_b', 'Show B');

  beforeEach(() => {
    vi.clearAllMocks();
    usePodcastStore.setState({
      podcasts: { [podA.id]: podA, [podB.id]: podB },
      episodes: {
        ep3: makeEpisode('ep3', 'pod_a', 3000),
        ep2: makeEpisode('ep2', 'pod_b', 2000),
        ep1: makeEpisode('ep1', 'pod_a', 1000),
      },
      queue: [],
      currentEpisodeId: 'ep3',
      isPlaying: true,
      settings: {
        ...createDefaultSettings('Test Device'),
        continuousPlayback: true,
        syncEnabled: false,
      },
      toasts: [],
    });
  });

  it('plays manually queued episodes first before falling back to next most recent', async () => {
    usePodcastStore.setState({ queue: ['ep1'] });

    await usePodcastStore.getState().playNextInQueue();

    expect(usePodcastStore.getState().currentEpisodeId).toBe('ep1');
    expect(audioEngine.loadAndPlay).toHaveBeenCalledWith(
      'https://example.com/ep1.mp3',
      expect.objectContaining({ autoplay: true })
    );
  });

  it('automatically queues and plays the next most recent episode across podcasts when queue is empty', async () => {
    await usePodcastStore.getState().playNextInQueue();

    expect(usePodcastStore.getState().currentEpisodeId).toBe('ep2');
    expect(audioEngine.loadAndPlay).toHaveBeenCalledWith(
      'https://example.com/ep2.mp3',
      expect.objectContaining({ autoplay: true })
    );
  });

  it('pauses when queue is empty and no unplayed episodes remain', async () => {
    usePodcastStore.setState({
      episodes: {
        ep3: makeEpisode('ep3', 'pod_a', 3000),
        ep2: makeEpisode('ep2', 'pod_b', 2000, { played: true }),
      },
      currentEpisodeId: 'ep3',
      queue: [],
    });

    await usePodcastStore.getState().playNextInQueue();

    expect(audioEngine.pause).toHaveBeenCalled();
    expect(audioEngine.loadAndPlay).not.toHaveBeenCalled();
  });
});
