import React from 'react';
import { X, ArrowUp, ArrowDown, Trash2, Play, ListMusic, Sparkles } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatDurationHuman } from '../../utils/format';
import { findNextMostRecentEpisode } from '../../utils/playback';

export const QueueDrawer: React.FC = () => {
  const isQueueOpen = usePodcastStore((s) => s.isQueueOpen);
  const setQueueOpen = usePodcastStore((s) => s.setQueueOpen);
  const queue = usePodcastStore((s) => s.queue);
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const currentEpisodeId = usePodcastStore((s) => s.currentEpisodeId);
  const settings = usePodcastStore((s) => s.settings);

  const playEpisode = usePodcastStore((s) => s.playEpisode);
  const removeFromQueue = usePodcastStore((s) => s.removeFromQueue);
  const moveQueueItem = usePodcastStore((s) => s.moveQueueItem);
  const clearQueue = usePodcastStore((s) => s.clearQueue);

  if (!isQueueOpen) return null;

  const queueItems = queue.map((id) => episodes[id]).filter(Boolean);
  const upcomingQueueItems = queueItems.filter((ep) => ep.id !== currentEpisodeId);
  const autoNextEpisode =
    settings.continuousPlayback && upcomingQueueItems.length === 0
      ? findNextMostRecentEpisode(episodes, currentEpisodeId, { podcasts })
      : null;
  const totalRemainingSec = queueItems.reduce(
    (sum, ep) => sum + Math.max(0, (ep.duration || 0) - ep.position),
    0
  );

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs" onClick={() => setQueueOpen(false)}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full flex flex-col border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <ListMusic size={18} style={{ color: 'var(--accent)' }} />
              Up Next Queue
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {queueItems.length} episode{queueItems.length === 1 ? '' : 's'}
              {totalRemainingSec > 0 ? ` · ${formatDurationHuman(totalRemainingSec)} total` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {queueItems.length > 0 && (
              <button
                onClick={() => void clearQueue()}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              onClick={() => setQueueOpen(false)}
              className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {queueItems.length === 0 && !autoNextEpisode ? (
            <div className="flex flex-col items-center justify-center h-64 text-center px-6">
              <ListMusic size={36} className="mb-3 opacity-30" />
              <div className="font-semibold text-sm">Your queue is empty</div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                Tap the queue icon on any episode or enable Auto-Add to Queue in Settings.
              </p>
            </div>
          ) : (
            <>
              {queueItems.map((ep, idx) => {
                const pod = podcasts[ep.podcastId];
                const isCurrent = ep.id === currentEpisodeId;
                return (
                  <div
                    key={ep.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl border"
                    style={{
                      backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <button
                      onClick={() => void playEpisode(ep.id)}
                      className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                    >
                      <img
                        src={ep.artworkUrl || pod?.artworkUrl}
                        alt={ep.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                        <Play size={14} />
                      </span>
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{ep.title}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {pod?.title} · {formatDurationHuman(ep.duration)}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={() => void moveQueueItem(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        onClick={() => void moveQueueItem(idx, idx + 1)}
                        disabled={idx === queueItems.length - 1}
                        className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        onClick={() => void removeFromQueue(ep.id)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {autoNextEpisode && (() => {
                const pod = podcasts[autoNextEpisode.podcastId];
                return (
                  <div className="pt-2 space-y-2">
                    <div
                      className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Sparkles size={12} style={{ color: 'var(--accent)' }} />
                      Auto-Play Next (Most Recent)
                    </div>
                    <div
                      className="flex items-center gap-3 p-2.5 rounded-xl border border-dashed"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      <button
                        onClick={() => void playEpisode(autoNextEpisode.id)}
                        className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                      >
                        <img
                          src={autoNextEpisode.artworkUrl || pod?.artworkUrl}
                          alt={autoNextEpisode.title}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                          <Play size={14} />
                        </span>
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold truncate">{autoNextEpisode.title}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {pod?.title} · {formatDurationHuman(autoNextEpisode.duration)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
