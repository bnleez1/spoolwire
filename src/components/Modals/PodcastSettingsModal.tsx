import React from 'react';
import { X, RotateCcw } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import {
  DEFAULT_PODCAST_SETTINGS,
  type AutoQueueMode,
  type TrimSilenceLevel,
} from '../../types/podcast';

export const PodcastSettingsModal: React.FC = () => {
  const podcastId = usePodcastStore((s) => s.podcastSettingsModalId);
  const close = usePodcastStore((s) => s.openPodcastSettingsModal);
  const podcast = usePodcastStore((s) => (podcastId ? s.podcasts[podcastId] : null));
  const globalSettings = usePodcastStore((s) => s.settings);
  const updatePodcastSettings = usePodcastStore((s) => s.updatePodcastSettings);

  if (!podcastId || !podcast) return null;

  const ps = podcast.settings;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => close(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 h-16 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0 pr-2">
            <h3 className="font-bold text-base truncate">Podcast Settings</h3>
            <p className="text-xs truncate" style={{ color: 'var(--accent-text)' }}>
              {podcast.title}
            </p>
          </div>
          <button
            onClick={() => close(null)}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Custom Playback Speed */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold">Custom Playback Speed</label>
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={ps.playbackSpeed !== null}
                  onChange={(e) =>
                    void updatePodcastSettings(podcast.id, {
                      playbackSpeed: e.target.checked ? globalSettings.playbackSpeed : null,
                    })
                  }
                  className="accent-indigo-500"
                />
                Override ({ps.playbackSpeed !== null ? `${ps.playbackSpeed.toFixed(2)}x` : `Global ${globalSettings.playbackSpeed}x`})
              </label>
            </div>
            {ps.playbackSpeed !== null && (
              <input
                type="range"
                min={0.5}
                max={3.0}
                step={0.05}
                value={ps.playbackSpeed}
                onChange={(e) =>
                  void updatePodcastSettings(podcast.id, { playbackSpeed: Number(e.target.value) })
                }
                className="wc-range w-full"
              />
            )}
          </div>

          {/* Trim Silence Override */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">Trim Silence Override</label>
            <select
              value={ps.trimSilence ?? 'inherit'}
              onChange={(e) =>
                void updatePodcastSettings(podcast.id, {
                  trimSilence:
                    e.target.value === 'inherit' ? null : (e.target.value as TrimSilenceLevel),
                })
              }
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="inherit">Use Global ({globalSettings.trimSilence})</option>
              <option value="off">Off</option>
              <option value="mild">Mild</option>
              <option value="medium">Medium</option>
              <option value="aggressive">Aggressive</option>
            </select>
          </div>

          {/* Voice Boost Override */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">Voice Boost Override</label>
            <select
              value={ps.voiceBoost === null ? 'inherit' : ps.voiceBoost ? 'on' : 'off'}
              onChange={(e) =>
                void updatePodcastSettings(podcast.id, {
                  voiceBoost: e.target.value === 'inherit' ? null : e.target.value === 'on',
                })
              }
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="inherit">
                Use Global ({globalSettings.voiceBoost ? 'On' : 'Off'})
              </option>
              <option value="on">Always On for this show</option>
              <option value="off">Always Off for this show</option>
            </select>
          </div>

          {/* Intro & Outro Skip */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1">Skip Intro (sec)</label>
              <input
                type="number"
                min={0}
                max={600}
                value={ps.introSkipSeconds}
                onChange={(e) =>
                  void updatePodcastSettings(podcast.id, {
                    introSkipSeconds: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Skip Outro (sec)</label>
              <input
                type="number"
                min={0}
                max={600}
                value={ps.outroSkipSeconds}
                onChange={(e) =>
                  void updatePodcastSettings(podcast.id, {
                    outroSkipSeconds: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          {/* Auto Queue */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">Auto-Add New Episodes to Queue</label>
            <select
              value={ps.autoAddToQueue ?? 'inherit'}
              onChange={(e) =>
                void updatePodcastSettings(podcast.id, {
                  autoAddToQueue:
                    e.target.value === 'inherit' ? null : (e.target.value as AutoQueueMode),
                })
              }
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="inherit">Use Global ({globalSettings.autoAddToQueue})</option>
              <option value="off">Off</option>
              <option value="play_next">Play Next (Top of Queue)</option>
              <option value="play_last">Add to Bottom of Queue</option>
            </select>
          </div>

          {/* Auto Download */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">Auto-Download New Episodes</label>
            <select
              value={ps.autoDownload === null ? 'inherit' : ps.autoDownload ? 'on' : 'off'}
              onChange={(e) =>
                void updatePodcastSettings(podcast.id, {
                  autoDownload: e.target.value === 'inherit' ? null : e.target.value === 'on',
                })
              }
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="inherit">
                Use Global ({globalSettings.autoDownloadMode})
              </option>
              <option value="on">Always Auto-Download</option>
              <option value="off">Never Auto-Download</option>
            </select>
          </div>

          {/* Notifications */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">New Episode Notifications</label>
            <select
              value={
                ps.notificationsEnabled === null
                  ? 'inherit'
                  : ps.notificationsEnabled
                  ? 'on'
                  : 'off'
              }
              onChange={(e) =>
                void updatePodcastSettings(podcast.id, {
                  notificationsEnabled:
                    e.target.value === 'inherit' ? null : e.target.value === 'on',
                })
              }
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="inherit">
                Use Global ({globalSettings.notificationsEnabled ? 'On' : 'Off'})
              </option>
              <option value="on">Notify for new episodes</option>
              <option value="off">Muted</option>
            </select>
          </div>
        </div>

        <div
          className="flex items-center justify-between px-5 py-3.5 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            onClick={() => void updatePodcastSettings(podcast.id, { ...DEFAULT_PODCAST_SETTINGS })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw size={13} /> Reset to Global
          </button>
          <button
            onClick={() => close(null)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
