import React, { useEffect } from 'react';
import { Radio } from 'lucide-react';
import { Sidebar } from './components/Layout/Sidebar';
import { MobileNav } from './components/Layout/MobileNav';
import { MiniPlayer } from './components/Player/MiniPlayer';
import { FullPlayer } from './components/Player/FullPlayer';
import { QueueDrawer } from './components/Player/QueueDrawer';
import { HomeView } from './components/Views/HomeView';
import { LibraryView } from './components/Views/LibraryView';
import { PodcastDetailView } from './components/Views/PodcastDetailView';
import { DiscoverView } from './components/Views/DiscoverView';
import { FiltersView } from './components/Views/FiltersView';
import { DownloadsView } from './components/Views/DownloadsView';
import { StatsView } from './components/Views/StatsView';
import { SettingsView } from './components/Views/SettingsView';
import { PodcastSettingsModal } from './components/Modals/PodcastSettingsModal';
import { EpisodeDetailModal } from './components/Modals/EpisodeDetailModal';
import { AddFeedModal } from './components/Modals/AddFeedModal';
import { usePodcastStore } from './store/usePodcastStore';
import { APP_BUILD_INFO } from './utils/buildInfo';

export const App: React.FC = () => {
  const init = usePodcastStore((s) => s.init);
  const initialized = usePodcastStore((s) => s.initialized);
  const activeTab = usePodcastStore((s) => s.activeTab);
  const selectedPodcastId = usePodcastStore((s) => s.selectedPodcastId);
  const deviceName = usePodcastStore((s) => s.settings.deviceName);
  const toasts = usePodcastStore((s) => s.toasts);
  const dismissToast = usePodcastStore((s) => s.dismissToast);

  useEffect(() => {
    void init();
  }, [init]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const state = usePodcastStore.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        void state.togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        state.skipForward();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        state.skipBackward();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        void state.setVolume(Math.min(1, state.settings.volume + 0.08));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        void state.setVolume(Math.max(0, state.settings.volume - 0.08));
      } else if (e.key === ']') {
        const eff = state.getEffectivePlaybackSettings(
          state.currentEpisodeId ? state.episodes[state.currentEpisodeId]?.podcastId : null
        );
        void state.setPlaybackSpeed(eff.speed + 0.1);
      } else if (e.key === '[') {
        const eff = state.getEffectivePlaybackSettings(
          state.currentEpisodeId ? state.episodes[state.currentEpisodeId]?.podcastId : null
        );
        void state.setPlaybackSpeed(eff.speed - 0.1);
      } else if (e.key.toLowerCase() === 'm') {
        void state.setVolume(state.settings.volume > 0 ? 0 : 1);
      } else if (e.key.toLowerCase() === 'q') {
        state.setQueueOpen(!state.isQueueOpen);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!initialized) {
    return (
      <div
        className="h-full w-full flex items-center justify-center text-sm font-semibold"
        style={{ backgroundColor: 'var(--bg-primary)', color: 'var(--text-secondary)' }}
      >
        Loading Spoolwire...
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col safe-top" style={{ backgroundColor: 'var(--bg-primary)' }}>
      {/* Persistent Top App Brand Bar */}
      <header
        className="flex items-center justify-between gap-3 px-4 md:px-5 h-12 border-b shrink-0 select-none"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-sm"
            style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))' }}
          >
            <Radio size={15} />
          </div>
          <span className="font-bold text-sm md:text-base tracking-tight truncate">Spoolwire</span>
          <span
            title={APP_BUILD_INFO.fullLabel}
            className="px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            {APP_BUILD_INFO.label}
          </span>
        </div>
        <span
          className="text-[11px] truncate hidden sm:inline"
          style={{ color: 'var(--text-muted)' }}
        >
          {deviceName}
        </span>
      </header>

      {/* Body: Sidebar + Main Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar />

        <main className="flex-1 overflow-y-auto min-w-0">
          {selectedPodcastId ? (
            <PodcastDetailView podcastId={selectedPodcastId} />
          ) : activeTab === 'home' ? (
            <HomeView />
          ) : activeTab === 'library' ? (
            <LibraryView />
          ) : activeTab === 'discover' ? (
            <DiscoverView />
          ) : activeTab === 'filters' ? (
            <FiltersView />
          ) : activeTab === 'downloads' ? (
            <DownloadsView />
          ) : activeTab === 'stats' ? (
            <StatsView />
          ) : (
            <SettingsView />
          )}
        </main>
      </div>

      {/* Persistent Bottom MiniPlayer */}
      <MiniPlayer />

      {/* Mobile Bottom Navigation */}
      <MobileNav />

      {/* Overlays & Modals */}
      <FullPlayer />
      <QueueDrawer />
      <PodcastSettingsModal />
      <EpisodeDetailModal />
      <AddFeedModal />

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              onClick={() => dismissToast(t.id)}
              className="pointer-events-auto px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl border cursor-pointer backdrop-blur-md"
              style={{
                backgroundColor:
                  t.type === 'error'
                    ? 'rgba(225, 29, 72, 0.92)'
                    : t.type === 'success'
                    ? 'rgba(16, 185, 129, 0.92)'
                    : 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: t.type === 'info' ? 'var(--text-primary)' : '#ffffff',
              }}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default App;
