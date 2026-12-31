import React, { useMemo, useState } from 'react';
import {
  Search,
  LayoutGrid,
  Grid3X3,
  List,
  Plus,
  RefreshCw,
  Compass,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import type { LibraryLayout, LibrarySort } from '../../types/podcast';

export const LibraryView: React.FC = () => {
  const podcasts = usePodcastStore((s) => s.podcasts);
  const episodes = usePodcastStore((s) => s.episodes);
  const settings = usePodcastStore((s) => s.settings);
  const isRefreshing = usePodcastStore((s) => s.isRefreshing);
  const updateSettings = usePodcastStore((s) => s.updateSettings);
  const openPodcast = usePodcastStore((s) => s.openPodcast);
  const setAddFeedOpen = usePodcastStore((s) => s.setAddFeedOpen);
  const setActiveTab = usePodcastStore((s) => s.setActiveTab);
  const refreshAllPodcasts = usePodcastStore((s) => s.refreshAllPodcasts);

  const [query, setQuery] = useState('');

  const unplayedByPodcast = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ep of Object.values(episodes)) {
      if (!ep.played && !ep.archived) {
        counts[ep.podcastId] = (counts[ep.podcastId] || 0) + 1;
      }
    }
    return counts;
  }, [episodes]);

  const sortedPodcasts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.values(podcasts).filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.author.toLowerCase().includes(q)
    );

    return list.sort((a, b) => {
      if (settings.librarySort === 'title_asc') return a.title.localeCompare(b.title);
      if (settings.librarySort === 'date_added') return b.subscribedAt - a.subscribedAt;
      if (settings.librarySort === 'unplayed_desc') {
        return (unplayedByPodcast[b.id] || 0) - (unplayedByPodcast[a.id] || 0);
      }
      return (b.latestEpisodeDate || 0) - (a.latestEpisodeDate || 0);
    });
  }, [podcasts, query, settings.librarySort, unplayedByPodcast]);

  const setLayout = (libraryLayout: LibraryLayout) => void updateSettings({ libraryLayout });
  const setSort = (librarySort: LibrarySort) => void updateSettings({ librarySort });

  return (
    <div className="p-4 md:p-7 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Podcasts</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {Object.keys(podcasts).length} subscribed shows
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void refreshAllPodcasts(false)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => setAddFeedOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Plus size={15} /> Add RSS
          </button>
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex items-center gap-2 flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl border"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={16} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter your podcasts..."
            className="bg-transparent outline-none text-sm flex-1"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>

        <select
          value={settings.librarySort}
          onChange={(e) => setSort(e.target.value as LibrarySort)}
          className="px-3 py-2.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="recent_episode">Sort: Latest Episode</option>
          <option value="title_asc">Sort: Name (A–Z)</option>
          <option value="unplayed_desc">Sort: Most Unplayed</option>
          <option value="date_added">Sort: Recently Added</option>
        </select>

        <div
          className="flex items-center p-1 rounded-xl border"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              { id: 'grid', icon: <LayoutGrid size={15} />, label: 'Grid' },
              { id: 'grid_compact', icon: <Grid3X3 size={15} />, label: 'Compact Grid' },
              { id: 'list', icon: <List size={15} />, label: 'List' },
            ] as const
          ).map((l) => (
            <button
              key={l.id}
              onClick={() => setLayout(l.id)}
              title={l.label}
              className="p-1.5 rounded-lg cursor-pointer"
              style={{
                backgroundColor: settings.libraryLayout === l.id ? 'var(--accent)' : 'transparent',
                color: settings.libraryLayout === l.id ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              {l.icon}
            </button>
          ))}
        </div>
      </div>

      {/* Podcast Grid / List */}
      {sortedPodcasts.length === 0 ? (
        <div
          className="rounded-3xl p-10 border text-center space-y-4"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {Object.keys(podcasts).length === 0
              ? 'No subscriptions yet. Discover new shows or import your OPML file.'
              : 'No subscribed podcasts match your search.'}
          </p>
          {Object.keys(podcasts).length === 0 && (
            <button
              onClick={() => setActiveTab('discover')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Compass size={16} /> Explore Discover
            </button>
          )}
        </div>
      ) : settings.libraryLayout === 'list' ? (
        <div className="space-y-2">
          {sortedPodcasts.map((pod) => {
            const unplayed = unplayedByPodcast[pod.id] || 0;
            return (
              <button
                key={pod.id}
                onClick={() => openPodcast(pod.id)}
                className="w-full flex items-center gap-4 p-3 rounded-2xl border text-left transition-colors hover:brightness-110 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
              >
                <img
                  src={pod.artworkUrl}
                  alt={pod.title}
                  className="w-14 h-14 rounded-xl object-cover shrink-0 bg-black/20"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{pod.title}</div>
                  <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                    {pod.author}
                  </div>
                </div>
                {unplayed > 0 && settings.badgeCountMode !== 'off' && (
                  <span
                    className="px-2.5 py-1 rounded-full text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    {unplayed}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className={
            settings.libraryLayout === 'grid_compact'
              ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3'
              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4'
          }
        >
          {sortedPodcasts.map((pod) => {
            const unplayed = unplayedByPodcast[pod.id] || 0;
            return (
              <button
                key={pod.id}
                onClick={() => openPodcast(pod.id)}
                className="group text-left flex flex-col gap-2 cursor-pointer"
              >
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-md border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}>
                  {pod.artworkUrl ? (
                    <img
                      src={pod.artworkUrl}
                      alt={pod.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-sm" style={{ color: 'var(--text-muted)' }}>
                      {pod.title.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  {unplayed > 0 && settings.badgeCountMode !== 'off' && (
                    <span
                      className="absolute top-2 right-2 min-w-6 h-6 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center text-white shadow"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      {unplayed > 99 ? '99+' : unplayed}
                    </span>
                  )}
                </div>
                <div className="px-0.5 min-w-0">
                  <div className="text-xs sm:text-sm font-semibold truncate">{pod.title}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {pod.author}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
