import type { Episode, Podcast } from '../types/podcast';

export interface FindNextEpisodeOptions {
  podcasts?: Record<string, Podcast>;
  requireDownloaded?: boolean;
  excludeIds?: Iterable<string>;
}

/**
 * Sorts episodes newest-first (descending `publishedAt`), with a deterministic
 * tie-breaker on `id` so episodes sharing a timestamp have a stable order.
 */
export function compareEpisodesNewestFirst(a: Episode, b: Episode): number {
  if (b.publishedAt !== a.publishedAt) {
    return b.publishedAt - a.publishedAt;
  }
  return a.id.localeCompare(b.id);
}

/**
 * Finds the next most recent unplayed, non-archived episode across all podcasts
 * after `currentEpisodeId` concludes.
 *
 * Ordering is newest-first (`publishedAt` descending):
 * 1. Picks the next unplayed episode immediately older than `currentEpisodeId`
 *    (or following it in tie-break order if timestamps match).
 * 2. If none are older (e.g. the oldest unplayed episode just finished),
 *    falls back to the most recent unplayed episode overall.
 */
export function findNextMostRecentEpisode(
  episodes: Record<string, Episode>,
  currentEpisodeId: string | null,
  options: FindNextEpisodeOptions = {}
): Episode | null {
  const { podcasts, requireDownloaded = false, excludeIds } = options;
  const excluded = new Set<string>(excludeIds ?? []);
  if (currentEpisodeId) {
    excluded.add(currentEpisodeId);
  }

  const eligible = Object.values(episodes)
    .filter((ep) => {
      if (excluded.has(ep.id)) return false;
      if (ep.played || ep.archived) return false;
      if (podcasts && !podcasts[ep.podcastId]) return false;
      if (requireDownloaded && !ep.downloaded) return false;
      if (!ep.audioUrl && !ep.downloaded) return false;
      return true;
    })
    .sort(compareEpisodesNewestFirst);

  if (eligible.length === 0) return null;

  const currentEpisode = currentEpisodeId ? episodes[currentEpisodeId] : undefined;
  if (!currentEpisode) {
    return eligible[0];
  }

  const nextOlder = eligible.find((ep) => compareEpisodesNewestFirst(currentEpisode, ep) < 0);
  return nextOlder ?? eligible[0];
}
