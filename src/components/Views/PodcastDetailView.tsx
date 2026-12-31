import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Sliders,
  RefreshCw,
  CheckCheck,
  Trash2,
  Search,
  ArrowUpDown,
  ExternalLink,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { EpisodeRow } from '../Shared/EpisodeRow';
import { stripHtml } from '../../utils/sanitize';

export const PodcastDetailView: React.FC<{ podcastId: string }> = ({ podcastId }) => {
  const podcast = usePodcastStore((s) => s.podcasts[podcastId]);
  const episodes = usePodcastStore((s) => s.episodes);
  const openPodcast = usePodcastStore((s) => s.openPodcast);
  const refreshPodcast = usePodcastStore((s) => s.refreshPodcast);
  const unsubscribe = usePodcastStore((s) => s.unsubscribe);
  const openPodcastSettingsModal = usePodcastStore((s) => s.openPodcastSettingsModal);
  const updatePodcastSettings = usePodcastStore((s) => s.updatePodcastSettings);
  const markAllPlayedInPodcast = usePodcastStore((s) => s.markAllPlayedInPodcast);

  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const filteredEpisodes = useMemo(() => {
    if (!podcast) return [];
    const q = search.trim().toLowerCase();
    const filter = podcast.settings.episodeFilter;
    const sort = podcast.settings.episodeSort;

    return Object.values(episodes)
      .filter((e) => e.podcastId === podcastId)
      .filter((e) => {
        if (filter === 'unplayed') return !e.played;
        if (filter === 'in_progress') return !e.played && e.position > 10;
        if (filter === 'downloaded') return e.downloaded;
        return true;
      })
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q))
      .sort((a, b) => (sort === 'newest' ? b.publishedAt - a.publishedAt : a.publishedAt - b.publishedAt));
  }, [episodes, podcast, podcastId, search]);

  if (!podcast) return null;

  const hasCustomOverrides =
    podcast.settings.playbackSpeed !== null ||
    podcast.settings.trimSilence !== null ||
    podcast.settings.voiceBoost !== null ||
    podcast.settings.introSkipSeconds > 0 ||
    podcast.settings.outroSkipSeconds > 0;

  return (
    <div className="p-4 md:p-7 max-w-5xl mx-auto space-y-6">
      <button
        onClick={() => openPodcast(null)}
        className="inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
      >
        <ArrowLeft size={17} /> Back
      </button>

      {/* Hero Header */}
      <div
        className="rounded-3xl p-5 md:p-6 border flex flex-col sm:flex-row gap-5"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
      >
        <img
          src={podcast.artworkUrl}
          alt={podcast.title}
          className="w-32 h-32 md:w-40 md:h-40 rounded-2xl object-cover shadow-lg shrink-0 self-center sm:self-start"
        />

        <div className="flex-1 min-w-0 space-y-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold leading-tight">{podcast.title}</h1>
            <p className="text-sm font-medium mt-0.5" style={{ color: 'var(--accent-text)' }}>
              {podcast.author}
            </p>
          </div>

          {podcast.description && (
            <p className="text-xs md:text-sm line-clamp-3 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {stripHtml(podcast.description)}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={() => openPodcastSettingsModal(podcast.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Sliders size={14} />
              Podcast Settings
              {hasCustomOverrides && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />}
            </button>

            <button
              onClick={async () => {
                setRefreshing(true);
                try {
                  await refreshPodcast(podcast.id, false);
                } finally {
                  setRefreshing(false);
                }
              }}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={() => void markAllPlayedInPodcast(podcast.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <CheckCheck size={14} />
              Mark All Played
            </button>

            {podcast.link && (
              <a
                href={podcast.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ExternalLink size={13} /> Website
              </a>
            )}

            <button
              onClick={() => {
                if (window.confirm(`Unsubscribe from "${podcast.title}" and remove its cached downloads?`)) {
                  void unsubscribe(podcast.id);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/25 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 size={14} />
              Unsubscribe
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          className="flex items-center gap-2 flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={15} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search episodes..."
            className="bg-transparent outline-none text-sm flex-1"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}>
          {(['all', 'unplayed', 'in_progress', 'downloaded'] as const).map((f) => (
            <button
              key={f}
              onClick={() => void updatePodcastSettings(podcast.id, { episodeFilter: f })}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer"
              style={{
                backgroundColor: podcast.settings.episodeFilter === f ? 'var(--accent)' : 'transparent',
                color: podcast.settings.episodeFilter === f ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              {f.replace('_', ' ')}
            </button>
          ))}
        </div>

        <button
          onClick={() =>
            void updatePodcastSettings(podcast.id, {
              episodeSort: podcast.settings.episodeSort === 'newest' ? 'oldest' : 'newest',
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <ArrowUpDown size={14} />
          {podcast.settings.episodeSort === 'newest' ? 'Newest First' : 'Oldest First'}
        </button>
      </div>

      {/* Episodes */}
      <div className="space-y-2.5">
        {filteredEpisodes.length === 0 ? (
          <p className="text-center py-10 text-sm" style={{ color: 'var(--text-muted)' }}>
            No episodes match this filter.
          </p>
        ) : (
          filteredEpisodes.map((ep) => (
            <EpisodeRow key={ep.id} episode={ep} podcast={podcast} showPodcastName={false} />
          ))
        )}
      </div>
    </div>
  );
};
