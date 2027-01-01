import { Capacitor, registerPlugin } from '@capacitor/core';

interface BackgroundAudioPluginInterface {
  start(options: { title: string; subtitle?: string }): Promise<void>;
  stop(): Promise<void>;
}

const BackgroundAudio = registerPlugin<BackgroundAudioPluginInterface>('BackgroundAudio');

export interface ElectronAPI {
  platform: string;
  fetchUrl: (url: string) => Promise<{ ok: boolean; status: number; text?: string; error?: string }>;
  fetchBinary: (url: string) => Promise<{ ok: boolean; status: number; data?: ArrayBuffer; contentType?: string; error?: string }>;
  setMinimizeToTray: (enabled: boolean) => Promise<void>;
  getAppVersion: () => Promise<string>;
}

declare global {
  interface Window {
    spoolwireElectron?: ElectronAPI;
  }
}

export type RuntimePlatform = 'electron-linux' | 'electron-desktop' | 'android' | 'web';

export function getRuntimePlatform(): RuntimePlatform {
  if (typeof window !== 'undefined' && window.spoolwireElectron) {
    return window.spoolwireElectron.platform === 'linux' ? 'electron-linux' : 'electron-desktop';
  }
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    return 'android';
  }
  return 'web';
}

export function getDefaultDeviceName(): string {
  const platform = getRuntimePlatform();
  if (platform === 'electron-linux') return 'CachyOS Linux PC';
  if (platform === 'electron-desktop') return 'Desktop PC';
  if (platform === 'android') return 'Android Phone';
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return 'Android Browser';
    if (/Linux/i.test(ua)) return 'Linux PC';
  }
  return 'Spoolwire Web';
}

export function isOnUnmeteredNetwork(): boolean {
  if (typeof navigator === 'undefined') return true;
  const conn = (navigator as unknown as { connection?: { type?: string; saveData?: boolean } }).connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  if (conn.type === 'cellular') return false;
  return true;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const res = await Notification.requestPermission();
  return res === 'granted';
}

export function sendLocalNotification(title: string, body: string, icon?: string): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon });
  } catch {
    // Ignore notification failures on restricted contexts
  }
}

let wakeLockSentinel: { release: () => Promise<void> } | null = null;

export async function setScreenWakeLock(active: boolean): Promise<void> {
  try {
    if (!active) {
      if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
      return;
    }
    const nav = navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } };
    if (nav.wakeLock && !wakeLockSentinel) {
      wakeLockSentinel = await nav.wakeLock.request('screen');
    }
  } catch {
    // Wake Lock not supported or page hidden
  }
}

export async function startBackgroundAudio(title: string, subtitle?: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await BackgroundAudio.start({ title, subtitle });
  } catch {
    // Ignore if plugin unavailable
  }
}

export async function stopBackgroundAudio(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await BackgroundAudio.stop();
  } catch {
    // Ignore if plugin unavailable
  }
}
