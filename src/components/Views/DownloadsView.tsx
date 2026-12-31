import React from 'react';
import { HardDrive, Trash2, Loader2, Download } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { EpisodeRow } from '../Shared/EpisodeRow';
import { formatBytes } from '../../utils/format';

export const DownloadsView: React.FC = () => {
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const activeDownloads = usePodcastStore((s) => s.activeDownloads);
  const storageUsage = usePodcastStore((s) => s.storageUsage);
  const clearAllDownloads = usePodcastStore((s) => s.clearAllDownloads);

  const downloaded = Object.values(episodes)
    .filter((e) => e.downloaded)
    .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));

  const activeList = Object.values(activeDownloads);

  return (
    <div className="p-4 md:p-7 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Offline Downloads</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Stored locally for uninterrupted playback without internet
          </p>
        </div>

        {downloaded.length > 0 && (
          <button
            onClick={() => {
              if (window.confirm('Delete all downloaded audio files from this device?')) {
                void clearAllDownloads();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/25 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 size={14} /> Clear All Downloads
          </button>
        )}
      </div>

      {/* Storage Banner */}
      <div
        className="rounded-2xl p-5 border flex items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
          >
            <HardDrive size={22} />
          </div>
          <div>
            <div className="text-lg font-bold">{formatBytes(storageUsage.totalDownloadBytes)}</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {storageUsage.downloadCount} offline episode{storageUsage.downloadCount === 1 ? '' : 's'} cached on this device
            </div>
          </div>
        </div>
      </div>

      {/* Active Downloads */}
      {activeList.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Downloading Now
          </h2>
          {activeList.map((dl) => {
            const ep = episodes[dl.episodeId];
            return (
              <div
                key={dl.episodeId}
                className="p-4 rounded-2xl border space-y-2"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span className="truncate flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin" style={{ color: 'var(--accent)' }} />
                    {ep?.title || 'Episode'}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--accent-text)' }}>
                    {dl.progress}%
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full transition-all"
                    style={{ width: `${dl.progress}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Completed Downloads */}
      {downloaded.length === 0 ? (
        <div
          className="rounded-3xl p-10 border text-center space-y-2"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <Download size={32} className="mx-auto opacity-30" />
          <div className="font-semibold text-sm">No offline episodes yet</div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Tap the download button on any episode or configure Auto-Download in Settings.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {downloaded.map((ep) => (
            <EpisodeRow key={ep.id} episode={ep} podcast={podcasts[ep.podcastId]} />
          ))}
        </div>
      )}
    </div>
  );
};
