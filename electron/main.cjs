const { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const isDev = process.env.ELECTRON_DEV === '1';
let mainWindow = null;
let tray = null;
let minimizeToTray = false;
let isQuitting = false;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
      return parsed;
    }
  } catch {
    // Use defaults
  }
  return { width: 1280, height: 820 };
}

function saveWindowState(win) {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  try {
    const bounds = win.getBounds();
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(bounds, null, 2));
  } catch {
    // Ignore write failures
  }
}

function ensureTray() {
  if (tray) return;
  const iconPath = path.join(__dirname, '..', 'public', 'icon.svg');
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 22, height: 22 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip('Spoolwire Podcast Client');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show Spoolwire',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Spoolwire',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) mainWindow.hide();
      else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

function createWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 400,
    minHeight: 600,
    title: 'Spoolwire',
    backgroundColor: '#0d1017',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? url.startsWith('http://localhost:5173') : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    }
  });

  mainWindow.on('close', (event) => {
    saveWindowState(mainWindow);
    if (minimizeToTray && !isQuitting) {
      event.preventDefault();
      ensureTray();
      mainWindow.hide();
    }
  });

  if (isDev) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function assertHttpUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted');
  }
  return parsed.toString();
}

ipcMain.handle('spoolwire:fetch-url', async (_event, rawUrl) => {
  try {
    const safeUrl = assertHttpUrl(rawUrl);
    const res = await fetch(safeUrl, {
      headers: {
        'User-Agent': 'Spoolwire/1.0 (Desktop Podcast Client)',
        Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
      },
      redirect: 'follow',
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('spoolwire:fetch-binary', async (_event, rawUrl) => {
  try {
    const safeUrl = assertHttpUrl(rawUrl);
    const res = await fetch(safeUrl, {
      headers: { 'User-Agent': 'Spoolwire/1.0 (Desktop Podcast Client)' },
      redirect: 'follow',
    });
    const data = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || 'audio/mpeg';
    return { ok: res.ok, status: res.status, data, contentType };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('spoolwire:set-minimize-to-tray', async (_event, enabled) => {
  minimizeToTray = Boolean(enabled);
  if (minimizeToTray) {
    ensureTray();
  } else if (tray) {
    tray.destroy();
    tray = null;
  }
});

ipcMain.handle('spoolwire:get-app-version', async () => app.getVersion());

// Improve Wayland/Linux media key & MPRIS integration and allow seamless episode auto-advance
app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
