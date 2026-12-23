const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pusula', {
  invoke: (action, input) => ipcRenderer.invoke('pusula:action', action, input),
  onRefresh: callback => ipcRenderer.on('pusula:refresh', () => callback()),
  onVaultLock: callback => ipcRenderer.on('pusula:vault-lock', () => callback()),
  onAppLock: callback => ipcRenderer.on('pusula:app-locked', () => callback()),
  onAlarm: callback => ipcRenderer.on('pusula:alarm', (_event, alarm) => callback(alarm))
});
