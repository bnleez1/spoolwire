import React from 'react';
import { Clock, Zap, Sparkles, CheckCircle2, RotateCcw } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatDurationHuman } from '../../utils/format';

export const StatsView: React.FC = () => {
  const stats = usePodcastStore((s) => s.stats);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const resetStats = usePodcastStore((s) => s.resetStats);

  const topPodcasts = Object.entries(stats.perPodcastSeconds)
    .map(([podcastId, seconds]) => ({ podcast: podcasts[podcastId], podcastId, seconds }))
    .filter((item) => item.seconds > 5)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 8);

  const maxSec = topPodcasts[0]?.seconds || 1;

  return (
    <div className="p-4 md:p-7 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Listening Stats</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Tracking since {new Date(stats.startedAt).toLocaleDateString()}
          </p>
        </div>
        <button
          onClick={() => {
            if (window.confirm('Reset all listening statistics?')) {
              void resetStats();
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <RotateCcw size={13} /> Reset Stats
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Listening Time',
            value: formatDurationHuman(stats.totalListeningSeconds),
            icon: <Clock size={18} />,
          },
          {
            label: 'Saved by Variable Speed',
            value: formatDurationHuman(stats.timeSavedBySpeedSeconds),
            icon: <Zap size={18} />,
          },
          {
            label: 'Saved by Trim Silence',
            value: formatDurationHuman(stats.timeSavedByTrimSilenceSeconds),
            icon: <Sparkles size={18} />,
          },
          {
            label: 'Episodes Completed',
            value: String(stats.episodesCompleted),
            icon: <CheckCircle2 size={18} />,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl p-5 border space-y-2"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent-text)' }}>
              {card.icon}
              {card.label}
            </div>
            <div className="text-2xl font-bold">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Top Podcasts */}
      <div
        className="rounded-3xl p-5 md:p-6 border space-y-4"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
      >
        <h2 className="text-base font-bold">Top Podcasts by Listening Time</h2>
        {topPodcasts.length === 0 ? (
          <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>
            Start listening to episodes to build your breakdown.
          </p>
        ) : (
          <div className="space-y-3">
            {topPodcasts.map((item) => (
              <div key={item.podcastId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="truncate">{item.podcast?.title || 'Unknown Podcast'}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{formatDurationHuman(item.seconds)}</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(4, (item.seconds / maxSec) * 100)}%`,
                      backgroundColor: 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
