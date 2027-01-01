import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Play,
  ListMusic,
  Download,
  Bell,
  Palette,
  Cloud,
  Upload,
  FileDown,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Keyboard,
  Trash2,
  Smartphone,
  Laptop,
  QrCode,
  Copy,
  KeyRound,
  Link2,
  Radio,
} from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import {
  encodePairingCode,
  generateSyncToken,
  testSyncConnection,
} from '../../services/sync';
import { getRuntimePlatform, requestNotificationPermission } from '../../services/platform';
import { formatBytes, formatRelativeDate } from '../../utils/format';
import type {
  AccentColor,
  AutoDeleteMode,
  AutoDownloadMode,
  AutoQueueMode,
  BadgeCountMode,
  ThemeMode,
  TrimSilenceLevel,
} from '../../types/podcast';

type SettingsSection = 'playback' | 'queue' | 'downloads' | 'notifications' | 'appearance' | 'sync';

const ACCENT_SWATCHES: Array<{ id: AccentColor; label: string; color: string }> = [
  { id: 'indigo', label: 'Indigo', color: '#6366f1' },
  { id: 'coral', label: 'Coral', color: '#f97316' },
  { id: 'emerald', label: 'Emerald', color: '#10b981' },
  { id: 'amber', label: 'Amber', color: '#f59e0b' },
  { id: 'violet', label: 'Violet', color: '#8b5cf6' },
  { id: 'rose', label: 'Rose', color: '#f43f5e' },
];

const ToggleRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div className="min-w-0">
      <div className="text-sm font-semibold">{label}</div>
      {description && (
        <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {description}
        </div>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer"
      style={{ backgroundColor: checked ? 'var(--accent)' : 'var(--bg-elevated)' }}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

export const SettingsView: React.FC = () => {
  const settings = usePodcastStore((s) => s.settings);
  const storageUsage = usePodcastStore((s) => s.storageUsage);
  const isSyncing = usePodcastStore((s) => s.isSyncing);
  const connectedDevices = usePodcastStore((s) => s.connectedDevices);
  const syncLanUrls = usePodcastStore((s) => s.syncLanUrls);
  const liveSyncConnected = usePodcastStore((s) => s.liveSyncConnected);
  const updateSettings = usePodcastStore((s) => s.updateSettings);
  const resetSettings = usePodcastStore((s) => s.resetSettings);
  const clearAllDownloads = usePodcastStore((s) => s.clearAllDownloads);
  const exportOpml = usePodcastStore((s) => s.exportOpml);
  const importOpmlText = usePodcastStore((s) => s.importOpmlText);
  const exportFullBackup = usePodcastStore((s) => s.exportFullBackup);
  const importFullBackup = usePodcastStore((s) => s.importFullBackup);
  const runSync = usePodcastStore((s) => s.runSync);
  const applyPairingCode = usePodcastStore((s) => s.applyPairingCode);
  const refreshSyncServerInfo = usePodcastStore((s) => s.refreshSyncServerInfo);
  const pushToast = usePodcastStore((s) => s.pushToast);

  const [section, setSection] = useState<SettingsSection>('playback');
  const [testingSync, setTestingSync] = useState(false);
  const [syncTestStatus, setSyncTestStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [selectedPairUrl, setSelectedPairUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [incomingPairCode, setIncomingPairCode] = useState('');

  const opmlInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const platform = getRuntimePlatform();

  // Refresh LAN IPs & connected devices when opening the Sync tab
  useEffect(() => {
    if (section === 'sync') {
      void refreshSyncServerInfo();
    }
  }, [section, refreshSyncServerInfo]);

  // Pick the best LAN/Tailscale URL for pairing QR codes (avoid localhost so phone can reach PC!)
  const effectivePairServerUrl =
    selectedPairUrl ||
    (settings.syncServerUrl.includes('localhost') || settings.syncServerUrl.includes('127.0.0.1')
      ? syncLanUrls[0] || settings.syncServerUrl
      : settings.syncServerUrl);

  const pairingCode =
    effectivePairServerUrl && settings.syncToken
      ? encodePairingCode(effectivePairServerUrl, settings.syncToken)
      : '';

  useEffect(() => {
    if (section !== 'sync' || !pairingCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(pairingCode, {
      width: 200,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [section, pairingCode]);

  const sections: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'playback', label: 'Playback & Audio', icon: <Play size={16} /> },
    { id: 'queue', label: 'Queue & Up Next', icon: <ListMusic size={16} /> },
    { id: 'downloads', label: 'Downloads & Storage', icon: <Download size={16} /> },
    { id: 'notifications', label: 'Refresh & Alerts', icon: <Bell size={16} /> },
    { id: 'appearance', label: 'Appearance & UI', icon: <Palette size={16} /> },
    { id: 'sync', label: 'Sync & Backup', icon: <Cloud size={16} /> },
  ];

  const handleOpmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      await importOpmlText(text);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'OPML import failed', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      await importFullBackup(text);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Backup restore failed', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="p-4 md:p-7 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Pro playback effects, download rules, appearance, and multi-device sync
          </p>
        </div>
        <span
          className="px-3 py-1.5 rounded-xl text-xs font-semibold border"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          Runtime: {platform}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Settings Category Navigation */}
        <div className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {sections.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-semibold shrink-0 transition-colors cursor-pointer text-left"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {s.icon}
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Settings Panel Content */}
        <div
          className="lg:col-span-9 rounded-3xl p-5 md:p-7 border divide-y"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            ['--tw-divide-opacity' as string]: 1,
          }}
        >
          {/* 1. PLAYBACK & AUDIO */}
          {section === 'playback' && (
            <div className="space-y-2 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pb-4 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-sm font-semibold">Default Playback Speed</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Global speed (can be overridden per podcast)
                    </div>
                  </div>
                  <span className="text-sm font-bold" style={{ color: 'var(--accent-text)' }}>
                    {settings.playbackSpeed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.05}
                  value={settings.playbackSpeed}
                  onChange={(e) => void updateSettings({ playbackSpeed: Number(e.target.value) })}
                  className="wc-range w-full"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[0.75, 1.0, 1.2, 1.5, 1.75, 2.0, 2.5].map((sp) => (
                    <button
                      key={sp}
                      onClick={() => void updateSettings({ playbackSpeed: sp })}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          Math.abs(settings.playbackSpeed - sp) < 0.03 ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: Math.abs(settings.playbackSpeed - sp) < 0.03 ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Skip Backward Interval</label>
                  <select
                    value={settings.skipBackwardSeconds}
                    onChange={(e) => void updateSettings({ skipBackwardSeconds: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {[5, 10, 15, 20, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>
                        {s} seconds
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5">Skip Forward Interval</label>
                  <select
                    value={settings.skipForwardSeconds}
                    onChange={(e) => void updateSettings({ skipForwardSeconds: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {[5, 10, 15, 20, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>
                        {s} seconds
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="py-4 space-y-2.5">
                <div className="text-sm font-semibold">Trim Silence</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Automatically speeds through dead air and pauses in speech using real-time audio analysis
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['off', 'mild', 'medium', 'aggressive'] as TrimSilenceLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => void updateSettings({ trimSilence: lvl })}
                      className="py-2 rounded-xl text-xs font-semibold capitalize cursor-pointer"
                      style={{
                        backgroundColor: settings.trimSilence === lvl ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: settings.trimSilence === lvl ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                label="Voice Boost & Volume Normalization"
                description="Enhances vocal clarity with presence EQ and dynamic range compression"
                checked={settings.voiceBoost}
                onChange={(v) => void updateSettings({ voiceBoost: v })}
              />

              <ToggleRow
                label="Continuous Playback"
                description="Automatically play the next episode in your Up Next queue—or the next most recent unplayed episode—when one finishes"
                checked={settings.continuousPlayback}
                onChange={(v) => void updateSettings({ continuousPlayback: v })}
              />

              <div className="py-3 space-y-3">
                <ToggleRow
                  label="Smart Resume (Auto-Rewind)"
                  description="Rewind a few seconds when resuming after being paused"
                  checked={settings.smartResume}
                  onChange={(v) => void updateSettings({ smartResume: v })}
                />
                {settings.smartResume && (
                  <div className="flex items-center justify-between pl-2">
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Rewind duration on resume
                    </span>
                    <select
                      value={settings.smartResumeSeconds}
                      onChange={(e) => void updateSettings({ smartResumeSeconds: Number(e.target.value) })}
                      className="px-3 py-1.5 rounded-lg text-xs border outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {[3, 5, 8, 10, 15].map((s) => (
                        <option key={s} value={s}>
                          {s} seconds
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">Default Intro Skip (sec)</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={settings.defaultIntroSkipSeconds}
                    onChange={(e) =>
                      void updateSettings({ defaultIntroSkipSeconds: Math.max(0, Number(e.target.value)) })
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
                  <label className="block text-sm font-semibold mb-1">Default Outro Skip (sec)</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={settings.defaultOutroSkipSeconds}
                    onChange={(e) =>
                      void updateSettings({ defaultOutroSkipSeconds: Math.max(0, Number(e.target.value)) })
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

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Mark as Played Threshold</label>
                  <select
                    value={settings.markPlayedThresholdPercent}
                    onChange={(e) =>
                      void updateSettings({ markPlayedThresholdPercent: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value={90}>At 90% completed</option>
                    <option value={95}>At 95% completed (Recommended)</option>
                    <option value={98}>At 98% completed</option>
                    <option value={100}>Only at 100% end</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5">Headphone / Media Next Key</label>
                  <select
                    value={settings.headphoneControlsMode}
                    onChange={(e) =>
                      void updateSettings({
                        headphoneControlsMode: e.target.value as 'skip' | 'track',
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="skip">Skip Forward / Backward interval</option>
                    <option value="track">Next Episode in Queue</option>
                  </select>
                </div>
              </div>

              <ToggleRow
                label="Sleep Timer Gentle Fade-Out"
                description="Gradually fades audio volume during the final 10 seconds before pausing"
                checked={settings.sleepTimerFadeOut}
                onChange={(v) => void updateSettings({ sleepTimerFadeOut: v })}
              />

              <ToggleRow
                label="Keep Screen Awake During Playback"
                description="Prevents device screen sleep while playing (useful on tablets & car mounts)"
                checked={settings.keepScreenAwake}
                onChange={(v) => void updateSettings({ keepScreenAwake: v })}
              />
            </div>
          )}

          {/* 2. QUEUE & UP NEXT */}
          {section === 'queue' && (
            <div className="space-y-2 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pb-4 space-y-2">
                <div className="text-sm font-semibold">Auto-Add New Episodes to Queue</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Automatically insert newly discovered episodes when feeds refresh (overridable per podcast)
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {(
                    [
                      { id: 'off', label: 'Off' },
                      { id: 'play_next', label: 'Play Next (Top)' },
                      { id: 'play_last', label: 'Add to Bottom' },
                    ] as Array<{ id: AutoQueueMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => void updateSettings({ autoAddToQueue: opt.id })}
                      className="py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.autoAddToQueue === opt.id ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: settings.autoAddToQueue === opt.id ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                label="Auto-Remove Played Episodes from Queue"
                description="Clears episodes from Up Next as soon as they are marked played"
                checked={settings.autoRemovePlayedFromQueue}
                onChange={(v) => void updateSettings({ autoRemovePlayedFromQueue: v })}
              />

              <ToggleRow
                label="Auto-Play When Adding to Empty Queue"
                description="Starts playing immediately if nothing is loaded when you queue an episode"
                checked={settings.autoPlayOnQueueAdd}
                onChange={(v) => void updateSettings({ autoPlayOnQueueAdd: v })}
              />
            </div>
          )}

          {/* 3. DOWNLOADS & STORAGE */}
          {section === 'downloads' && (
            <div className="space-y-2 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pb-4 space-y-2">
                <div className="text-sm font-semibold">Auto-Download New Episodes</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {(
                    [
                      { id: 'off', label: 'Off' },
                      { id: 'latest_1', label: 'Latest 1' },
                      { id: 'latest_3', label: 'Latest 3' },
                      { id: 'all_new', label: 'All New' },
                    ] as Array<{ id: AutoDownloadMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => void updateSettings({ autoDownloadMode: opt.id })}
                      className="py-2 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.autoDownloadMode === opt.id ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: settings.autoDownloadMode === opt.id ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                label="Download on Wi-Fi / Unmetered Only"
                description="Avoids downloading large audio files when on cellular data"
                checked={settings.downloadWifiOnly}
                onChange={(v) => void updateSettings({ downloadWifiOnly: v })}
              />

              <ToggleRow
                label="Allow Streaming on Cellular / Metered Networks"
                description="Disable to only play downloaded episodes when away from Wi-Fi"
                checked={settings.streamOverMetered}
                onChange={(v) => void updateSettings({ streamOverMetered: v })}
              />

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Auto-Delete Played Downloads</label>
                  <select
                    value={settings.autoDeletePlayedDownloads}
                    onChange={(e) =>
                      void updateSettings({ autoDeletePlayedDownloads: e.target.value as AutoDeleteMode })
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="immediately">Immediately when played</option>
                    <option value="after_24h">After 24 hours</option>
                    <option value="never">Never (manual cleanup)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5">Keep Downloads per Podcast</label>
                  <select
                    value={settings.episodeRetentionLimit}
                    onChange={(e) => void updateSettings({ episodeRetentionLimit: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value={0}>Unlimited</option>
                    <option value={1}>Keep latest 1 episode</option>
                    <option value={3}>Keep latest 3 episodes</option>
                    <option value={5}>Keep latest 5 episodes</option>
                    <option value={10}>Keep latest 10 episodes</option>
                    <option value={20}>Keep latest 20 episodes</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">
                    Offline Storage Used: {formatBytes(storageUsage.totalDownloadBytes)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {storageUsage.downloadCount} downloaded audio file{storageUsage.downloadCount === 1 ? '' : 's'}
                  </div>
                </div>
                <button
                  onClick={() => void clearAllDownloads()}
                  disabled={storageUsage.downloadCount === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/30 hover:bg-rose-500/10 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 size={14} /> Clear All Downloads
                </button>
              </div>
            </div>
          )}

          {/* 4. REFRESH & NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-2 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Background Feed Refresh</label>
                  <select
                    value={settings.refreshIntervalMinutes}
                    onChange={(e) => void updateSettings({ refreshIntervalMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value={0}>Manual only</option>
                    <option value={15}>Every 15 minutes</option>
                    <option value={30}>Every 30 minutes</option>
                    <option value={60}>Every 1 hour</option>
                    <option value={120}>Every 2 hours</option>
                    <option value={360}>Every 6 hours</option>
                    <option value={1440}>Daily</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5">Badge Counter Display</label>
                  <select
                    value={settings.badgeCountMode}
                    onChange={(e) => void updateSettings({ badgeCountMode: e.target.value as BadgeCountMode })}
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="unplayed">Unplayed Episodes</option>
                    <option value="in_progress">In Progress Episodes</option>
                    <option value="queue">Up Next Queue Count</option>
                    <option value="off">Hidden / Off</option>
                  </select>
                </div>
              </div>

              <ToggleRow
                label="Refresh Feeds on App Launch"
                description="Automatically check for new episodes when you open Spoolwire"
                checked={settings.refreshOnLaunch}
                onChange={(v) => void updateSettings({ refreshOnLaunch: v })}
              />

              <div className="pt-3 space-y-2">
                <ToggleRow
                  label="New Episode Notifications"
                  description="Show native desktop / Android notifications when new episodes arrive"
                  checked={settings.notificationsEnabled}
                  onChange={async (v) => {
                    if (v) {
                      const granted = await requestNotificationPermission();
                      if (!granted) {
                        pushToast('Enable notifications in system/browser settings to receive alerts', 'info');
                      }
                    }
                    await updateSettings({ notificationsEnabled: v });
                  }}
                />
              </div>
            </div>
          )}

          {/* 5. APPEARANCE & UI */}
          {section === 'appearance' && (
            <div className="space-y-4 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pb-4 space-y-2.5">
                <div className="text-sm font-semibold">Theme Mode</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'system', label: 'System Auto' },
                      { id: 'dark', label: 'Dark Slate' },
                      { id: 'oled', label: 'OLED True Black' },
                      { id: 'light', label: 'Light' },
                    ] as Array<{ id: ThemeMode; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => void updateSettings({ theme: t.id })}
                      className="py-2.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: settings.theme === t.id ? 'var(--accent)' : 'var(--bg-elevated)',
                        borderColor: settings.theme === t.id ? 'var(--accent)' : 'var(--border-subtle)',
                        color: settings.theme === t.id ? '#fff' : 'var(--text-primary)',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="py-4 space-y-2.5">
                <div className="text-sm font-semibold">Accent Color</div>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      onClick={() => void updateSettings({ accentColor: sw.id })}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.accentColor === sw.id ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        borderColor:
                          settings.accentColor === sw.id ? sw.color : 'var(--border-subtle)',
                      }}
                    >
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: sw.color }} />
                      {sw.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Default Start Screen</label>
                  <select
                    value={settings.defaultTab}
                    onChange={(e) =>
                      void updateSettings({
                        defaultTab: e.target.value as 'home' | 'library' | 'discover' | 'filters',
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="home">Home</option>
                    <option value="library">Podcasts Library</option>
                    <option value="discover">Discover</option>
                    <option value="filters">Smart Filters</option>
                  </select>
                </div>
              </div>

              <ToggleRow
                label="Compact Episode Rows"
                description="Fit more episodes on screen with tighter spacing"
                checked={settings.compactEpisodeList}
                onChange={(v) => void updateSettings({ compactEpisodeList: v })}
              />

              <ToggleRow
                label="Show Episode-Specific Artwork"
                description="Display individual episode cover art instead of always showing the podcast cover"
                checked={settings.showEpisodeArtwork}
                onChange={(v) => void updateSettings({ showEpisodeArtwork: v })}
              />

              <ToggleRow
                label="Minimize to System Tray on Close (Linux/Desktop)"
                description="Keep playing in the background when you close the desktop window"
                checked={settings.minimizeToTray}
                onChange={(v) => void updateSettings({ minimizeToTray: v })}
              />

              {/* Keyboard Shortcuts Reference */}
              <div className="pt-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Keyboard size={16} style={{ color: 'var(--accent)' }} />
                  Desktop Keyboard Shortcuts
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    ['Space', 'Play / Pause'],
                    ['← / →', 'Skip Back / Forward'],
                    ['[ / ]', 'Slower / Faster Speed'],
                    ['↑ / ↓', 'Volume Up / Down'],
                    ['M', 'Mute / Unmute'],
                    ['Q', 'Toggle Up Next Queue'],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between px-3 py-2 rounded-xl"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <kbd className="font-mono font-bold" style={{ color: 'var(--accent-text)' }}>
                        {k}
                      </kbd>
                      <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 6. SYNC & BACKUP */}
          {section === 'sync' && (
            <div className="space-y-5 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {/* Self-Hosted Sync Server */}
              <div className="pb-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-2">
                      Phone ↔ PC Live Sync
                      {settings.syncEnabled && liveSyncConnected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300">
                          <Radio size={11} className="animate-pulse" /> Live
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Syncs subscriptions, exact playback position, active episode handoff, Up Next queue, bookmarks, per-podcast overrides, theme, and all settings in real time.
                    </p>
                  </div>
                </div>

                <ToggleRow
                  label="Enable Live Multi-Device Sync"
                  description="Automatically pushes changes & receives live updates from your phone and other PCs"
                  checked={settings.syncEnabled}
                  onChange={(v) => void updateSettings({ syncEnabled: v })}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Sync Server URL
                    </label>
                    <input
                      type="url"
                      value={settings.syncServerUrl}
                      onChange={(e) => void updateSettings({ syncServerUrl: e.target.value })}
                      placeholder="http://192.168.1.100:8787"
                      className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Sync Token / Passphrase
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const token = generateSyncToken();
                          void updateSettings({ syncToken: token, syncEnabled: true });
                          pushToast('Generated a secure sync token', 'success');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        <KeyRound size={11} /> Generate Token
                      </button>
                    </div>
                    <input
                      type="password"
                      value={settings.syncToken}
                      onChange={(e) => void updateSettings({ syncToken: e.target.value })}
                      placeholder="Shared secret across your phone & PCs"
                      className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      This Device Name
                    </label>
                    <input
                      type="text"
                      value={settings.deviceName}
                      onChange={(e) => void updateSettings({ deviceName: e.target.value })}
                      placeholder="e.g. CachyOS Desktop or Pixel Phone"
                      className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={async () => {
                      setTestingSync(true);
                      const res = await testSyncConnection(settings.syncServerUrl, settings.syncToken);
                      setSyncTestStatus(res);
                      if (res.ok) await refreshSyncServerInfo();
                      setTestingSync(false);
                    }}
                    disabled={testingSync || !settings.syncServerUrl}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    {testingSync ? <Loader2 size={14} className="animate-spin" /> : <Cloud size={14} />}
                    Test Connection
                  </button>

                  <button
                    onClick={() => void runSync(false)}
                    disabled={isSyncing || !settings.syncServerUrl}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    {isSyncing ? <Loader2 size={14} className="animate-spin" /> : <Cloud size={14} />}
                    Sync Now
                  </button>

                  {settings.lastSyncedAt && (
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Last synced {formatRelativeDate(settings.lastSyncedAt)}
                    </span>
                  )}
                </div>

                {syncTestStatus && (
                  <div
                    className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl ${
                      syncTestStatus.ok
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {syncTestStatus.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    {syncTestStatus.message}
                  </div>
                )}

                {/* Pair Phone <-> PC Box */}
                <div
                  className="rounded-2xl p-4 border space-y-4"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <QrCode size={16} style={{ color: 'var(--accent)' }} />
                      Pair Android Phone & Other PCs
                    </div>
                    {syncLanUrls.length > 0 && (
                      <select
                        value={effectivePairServerUrl}
                        onChange={(e) => setSelectedPairUrl(e.target.value)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-mono border outline-none"
                        style={{
                          backgroundColor: 'var(--bg-secondary)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {syncLanUrls.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {pairingCode ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {qrDataUrl && (
                        <div className="p-2 rounded-2xl bg-white shrink-0 shadow">
                          <img src={qrDataUrl} alt="Spoolwire Pairing QR Code" className="w-36 h-36" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          On your Android phone or second PC, open <strong>Settings → Sync & Backup</strong> and paste this Pairing Code (or scan the QR code with a QR scanner) to sync instantly via{' '}
                          <code className="font-mono" style={{ color: 'var(--accent-text)' }}>
                            {effectivePairServerUrl}
                          </code>
                          .
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(pairingCode);
                              pushToast('Pairing code copied to clipboard', 'success');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: 'var(--accent)' }}
                          >
                            <Copy size={13} /> Copy Pairing Code
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Click <strong>Generate Token</strong> above to create a secure Pairing QR Code &amp; code for your Android phone.
                    </p>
                  )}

                  {/* Paste Pairing Code on Second Device */}
                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Have a Pairing Code from your PC or Phone? Paste it here:
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={incomingPairCode}
                        onChange={(e) => setIncomingPairCode(e.target.value)}
                        placeholder="spoolwire-pair:eyJ1Ijoi..."
                        className="flex-1 px-3 py-2 rounded-xl text-xs font-mono border outline-none"
                        style={{
                          backgroundColor: 'var(--bg-secondary)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={!incomingPairCode.trim() || isSyncing}
                        onClick={async () => {
                          const ok = await applyPairingCode(incomingPairCode);
                          if (ok) setIncomingPairCode('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        <Link2 size={13} /> Pair & Sync
                      </button>
                    </div>
                  </div>
                </div>

                {/* Connected Devices List */}
                {connectedDevices.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Synced Devices ({connectedDevices.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {connectedDevices.map((dev) => {
                        const isPhone = dev.platform.includes('android');
                        return (
                          <div
                            key={dev.deviceName}
                            className="flex items-center gap-3 p-3 rounded-xl border"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                            >
                              {isPhone ? <Smartphone size={17} /> : <Laptop size={17} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate">
                                {dev.deviceName}
                                {dev.deviceName === settings.deviceName && (
                                  <span className="ml-1.5 text-[10px] font-normal" style={{ color: 'var(--accent-text)' }}>
                                    (this device)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                                {formatRelativeDate(dev.lastSeenAt)}
                                {dev.currentEpisodeTitle ? ` · ${dev.currentEpisodeTitle}` : ''}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <ToggleRow
                  label="Auto-Sync on App Launch"
                  checked={settings.autoSyncOnLaunch}
                  onChange={(v) => void updateSettings({ autoSyncOnLaunch: v })}
                />
                <ToggleRow
                  label="Auto-Sync When Pausing Playback"
                  checked={settings.autoSyncOnPause}
                  onChange={(v) => void updateSettings({ autoSyncOnPause: v })}
                />
              </div>

              {/* OPML & Full JSON Backup */}
              <div className="py-5 space-y-3">
                <div className="text-sm font-bold">OPML & Full Backup Import / Export</div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Move subscriptions between Pocket Casts, AntennaPod, Apple Podcasts, Overcast, or restore a full Spoolwire snapshot.
                </p>

                <input
                  ref={opmlInputRef}
                  type="file"
                  accept=".opml,.xml"
                  onChange={(e) => void handleOpmlFile(e)}
                  className="hidden"
                />
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json"
                  onChange={(e) => void handleBackupFile(e)}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={exportOpml}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <FileDown size={15} /> Export Subscriptions (OPML)
                  </button>
                  <button
                    onClick={() => opmlInputRef.current?.click()}
                    disabled={importing}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <Upload size={15} /> Import OPML File
                  </button>
                  <button
                    onClick={exportFullBackup}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <FileDown size={15} /> Export Full Backup (JSON)
                  </button>
                  <button
                    onClick={() => backupInputRef.current?.click()}
                    disabled={importing}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <Upload size={15} /> Restore Full Backup (JSON)
                  </button>
                </div>
              </div>

              {/* Reset */}
              <div className="pt-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold">Reset Settings</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Restore all global preferences to defaults (keeps your subscriptions)
                  </div>
                </div>
                <button
                  onClick={() => {
                    if (window.confirm('Reset all global Spoolwire settings to default values?')) {
                      void resetSettings();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/30 hover:bg-rose-500/10 cursor-pointer"
                >
                  <RotateCcw size={14} /> Reset Defaults
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
