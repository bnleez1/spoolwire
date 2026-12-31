import React from 'react';
import {
  Home,
  Library,
  Compass,
  ListFilter,
  Download,
  BarChart3,
  Settings,
  Plus,
  RefreshCw,
  Cloud,
  Radio,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import type { NavTab } from '../../types/podcast';

export const Sidebar: React.FC = () => {
  const activeTab = usePodcastStore((s) => s.activeTab);
  const setActiveTab = usePodcastStore((s) => s.setActiveTab);
  const setAddFeedOpen = usePodcastStore((s) => s.setAddFeedOpen);
  const refreshAllPodcasts = usePodcastStore((s) => s.refreshAllPodcasts);
  const isRefreshing = usePodcastStore((s) => s.isRefreshing);
  const runSync = usePodcastStore((s) => s.runSync);
  const isSyncing = usePodcastStore((s) => s.isSyncing);
  const settings = usePodcastStore((s) => s.settings);
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const queue = usePodcastStore((s) => s.queue);

  const episodeList = Object.values(episodes);
  const unplayedCount = episodeList.filter((e) => !e.played && !e.archived).length;
  const inProgressCount = episodeList.filter((e) => !e.played && e.position > 10).length;
  const downloadedCount = episodeList.filter((e) => e.downloaded).length;

  const badgeForFilters =
    settings.badgeCountMode === 'unplayed'
      ? unplayedCount
      : settings.badgeCountMode === 'in_progress'
      ? inProgressCount
      : settings.badgeCountMode === 'queue'
      ? queue.length
      : 0;

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'home', label: 'Home', icon: <Home size={19} /> },
    { id: 'library', label: 'Podcasts', icon: <Library size={19} />, badge: Object.keys(podcasts).length || undefined },
    { id: 'discover', label: 'Discover', icon: <Compass size={19} /> },
    { id: 'filters', label: 'Filters', icon: <ListFilter size={19} />, badge: badgeForFilters || undefined },
    { id: 'downloads', label: 'Downloads', icon: <Download size={19} />, badge: downloadedCount || undefined },
    { id: 'stats', label: 'Stats', icon: <BarChart3 size={19} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={19} /> },
  ];

  return (
    <aside
      className="hidden md:flex flex-col w-20 lg:w-60 shrink-0 border-r select-none"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Brand header */}
      <div className="flex items-center gap-3 px-4 lg:px-5 h-16 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md"
          style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))' }}
        >
          <Radio size={20} />
        </div>
        <div className="hidden lg:block min-w-0">
          <div className="font-bold text-base tracking-tight truncate">Spoolwire</div>
          <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
            {settings.deviceName}
          </div>
        </div>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 p-2.5 lg:p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              title={item.label}
              className="w-full flex items-center justify-center lg:justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                <span className="hidden lg:inline">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className="hidden lg:inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {item.badge > 999 ? '999+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom quick actions */}
      <div className="p-2.5 lg:p-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          onClick={() => setAddFeedOpen(true)}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Plus size={17} />
          <span className="hidden lg:inline">Add RSS / OPML</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => void refreshAllPodcasts(false)}
            disabled={isRefreshing}
            title="Refresh all podcast feeds"
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            <span className="hidden lg:inline">Refresh</span>
          </button>

          {settings.syncEnabled && (
            <button
              onClick={() => void runSync(false)}
              disabled={isSyncing}
              title="Sync with self-hosted server"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--accent-text)',
              }}
            >
              <Cloud size={14} className={isSyncing ? 'animate-pulse' : ''} />
              <span className="hidden lg:inline">Sync</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
