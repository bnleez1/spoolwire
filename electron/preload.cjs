const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spoolwireElectron', {
  platform: process.platform,
  fetchUrl: (url) => ipcRenderer.invoke('spoolwire:fetch-url', url),
  fetchBinary: (url) => ipcRenderer.invoke('spoolwire:fetch-binary', url),
  setMinimizeToTray: (enabled) => ipcRenderer.invoke('spoolwire:set-minimize-to-tray', enabled),
  getAppVersion: () => ipcRenderer.invoke('spoolwire:get-app-version'),
});
