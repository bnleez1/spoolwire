import React, { useMemo } from 'react';
import { Sparkles, PlayCircle, Download, Star, History } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { EpisodeRow } from '../Shared/EpisodeRow';
import type { FilterType } from '../../types/podcast';

export const FiltersView: React.FC = () => {
  const activeFilter = usePodcastStore((s) => s.activeFilter);
  const setActiveFilter = usePodcastStore((s) => s.setActiveFilter);
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);

  const tabs: Array<{ id: FilterType; label: string; icon: React.ReactNode }> = [
    { id: 'new_releases', label: 'New Releases', icon: <Sparkles size={14} /> },
    { id: 'in_progress', label: 'In Progress', icon: <PlayCircle size={14} /> },
    { id: 'downloaded', label: 'Downloaded', icon: <Download size={14} /> },
    { id: 'starred', label: 'Starred', icon: <Star size={14} /> },
    { id: 'history', label: 'Played History', icon: <History size={14} /> },
  ];

  const filtered = useMemo(() => {
    const all = Object.values(episodes);
    if (activeFilter === 'new_releases') {
      return all
        .filter((e) => !e.played && !e.archived)
        .sort((a, b) => b.publishedAt - a.publishedAt)
        .slice(0, 60);
    }
    if (activeFilter === 'in_progress') {
      return all
        .filter((e) => !e.played && e.position > 10)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    }
    if (activeFilter === 'downloaded') {
      return all
        .filter((e) => e.downloaded)
        .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
    }
    if (activeFilter === 'starred') {
      return all.filter((e) => e.starred).sort((a, b) => b.publishedAt - a.publishedAt);
    }
    return all
      .filter((e) => e.played)
      .sort((a, b) => (b.playedAt || b.updatedAt) - (a.playedAt || a.updatedAt))
      .slice(0, 60);
  }, [episodes, activeFilter]);

  return (
    <div className="p-4 md:p-7 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Smart Filters</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Dynamic playlists across all your subscribed podcasts
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 border cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-secondary)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div
          className="rounded-3xl p-10 border text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          No episodes in this smart filter yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((ep) => (
            <EpisodeRow key={ep.id} episode={ep} podcast={podcasts[ep.podcastId]} />
          ))}
        </div>
      )}
    </div>
  );
};
