import React from 'react';
import {
  Play,
  Pause,
  Download,
  CheckCircle2,
  Star,
  ListPlus,
  Trash2,
  Loader2,
  Check,
  Clock,
} from 'lucide-react';
import type { Episode, Podcast } from '../../types/podcast';
import { usePodcastStore } from '../../store/usePodcastStore';
import { formatDurationHuman, formatRelativeDate, formatTime } from '../../utils/format';
import { stripHtml } from '../../utils/sanitize';

interface EpisodeRowProps {
  episode: Episode;
  podcast?: Podcast;
  showPodcastName?: boolean;
}

export const EpisodeRow: React.FC<EpisodeRowProps> = ({
  episode,
  podcast,
  showPodcastName = true,
}) => {
  const currentEpisodeId = usePodcastStore((s) => s.currentEpisodeId);
  const isPlaying = usePodcastStore((s) => s.isPlaying);
  const settings = usePodcastStore((s) => s.settings);
  const queue = usePodcastStore((s) => s.queue);
  const activeDownload = usePodcastStore((s) => s.activeDownloads[episode.id]);

  const playEpisode = usePodcastStore((s) => s.playEpisode);
  const togglePlayPause = usePodcastStore((s) => s.togglePlayPause);
  const addToQueue = usePodcastStore((s) => s.addToQueue);
  const removeFromQueue = usePodcastStore((s) => s.removeFromQueue);
  const downloadEpisode = usePodcastStore((s) => s.downloadEpisode);
  const deleteDownload = usePodcastStore((s) => s.deleteDownload);
  const togglePlayed = usePodcastStore((s) => s.togglePlayed);
  const toggleStarred = usePodcastStore((s) => s.toggleStarred);
  const openEpisodeModal = usePodcastStore((s) => s.openEpisodeModal);
  const pushToast = usePodcastStore((s) => s.pushToast);

  const isCurrent = currentEpisodeId === episode.id;
  const isCurrentPlaying = isCurrent && isPlaying;
  const inQueue = queue.includes(episode.id);
  const artwork = settings.showEpisodeArtwork
    ? episode.artworkUrl || podcast?.artworkUrl
    : podcast?.artworkUrl || episode.artworkUrl;

  const progressPct =
    episode.duration > 0 ? Math.min(100, (episode.position / episode.duration) * 100) : 0;
  const remaining = Math.max(0, episode.duration - episode.position);
  const compact = settings.compactEpisodeList;

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) {
      void togglePlayPause();
    } else {
      void playEpisode(episode.id);
    }
  };

  return (
    <div
      onClick={() => openEpisodeModal(episode.id)}
      className={`group flex items-start gap-3.5 rounded-2xl border transition-all cursor-pointer ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
      style={{
        backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-secondary)',
        borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
        opacity: episode.played && !isCurrent ? 0.68 : 1,
      }}
    >
      {/* Artwork / Play button */}
      <div className="relative shrink-0">
        {artwork ? (
          <img
            src={artwork}
            alt={episode.title}
            loading="lazy"
            className={`${compact ? 'w-11 h-11' : 'w-14 h-14'} rounded-xl object-cover bg-black/20`}
          />
        ) : (
          <div
            className={`${compact ? 'w-11 h-11' : 'w-14 h-14'} rounded-xl flex items-center justify-center text-xs font-bold`}
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
          >
            POD
          </div>
        )}
        <button
          onClick={handlePlayClick}
          aria-label={isCurrentPlaying ? 'Pause' : 'Play'}
          className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 opacity-95 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
          style={isCurrent ? { opacity: 1 } : undefined}
        >
          <span
            className="w-8 h-8 rounded-full flex items-center justify-center text-white shadow"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {isCurrentPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
          </span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 text-[11px] mb-0.5" style={{ color: 'var(--text-muted)' }}>
          {showPodcastName && podcast && (
            <span className="font-semibold truncate max-w-[180px]" style={{ color: 'var(--accent-text)' }}>
              {podcast.title}
            </span>
          )}
          <span>{formatRelativeDate(episode.publishedAt)}</span>
          {episode.season && episode.episodeNumber && (
            <span>
              S{episode.season}E{episode.episodeNumber}
            </span>
          )}
          {episode.downloaded && (
            <span className="inline-flex items-center gap-0.5 text-emerald-400 font-medium">
              <CheckCircle2 size={11} /> Offline
            </span>
          )}
        </div>

        <h4
          className={`font-semibold leading-snug line-clamp-2 ${compact ? 'text-sm' : 'text-[15px]'}`}
          style={{ color: 'var(--text-primary)' }}
        >
          {episode.title}
        </h4>

        {!compact && episode.description && (
          <p className="text-xs line-clamp-2 mt-1" style={{ color: 'var(--text-secondary)' }}>
            {stripHtml(episode.description)}
          </p>
        )}

        {/* Progress bar + meta row */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
          <div className="flex items-center gap-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} />
              {episode.played
                ? 'Played'
                : episode.position > 10 && episode.duration > 0
                ? `${formatDurationHuman(remaining)} left`
                : episode.duration > 0
                ? formatDurationHuman(episode.duration)
                : 'Audio'}
            </span>
            {progressPct > 1 && !episode.played && (
              <div className="w-20 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
                />
              </div>
            )}
            {episode.chapters.length > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                {episode.chapters.length} chapters
              </span>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => void toggleStarred(episode.id)}
              title={episode.starred ? 'Unstar' : 'Star episode'}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: episode.starred ? '#f59e0b' : 'var(--text-muted)' }}
            >
              <Star size={15} fill={episode.starred ? '#f59e0b' : 'none'} />
            </button>

            <button
              onClick={() => {
                if (inQueue) {
                  void removeFromQueue(episode.id);
                  pushToast('Removed from Up Next', 'info');
                } else {
                  void addToQueue(episode.id, 'last');
                  pushToast('Added to Up Next queue', 'success');
                }
              }}
              title={inQueue ? 'Remove from queue' : 'Add to Up Next queue'}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: inQueue ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              <ListPlus size={15} />
            </button>

            {activeDownload ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
              >
                <Loader2 size={12} className="animate-spin" />
                {activeDownload.progress}%
              </span>
            ) : episode.downloaded ? (
              <button
                onClick={() => void deleteDownload(episode.id)}
                title="Remove downloaded file"
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors text-emerald-400 cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
            ) : (
              <button
                onClick={() => void downloadEpisode(episode.id)}
                title="Download for offline playback"
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Download size={15} />
              </button>
            )}

            <button
              onClick={() => void togglePlayed(episode.id)}
              title={episode.played ? 'Mark as unplayed' : 'Mark as played'}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: episode.played ? '#10b981' : 'var(--text-muted)' }}
            >
              <Check size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export { formatTime };
