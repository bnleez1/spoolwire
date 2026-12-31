export type TrimSilenceLevel = 'off' | 'mild' | 'medium' | 'aggressive';
export type AutoQueueMode = 'off' | 'play_next' | 'play_last';
export type AutoDownloadMode = 'off' | 'latest_1' | 'latest_3' | 'all_new';
export type AutoDeleteMode = 'never' | 'immediately' | 'after_24h';
export type BadgeCountMode = 'unplayed' | 'in_progress' | 'queue' | 'off';
export type ThemeMode = 'system' | 'dark' | 'light' | 'oled';
export type AccentColor = 'indigo' | 'coral' | 'emerald' | 'amber' | 'violet' | 'rose';
export type LibraryLayout = 'grid' | 'grid_compact' | 'list';
export type LibrarySort = 'recent_episode' | 'title_asc' | 'unplayed_desc' | 'date_added';
export type NavTab = 'home' | 'library' | 'discover' | 'filters' | 'downloads' | 'stats' | 'settings';
export type FilterType = 'new_releases' | 'in_progress' | 'downloaded' | 'starred' | 'history';

export interface Chapter {
  startTime: number; // seconds
  title: string;
  img?: string;
  url?: string;
}

export interface Bookmark {
  id: string;
  episodeId: string;
  podcastId: string;
  position: number; // seconds
  note: string;
  createdAt: number;
}

export interface PodcastSettings {
  playbackSpeed: number | null; // null inherits global
  trimSilence: TrimSilenceLevel | null;
  voiceBoost: boolean | null;
  introSkipSeconds: number;
  outroSkipSeconds: number;
  autoDownload: boolean | null;
  autoAddToQueue: AutoQueueMode | null;
  notificationsEnabled: boolean | null;
  episodeSort: 'newest' | 'oldest';
  episodeFilter: 'all' | 'unplayed' | 'in_progress' | 'downloaded';
}

export interface Podcast {
  id: string; // normalized feedUrl hash or url
  feedUrl: string;
  title: string;
  author: string;
  description: string;
  artworkUrl: string;
  link?: string;
  categories: string[];
  language?: string;
  explicit?: boolean;
  subscribedAt: number;
  lastRefreshedAt: number;
  latestEpisodeDate: number;
  settings: PodcastSettings;
  updatedAt: number;
}

export interface Episode {
  id: string; // deterministic podcastId::guid
  podcastId: string;
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  audioType?: string;
  audioLengthBytes?: number;
  artworkUrl?: string;
  publishedAt: number;
  duration: number; // seconds (0 if unknown until audio metadata loads)
  season?: number;
  episodeNumber?: number;
  episodeType?: 'full' | 'trailer' | 'bonus';
  explicit?: boolean;
  chaptersUrl?: string;
  chapters: Chapter[];
  // User playback & library state
  position: number; // seconds
  played: boolean;
  playedAt?: number;
  starred: boolean;
  archived: boolean;
  downloaded: boolean;
  downloadSizeBytes?: number;
  downloadedAt?: number;
  updatedAt: number;
}

export interface AppSettings {
  // Playback & Audio Effects
  playbackSpeed: number;
  skipForwardSeconds: number;
  skipBackwardSeconds: number;
  trimSilence: TrimSilenceLevel;
  voiceBoost: boolean;
  continuousPlayback: boolean;
  smartResume: boolean;
  smartResumeSeconds: number;
  defaultIntroSkipSeconds: number;
  defaultOutroSkipSeconds: number;
  markPlayedThresholdPercent: number;
  keepScreenAwake: boolean;
  sleepTimerFadeOut: boolean;
  headphoneControlsMode: 'skip' | 'track';
  volume: number;

  // Queue & Up Next
  autoAddToQueue: AutoQueueMode;
  autoRemovePlayedFromQueue: boolean;
  autoPlayOnQueueAdd: boolean;

  // Downloads & Storage
  autoDownloadMode: AutoDownloadMode;
  downloadWifiOnly: boolean;
  autoDeletePlayedDownloads: AutoDeleteMode;
  episodeRetentionLimit: number; // 0 = unlimited
  streamOverMetered: boolean;

  // Refresh & Notifications
  refreshIntervalMinutes: number; // 0 = manual
  refreshOnLaunch: boolean;
  notificationsEnabled: boolean;
  badgeCountMode: BadgeCountMode;

  // Appearance & Layout
  theme: ThemeMode;
  accentColor: AccentColor;
  libraryLayout: LibraryLayout;
  librarySort: LibrarySort;
  compactEpisodeList: boolean;
  showEpisodeArtwork: boolean;
  defaultTab: 'home' | 'library' | 'discover' | 'filters';
  minimizeToTray: boolean;

  // Sync
  syncEnabled: boolean;
  syncServerUrl: string;
  syncToken: string;
  deviceName: string;
  autoSyncOnLaunch: boolean;
  autoSyncOnPause: boolean;
  lastSyncedAt: number | null;
  updatedAt: number;
}

export interface ListeningStats {
  totalListeningSeconds: number;
  timeSavedBySpeedSeconds: number;
  timeSavedByTrimSilenceSeconds: number;
  episodesCompleted: number;
  startedAt: number;
  perPodcastSeconds: Record<string, number>;
  updatedAt: number;
}

export interface DownloadProgress {
  episodeId: string;
  progress: number; // 0..100
  receivedBytes: number;
  totalBytes: number;
  status: 'queued' | 'downloading' | 'error';
  error?: string;
}

export interface DirectoryPodcast {
  id: string;
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string;
  genres: string[];
  episodeCount?: number;
  description?: string;
}

export interface SleepTimerState {
  active: boolean;
  mode: 'duration' | 'end_of_episode' | 'end_of_chapter';
  endsAt: number | null; // timestamp ms
  remainingSeconds: number;
}

export interface SyncEpisodeState {
  id: string;
  podcastId: string;
  position: number;
  played: boolean;
  playedAt?: number;
  starred: boolean;
  archived: boolean;
  updatedAt: number;
}

export interface ConnectedDevice {
  deviceName: string;
  platform: string;
  lastSeenAt: number;
  currentEpisodeTitle?: string;
}

export interface SyncServerInfo {
  status: string;
  version: string;
  port: number;
  lanUrls: string[];
  devices: ConnectedDevice[];
}

export interface SyncPayload {
  version: 1;
  exportedAt: number;
  deviceName: string;
  platform?: string;
  currentEpisodeId?: string | null;
  currentEpisodeTitle?: string;
  currentEpisodeUpdatedAt?: number;
  podcasts: Podcast[];
  deletedPodcastIds?: Record<string, number>;
  episodeStates: SyncEpisodeState[];
  queue: string[];
  queueUpdatedAt: number;
  bookmarks: Bookmark[];
  deletedBookmarkIds?: Record<string, number>;
  settings: AppSettings;
  stats: ListeningStats;
}

export const DEFAULT_PODCAST_SETTINGS: PodcastSettings = {
  playbackSpeed: null,
  trimSilence: null,
  voiceBoost: null,
  introSkipSeconds: 0,
  outroSkipSeconds: 0,
  autoDownload: null,
  autoAddToQueue: null,
  notificationsEnabled: null,
  episodeSort: 'newest',
  episodeFilter: 'all',
};

export function createDefaultSettings(deviceName = 'Spoolwire Device'): AppSettings {
  return {
    playbackSpeed: 1.0,
    skipForwardSeconds: 30,
    skipBackwardSeconds: 15,
    trimSilence: 'off',
    voiceBoost: false,
    continuousPlayback: true,
    smartResume: true,
    smartResumeSeconds: 5,
    defaultIntroSkipSeconds: 0,
    defaultOutroSkipSeconds: 0,
    markPlayedThresholdPercent: 95,
    keepScreenAwake: false,
    sleepTimerFadeOut: true,
    headphoneControlsMode: 'skip',
    volume: 1.0,

    autoAddToQueue: 'off',
    autoRemovePlayedFromQueue: true,
    autoPlayOnQueueAdd: false,

    autoDownloadMode: 'off',
    downloadWifiOnly: true,
    autoDeletePlayedDownloads: 'immediately',
    episodeRetentionLimit: 5,
    streamOverMetered: true,

    refreshIntervalMinutes: 60,
    refreshOnLaunch: true,
    notificationsEnabled: true,
    badgeCountMode: 'unplayed',

    theme: 'dark',
    accentColor: 'indigo',
    libraryLayout: 'grid',
    librarySort: 'recent_episode',
    compactEpisodeList: false,
    showEpisodeArtwork: true,
    defaultTab: 'home',
    minimizeToTray: false,

    syncEnabled: false,
    syncServerUrl: 'http://localhost:8787',
    syncToken: '',
    deviceName,
    autoSyncOnLaunch: true,
    autoSyncOnPause: true,
    lastSyncedAt: null,
    updatedAt: Date.now(),
  };
}

export function createDefaultStats(): ListeningStats {
  return {
    totalListeningSeconds: 0,
    timeSavedBySpeedSeconds: 0,
    timeSavedByTrimSilenceSeconds: 0,
    episodesCompleted: 0,
    startedAt: Date.now(),
    perPodcastSeconds: {},
    updatedAt: Date.now(),
  };
}
