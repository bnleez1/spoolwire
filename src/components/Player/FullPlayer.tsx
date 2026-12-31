import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Moon,
  Sliders,
  Bookmark as BookmarkIcon,
  ListMusic,
  Star,
  Sparkles,
  Mic,
  Check,
  Trash2,
  Loader2,
  FileText,
  Layers,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatTime } from '../../utils/format';
import { sanitizeShowNotes } from '../../utils/sanitize';
import type { TrimSilenceLevel } from '../../types/podcast';

type DetailTab = 'notes' | 'chapters' | 'bookmarks';

export const FullPlayer: React.FC = () => {
  const isFullPlayerOpen = usePodcastStore((s) => s.isFullPlayerOpen);
  const setFullPlayerOpen = usePodcastStore((s) => s.setFullPlayerOpen);
  const currentEpisodeId = usePodcastStore((s) => s.currentEpisodeId);
  const episodes = usePodcastStore((s) => s.episodes);
  const podcasts = usePodcastStore((s) => s.podcasts);
  const bookmarks = usePodcastStore((s) => s.bookmarks);
  const isPlaying = usePodcastStore((s) => s.isPlaying);
  const isBuffering = usePodcastStore((s) => s.isBuffering);
  const currentTime = usePodcastStore((s) => s.currentTime);
  const duration = usePodcastStore((s) => s.duration);
  const settings = usePodcastStore((s) => s.settings);
  const sleepTimer = usePodcastStore((s) => s.sleepTimer);
  const trimSilenceActive = usePodcastStore((s) => s.trimSilenceActive);
  const getEffectivePlaybackSettings = usePodcastStore((s) => s.getEffectivePlaybackSettings);

  const togglePlayPause = usePodcastStore((s) => s.togglePlayPause);
  const skipForward = usePodcastStore((s) => s.skipForward);
  const skipBackward = usePodcastStore((s) => s.skipBackward);
  const seekTo = usePodcastStore((s) => s.seekTo);
  const setPlaybackSpeed = usePodcastStore((s) => s.setPlaybackSpeed);
  const setVoiceBoost = usePodcastStore((s) => s.setVoiceBoost);
  const setTrimSilence = usePodcastStore((s) => s.setTrimSilence);
  const setSleepTimer = usePodcastStore((s) => s.setSleepTimer);
  const extendSleepTimer = usePodcastStore((s) => s.extendSleepTimer);
  const toggleStarred = usePodcastStore((s) => s.toggleStarred);
  const addBookmark = usePodcastStore((s) => s.addBookmark);
  const deleteBookmark = usePodcastStore((s) => s.deleteBookmark);
  const setQueueOpen = usePodcastStore((s) => s.setQueueOpen);

  const [panel, setPanel] = useState<'none' | 'effects' | 'sleep'>('none');
  const [applyToPodcastOnly, setApplyToPodcastOnly] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>('notes');
  const [bookmarkNote, setBookmarkNote] = useState('');

  const episode = currentEpisodeId ? episodes[currentEpisodeId] : null;
  const podcast = episode ? podcasts[episode.podcastId] : undefined;

  const safeNotesHtml = useMemo(
    () => (episode ? sanitizeShowNotes(episode.description) : ''),
    [episode]
  );

  if (!isFullPlayerOpen || !episode) return null;

  const eff = getEffectivePlaybackSettings(episode.podcastId);
  const epBookmarks = bookmarks.filter((b) => b.episodeId === episode.id);
  const currentChapter = [...episode.chapters]
    .reverse()
    .find((ch) => ch.startTime <= currentTime + 0.5);
  const artwork = currentChapter?.img || episode.artworkUrl || podcast?.artworkUrl;

  const handleNotesClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const seekAttr = target.getAttribute('data-seek-seconds');
    if (seekAttr) {
      seekTo(Number(seekAttr));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col safe-top safe-bottom overflow-hidden"
      style={{ backgroundColor: 'var(--bg-primary)' }}
    >
      {/* Top Bar */}
      <header
        className="flex items-center justify-between px-4 md:px-8 h-14 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          onClick={() => setFullPlayerOpen(false)}
          className="p-2 -ml-2 rounded-xl hover:bg-white/10 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ChevronDown size={22} />
        </button>
        <div className="text-center min-w-0 px-2">
          <div className="text-xs font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--accent-text)' }}>
            {podcast?.title || 'Now Playing'}
          </div>
          {currentChapter && (
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {currentChapter.title}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => void toggleStarred(episode.id)}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
            style={{ color: episode.starred ? '#f59e0b' : 'var(--text-secondary)' }}
          >
            <Star size={19} fill={episode.starred ? '#f59e0b' : 'none'} />
          </button>
          <button
            onClick={() => {
              setFullPlayerOpen(false);
              setQueueOpen(true);
            }}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ListMusic size={19} />
          </button>
        </div>
      </header>

      {/* Main Split Content (Desktop: 2 columns, Mobile: scrollable vertical) */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 md:p-8 max-w-6xl mx-auto w-full">
        {/* Left column: Artwork & Controls */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center gap-5">
          <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-72 md:h-72 rounded-3xl overflow-hidden shadow-2xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            {artwork ? (
              <img src={artwork} alt={episode.title} className="w-full h-full object-cover" />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-2xl font-bold"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
              >
                Spoolwire
              </div>
            )}
          </div>

          <div className="text-center max-w-md">
            <h2 className="text-lg md:text-xl font-bold leading-snug">{episode.title}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              {podcast?.author || podcast?.title}
            </p>
            {trimSilenceActive && (
              <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300">
                <Sparkles size={12} /> Trimming silence
              </span>
            )}
          </div>

          {/* Scrub Bar */}
          <div className="w-full max-w-md space-y-1.5">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={1}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="wc-range w-full"
            />
            <div className="flex justify-between text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <span>{formatTime(currentTime)}</span>
              <span>-{formatTime(Math.max(0, duration - currentTime))}</span>
            </div>
          </div>

          {/* Primary Transport */}
          <div className="flex items-center justify-center gap-6">
            <button
              onClick={skipBackward}
              className="relative p-3 rounded-full hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              <RotateCcw size={26} />
              <span className="text-[10px] font-bold absolute bottom-1 right-1">
                {settings.skipBackwardSeconds}
              </span>
            </button>

            <button
              onClick={() => void togglePlayPause()}
              className="w-16 h-16 rounded-full flex items-center justify-center text-white shadow-xl transition-transform active:scale-95 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {isBuffering ? (
                <Loader2 size={28} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={28} />
              ) : (
                <Play size={28} className="ml-1" />
              )}
            </button>

            <button
              onClick={skipForward}
              className="relative p-3 rounded-full hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              <RotateCw size={26} />
              <span className="text-[10px] font-bold absolute bottom-1 right-1">
                {settings.skipForwardSeconds}
              </span>
            </button>
          </div>

          {/* Secondary Action Strip: Effects, Sleep Timer, Quick Bookmark */}
          <div className="flex items-center gap-2.5 flex-wrap justify-center">
            <button
              onClick={() => setPanel(panel === 'effects' ? 'none' : 'effects')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: panel === 'effects' ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                borderColor: panel === 'effects' ? 'var(--accent)' : 'var(--border-subtle)',
                color: eff.speed !== 1 || eff.voiceBoost || eff.trimSilence !== 'off' ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              <Sliders size={14} />
              {eff.speed.toFixed(2).replace(/\.00$/, '')}x
              {eff.voiceBoost && ' · Boost'}
              {eff.trimSilence !== 'off' && ` · Trim`}
            </button>

            <button
              onClick={() => setPanel(panel === 'sleep' ? 'none' : 'sleep')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: sleepTimer.active || panel === 'sleep' ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                borderColor: sleepTimer.active || panel === 'sleep' ? 'var(--accent)' : 'var(--border-subtle)',
                color: sleepTimer.active ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              <Moon size={14} />
              {sleepTimer.active
                ? sleepTimer.mode === 'duration'
                  ? formatTime(sleepTimer.remainingSeconds)
                  : sleepTimer.mode === 'end_of_episode'
                  ? 'End of Episode'
                  : 'End of Chapter'
                : 'Sleep Timer'}
            </button>

            <button
              onClick={() => void addBookmark(episode.id, `At ${formatTime(currentTime)}`, currentTime)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <BookmarkIcon size={14} />
              Bookmark
            </button>
          </div>

          {/* Inline Audio Effects Drawer */}
          {panel === 'effects' && (
            <div
              className="w-full max-w-md rounded-2xl p-4 border space-y-4"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Playback Effects</span>
                <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={applyToPodcastOnly}
                    onChange={(e) => setApplyToPodcastOnly(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  This podcast only
                </label>
              </div>

              {/* Speed */}
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span style={{ color: 'var(--text-secondary)' }}>Playback Speed</span>
                  <span className="font-bold" style={{ color: 'var(--accent-text)' }}>
                    {eff.speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.05}
                  value={eff.speed}
                  onChange={(e) => void setPlaybackSpeed(Number(e.target.value), applyToPodcastOnly)}
                  className="wc-range w-full"
                />
                <div className="flex justify-between gap-1 mt-2">
                  {[0.8, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5].map((sp) => (
                    <button
                      key={sp}
                      onClick={() => void setPlaybackSpeed(sp, applyToPodcastOnly)}
                      className="flex-1 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: Math.abs(eff.speed - sp) < 0.03 ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: Math.abs(eff.speed - sp) < 0.03 ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Trim Silence */}
              <div>
                <div className="text-xs mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Trim Silence (skip pauses automatically)
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['off', 'mild', 'medium', 'aggressive'] as TrimSilenceLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => void setTrimSilence(lvl, applyToPodcastOnly)}
                      className="py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer"
                      style={{
                        backgroundColor: eff.trimSilence === lvl ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: eff.trimSilence === lvl ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice Boost */}
              <button
                onClick={() => void setVoiceBoost(!eff.voiceBoost, applyToPodcastOnly)}
                className="w-full flex items-center justify-between p-3 rounded-xl border cursor-pointer"
                style={{
                  backgroundColor: eff.voiceBoost ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  borderColor: eff.voiceBoost ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2.5 text-left">
                  <Mic size={16} style={{ color: eff.voiceBoost ? 'var(--accent-text)' : 'var(--text-muted)' }} />
                  <div>
                    <div className="text-xs font-semibold">Voice Boost & Normalization</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Vocal clarity EQ + dynamic volume leveling
                    </div>
                  </div>
                </div>
                {eff.voiceBoost && <Check size={16} style={{ color: 'var(--accent-text)' }} />}
              </button>
            </div>
          )}

          {/* Inline Sleep Timer Drawer */}
          {panel === 'sleep' && (
            <div
              className="w-full max-w-md rounded-2xl p-4 border space-y-3"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Sleep Timer</span>
                {sleepTimer.active && (
                  <button
                    onClick={() => setSleepTimer('off')}
                    className="text-xs text-rose-400 font-semibold cursor-pointer"
                  >
                    Turn Off
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[5, 10, 15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    onClick={() => setSleepTimer('duration', m)}
                    className="py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                  >
                    {m} min
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSleepTimer('end_of_episode')}
                  className="py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      sleepTimer.active && sleepTimer.mode === 'end_of_episode'
                        ? 'var(--accent)'
                        : 'var(--bg-elevated)',
                    color:
                      sleepTimer.active && sleepTimer.mode === 'end_of_episode'
                        ? '#fff'
                        : 'var(--text-primary)',
                  }}
                >
                  End of Episode
                </button>
                <button
                  onClick={() => setSleepTimer('end_of_chapter')}
                  disabled={episode.chapters.length === 0}
                  className="py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40"
                  style={{
                    backgroundColor:
                      sleepTimer.active && sleepTimer.mode === 'end_of_chapter'
                        ? 'var(--accent)'
                        : 'var(--bg-elevated)',
                    color:
                      sleepTimer.active && sleepTimer.mode === 'end_of_chapter'
                        ? '#fff'
                        : 'var(--text-primary)',
                  }}
                >
                  End of Chapter
                </button>
              </div>
              {sleepTimer.active && sleepTimer.mode === 'duration' && (
                <button
                  onClick={() => extendSleepTimer(5)}
                  className="w-full py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  + Add 5 Minutes
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Show Notes, Chapters, Bookmarks */}
        <div
          className="lg:col-span-6 flex flex-col rounded-3xl border overflow-hidden min-h-[340px]"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex border-b p-2 gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
            {(
              [
                { id: 'notes', label: 'Show Notes', icon: <FileText size={14} /> },
                { id: 'chapters', label: `Chapters (${episode.chapters.length})`, icon: <Layers size={14} /> },
                { id: 'bookmarks', label: `Bookmarks (${epBookmarks.length})`, icon: <BookmarkIcon size={14} /> },
              ] as Array<{ id: DetailTab; label: string; icon: React.ReactNode }>
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setDetailTab(t.id)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: detailTab === t.id ? 'var(--accent-soft)' : 'transparent',
                  color: detailTab === t.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {detailTab === 'notes' && (
              <div
                onClick={handleNotesClick}
                className="show-notes"
                dangerouslySetInnerHTML={{
                  __html: safeNotesHtml || '<p>No show notes available for this episode.</p>',
                }}
              />
            )}

            {detailTab === 'chapters' && (
              <div className="space-y-2">
                {episode.chapters.length === 0 ? (
                  <p className="text-sm text-center py-8" style={{ color: 'var(--text-muted)' }}>
                    No chapters found in this episode.
                  </p>
                ) : (
                  episode.chapters.map((ch, idx) => {
                    const active = currentChapter?.startTime === ch.startTime;
                    return (
                      <button
                        key={`${ch.startTime}_${idx}`}
                        onClick={() => seekTo(ch.startTime)}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                          color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                        }}
                      >
                        <span className="text-sm font-medium truncate">{ch.title}</span>
                        <span className="text-xs font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {formatTime(ch.startTime)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {detailTab === 'bookmarks' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addBookmark(episode.id, bookmarkNote || `Note at ${formatTime(currentTime)}`, currentTime);
                    setBookmarkNote('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={bookmarkNote}
                    onChange={(e) => setBookmarkNote(e.target.value)}
                    placeholder={`Bookmark at ${formatTime(currentTime)}...`}
                    className="flex-1 px-3 py-2 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    Save
                  </button>
                </form>

                {epBookmarks.length === 0 ? (
                  <p className="text-sm text-center py-6" style={{ color: 'var(--text-muted)' }}>
                    Save timestamps and notes to revisit favorite moments.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {epBookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <button
                          onClick={() => seekTo(bm.position)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <span
                            className="px-2 py-0.5 rounded-lg text-xs font-mono font-bold shrink-0"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                          >
                            {formatTime(bm.position)}
                          </span>
                          <span className="text-sm truncate">{bm.note}</span>
                        </button>
                        <button
                          onClick={() => void deleteBookmark(bm.id)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
