import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppSettings,
  Bookmark,
  Episode,
  ListeningStats,
  Podcast,
} from '../types/podcast';

interface AudioDownloadRecord {
  episodeId: string;
  podcastId: string;
  blob: Blob;
  sizeBytes: number;
  contentType: string;
  downloadedAt: number;
}

interface KeyValueRecord {
  key: string;
  value: unknown;
}

interface SpoolwireDB extends DBSchema {
  podcasts: {
    key: string;
    value: Podcast;
  };
  episodes: {
    key: string;
    value: Episode;
    indexes: {
      'by-podcast': string;
      'by-published': number;
    };
  };
  downloads: {
    key: string;
    value: AudioDownloadRecord;
    indexes: {
      'by-podcast': string;
    };
  };
  bookmarks: {
    key: string;
    value: Bookmark;
    indexes: {
      'by-episode': string;
    };
  };
  meta: {
    key: string;
    value: KeyValueRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<SpoolwireDB>> | null = null;

function getDb(): Promise<IDBPDatabase<SpoolwireDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SpoolwireDB>('spoolwire-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('podcasts')) {
          db.createObjectStore('podcasts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('episodes')) {
          const epStore = db.createObjectStore('episodes', { keyPath: 'id' });
          epStore.createIndex('by-podcast', 'podcastId');
          epStore.createIndex('by-published', 'publishedAt');
        }
        if (!db.objectStoreNames.contains('downloads')) {
          const dlStore = db.createObjectStore('downloads', { keyPath: 'episodeId' });
          dlStore.createIndex('by-podcast', 'podcastId');
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const bmStore = db.createObjectStore('bookmarks', { keyPath: 'id' });
          bmStore.createIndex('by-episode', 'episodeId');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export const db = {
  async getAllPodcasts(): Promise<Podcast[]> {
    const conn = await getDb();
    return conn.getAll('podcasts');
  },

  async savePodcast(podcast: Podcast): Promise<void> {
    const conn = await getDb();
    await conn.put('podcasts', podcast);
  },

  async deletePodcast(podcastId: string): Promise<void> {
    const conn = await getDb();
    const tx = conn.transaction(['podcasts', 'episodes', 'downloads'], 'readwrite');
    await tx.objectStore('podcasts').delete(podcastId);

    const epIndex = tx.objectStore('episodes').index('by-podcast');
    let epCursor = await epIndex.openCursor(podcastId);
    while (epCursor) {
      await epCursor.delete();
      epCursor = await epCursor.continue();
    }

    const dlIndex = tx.objectStore('downloads').index('by-podcast');
    let dlCursor = await dlIndex.openCursor(podcastId);
    while (dlCursor) {
      await dlCursor.delete();
      dlCursor = await dlCursor.continue();
    }
    await tx.done;
  },

  async getAllEpisodes(): Promise<Episode[]> {
    const conn = await getDb();
    return conn.getAll('episodes');
  },

  async saveEpisode(episode: Episode): Promise<void> {
    const conn = await getDb();
    await conn.put('episodes', episode);
  },

  async saveEpisodesBatch(episodes: Episode[]): Promise<void> {
    if (episodes.length === 0) return;
    const conn = await getDb();
    const tx = conn.transaction('episodes', 'readwrite');
    for (const ep of episodes) {
      await tx.store.put(ep);
    }
    await tx.done;
  },

  async saveDownload(record: AudioDownloadRecord): Promise<void> {
    const conn = await getDb();
    await conn.put('downloads', record);
  },

  async getDownload(episodeId: string): Promise<AudioDownloadRecord | undefined> {
    const conn = await getDb();
    return conn.get('downloads', episodeId);
  },

  async deleteDownload(episodeId: string): Promise<void> {
    const conn = await getDb();
    await conn.delete('downloads', episodeId);
  },

  async clearAllDownloads(): Promise<void> {
    const conn = await getDb();
    await conn.clear('downloads');
  },

  async getStorageUsage(): Promise<{ totalDownloadBytes: number; downloadCount: number }> {
    const conn = await getDb();
    const all = await conn.getAll('downloads');
    const totalDownloadBytes = all.reduce((sum, item) => sum + (item.sizeBytes || item.blob.size || 0), 0);
    return { totalDownloadBytes, downloadCount: all.length };
  },

  async getAllBookmarks(): Promise<Bookmark[]> {
    const conn = await getDb();
    return conn.getAll('bookmarks');
  },

  async saveBookmark(bookmark: Bookmark): Promise<void> {
    const conn = await getDb();
    await conn.put('bookmarks', bookmark);
  },

  async deleteBookmark(id: string): Promise<void> {
    const conn = await getDb();
    await conn.delete('bookmarks', id);
  },

  async getMeta<T>(key: string): Promise<T | undefined> {
    const conn = await getDb();
    const rec = await conn.get('meta', key);
    return rec?.value as T | undefined;
  },

  async setMeta<T>(key: string, value: T): Promise<void> {
    const conn = await getDb();
    await conn.put('meta', { key, value });
  },

  async getSettings(): Promise<AppSettings | undefined> {
    return this.getMeta<AppSettings>('settings');
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.setMeta('settings', settings);
  },

  async getStats(): Promise<ListeningStats | undefined> {
    return this.getMeta<ListeningStats>('stats');
  },

  async saveStats(stats: ListeningStats): Promise<void> {
    await this.setMeta('stats', stats);
  },

  async getQueue(): Promise<{ queue: string[]; updatedAt: number } | undefined> {
    return this.getMeta<{ queue: string[]; updatedAt: number }>('queue');
  },

  async saveQueue(queue: string[], updatedAt: number): Promise<void> {
    await this.setMeta('queue', { queue, updatedAt });
  },

  async getLastPlayingEpisodeId(): Promise<string | undefined> {
    return this.getMeta<string>('lastPlayingEpisodeId');
  },

  async saveLastPlayingEpisodeId(episodeId: string | null): Promise<void> {
    await this.setMeta('lastPlayingEpisodeId', episodeId);
  },

  async getSyncTombstones(): Promise<{
    deletedPodcastIds: Record<string, number>;
    deletedBookmarkIds: Record<string, number>;
    currentEpisodeUpdatedAt: number;
  }> {
    const saved = await this.getMeta<{
      deletedPodcastIds?: Record<string, number>;
      deletedBookmarkIds?: Record<string, number>;
      currentEpisodeUpdatedAt?: number;
    }>('syncTombstones');
    return {
      deletedPodcastIds: saved?.deletedPodcastIds || {},
      deletedBookmarkIds: saved?.deletedBookmarkIds || {},
      currentEpisodeUpdatedAt: saved?.currentEpisodeUpdatedAt || 0,
    };
  },

  async saveSyncTombstones(data: {
    deletedPodcastIds: Record<string, number>;
    deletedBookmarkIds: Record<string, number>;
    currentEpisodeUpdatedAt: number;
  }): Promise<void> {
    await this.setMeta('syncTombstones', data);
  },
};
