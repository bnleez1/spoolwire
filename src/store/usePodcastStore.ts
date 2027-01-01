import { create } from 'zustand';
import {
  createDefaultSettings,
  createDefaultStats,
  type AppSettings,
  type Bookmark,
  type ConnectedDevice,
  type DownloadProgress,
  type Episode,
  type FilterType,
  type ListeningStats,
  type NavTab,
  type Podcast,
  type PodcastSettings,
  type SleepTimerState,
  type SyncPayload,
  type TrimSilenceLevel,
} from '../types/podcast';
import { db } from '../services/db';
import { audioEngine } from '../services/audioEngine';
import {
  fetchAndParsePodcast,
  fetchBinaryWithProgress,
  fetchPodcast2Chapters,
} from '../services/rss';
import {
  getDefaultDeviceName,
  getRuntimePlatform,
  isOnUnmeteredNetwork,
  sendLocalNotification,
  setScreenWakeLock,
  startBackgroundAudio,
  stopBackgroundAudio,
} from '../services/platform';
import {
  buildEpisodeSyncStates,
  decodePairingCode,
  fetchSyncServerInfo,
  subscribeToSyncEvents,
  syncWithServer,
} from '../services/sync';
import {
  exportPodcastsToOpml,
  parseOpml,
  triggerFileDownload,
  validateBackupPayload,
} from '../services/opml';
import { findNextMostRecentEpisode } from '../utils/playback';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface PodcastStoreState {
  initialized: boolean;
  podcasts: Record<string, Podcast>;
  episodes: Record<string, Episode>;
  bookmarks: Bookmark[];
  queue: string[];
  queueUpdatedAt: number;
  settings: AppSettings;
  stats: ListeningStats;

  // Navigation & UI state
  activeTab: NavTab;
  activeFilter: FilterType;
  selectedPodcastId: string | null;
  selectedEpisodeModalId: string | null;
  podcastSettingsModalId: string | null;
  isFullPlayerOpen: boolean;
  isQueueOpen: boolean;
  isAddFeedOpen: boolean;
  isRefreshing: boolean;
  isSyncing: boolean;
  toasts: ToastMessage[];

  // Playback state
  currentEpisodeId: string | null;
  currentEpisodeUpdatedAt: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  trimSilenceActive: boolean;
  lastPausedAt: number | null;
  sleepTimer: SleepTimerState;

  // Sync metadata & live connection
  deletedPodcastIds: Record<string, number>;
  deletedBookmarkIds: Record<string, number>;
  connectedDevices: ConnectedDevice[];
  syncLanUrls: string[];
  liveSyncConnected: boolean;

  // Downloads & Storage
  activeDownloads: Record<string, DownloadProgress>;
  storageUsage: { totalDownloadBytes: number; downloadCount: number };

  // Actions
  init: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  setActiveFilter: (filter: FilterType) => void;
  openPodcast: (podcastId: string | null) => void;
  openEpisodeModal: (episodeId: string | null) => void;
  openPodcastSettingsModal: (podcastId: string | null) => void;
  setFullPlayerOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  setAddFeedOpen: (open: boolean) => void;
  pushToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  // Podcast & Episode actions
  subscribeByUrl: (feedUrl: string) => Promise<Podcast>;
  unsubscribe: (podcastId: string) => Promise<void>;
  refreshPodcast: (podcastId: string, silent?: boolean) => Promise<number>;
  refreshAllPodcasts: (silent?: boolean) => Promise<void>;
  updatePodcastSettings: (podcastId: string, patch: Partial<PodcastSettings>) => Promise<void>;
  togglePlayed: (episodeId: string, forcePlayed?: boolean) => Promise<void>;
  toggleStarred: (episodeId: string) => Promise<void>;
  toggleArchived: (episodeId: string) => Promise<void>;
  markAllPlayedInPodcast: (podcastId: string) => Promise<void>;

  // Playback actions
  playEpisode: (episodeId: string, startAtSeconds?: number) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekTo: (seconds: number) => void;
  skipForward: () => void;
  skipBackward: () => void;
  setPlaybackSpeed: (speed: number, applyToPodcast?: boolean) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  setVoiceBoost: (enabled: boolean, applyToPodcast?: boolean) => Promise<void>;
  setTrimSilence: (level: TrimSilenceLevel, applyToPodcast?: boolean) => Promise<void>;
  playNextInQueue: () => Promise<void>;
  setSleepTimer: (mode: 'off' | 'duration' | 'end_of_episode' | 'end_of_chapter', minutes?: number) => void;
  extendSleepTimer: (minutes: number) => void;

  // Queue actions
  addToQueue: (episodeId: string, position: 'next' | 'last') => Promise<void>;
  removeFromQueue: (episodeId: string) => Promise<void>;
  moveQueueItem: (fromIndex: number, toIndex: number) => Promise<void>;
  clearQueue: () => Promise<void>;

  // Bookmarks
  addBookmark: (episodeId: string, note: string, position?: number) => Promise<void>;
  deleteBookmark: (bookmarkId: string) => Promise<void>;

  // Downloads
  downloadEpisode: (episodeId: string) => Promise<void>;
  deleteDownload: (episodeId: string) => Promise<void>;
  clearAllDownloads: () => Promise<void>;
  refreshStorageUsage: () => Promise<void>;

  // Global Settings
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  resetSettings: () => Promise<void>;
  resetStats: () => Promise<void>;

  // Import/Export & Sync
  exportOpml: () => void;
  importOpmlText: (opmlText: string) => Promise<{ added: number; failed: number }>;
  exportFullBackup: () => void;
  importFullBackup: (jsonText: string) => Promise<void>;
  runSync: (silent?: boolean) => Promise<void>;
  applyPairingCode: (rawCode: string) => Promise<boolean>;
  refreshSyncServerInfo: () => Promise<void>;

  // Helpers
  getEffectivePlaybackSettings: (podcastId?: string | null) => {
    speed: number;
    trimSilence: TrimSilenceLevel;
    voiceBoost: boolean;
    introSkipSeconds: number;
    outroSkipSeconds: number;
  };
}

let persistProgressTimer: number | null = null;
let refreshIntervalHandle: number | null = null;
let sleepTimerHandle: number | null = null;
let outroTriggeredForEpisode: string | null = null;
let autoSyncDebounceTimer: number | null = null;
let playingSyncInterval: number | null = null;
let sseUnsubscribe: (() => void) | null = null;

function scheduleAutoSync(get: () => PodcastStoreState, delayMs = 1500): void {
  const { settings } = get();
  if (!settings.syncEnabled || !settings.syncServerUrl) return;
  if (autoSyncDebounceTimer !== null) {
    clearTimeout(autoSyncDebounceTimer);
  }
  autoSyncDebounceTimer = window.setTimeout(() => {
    autoSyncDebounceTimer = null;
    const latest = get();
    if (latest.settings.syncEnabled && latest.settings.syncServerUrl) {
      void latest.runSync(true);
    }
  }, delayMs);
}

function applyThemeToDom(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  let resolvedTheme: 'dark' | 'light' | 'oled' = 'dark';
  if (settings.theme === 'system') {
    resolvedTheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } else {
    resolvedTheme = settings.theme;
  }
  root.setAttribute('data-theme', resolvedTheme);
  root.setAttribute('data-accent', settings.accentColor);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const color =
      resolvedTheme === 'oled' ? '#000000' : resolvedTheme === 'light' ? '#f8fafc' : '#0f1117';
    metaTheme.setAttribute('content', color);
  }
}

export const usePodcastStore = create<PodcastStoreState>((set, get) => ({
  initialized: false,
  podcasts: {},
  episodes: {},
  bookmarks: [],
  queue: [],
  queueUpdatedAt: 0,
  settings: createDefaultSettings(getDefaultDeviceName()),
  stats: createDefaultStats(),

  activeTab: 'home',
  activeFilter: 'new_releases',
  selectedPodcastId: null,
  selectedEpisodeModalId: null,
  podcastSettingsModalId: null,
  isFullPlayerOpen: false,
  isQueueOpen: false,
  isAddFeedOpen: false,
  isRefreshing: false,
  isSyncing: false,
  toasts: [],

  currentEpisodeId: null,
  currentEpisodeUpdatedAt: 0,
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: 0,
  trimSilenceActive: false,
  lastPausedAt: null,
  sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 },

  deletedPodcastIds: {},
  deletedBookmarkIds: {},
  connectedDevices: [],
  syncLanUrls: [],
  liveSyncConnected: false,

  activeDownloads: {},
  storageUsage: { totalDownloadBytes: 0, downloadCount: 0 },

  pushToast: (text, type = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, type }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setActiveTab: (tab) => set({ activeTab: tab, selectedPodcastId: null }),
  setActiveFilter: (filter) => set({ activeFilter: filter }),
  openPodcast: (podcastId) => set({ selectedPodcastId: podcastId }),
  openEpisodeModal: (episodeId) => set({ selectedEpisodeModalId: episodeId }),
  openPodcastSettingsModal: (podcastId) => set({ podcastSettingsModalId: podcastId }),
  setFullPlayerOpen: (open) => set({ isFullPlayerOpen: open }),
  setQueueOpen: (open) => set({ isQueueOpen: open }),
  setAddFeedOpen: (open) => set({ isAddFeedOpen: open }),

  getEffectivePlaybackSettings: (podcastId) => {
    const { settings, podcasts } = get();
    const pod = podcastId ? podcasts[podcastId] : undefined;
    return {
      speed: pod?.settings.playbackSpeed ?? settings.playbackSpeed,
      trimSilence: pod?.settings.trimSilence ?? settings.trimSilence,
      voiceBoost: pod?.settings.voiceBoost ?? settings.voiceBoost,
      introSkipSeconds: pod?.settings.introSkipSeconds || settings.defaultIntroSkipSeconds,
      outroSkipSeconds: pod?.settings.outroSkipSeconds || settings.defaultOutroSkipSeconds,
    };
  },

  init: async () => {
    if (get().initialized) return;

    const [
      pods,
      eps,
      bookmarks,
      savedSettings,
      savedStats,
      savedQueue,
      lastPlayingId,
      storage,
      tombstones,
    ] = await Promise.all([
      db.getAllPodcasts(),
      db.getAllEpisodes(),
      db.getAllBookmarks(),
      db.getSettings(),
      db.getStats(),
      db.getQueue(),
      db.getLastPlayingEpisodeId(),
      db.getStorageUsage(),
      db.getSyncTombstones(),
    ]);

    const defaults = createDefaultSettings(getDefaultDeviceName());
    const settings: AppSettings = savedSettings ? { ...defaults, ...savedSettings } : defaults;
    const stats: ListeningStats = savedStats ? { ...createDefaultStats(), ...savedStats } : createDefaultStats();

    const podcastsMap: Record<string, Podcast> = {};
    for (const p of pods) podcastsMap[p.id] = p;

    const episodesMap: Record<string, Episode> = {};
    for (const e of eps) episodesMap[e.id] = e;

    applyThemeToDom(settings);

    if (window.spoolwireElectron) {
      void window.spoolwireElectron.setMinimizeToTray(settings.minimizeToTray);
    }

    const validLastEp = lastPlayingId && episodesMap[lastPlayingId] ? episodesMap[lastPlayingId] : null;

    set({
      initialized: true,
      podcasts: podcastsMap,
      episodes: episodesMap,
      bookmarks,
      queue: savedQueue?.queue.filter((id) => Boolean(episodesMap[id])) || [],
      queueUpdatedAt: savedQueue?.updatedAt || 0,
      settings,
      stats,
      activeTab: settings.defaultTab,
      storageUsage: storage,
      currentEpisodeId: validLastEp?.id || null,
      currentEpisodeUpdatedAt: tombstones.currentEpisodeUpdatedAt,
      deletedPodcastIds: tombstones.deletedPodcastIds,
      deletedBookmarkIds: tombstones.deletedBookmarkIds,
      currentTime: validLastEp?.position || 0,
      duration: validLastEp?.duration || 0,
    });

    // Wire up audio engine callbacks
    audioEngine.init({
      onTimeUpdate: (pos, dur, deltaListened, speedSaved, trimSaved) => {
        const state = get();
        const epId = state.currentEpisodeId;
        if (!epId) return;
        const ep = state.episodes[epId];
        if (!ep) return;

        const effectiveDur = dur > 0 ? dur : ep.duration;
        const nextStats = { ...state.stats };
        if (deltaListened > 0) {
          nextStats.totalListeningSeconds += deltaListened;
          nextStats.timeSavedBySpeedSeconds += speedSaved;
          nextStats.timeSavedByTrimSilenceSeconds += trimSaved;
          nextStats.perPodcastSeconds = {
            ...nextStats.perPodcastSeconds,
            [ep.podcastId]: (nextStats.perPodcastSeconds[ep.podcastId] || 0) + deltaListened,
          };
          nextStats.updatedAt = Date.now();
        }

        // Check End of Chapter sleep timer
        if (state.sleepTimer.active && state.sleepTimer.mode === 'end_of_chapter' && ep.chapters.length > 0) {
          const nextChapter = ep.chapters.find((c) => c.startTime > state.currentTime + 0.5);
          if (nextChapter && pos >= nextChapter.startTime) {
            audioEngine.pause();
            set({ sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 } });
            get().pushToast('Sleep timer paused at end of chapter', 'info');
          }
        }

        // Check outro skip
        const eff = state.getEffectivePlaybackSettings(ep.podcastId);
        if (
          eff.outroSkipSeconds > 0 &&
          effectiveDur > eff.outroSkipSeconds + 15 &&
          pos >= effectiveDur - eff.outroSkipSeconds &&
          outroTriggeredForEpisode !== epId
        ) {
          outroTriggeredForEpisode = epId;
          void get().togglePlayed(epId, true);
          if (state.sleepTimer.active && state.sleepTimer.mode === 'end_of_episode') {
            audioEngine.pause();
            set({ sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 } });
            get().pushToast('Sleep timer paused at end of episode', 'info');
          } else if (state.settings.continuousPlayback) {
            void get().playNextInQueue();
          } else {
            audioEngine.pause();
          }
          return;
        }

        // Mark played threshold
        const pct = effectiveDur > 0 ? (pos / effectiveDur) * 100 : 0;
        const crossedPlayed = !ep.played && effectiveDur > 30 && pct >= state.settings.markPlayedThresholdPercent;

        const updatedEp: Episode = {
          ...ep,
          position: pos,
          duration: effectiveDur,
          played: crossedPlayed ? true : ep.played,
          playedAt: crossedPlayed ? Date.now() : ep.playedAt,
          updatedAt: Date.now(),
        };

        if (crossedPlayed) {
          nextStats.episodesCompleted += 1;
        }

        set((s) => ({
          currentTime: pos,
          duration: effectiveDur,
          stats: nextStats,
          episodes: { ...s.episodes, [epId]: updatedEp },
        }));

        if (crossedPlayed && state.settings.autoDeletePlayedDownloads === 'immediately' && ep.downloaded) {
          void get().deleteDownload(epId);
        }

        // Debounced persistence to IndexedDB
        if (persistProgressTimer === null) {
          persistProgressTimer = window.setTimeout(() => {
            persistProgressTimer = null;
            const latest = get();
            const curEp = latest.currentEpisodeId ? latest.episodes[latest.currentEpisodeId] : null;
            if (curEp) void db.saveEpisode(curEp);
            void db.saveStats(latest.stats);
          }, 2500);
        }
      },

      onPlayStateChange: (isPlaying, isBuffering) => {
        const prevPlaying = get().isPlaying;
        set({
          isPlaying,
          isBuffering,
          lastPausedAt: !isPlaying && prevPlaying ? Date.now() : get().lastPausedAt,
        });

        const { settings, currentEpisodeId, episodes, podcasts } = get();
        if (settings.keepScreenAwake) {
          void setScreenWakeLock(isPlaying);
        }
        if (isPlaying) {
          const curEp = currentEpisodeId ? episodes[currentEpisodeId] : null;
          const curPod = curEp ? podcasts[curEp.podcastId] : null;
          if (curEp) {
            void startBackgroundAudio(curEp.title, curPod?.title);
          }
          if (playingSyncInterval === null) {
            playingSyncInterval = window.setInterval(() => {
              const s = get().settings;
              if (s.syncEnabled && s.syncServerUrl && get().isPlaying) {
                void get().runSync(true);
              }
            }, 25000);
          }
        } else {
          if (!isBuffering && prevPlaying) {
            void stopBackgroundAudio();
          }
          if (playingSyncInterval !== null) {
            clearInterval(playingSyncInterval);
            playingSyncInterval = null;
          }
        }
        if (!isPlaying && prevPlaying && settings.syncEnabled && settings.autoSyncOnPause) {
          void get().runSync(true);
        }
      },

      onEnded: () => {
        const state = get();
        const epId = state.currentEpisodeId;
        if (epId) {
          const ep = state.episodes[epId];
          if (ep) {
            const updatedEp: Episode = {
              ...ep,
              played: true,
              playedAt: Date.now(),
              position: ep.duration || state.duration,
              updatedAt: Date.now(),
            };
            const nextStats = {
              ...state.stats,
              episodesCompleted: ep.played ? state.stats.episodesCompleted : state.stats.episodesCompleted + 1,
              updatedAt: Date.now(),
            };
            set((s) => ({
              episodes: { ...s.episodes, [epId]: updatedEp },
              stats: nextStats,
            }));
            void db.saveEpisode(updatedEp);
            void db.saveStats(nextStats);

            if (state.settings.autoDeletePlayedDownloads === 'immediately' && ep.downloaded) {
              void get().deleteDownload(epId);
            }
          }
        }

        if (state.sleepTimer.active && state.sleepTimer.mode === 'end_of_episode') {
          if (epId && state.settings.autoRemovePlayedFromQueue) {
            void get().removeFromQueue(epId);
          }
          set({
            isPlaying: false,
            isBuffering: false,
            sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 },
          });
          void stopBackgroundAudio();
          get().pushToast('Sleep timer paused at end of episode', 'info');
          scheduleAutoSync(get);
          return;
        }

        if (state.settings.continuousPlayback) {
          void get().playNextInQueue();
        } else {
          set({ isPlaying: false, isBuffering: false });
          void stopBackgroundAudio();
          if (epId && state.settings.autoRemovePlayedFromQueue) {
            void get().removeFromQueue(epId);
          }
          scheduleAutoSync(get);
        }
      },

      onError: (msg) => {
        set({ isPlaying: false, isBuffering: false });
        void stopBackgroundAudio();
        get().pushToast(`Playback error: ${msg}`, 'error');
      },

      onTrimSilenceActive: (active) => {
        set({ trimSilenceActive: active });
      },

      onMediaAction: (action, seekTime) => {
        const state = get();
        if (action === 'play') void state.togglePlayPause();
        else if (action === 'pause') audioEngine.pause();
        else if (action === 'seekforward') state.skipForward();
        else if (action === 'seekbackward') state.skipBackward();
        else if (action === 'seekto' && typeof seekTime === 'number') state.seekTo(seekTime);
        else if (action === 'nexttrack') {
          if (state.settings.headphoneControlsMode === 'skip') state.skipForward();
          else void state.playNextInQueue();
        } else if (action === 'previoustrack') {
          state.skipBackward();
        }
      },
    });

    // Listen to OS system theme changes
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      applyThemeToDom(get().settings);
    });

    // Schedule periodic background refresh
    const scheduleRefresh = () => {
      if (refreshIntervalHandle) clearInterval(refreshIntervalHandle);
      const mins = get().settings.refreshIntervalMinutes;
      if (mins > 0) {
        refreshIntervalHandle = window.setInterval(() => {
          void get().refreshAllPodcasts(true);
        }, mins * 60 * 1000);
      }
    };
    scheduleRefresh();

    // Auto-delete downloads played > 24h ago
    if (settings.autoDeletePlayedDownloads === 'after_24h') {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      for (const ep of eps) {
        if (ep.downloaded && ep.played && ep.playedAt && ep.playedAt < cutoff) {
          void get().deleteDownload(ep.id);
        }
      }
    }

    // Check for ?pair=... QR code scan URL parameter
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const pairParam = urlParams.get('pair');
      if (pairParam) {
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
        await get().applyPairingCode(pairParam);
      }
    } catch {
      // Ignore URL pairing issues
    }

    // Connect live SSE sync & window focus handoff
    const connectLiveSync = () => {
      if (sseUnsubscribe) {
        sseUnsubscribe();
        sseUnsubscribe = null;
      }
      const s = get().settings;
      if (s.syncEnabled && s.syncServerUrl) {
        sseUnsubscribe = subscribeToSyncEvents(
          s.syncServerUrl,
          s.syncToken,
          s.deviceName,
          (sourceDevice) => {
            void get().runSync(true).then(() => {
              get().pushToast(`Synced live from ${sourceDevice}`, 'info');
            });
          }
        );
        set({ liveSyncConnected: true });
      } else {
        set({ liveSyncConnected: false });
      }
    };
    connectLiveSync();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        const s = get().settings;
        if (s.syncEnabled && s.syncServerUrl) {
          void get().runSync(true);
        }
      }
    });

    // Auto-sync on launch & load server LAN info
    if (get().settings.syncEnabled && get().settings.autoSyncOnLaunch && get().settings.syncServerUrl) {
      void get().runSync(true);
    }
    if (get().settings.syncServerUrl) {
      void get().refreshSyncServerInfo();
    }

    // Auto-refresh feeds on launch if stale (> 20 mins)
    if (settings.refreshOnLaunch && pods.length > 0) {
      const oldest = Math.min(...pods.map((p) => p.lastRefreshedAt || 0));
      if (Date.now() - oldest > 20 * 60 * 1000) {
        void get().refreshAllPodcasts(true);
      }
    }
  },

  subscribeByUrl: async (feedUrl) => {
    const cleanUrl = feedUrl.trim();
    if (!cleanUrl) throw new Error('Feed URL is required');

    const { settings, podcasts } = get();
    const existing = Object.values(podcasts).find(
      (p) => p.feedUrl.toLowerCase() === cleanUrl.toLowerCase()
    );

    const parsed = await fetchAndParsePodcast(
      cleanUrl,
      settings.syncServerUrl || undefined,
      existing
    );

    const currentEps = get().episodes;
    const mergedEpisodes: Episode[] = parsed.episodes.map((ep) => {
      const prev = currentEps[ep.id];
      return prev
        ? {
            ...ep,
            position: prev.position,
            played: prev.played,
            playedAt: prev.playedAt,
            starred: prev.starred,
            archived: prev.archived,
            downloaded: prev.downloaded,
            downloadSizeBytes: prev.downloadSizeBytes,
            downloadedAt: prev.downloadedAt,
            updatedAt: prev.updatedAt,
          }
        : ep;
    });

    await db.savePodcast(parsed.podcast);
    await db.saveEpisodesBatch(mergedEpisodes);

    const nextDeletedPods = { ...get().deletedPodcastIds };
    delete nextDeletedPods[parsed.podcast.id];
    await db.saveSyncTombstones({
      deletedPodcastIds: nextDeletedPods,
      deletedBookmarkIds: get().deletedBookmarkIds,
      currentEpisodeUpdatedAt: get().currentEpisodeUpdatedAt,
    });

    set((s) => {
      const nextEps = { ...s.episodes };
      for (const ep of mergedEpisodes) nextEps[ep.id] = ep;
      return {
        podcasts: { ...s.podcasts, [parsed.podcast.id]: parsed.podcast },
        episodes: nextEps,
        deletedPodcastIds: nextDeletedPods,
      };
    });

    scheduleAutoSync(get);

    get().pushToast(
      existing ? `Updated ${parsed.podcast.title}` : `Subscribed to ${parsed.podcast.title}`,
      'success'
    );
    return parsed.podcast;
  },

  unsubscribe: async (podcastId) => {
    const pod = get().podcasts[podcastId];
    await db.deletePodcast(podcastId);
    const now = Date.now();
    const nextDeletedPods = { ...get().deletedPodcastIds, [podcastId]: now };

    set((s) => {
      const nextPods = { ...s.podcasts };
      delete nextPods[podcastId];
      const nextEps: Record<string, Episode> = {};
      for (const [id, ep] of Object.entries(s.episodes)) {
        if (ep.podcastId !== podcastId) nextEps[id] = ep;
      }
      const nextQueue = s.queue.filter((id) => Boolean(nextEps[id]));
      return {
        podcasts: nextPods,
        episodes: nextEps,
        queue: nextQueue,
        queueUpdatedAt: now,
        deletedPodcastIds: nextDeletedPods,
        selectedPodcastId: s.selectedPodcastId === podcastId ? null : s.selectedPodcastId,
      };
    });

    await db.saveQueue(get().queue, get().queueUpdatedAt);
    await db.saveSyncTombstones({
      deletedPodcastIds: nextDeletedPods,
      deletedBookmarkIds: get().deletedBookmarkIds,
      currentEpisodeUpdatedAt: get().currentEpisodeUpdatedAt,
    });
    await get().refreshStorageUsage();
    scheduleAutoSync(get);
    if (pod) get().pushToast(`Unsubscribed from ${pod.title}`, 'info');
  },

  refreshPodcast: async (podcastId, silent = false) => {
    const pod = get().podcasts[podcastId];
    if (!pod) return 0;

    const { settings, episodes } = get();
    const parsed = await fetchAndParsePodcast(
      pod.feedUrl,
      settings.syncServerUrl || undefined,
      pod
    );

    const brandNew: Episode[] = [];
    const merged: Episode[] = [];

    for (const ep of parsed.episodes) {
      const prev = episodes[ep.id];
      if (!prev) {
        brandNew.push(ep);
        merged.push(ep);
      } else {
        merged.push({
          ...ep,
          position: prev.position,
          played: prev.played,
          playedAt: prev.playedAt,
          starred: prev.starred,
          archived: prev.archived,
          downloaded: prev.downloaded,
          downloadSizeBytes: prev.downloadSizeBytes,
          downloadedAt: prev.downloadedAt,
          updatedAt: prev.updatedAt,
        });
      }
    }

    await db.savePodcast(parsed.podcast);
    await db.saveEpisodesBatch(merged);

    set((s) => {
      const nextEps = { ...s.episodes };
      for (const ep of merged) nextEps[ep.id] = ep;
      return {
        podcasts: { ...s.podcasts, [podcastId]: parsed.podcast },
        episodes: nextEps,
      };
    });

    // Apply per-podcast / global automation for new episodes
    if (brandNew.length > 0) {
      const autoQueue = pod.settings.autoAddToQueue ?? settings.autoAddToQueue;
      if (autoQueue !== 'off') {
        for (const ep of brandNew.slice(0, 3)) {
          await get().addToQueue(ep.id, autoQueue === 'play_next' ? 'next' : 'last');
        }
      }

      const podAutoDl = pod.settings.autoDownload;
      const shouldAutoDl = podAutoDl !== null ? podAutoDl : settings.autoDownloadMode !== 'off';
      if (shouldAutoDl) {
        const limit =
          settings.autoDownloadMode === 'latest_1'
            ? 1
            : settings.autoDownloadMode === 'latest_3'
            ? 3
            : brandNew.length;
        for (const ep of brandNew.slice(0, limit)) {
          void get().downloadEpisode(ep.id);
        }
      }

      const notify = pod.settings.notificationsEnabled ?? settings.notificationsEnabled;
      if (notify) {
        sendLocalNotification(
          parsed.podcast.title,
          brandNew.length === 1
            ? `New episode: ${brandNew[0].title}`
            : `${brandNew.length} new episodes available`,
          parsed.podcast.artworkUrl
        );
      }
    }

    // Enforce download retention limit per podcast
    if (settings.episodeRetentionLimit > 0) {
      const podDownloaded = Object.values(get().episodes)
        .filter((e) => e.podcastId === podcastId && e.downloaded)
        .sort((a, b) => b.publishedAt - a.publishedAt);
      if (podDownloaded.length > settings.episodeRetentionLimit) {
        for (const oldEp of podDownloaded.slice(settings.episodeRetentionLimit)) {
          void get().deleteDownload(oldEp.id);
        }
      }
    }

    if (!silent) {
      get().pushToast(
        brandNew.length > 0
          ? `${parsed.podcast.title}: ${brandNew.length} new episode${brandNew.length > 1 ? 's' : ''}`
          : `${parsed.podcast.title} is up to date`,
        'info'
      );
    }
    return brandNew.length;
  },

  refreshAllPodcasts: async (silent = false) => {
    const pods = Object.values(get().podcasts);
    if (pods.length === 0 || get().isRefreshing) return;
    set({ isRefreshing: true });
    let totalNew = 0;
    try {
      for (const pod of pods) {
        try {
          totalNew += await get().refreshPodcast(pod.id, true);
        } catch {
          // Continue refreshing other feeds
        }
      }
      if (!silent) {
        get().pushToast(
          totalNew > 0 ? `Found ${totalNew} new episode${totalNew > 1 ? 's' : ''}` : 'All podcasts are up to date',
          'success'
        );
      }
    } finally {
      set({ isRefreshing: false });
    }
  },

  updatePodcastSettings: async (podcastId, patch) => {
    const pod = get().podcasts[podcastId];
    if (!pod) return;
    const updated: Podcast = {
      ...pod,
      settings: { ...pod.settings, ...patch },
      updatedAt: Date.now(),
    };
    await db.savePodcast(updated);
    set((s) => ({ podcasts: { ...s.podcasts, [podcastId]: updated } }));

    // If currently playing an episode from this podcast, apply live audio changes immediately
    const curEpId = get().currentEpisodeId;
    if (curEpId && get().episodes[curEpId]?.podcastId === podcastId) {
      const eff = get().getEffectivePlaybackSettings(podcastId);
      audioEngine.setSpeed(eff.speed);
      audioEngine.setVoiceBoost(eff.voiceBoost);
      audioEngine.setTrimSilence(eff.trimSilence);
    }
    scheduleAutoSync(get);
  },

  togglePlayed: async (episodeId, forcePlayed) => {
    const ep = get().episodes[episodeId];
    if (!ep) return;
    const played = forcePlayed !== undefined ? forcePlayed : !ep.played;
    const updated: Episode = {
      ...ep,
      played,
      playedAt: played ? Date.now() : undefined,
      position: played ? ep.duration : 0,
      updatedAt: Date.now(),
    };
    await db.saveEpisode(updated);
    set((s) => ({ episodes: { ...s.episodes, [episodeId]: updated } }));

    if (played && get().settings.autoRemovePlayedFromQueue) {
      await get().removeFromQueue(episodeId);
    }
    if (played && get().settings.autoDeletePlayedDownloads === 'immediately' && ep.downloaded) {
      await get().deleteDownload(episodeId);
    }
    scheduleAutoSync(get);
  },

  toggleStarred: async (episodeId) => {
    const ep = get().episodes[episodeId];
    if (!ep) return;
    const updated: Episode = { ...ep, starred: !ep.starred, updatedAt: Date.now() };
    await db.saveEpisode(updated);
    set((s) => ({ episodes: { ...s.episodes, [episodeId]: updated } }));
    scheduleAutoSync(get);
  },

  toggleArchived: async (episodeId) => {
    const ep = get().episodes[episodeId];
    if (!ep) return;
    const updated: Episode = { ...ep, archived: !ep.archived, updatedAt: Date.now() };
    await db.saveEpisode(updated);
    set((s) => ({ episodes: { ...s.episodes, [episodeId]: updated } }));
    scheduleAutoSync(get);
  },

  markAllPlayedInPodcast: async (podcastId) => {
    const now = Date.now();
    const toUpdate: Episode[] = [];
    const nextEps = { ...get().episodes };
    for (const ep of Object.values(nextEps)) {
      if (ep.podcastId === podcastId && !ep.played) {
        const updated = { ...ep, played: true, playedAt: now, updatedAt: now };
        nextEps[ep.id] = updated;
        toUpdate.push(updated);
      }
    }
    await db.saveEpisodesBatch(toUpdate);
    set({ episodes: nextEps });
    get().pushToast(`Marked ${toUpdate.length} episodes as played`, 'info');
  },

  playEpisode: async (episodeId, startAtSeconds) => {
    const state = get();
    const ep = state.episodes[episodeId];
    if (!ep) return;
    const pod = state.podcasts[ep.podcastId];

    // Metered connection warning when streaming undownloaded audio
    if (!ep.downloaded && !state.settings.streamOverMetered && !isOnUnmeteredNetwork()) {
      get().pushToast('Streaming over cellular is disabled in Downloads settings', 'error');
      return;
    }

    outroTriggeredForEpisode = null;
    const eff = state.getEffectivePlaybackSettings(ep.podcastId);

    // Fetch Podcasting 2.0 JSON chapters lazily if available and not yet loaded
    if (ep.chaptersUrl && ep.chapters.length === 0) {
      void fetchPodcast2Chapters(ep.chaptersUrl, state.settings.syncServerUrl || undefined).then(
        (chapters) => {
          if (chapters.length > 0) {
            const latestEp = get().episodes[episodeId];
            if (latestEp) {
              const patched = { ...latestEp, chapters };
              void db.saveEpisode(patched);
              set((s) => ({ episodes: { ...s.episodes, [episodeId]: patched } }));
            }
          }
        }
      );
    }

    // Determine start position (intro skip for fresh episodes)
    let startPos = startAtSeconds !== undefined ? startAtSeconds : ep.played ? 0 : ep.position;
    if (startAtSeconds === undefined && ep.duration > 10 && startPos >= ep.duration - 2) {
      startPos = 0;
    }
    if (startAtSeconds === undefined && startPos < eff.introSkipSeconds && !ep.played) {
      startPos = eff.introSkipSeconds;
    }

    const dlRecord = ep.downloaded ? await db.getDownload(episodeId) : undefined;

    const now = Date.now();
    set({
      currentEpisodeId: episodeId,
      currentEpisodeUpdatedAt: now,
      currentTime: startPos,
      duration: ep.duration,
      isBuffering: true,
    });
    void startBackgroundAudio(ep.title, pod?.title);
    void db.saveLastPlayingEpisodeId(episodeId);
    void db.saveSyncTombstones({
      deletedPodcastIds: get().deletedPodcastIds,
      deletedBookmarkIds: get().deletedBookmarkIds,
      currentEpisodeUpdatedAt: now,
    });
    scheduleAutoSync(get);

    try {
      await audioEngine.loadAndPlay(ep.audioUrl, {
        blob: dlRecord?.blob,
        startPosition: startPos,
        autoplay: true,
        speed: eff.speed,
        volume: state.settings.volume,
        voiceBoost: eff.voiceBoost,
        trimSilence: eff.trimSilence,
        metadata: {
          title: ep.title,
          artist: pod?.author || pod?.title || 'Podcast',
          album: pod?.title || 'Spoolwire',
          artwork: ep.artworkUrl || pod?.artworkUrl,
        },
      });
    } catch (err) {
      set({ isBuffering: false, isPlaying: false });
      void stopBackgroundAudio();
      get().pushToast(
        err instanceof Error ? err.message : 'Unable to start audio playback',
        'error'
      );
    }
  },

  togglePlayPause: async () => {
    const state = get();
    if (!state.currentEpisodeId) {
      if (state.queue.length > 0) {
        await state.playEpisode(state.queue[0]);
      }
      return;
    }

    if (state.isPlaying) {
      audioEngine.pause();
    } else {
      // If audio element doesn't have src yet (after reload), loadAndPlay it
      if (!audioEngine.getDuration() && state.currentEpisodeId) {
        await state.playEpisode(state.currentEpisodeId);
        return;
      }

      // Smart Resume: rewind a few seconds after being paused > 5 seconds
      if (
        state.settings.smartResume &&
        state.lastPausedAt &&
        Date.now() - state.lastPausedAt > 5000
      ) {
        const target = Math.max(0, audioEngine.getCurrentTime() - state.settings.smartResumeSeconds);
        audioEngine.seek(target);
      }

      await audioEngine.play().catch(() => {
        if (state.currentEpisodeId) void state.playEpisode(state.currentEpisodeId);
      });
    }
  },

  seekTo: (seconds) => {
    audioEngine.seek(seconds);
    const epId = get().currentEpisodeId;
    const now = Date.now();
    if (epId && get().episodes[epId]) {
      const updated = { ...get().episodes[epId], position: seconds, updatedAt: now };
      set((s) => ({
        currentTime: seconds,
        currentEpisodeUpdatedAt: now,
        episodes: { ...s.episodes, [epId]: updated },
      }));
      void db.saveEpisode(updated);
      scheduleAutoSync(get);
    } else {
      set({ currentTime: seconds });
    }
  },

  skipForward: () => {
    const { settings } = get();
    const next = audioEngine.getCurrentTime() + settings.skipForwardSeconds;
    get().seekTo(next);
  },

  skipBackward: () => {
    const { settings } = get();
    const next = Math.max(0, audioEngine.getCurrentTime() - settings.skipBackwardSeconds);
    get().seekTo(next);
  },

  setPlaybackSpeed: async (speed, applyToPodcast = false) => {
    const clamped = Math.max(0.5, Math.min(3.0, Math.round(speed * 20) / 20));
    audioEngine.setSpeed(clamped);
    const curEpId = get().currentEpisodeId;
    const curEp = curEpId ? get().episodes[curEpId] : null;
    if (applyToPodcast && curEp) {
      await get().updatePodcastSettings(curEp.podcastId, { playbackSpeed: clamped });
    } else {
      await get().updateSettings({ playbackSpeed: clamped });
    }
  },

  setVolume: async (volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    audioEngine.setVolume(clamped);
    await get().updateSettings({ volume: clamped });
  },

  setVoiceBoost: async (enabled, applyToPodcast = false) => {
    audioEngine.setVoiceBoost(enabled);
    const curEpId = get().currentEpisodeId;
    const curEp = curEpId ? get().episodes[curEpId] : null;
    if (applyToPodcast && curEp) {
      await get().updatePodcastSettings(curEp.podcastId, { voiceBoost: enabled });
    } else {
      await get().updateSettings({ voiceBoost: enabled });
    }
  },

  setTrimSilence: async (level, applyToPodcast = false) => {
    audioEngine.setTrimSilence(level);
    const curEpId = get().currentEpisodeId;
    const curEp = curEpId ? get().episodes[curEpId] : null;
    if (applyToPodcast && curEp) {
      await get().updatePodcastSettings(curEp.podcastId, { trimSilence: level });
    } else {
      await get().updateSettings({ trimSilence: level });
    }
  },

  playNextInQueue: async () => {
    const state = get();
    const nextQueue = state.queue.filter(
      (id) => id !== state.currentEpisodeId && Boolean(state.episodes[id])
    );
    const queueChanged =
      nextQueue.length !== state.queue.length ||
      nextQueue.some((id, idx) => id !== state.queue[idx]);

    if (queueChanged) {
      const now = Date.now();
      set({ queue: nextQueue, queueUpdatedAt: now });
      await db.saveQueue(nextQueue, now);
    }

    if (nextQueue.length > 0) {
      await get().playEpisode(nextQueue[0]);
      return;
    }

    const requireDownloaded = !state.settings.streamOverMetered && !isOnUnmeteredNetwork();
    const nextRecent = findNextMostRecentEpisode(state.episodes, state.currentEpisodeId, {
      podcasts: state.podcasts,
      requireDownloaded,
    });

    if (!nextRecent) {
      set({ isPlaying: false, isBuffering: false });
      audioEngine.pause();
      void stopBackgroundAudio();
      scheduleAutoSync(get);
      return;
    }

    const nextPod = state.podcasts[nextRecent.podcastId];
    get().pushToast(
      nextPod ? `Up next: ${nextRecent.title} (${nextPod.title})` : `Up next: ${nextRecent.title}`,
      'info'
    );
    await get().playEpisode(nextRecent.id);
  },

  setSleepTimer: (mode, minutes = 15) => {
    if (sleepTimerHandle) {
      clearInterval(sleepTimerHandle);
      sleepTimerHandle = null;
    }
    audioEngine.setFadeMultiplier(1.0);

    if (mode === 'off') {
      set({ sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 } });
      return;
    }

    if (mode === 'end_of_episode' || mode === 'end_of_chapter') {
      set({ sleepTimer: { active: true, mode, endsAt: null, remainingSeconds: 0 } });
      get().pushToast(
        mode === 'end_of_episode'
          ? 'Sleep timer set for end of episode'
          : 'Sleep timer set for end of chapter',
        'info'
      );
      return;
    }

    const endsAt = Date.now() + minutes * 60 * 1000;
    set({
      sleepTimer: {
        active: true,
        mode: 'duration',
        endsAt,
        remainingSeconds: minutes * 60,
      },
    });
    get().pushToast(`Sleep timer set for ${minutes} min`, 'info');

    sleepTimerHandle = window.setInterval(() => {
      const st = get().sleepTimer;
      if (!st.active || st.mode !== 'duration' || !st.endsAt) {
        if (sleepTimerHandle) clearInterval(sleepTimerHandle);
        return;
      }
      const rem = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));

      // Smooth fade-out in last 10 seconds
      if (get().settings.sleepTimerFadeOut && rem <= 10 && rem > 0) {
        audioEngine.setFadeMultiplier(rem / 10);
      }

      if (rem <= 0) {
        if (sleepTimerHandle) clearInterval(sleepTimerHandle);
        sleepTimerHandle = null;
        audioEngine.pause();
        audioEngine.setFadeMultiplier(1.0);
        set({ sleepTimer: { active: false, mode: 'duration', endsAt: null, remainingSeconds: 0 } });
        get().pushToast('Sleep timer finished — playback paused', 'info');
      } else {
        set({ sleepTimer: { ...st, remainingSeconds: rem } });
      }
    }, 500);
  },

  extendSleepTimer: (minutes) => {
    const st = get().sleepTimer;
    if (st.active && st.mode === 'duration' && st.endsAt) {
      const nextEndsAt = st.endsAt + minutes * 60 * 1000;
      const rem = Math.ceil((nextEndsAt - Date.now()) / 1000);
      audioEngine.setFadeMultiplier(1.0);
      set({ sleepTimer: { ...st, endsAt: nextEndsAt, remainingSeconds: rem } });
    } else {
      get().setSleepTimer('duration', minutes);
    }
  },

  addToQueue: async (episodeId, position) => {
    const state = get();
    const filtered = state.queue.filter((id) => id !== episodeId);
    const nextQueue = position === 'next' ? [episodeId, ...filtered] : [...filtered, episodeId];
    const now = Date.now();
    set({ queue: nextQueue, queueUpdatedAt: now });
    await db.saveQueue(nextQueue, now);
    scheduleAutoSync(get);

    if (state.settings.autoPlayOnQueueAdd && !state.isPlaying && !state.currentEpisodeId) {
      await get().playEpisode(episodeId);
    }
  },

  removeFromQueue: async (episodeId) => {
    const currentQueue = get().queue;
    if (!currentQueue.includes(episodeId)) return;
    const nextQueue = currentQueue.filter((id) => id !== episodeId);
    const now = Date.now();
    set({ queue: nextQueue, queueUpdatedAt: now });
    await db.saveQueue(nextQueue, now);
    scheduleAutoSync(get);
  },

  moveQueueItem: async (fromIndex, toIndex) => {
    const q = [...get().queue];
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= q.length || toIndex >= q.length) return;
    const [moved] = q.splice(fromIndex, 1);
    q.splice(toIndex, 0, moved);
    const now = Date.now();
    set({ queue: q, queueUpdatedAt: now });
    await db.saveQueue(q, now);
    scheduleAutoSync(get);
  },

  clearQueue: async () => {
    const now = Date.now();
    set({ queue: [], queueUpdatedAt: now });
    await db.saveQueue([], now);
    scheduleAutoSync(get);
  },

  addBookmark: async (episodeId, note, position) => {
    const ep = get().episodes[episodeId];
    if (!ep) return;
    const bm: Bookmark = {
      id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      episodeId,
      podcastId: ep.podcastId,
      position: position !== undefined ? position : get().currentTime,
      note: note.trim() || 'Bookmarked moment',
      createdAt: Date.now(),
    };
    await db.saveBookmark(bm);
    set((s) => ({ bookmarks: [bm, ...s.bookmarks] }));
    scheduleAutoSync(get);
    get().pushToast('Bookmark saved', 'success');
  },

  deleteBookmark: async (bookmarkId) => {
    await db.deleteBookmark(bookmarkId);
    const nextDeletedBm = { ...get().deletedBookmarkIds, [bookmarkId]: Date.now() };
    await db.saveSyncTombstones({
      deletedPodcastIds: get().deletedPodcastIds,
      deletedBookmarkIds: nextDeletedBm,
      currentEpisodeUpdatedAt: get().currentEpisodeUpdatedAt,
    });
    set((s) => ({
      bookmarks: s.bookmarks.filter((b) => b.id !== bookmarkId),
      deletedBookmarkIds: nextDeletedBm,
    }));
    scheduleAutoSync(get);
  },

  downloadEpisode: async (episodeId) => {
    const state = get();
    const ep = state.episodes[episodeId];
    if (!ep || ep.downloaded || state.activeDownloads[episodeId]) return;

    if (state.settings.downloadWifiOnly && !isOnUnmeteredNetwork()) {
      get().pushToast('Download paused: Wi-Fi only mode is enabled', 'error');
      return;
    }

    set((s) => ({
      activeDownloads: {
        ...s.activeDownloads,
        [episodeId]: {
          episodeId,
          progress: 0,
          receivedBytes: 0,
          totalBytes: ep.audioLengthBytes || 0,
          status: 'downloading',
        },
      },
    }));

    try {
      const { blob, contentType } = await fetchBinaryWithProgress(
        ep.audioUrl,
        state.settings.syncServerUrl || undefined,
        (received, total) => {
          const denom = total || ep.audioLengthBytes || 0;
          const progress = denom > 0 ? Math.min(99, Math.round((received / denom) * 100)) : 50;
          set((s) => ({
            activeDownloads: {
              ...s.activeDownloads,
              [episodeId]: {
                episodeId,
                progress,
                receivedBytes: received,
                totalBytes: denom,
                status: 'downloading',
              },
            },
          }));
        }
      );

      await db.saveDownload({
        episodeId,
        podcastId: ep.podcastId,
        blob,
        sizeBytes: blob.size,
        contentType,
        downloadedAt: Date.now(),
      });

      const updatedEp: Episode = {
        ...get().episodes[episodeId],
        downloaded: true,
        downloadSizeBytes: blob.size,
        downloadedAt: Date.now(),
        updatedAt: Date.now(),
      };
      await db.saveEpisode(updatedEp);

      set((s) => {
        const nextDl = { ...s.activeDownloads };
        delete nextDl[episodeId];
        return {
          episodes: { ...s.episodes, [episodeId]: updatedEp },
          activeDownloads: nextDl,
        };
      });

      await get().refreshStorageUsage();
      get().pushToast(`Downloaded "${ep.title}"`, 'success');
    } catch (err) {
      set((s) => {
        const nextDl = { ...s.activeDownloads };
        delete nextDl[episodeId];
        return { activeDownloads: nextDl };
      });
      get().pushToast(
        `Download failed: ${err instanceof Error ? err.message : 'Network error'}`,
        'error'
      );
    }
  },

  deleteDownload: async (episodeId) => {
    const ep = get().episodes[episodeId];
    await db.deleteDownload(episodeId);
    if (ep) {
      const updatedEp: Episode = {
        ...ep,
        downloaded: false,
        downloadSizeBytes: undefined,
        downloadedAt: undefined,
        updatedAt: Date.now(),
      };
      await db.saveEpisode(updatedEp);
      set((s) => ({ episodes: { ...s.episodes, [episodeId]: updatedEp } }));
    }
    await get().refreshStorageUsage();
  },

  clearAllDownloads: async () => {
    await db.clearAllDownloads();
    const nextEps = { ...get().episodes };
    const changed: Episode[] = [];
    for (const ep of Object.values(nextEps)) {
      if (ep.downloaded) {
        const updated = { ...ep, downloaded: false, downloadSizeBytes: undefined, downloadedAt: undefined };
        nextEps[ep.id] = updated;
        changed.push(updated);
      }
    }
    await db.saveEpisodesBatch(changed);
    set({ episodes: nextEps });
    await get().refreshStorageUsage();
    get().pushToast('Cleared all downloaded episodes', 'info');
  },

  refreshStorageUsage: async () => {
    const usage = await db.getStorageUsage();
    set({ storageUsage: usage });
  },

  updateSettings: async (patch) => {
    const next: AppSettings = {
      ...get().settings,
      ...patch,
      updatedAt: Date.now(),
    };
    await db.saveSettings(next);
    set({ settings: next });

    if (patch.theme !== undefined || patch.accentColor !== undefined) {
      applyThemeToDom(next);
    }
    if (patch.minimizeToTray !== undefined && window.spoolwireElectron) {
      void window.spoolwireElectron.setMinimizeToTray(next.minimizeToTray);
    }
    if (patch.keepScreenAwake !== undefined) {
      void setScreenWakeLock(next.keepScreenAwake && get().isPlaying);
    }
    if (patch.refreshIntervalMinutes !== undefined) {
      if (refreshIntervalHandle) clearInterval(refreshIntervalHandle);
      if (next.refreshIntervalMinutes > 0) {
        refreshIntervalHandle = window.setInterval(() => {
          void get().refreshAllPodcasts(true);
        }, next.refreshIntervalMinutes * 60 * 1000);
      }
    }
    // Live audio updates if no per-podcast override
    const curEp = get().currentEpisodeId ? get().episodes[get().currentEpisodeId!] : null;
    const eff = get().getEffectivePlaybackSettings(curEp?.podcastId);
    if (patch.playbackSpeed !== undefined) audioEngine.setSpeed(eff.speed);
    if (patch.voiceBoost !== undefined) audioEngine.setVoiceBoost(eff.voiceBoost);
    if (patch.trimSilence !== undefined) audioEngine.setTrimSilence(eff.trimSilence);
    if (patch.volume !== undefined) audioEngine.setVolume(next.volume);

    // Reconnect live SSE sync when sync configuration changes
    if (
      patch.syncEnabled !== undefined ||
      patch.syncServerUrl !== undefined ||
      patch.syncToken !== undefined ||
      patch.deviceName !== undefined
    ) {
      if (sseUnsubscribe) {
        sseUnsubscribe();
        sseUnsubscribe = null;
      }
      if (next.syncEnabled && next.syncServerUrl) {
        sseUnsubscribe = subscribeToSyncEvents(
          next.syncServerUrl,
          next.syncToken,
          next.deviceName,
          (sourceDevice) => {
            void get().runSync(true).then(() => {
              get().pushToast(`Synced live from ${sourceDevice}`, 'info');
            });
          }
        );
        set({ liveSyncConnected: true });
      } else {
        set({ liveSyncConnected: false });
      }
    } else {
      scheduleAutoSync(get);
    }
  },

  resetSettings: async () => {
    const fresh = createDefaultSettings(getDefaultDeviceName());
    await db.saveSettings(fresh);
    set({ settings: fresh });
    applyThemeToDom(fresh);
    get().pushToast('Settings reset to defaults', 'info');
  },

  resetStats: async () => {
    const fresh = createDefaultStats();
    await db.saveStats(fresh);
    set({ stats: fresh });
    get().pushToast('Listening stats reset', 'info');
  },

  exportOpml: () => {
    const pods = Object.values(get().podcasts);
    const xml = exportPodcastsToOpml(pods);
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`spoolwire-subscriptions-${date}.opml`, xml, 'text/x-opml');
    get().pushToast(`Exported ${pods.length} subscriptions to OPML`, 'success');
  },

  importOpmlText: async (opmlText) => {
    const entries = parseOpml(opmlText);
    let added = 0;
    let failed = 0;
    for (const entry of entries) {
      try {
        await get().subscribeByUrl(entry.feedUrl);
        added++;
      } catch {
        failed++;
      }
    }
    get().pushToast(
      `OPML Import: ${added} subscribed${failed > 0 ? `, ${failed} failed` : ''}`,
      failed === 0 ? 'success' : 'info'
    );
    return { added, failed };
  },

  exportFullBackup: () => {
    const state = get();
    const payload: SyncPayload = {
      version: 1,
      exportedAt: Date.now(),
      deviceName: state.settings.deviceName,
      podcasts: Object.values(state.podcasts),
      episodeStates: buildEpisodeSyncStates(Object.values(state.episodes)),
      queue: state.queue,
      queueUpdatedAt: state.queueUpdatedAt,
      bookmarks: state.bookmarks,
      // Strip secret syncToken so exported backups can be stored/shared safely
      settings: { ...state.settings, syncToken: '' },
      stats: state.stats,
    };
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `spoolwire-backup-${date}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    get().pushToast('Full JSON backup exported', 'success');
  },

  importFullBackup: async (jsonText) => {
    const backup = validateBackupPayload(jsonText);

    // Save podcasts and fetch episodes
    for (const pod of backup.podcasts) {
      await db.savePodcast(pod);
    }
    for (const bm of backup.bookmarks || []) {
      await db.saveBookmark(bm);
    }
    await db.saveSettings(backup.settings);
    await db.saveStats(backup.stats);
    await db.saveQueue(backup.queue || [], backup.queueUpdatedAt || Date.now());

    const podMap: Record<string, Podcast> = {};
    for (const p of backup.podcasts) podMap[p.id] = p;

    set({
      podcasts: podMap,
      bookmarks: backup.bookmarks || [],
      settings: backup.settings,
      stats: backup.stats,
      queue: backup.queue || [],
      queueUpdatedAt: backup.queueUpdatedAt || Date.now(),
    });
    applyThemeToDom(backup.settings);

    // Refresh feeds and re-apply episode playback states
    await get().refreshAllPodcasts(true);
    const nextEps = { ...get().episodes };
    const updatedEps: Episode[] = [];
    for (const st of backup.episodeStates || []) {
      const ep = nextEps[st.id];
      if (ep) {
        const merged = {
          ...ep,
          position: st.position,
          played: st.played,
          playedAt: st.playedAt,
          starred: st.starred,
          archived: st.archived,
          updatedAt: st.updatedAt,
        };
        nextEps[st.id] = merged;
        updatedEps.push(merged);
      }
    }
    await db.saveEpisodesBatch(updatedEps);
    set({ episodes: nextEps });
    get().pushToast('Backup restored successfully', 'success');
  },

  refreshSyncServerInfo: async () => {
    const { syncServerUrl, syncToken } = get().settings;
    if (!syncServerUrl) return;
    try {
      const info = await fetchSyncServerInfo(syncServerUrl, syncToken);
      set({
        connectedDevices: info.devices || [],
        syncLanUrls: info.lanUrls || [],
      });
    } catch {
      // Server may not be running locally
    }
  },

  applyPairingCode: async (rawCode) => {
    const decoded = decodePairingCode(rawCode);
    if (!decoded) {
      get().pushToast('Invalid pairing code or link', 'error');
      return false;
    }
    await get().updateSettings({
      syncEnabled: true,
      syncServerUrl: decoded.serverUrl,
      syncToken: decoded.syncToken,
      autoSyncOnLaunch: true,
      autoSyncOnPause: true,
    });
    await get().runSync(false);
    await get().refreshSyncServerInfo();
    return true;
  },

  runSync: async (silent = false) => {
    const state = get();
    if (!state.settings.syncServerUrl || state.isSyncing) return;

    set({ isSyncing: true });
    try {
      const curEp = state.currentEpisodeId ? state.episodes[state.currentEpisodeId] : null;
      const localPayload: SyncPayload = {
        version: 1,
        exportedAt: Date.now(),
        deviceName: state.settings.deviceName,
        platform: getRuntimePlatform(),
        currentEpisodeId: state.currentEpisodeId,
        currentEpisodeTitle: curEp?.title,
        currentEpisodeUpdatedAt: state.currentEpisodeUpdatedAt,
        podcasts: Object.values(state.podcasts),
        deletedPodcastIds: state.deletedPodcastIds,
        episodeStates: buildEpisodeSyncStates(Object.values(state.episodes)),
        queue: state.queue,
        queueUpdatedAt: state.queueUpdatedAt,
        bookmarks: state.bookmarks,
        deletedBookmarkIds: state.deletedBookmarkIds,
        settings: state.settings,
        stats: state.stats,
      };

      const { merged, pushedAt, devices } = await syncWithServer(
        state.settings.syncServerUrl,
        state.settings.syncToken,
        localPayload
      );

      // Persist merged podcasts & remove tombstoned unsubscribed podcasts locally
      const mergedPodIds = new Set(merged.podcasts.map((p) => p.id));
      for (const existingPodId of Object.keys(state.podcasts)) {
        if (!mergedPodIds.has(existingPodId)) {
          await db.deletePodcast(existingPodId);
        }
      }
      const podMap: Record<string, Podcast> = {};
      for (const p of merged.podcasts) {
        podMap[p.id] = p;
        await db.savePodcast(p);
      }

      // Persist bookmarks & remove deleted bookmarks
      const mergedBmIds = new Set(merged.bookmarks.map((b) => b.id));
      for (const oldBm of state.bookmarks) {
        if (!mergedBmIds.has(oldBm.id)) {
          await db.deleteBookmark(oldBm.id);
        }
      }
      for (const bm of merged.bookmarks) {
        await db.saveBookmark(bm);
      }

      const finalSettings: AppSettings = { ...merged.settings, lastSyncedAt: pushedAt };
      await db.saveSettings(finalSettings);
      await db.saveStats(merged.stats);
      await db.saveQueue(merged.queue, merged.queueUpdatedAt);
      await db.saveSyncTombstones({
        deletedPodcastIds: merged.deletedPodcastIds || {},
        deletedBookmarkIds: merged.deletedBookmarkIds || {},
        currentEpisodeUpdatedAt: merged.currentEpisodeUpdatedAt || 0,
      });

      // Apply episode states & prune episodes of unsubscribed podcasts
      const nextEps: Record<string, Episode> = {};
      for (const [id, ep] of Object.entries(get().episodes)) {
        if (mergedPodIds.has(ep.podcastId)) {
          nextEps[id] = ep;
        }
      }
      const changedEps: Episode[] = [];
      for (const st of merged.episodeStates) {
        const existing = nextEps[st.id];
        if (existing && st.updatedAt >= existing.updatedAt) {
          const updated = {
            ...existing,
            position: st.position,
            played: st.played,
            playedAt: st.playedAt,
            starred: st.starred,
            archived: st.archived,
            updatedAt: st.updatedAt,
          };
          nextEps[st.id] = updated;
          changedEps.push(updated);
        }
      }
      await db.saveEpisodesBatch(changedEps);

      // Seamless Phone <-> PC playback handoff when this device is not actively playing or loading
      const latestState = get();
      const mergedCurrentUpdatedAt = merged.currentEpisodeUpdatedAt || 0;
      let nextCurrentEpisodeId = latestState.currentEpisodeId;
      let nextCurrentTime = latestState.currentTime;
      let nextDuration = latestState.duration;
      const nextCurrentUpdatedAt = Math.max(
        mergedCurrentUpdatedAt,
        latestState.currentEpisodeUpdatedAt
      );

      if (
        !latestState.isPlaying &&
        !latestState.isBuffering &&
        merged.currentEpisodeId &&
        nextEps[merged.currentEpisodeId] &&
        mergedCurrentUpdatedAt >= latestState.currentEpisodeUpdatedAt
      ) {
        const handoffEp = nextEps[merged.currentEpisodeId];
        if (
          (merged.currentEpisodeId !== latestState.currentEpisodeId &&
            mergedCurrentUpdatedAt > latestState.currentEpisodeUpdatedAt) ||
          (merged.currentEpisodeId === latestState.currentEpisodeId &&
            Math.abs(handoffEp.position - latestState.currentTime) > 3)
        ) {
          nextCurrentEpisodeId = handoffEp.id;
          nextCurrentTime = handoffEp.position;
          nextDuration = handoffEp.duration;
          void db.saveLastPlayingEpisodeId(handoffEp.id);
        }
      }

      set({
        podcasts: podMap,
        episodes: nextEps,
        bookmarks: merged.bookmarks,
        queue: merged.queue,
        queueUpdatedAt: merged.queueUpdatedAt,
        settings: finalSettings,
        stats: merged.stats,
        deletedPodcastIds: merged.deletedPodcastIds || {},
        deletedBookmarkIds: merged.deletedBookmarkIds || {},
        connectedDevices: devices,
        currentEpisodeId: nextCurrentEpisodeId,
        currentEpisodeUpdatedAt: nextCurrentUpdatedAt,
        currentTime: nextCurrentTime,
        duration: nextDuration,
      });
      applyThemeToDom(finalSettings);

      // Fetch any newly synced podcasts that don't have episodes locally yet, then re-apply their states
      const missingPods = merged.podcasts.filter(
        (pod) => !Object.values(nextEps).some((e) => e.podcastId === pod.id)
      );
      if (missingPods.length > 0) {
        for (const pod of missingPods) {
          try {
            await get().refreshPodcast(pod.id, true);
          } catch {
            // Continue
          }
        }
        // Re-apply synced episode positions & active handoff episode once feeds are fetched
        const latestEps = { ...get().episodes };
        const patchedAfterFetch: Episode[] = [];
        for (const st of merged.episodeStates) {
          const ep = latestEps[st.id];
          if (ep && st.updatedAt >= ep.updatedAt) {
            const updated = {
              ...ep,
              position: st.position,
              played: st.played,
              playedAt: st.playedAt,
              starred: st.starred,
              archived: st.archived,
              updatedAt: st.updatedAt,
            };
            latestEps[st.id] = updated;
            patchedAfterFetch.push(updated);
          }
        }
        await db.saveEpisodesBatch(patchedAfterFetch);
        const afterFetchState = get();
        const handoffEp =
          !afterFetchState.isPlaying &&
          !afterFetchState.isBuffering &&
          merged.currentEpisodeId &&
          (merged.currentEpisodeUpdatedAt || 0) > afterFetchState.currentEpisodeUpdatedAt
            ? latestEps[merged.currentEpisodeId]
            : null;
        set({
          episodes: latestEps,
          ...(handoffEp
            ? {
                currentEpisodeId: handoffEp.id,
                currentTime: handoffEp.position,
                duration: handoffEp.duration,
              }
            : {}),
        });
      }

      if (!silent) {
        get().pushToast('Synced across devices successfully', 'success');
      }
    } catch (err) {
      if (!silent) {
        get().pushToast(
          `Sync failed: ${err instanceof Error ? err.message : 'Unable to reach server'}`,
          'error'
        );
      }
    } finally {
      set({ isSyncing: false });
    }
  },
}));
