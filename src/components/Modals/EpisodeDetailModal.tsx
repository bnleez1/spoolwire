import React, { useMemo } from 'react';
import {
  X,
  Play,
  Download,
  Trash2,
  ListPlus,
  Star,
  Check,
  Clock,
  Layers,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatDurationHuman, formatRelativeDate, formatTime } from '../../utils/format';
import { sanitizeShowNotes } from '../../utils/sanitize';

export const EpisodeDetailModal: React.FC = () => {
  const episodeId = usePodcastStore((s) => s.selectedEpisodeModalId);
  const close = usePodcastStore((s) => s.openEpisodeModal);
  const episode = usePodcastStore((s) => (episodeId ? s.episodes[episodeId] : null));
  const podcast = usePodcastStore((s) => (episode ? s.podcasts[episode.podcastId] : null));

  const playEpisode = usePodcastStore((s) => s.playEpisode);
  const addToQueue = usePodcastStore((s) => s.addToQueue);
  const downloadEpisode = usePodcastStore((s) => s.downloadEpisode);
  const deleteDownload = usePodcastStore((s) => s.deleteDownload);
  const toggleStarred = usePodcastStore((s) => s.toggleStarred);
  const togglePlayed = usePodcastStore((s) => s.togglePlayed);
  const pushToast = usePodcastStore((s) => s.pushToast);

  const safeHtml = useMemo(
    () => (episode ? sanitizeShowNotes(episode.description) : ''),
    [episode]
  );

  if (!episodeId || !episode) return null;

  const artwork = episode.artworkUrl || podcast?.artworkUrl;

  const handleNotesClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const seekAttr = target.getAttribute('data-seek-seconds');
    if (seekAttr) {
      void playEpisode(episode.id, Number(seekAttr));
      close(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => close(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Header */}
        <div className="flex items-start gap-4 p-5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          {artwork && (
            <img
              src={artwork}
              alt={episode.title}
              className="w-16 h-16 rounded-2xl object-cover shrink-0 shadow"
            />
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold truncate" style={{ color: 'var(--accent-text)' }}>
              {podcast?.title}
            </div>
            <h3 className="text-base md:text-lg font-bold leading-snug mt-0.5">{episode.title}</h3>
            <div className="flex items-center gap-3 text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              <span>{formatRelativeDate(episode.publishedAt)}</span>
              {episode.duration > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} /> {formatDurationHuman(episode.duration)}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => close(null)}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Action Strip */}
        <div
          className="flex flex-wrap items-center gap-2 px-5 py-3 border-b"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            onClick={() => {
              void playEpisode(episode.id);
              close(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Play size={14} /> {episode.position > 10 && !episode.played ? 'Resume' : 'Play Episode'}
          </button>

          <button
            onClick={() => {
              void addToQueue(episode.id, 'next');
              pushToast('Will play next', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
          >
            <ListPlus size={14} /> Play Next
          </button>

          {episode.downloaded ? (
            <button
              onClick={() => void deleteDownload(episode.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/25 cursor-pointer"
            >
              <Trash2 size={14} /> Delete File
            </button>
          ) : (
            <button
              onClick={() => void downloadEpisode(episode.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
            >
              <Download size={14} /> Download
            </button>
          )}

          <button
            onClick={() => void toggleStarred(episode.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: episode.starred ? '#f59e0b' : 'var(--text-primary)',
            }}
          >
            <Star size={14} fill={episode.starred ? '#f59e0b' : 'none'} />
            {episode.starred ? 'Starred' : 'Star'}
          </button>

          <button
            onClick={() => void togglePlayed(episode.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: episode.played ? '#10b981' : 'var(--text-primary)',
            }}
          >
            <Check size={14} /> {episode.played ? 'Played' : 'Mark Played'}
          </button>
        </div>

        {/* Chapters + Show Notes */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {episode.chapters.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                <Layers size={13} /> Chapters
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {episode.chapters.map((ch, i) => (
                  <button
                    key={`${ch.startTime}_${i}`}
                    onClick={() => {
                      void playEpisode(episode.id, ch.startTime);
                      close(null);
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-left cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <span className="truncate font-medium">{ch.title}</span>
                    <span className="font-mono shrink-0" style={{ color: 'var(--accent-text)' }}>
                      {formatTime(ch.startTime)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
              Show Notes (click any timestamp to jump)
            </div>
            <div
              onClick={handleNotesClick}
              className="show-notes"
              dangerouslySetInnerHTML={{
                __html: safeHtml || '<p>No description provided.</p>',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
