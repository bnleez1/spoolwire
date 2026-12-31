import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  ListMusic,
  Volume2,
  VolumeX,
  Moon,
  Sparkles,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatTime } from '../../utils/format';

export const MiniPlayer: React.FC = () => {
  const currentEpisodeId = usePodcastStore((s) => s.currentEpisodeId);
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const isPlaying = usePodcastStore((s) => s.isPlaying);
  const isBuffering = usePodcastStore((s) => s.isBuffering);
  const currentTime = usePodcastStore((s) => s.currentTime);
  const duration = usePodcastStore((s) => s.duration);
  const settings = usePodcastStore((s) => s.settings);
  const queue = usePodcastStore((s) => s.queue);
  const sleepTimer = usePodcastStore((s) => s.sleepTimer);
  const trimSilenceActive = usePodcastStore((s) => s.trimSilenceActive);
  const getEffectivePlaybackSettings = usePodcastStore((s) => s.getEffectivePlaybackSettings);

  const togglePlayPause = usePodcastStore((s) => s.togglePlayPause);
  const skipForward = usePodcastStore((s) => s.skipForward);
  const skipBackward = usePodcastStore((s) => s.skipBackward);
  const seekTo = usePodcastStore((s) => s.seekTo);
  const setVolume = usePodcastStore((s) => s.setVolume);
  const setFullPlayerOpen = usePodcastStore((s) => s.setFullPlayerOpen);
  const setQueueOpen = usePodcastStore((s) => s.setQueueOpen);
  const isQueueOpen = usePodcastStore((s) => s.isQueueOpen);

  if (!currentEpisodeId) return null;
  const episode = episodes[currentEpisodeId];
  if (!episode) return null;
  const podcast = podcasts[episode.podcastId];
  const eff = getEffectivePlaybackSettings(episode.podcastId);
  const artwork = episode.artworkUrl || podcast?.artworkUrl;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="relative shrink-0 border-t backdrop-blur-xl z-30"
      style={{
        backgroundColor: 'var(--player-bg)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Slim progress indicator bar on mobile */}
      <div className="md:hidden h-0.5 w-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
        <div
          className="h-full transition-all duration-150"
          style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-3 md:px-5 h-16 md:h-20">
        {/* Left: Artwork + Track Info (click opens FullPlayer) */}
        <button
          onClick={() => setFullPlayerOpen(true)}
          className="flex items-center gap-3 min-w-0 flex-1 md:flex-initial md:w-72 text-left cursor-pointer group"
        >
          <div className="relative shrink-0">
            {artwork ? (
              <img
                src={artwork}
                alt={episode.title}
                className="w-11 h-11 md:w-12 md:h-12 rounded-xl object-cover shadow"
              />
            ) : (
              <div
                className="w-11 h-11 md:w-12 md:h-12 rounded-xl flex items-center justify-center text-xs font-bold"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                POD
              </div>
            )}
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-black/70 text-white hidden md:flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <ChevronUp size={13} />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {episode.title}
            </div>
            <div className="text-xs truncate flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span className="truncate">{podcast?.title || 'Podcast'}</span>
              {trimSilenceActive && (
                <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 rounded-full bg-emerald-500/20 text-emerald-300">
                  <Sparkles size={9} /> Trimming
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Center: Playback controls + desktop scrub bar */}
        <div className="flex flex-col items-center gap-1.5 md:flex-1 md:max-w-xl">
          <div className="flex items-center gap-2 md:gap-4">
            <button
              onClick={skipBackward}
              title={`Rewind ${settings.skipBackwardSeconds}s`}
              className="relative p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCcw size={19} />
              <span className="text-[9px] font-bold absolute -bottom-1 right-0">
                {settings.skipBackwardSeconds}
              </span>
            </button>

            <button
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {isBuffering ? (
                <Loader2 size={20} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={20} />
              ) : (
                <Play size={20} className="ml-0.5" />
              )}
            </button>

            <button
              onClick={skipForward}
              title={`Forward ${settings.skipForwardSeconds}s`}
              className="relative p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCw size={19} />
              <span className="text-[9px] font-bold absolute -bottom-1 right-0">
                {settings.skipForwardSeconds}
              </span>
            </button>
          </div>

          {/* Desktop scrub bar */}
          <div className="hidden md:flex items-center gap-2.5 w-full">
            <span className="text-[11px] tabular-nums w-11 text-right" style={{ color: 'var(--text-muted)' }}>
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={1}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="wc-range flex-1"
            />
            <span className="text-[11px] tabular-nums w-11" style={{ color: 'var(--text-muted)' }}>
              -{formatTime(Math.max(0, duration - currentTime))}
            </span>
          </div>
        </div>

        {/* Right: Speed, Sleep Timer, Volume, Queue (Desktop) */}
        <div className="hidden md:flex items-center justify-end gap-2.5 w-72">
          <button
            onClick={() => setFullPlayerOpen(true)}
            title="Playback speed & audio effects"
            className="px-2 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: eff.speed !== 1 || eff.voiceBoost || eff.trimSilence !== 'off' ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            {eff.speed.toFixed(2).replace(/\.00$/, '')}x
          </button>

          {sleepTimer.active && (
            <button
              onClick={() => setFullPlayerOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
            >
              <Moon size={13} />
              {sleepTimer.mode === 'duration'
                ? formatTime(sleepTimer.remainingSeconds)
                : sleepTimer.mode === 'end_of_episode'
                ? 'End Ep'
                : 'End Ch'}
            </button>
          )}

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void setVolume(settings.volume > 0 ? 0 : 1)}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {settings.volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={settings.volume}
              onChange={(e) => void setVolume(Number(e.target.value))}
              className="wc-range w-20"
            />
          </div>

          <button
            onClick={() => setQueueOpen(!isQueueOpen)}
            title="Up Next Queue"
            className="relative p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            style={{
              color: isQueueOpen ? 'var(--accent)' : 'var(--text-secondary)',
              backgroundColor: isQueueOpen ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <ListMusic size={18} />
            {queue.length > 0 && (
              <span
                className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {queue.length}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
