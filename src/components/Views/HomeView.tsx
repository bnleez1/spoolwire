import React from 'react';
import {
  Play,
  Compass,
  Plus,
  RefreshCw,
  Clock,
  Sparkles,
  Headphones,
  Download,
  BarChart3,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { EpisodeRow } from '../Shared/EpisodeRow';
import { formatDurationHuman } from '../../utils/format';
import { APP_BUILD_INFO } from '../../utils/buildInfo';

export const HomeView: React.FC = () => {
  const podcasts = usePodcastStore((s) => s.podcasts);
  const episodes = usePodcastStore((s) => s.episodes);
  const stats = usePodcastStore((s) => s.stats);
  const isRefreshing = usePodcastStore((s) => s.isRefreshing);
  const refreshAllPodcasts = usePodcastStore((s) => s.refreshAllPodcasts);
  const setActiveTab = usePodcastStore((s) => s.setActiveTab);
  const setAddFeedOpen = usePodcastStore((s) => s.setAddFeedOpen);
  const playEpisode = usePodcastStore((s) => s.playEpisode);

  const podcastCount = Object.keys(podcasts).length;
  const allEpisodes = Object.values(episodes).filter((e) => !e.archived);

  const inProgress = allEpisodes
    .filter((e) => !e.played && e.position > 10)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  const recentReleases = allEpisodes
    .filter((e) => !e.played)
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, 25);

  const totalSaved = stats.timeSavedBySpeedSeconds + stats.timeSavedByTrimSilenceSeconds;

  return (
    <div className="p-4 md:p-7 max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Home</h1>
            <span
              title={APP_BUILD_INFO.fullLabel}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              {APP_BUILD_INFO.label}
            </span>
          </div>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {podcastCount > 0
              ? `${podcastCount} subscription${podcastCount === 1 ? '' : 's'} · ${recentReleases.length} unplayed`
              : 'Welcome to Spoolwire — your cross-platform podcast studio'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('downloads')}
            className="md:hidden p-2.5 rounded-xl border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
            title="Downloads"
          >
            <Download size={17} />
          </button>
          <button
            onClick={() => setActiveTab('stats')}
            className="md:hidden p-2.5 rounded-xl border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
            title="Stats"
          >
            <BarChart3 size={17} />
          </button>
          <button
            onClick={() => void refreshAllPodcasts(false)}
            disabled={isRefreshing || podcastCount === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => setAddFeedOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Plus size={15} />
            Add Feed
          </button>
        </div>
      </div>

      {/* Empty State Onboarding */}
      {podcastCount === 0 && (
        <div
          className="rounded-3xl p-8 md:p-10 border text-center space-y-5"
          style={{
            background: 'linear-gradient(145deg, var(--bg-secondary), var(--bg-elevated))',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div
            className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-white shadow-lg"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Headphones size={30} />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="text-xl md:text-2xl font-bold">Start building your podcast library</h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Search millions of shows in Discover, paste any RSS feed URL, or import your existing OPML
              subscriptions from Pocket Casts, AntennaPod, Overcast, or Apple Podcasts.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setActiveTab('discover')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold text-white shadow cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Compass size={17} />
              Browse Discover
            </button>
            <button
              onClick={() => setAddFeedOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Plus size={17} />
              Import OPML / RSS URL
            </button>
          </div>
        </div>
      )}

      {/* Quick Stats Strip */}
      {podcastCount > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div
            className="rounded-2xl p-4 border"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Clock size={13} /> Listened
            </div>
            <div className="text-lg md:text-xl font-bold mt-1">
              {formatDurationHuman(stats.totalListeningSeconds)}
            </div>
          </div>
          <div
            className="rounded-2xl p-4 border"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Sparkles size={13} /> Time Saved
            </div>
            <div className="text-lg md:text-xl font-bold mt-1" style={{ color: 'var(--accent-text)' }}>
              {formatDurationHuman(totalSaved)}
            </div>
          </div>
          <div
            className="rounded-2xl p-4 border"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Headphones size={13} /> Completed
            </div>
            <div className="text-lg md:text-xl font-bold mt-1">{stats.episodesCompleted}</div>
          </div>
        </div>
      )}

      {/* Continue Listening */}
      {inProgress.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Continue Listening</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {inProgress.map((ep) => {
              const pod = podcasts[ep.podcastId];
              const pct = ep.duration > 0 ? Math.min(100, (ep.position / ep.duration) * 100) : 0;
              return (
                <div
                  key={ep.id}
                  onClick={() => void playEpisode(ep.id)}
                  className="flex items-center gap-3 p-3 rounded-2xl border transition-colors hover:brightness-110 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <img
                    src={ep.artworkUrl || pod?.artworkUrl}
                    alt={ep.title}
                    className="w-14 h-14 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--accent-text)' }}>
                      {pod?.title}
                    </div>
                    <div className="text-sm font-semibold truncate">{ep.title}</div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                        />
                      </div>
                      <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {formatDurationHuman(Math.max(0, ep.duration - ep.position))} left
                      </span>
                    </div>
                  </div>
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Play size={15} className="ml-0.5" />
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* New Releases */}
      {recentReleases.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Latest Episodes</h2>
            <button
              onClick={() => setActiveTab('filters')}
              className="text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--accent-text)' }}
            >
              View all filters
            </button>
          </div>
          <div className="space-y-2.5">
            {recentReleases.map((ep) => (
              <EpisodeRow key={ep.id} episode={ep} podcast={podcasts[ep.podcastId]} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
