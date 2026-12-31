import type {
  AppSettings,
  Bookmark,
  ConnectedDevice,
  Episode,
  ListeningStats,
  Podcast,
  SyncEpisodeState,
  SyncPayload,
  SyncServerInfo,
} from '../types/podcast';

export interface SyncResult {
  merged: SyncPayload;
  pushedAt: number;
  devices: ConnectedDevice[];
}

export async function fetchSyncServerInfo(
  serverUrl: string,
  token: string
): Promise<SyncServerInfo> {
  const base = serverUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/api/info`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    throw new Error(`Server returned HTTP ${res.status}`);
  }
  return (await res.json()) as SyncServerInfo;
}

export async function testSyncConnection(
  serverUrl: string,
  token: string
): Promise<{ ok: boolean; message: string; info?: SyncServerInfo }> {
  try {
    const info = await fetchSyncServerInfo(serverUrl, token);
    return {
      ok: true,
      message: `Connected (Spoolwire Sync v${info.version || '1.1'}) · ${info.devices.length} device(s)`,
      info,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach sync server',
    };
  }
}

export function generateSyncToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function encodePairingCode(serverUrl: string, token: string): string {
  const cleanUrl = serverUrl.trim().replace(/\/$/, '');
  const payload = JSON.stringify({ u: cleanUrl, t: token.trim() });
  const b64 = btoa(unescape(encodeURIComponent(payload)));
  return `spoolwire-pair:${b64}`;
}

export function decodePairingCode(raw: string): { serverUrl: string; syncToken: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    // Support full URL with ?pair=... query param (from QR code scan)
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      const pairParam = parsed.searchParams.get('pair');
      if (pairParam) return decodePairingCode(pairParam);
      return null;
    }

    const b64 = trimmed.startsWith('spoolwire-pair:')
      ? trimmed.slice('spoolwire-pair:'.length)
      : trimmed;
    const jsonText = decodeURIComponent(escape(atob(b64)));
    const parsed = JSON.parse(jsonText) as { u?: string; t?: string };
    if (typeof parsed.u === 'string' && parsed.u.startsWith('http')) {
      return { serverUrl: parsed.u.replace(/\/$/, ''), syncToken: parsed.t || '' };
    }
  } catch {
    return null;
  }
  return null;
}

export function mergeSyncPayloads(local: SyncPayload, remote: SyncPayload | null): SyncPayload {
  if (!remote) return local;

  // Merge deletion tombstones (keep latest deletion timestamp)
  const deletedPodcastIds: Record<string, number> = { ...(remote.deletedPodcastIds || {}) };
  for (const [id, ts] of Object.entries(local.deletedPodcastIds || {})) {
    deletedPodcastIds[id] = Math.max(deletedPodcastIds[id] || 0, ts);
  }

  const deletedBookmarkIds: Record<string, number> = { ...(remote.deletedBookmarkIds || {}) };
  for (const [id, ts] of Object.entries(local.deletedBookmarkIds || {})) {
    deletedBookmarkIds[id] = Math.max(deletedBookmarkIds[id] || 0, ts);
  }

  // Merge podcasts by latest updatedAt, respecting deletion tombstones
  const podMap = new Map<string, Podcast>();
  for (const p of remote.podcasts || []) podMap.set(p.id, p);
  for (const p of local.podcasts || []) {
    const prev = podMap.get(p.id);
    if (!prev || p.updatedAt >= prev.updatedAt) {
      podMap.set(p.id, p);
    }
  }
  for (const [id, delTs] of Object.entries(deletedPodcastIds)) {
    const pod = podMap.get(id);
    if (pod && delTs >= pod.updatedAt) {
      podMap.delete(id);
    }
  }

  // Merge episode states by latest updatedAt (only for active podcasts)
  const epMap = new Map<string, SyncEpisodeState>();
  for (const e of remote.episodeStates || []) {
    if (podMap.size === 0 || podMap.has(e.podcastId) || !deletedPodcastIds[e.podcastId]) {
      epMap.set(e.id, e);
    }
  }
  for (const e of local.episodeStates || []) {
    if (deletedPodcastIds[e.podcastId] && !podMap.has(e.podcastId)) continue;
    const prev = epMap.get(e.id);
    if (!prev || e.updatedAt >= prev.updatedAt) {
      epMap.set(e.id, e);
    }
  }

  // Merge bookmarks (union by id, respecting deletion tombstones)
  const bmMap = new Map<string, Bookmark>();
  for (const b of remote.bookmarks || []) bmMap.set(b.id, b);
  for (const b of local.bookmarks || []) bmMap.set(b.id, b);
  for (const [id, delTs] of Object.entries(deletedBookmarkIds)) {
    const bm = bmMap.get(id);
    if (bm && delTs >= bm.createdAt) {
      bmMap.delete(id);
    }
  }

  // Queue: newest queueUpdatedAt wins
  const useLocalQueue = (local.queueUpdatedAt || 0) >= (remote.queueUpdatedAt || 0);
  const queue = useLocalQueue ? local.queue : remote.queue;
  const queueUpdatedAt = Math.max(local.queueUpdatedAt || 0, remote.queueUpdatedAt || 0);

  // Active playing episode handoff: newest currentEpisodeUpdatedAt wins
  const useLocalActive =
    (local.currentEpisodeUpdatedAt || 0) >= (remote.currentEpisodeUpdatedAt || 0);
  const currentEpisodeId = useLocalActive
    ? local.currentEpisodeId ?? null
    : remote.currentEpisodeId ?? null;
  const currentEpisodeTitle = useLocalActive
    ? local.currentEpisodeTitle
    : remote.currentEpisodeTitle;
  const currentEpisodeUpdatedAt = Math.max(
    local.currentEpisodeUpdatedAt || 0,
    remote.currentEpisodeUpdatedAt || 0
  );

  // Settings: newest updatedAt wins, preserving local sync credentials & deviceName
  const winningSettings: AppSettings =
    (local.settings.updatedAt || 0) >= (remote.settings?.updatedAt || 0)
      ? { ...local.settings }
      : {
          ...remote.settings,
          syncEnabled: local.settings.syncEnabled,
          syncServerUrl: local.settings.syncServerUrl,
          syncToken: local.settings.syncToken,
          deviceName: local.settings.deviceName,
        };

  // Stats: take max counters across devices
  const perPodcastSeconds: Record<string, number> = { ...(remote.stats?.perPodcastSeconds || {}) };
  for (const [k, v] of Object.entries(local.stats.perPodcastSeconds || {})) {
    perPodcastSeconds[k] = Math.max(perPodcastSeconds[k] || 0, v);
  }
  const stats: ListeningStats = {
    totalListeningSeconds: Math.max(
      local.stats.totalListeningSeconds,
      remote.stats?.totalListeningSeconds || 0
    ),
    timeSavedBySpeedSeconds: Math.max(
      local.stats.timeSavedBySpeedSeconds,
      remote.stats?.timeSavedBySpeedSeconds || 0
    ),
    timeSavedByTrimSilenceSeconds: Math.max(
      local.stats.timeSavedByTrimSilenceSeconds,
      remote.stats?.timeSavedByTrimSilenceSeconds || 0
    ),
    episodesCompleted: Math.max(
      local.stats.episodesCompleted,
      remote.stats?.episodesCompleted || 0
    ),
    startedAt: Math.min(local.stats.startedAt, remote.stats?.startedAt || local.stats.startedAt),
    perPodcastSeconds,
    updatedAt: Date.now(),
  };

  return {
    version: 1,
    exportedAt: Date.now(),
    deviceName: local.deviceName,
    platform: local.platform,
    currentEpisodeId,
    currentEpisodeTitle,
    currentEpisodeUpdatedAt,
    podcasts: Array.from(podMap.values()),
    deletedPodcastIds,
    episodeStates: Array.from(epMap.values()),
    queue,
    queueUpdatedAt,
    bookmarks: Array.from(bmMap.values()),
    deletedBookmarkIds,
    settings: winningSettings,
    stats,
  };
}

export async function syncWithServer(
  serverUrl: string,
  token: string,
  localPayload: SyncPayload
): Promise<SyncResult> {
  const base = serverUrl.replace(/\/$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Pull existing state
  let remotePayload: SyncPayload | null = null;
  const pullRes = await fetch(`${base}/api/sync`, { headers });
  if (pullRes.ok) {
    const body = (await pullRes.json()) as { payload: SyncPayload | null };
    remotePayload = body.payload;
  } else if (pullRes.status !== 404) {
    throw new Error(`Sync pull failed (HTTP ${pullRes.status})`);
  }

  const merged = mergeSyncPayloads(localPayload, remotePayload);

  // Push merged state
  const pushRes = await fetch(`${base}/api/sync`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ payload: merged }),
  });

  if (!pushRes.ok) {
    throw new Error(`Sync push failed (HTTP ${pushRes.status})`);
  }

  const pushJson = (await pushRes.json()) as { updatedAt?: number; devices?: ConnectedDevice[] };

  return {
    merged,
    pushedAt: pushJson.updatedAt || Date.now(),
    devices: pushJson.devices || [],
  };
}

export function subscribeToSyncEvents(
  serverUrl: string,
  token: string,
  localDeviceName: string,
  onRemoteUpdate: (sourceDevice: string) => void
): () => void {
  if (typeof EventSource === 'undefined' || !serverUrl) return () => {};
  const base = serverUrl.replace(/\/$/, '');
  const url = `${base}/api/sync/events${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  const es = new EventSource(url);

  es.addEventListener('sync_updated', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data) as { sourceDevice?: string };
      if (data.sourceDevice && data.sourceDevice === localDeviceName) {
        return; // Ignore echo from our own device
      }
      onRemoteUpdate(data.sourceDevice || 'Another device');
    } catch {
      onRemoteUpdate('Another device');
    }
  });

  return () => {
    es.close();
  };
}

export function buildEpisodeSyncStates(episodes: Episode[]): SyncEpisodeState[] {
  return episodes
    .filter((e) => e.position > 0 || e.played || e.starred || e.archived)
    .map((e) => ({
      id: e.id,
      podcastId: e.podcastId,
      position: e.position,
      played: e.played,
      playedAt: e.playedAt,
      starred: e.starred,
      archived: e.archived,
      updatedAt: e.updatedAt,
    }));
}
