// Міст між вікном і головним процесом: лише потрібні команди, без доступу до Node.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deck', {
  getStatus: () => ipcRenderer.invoke('status'),
  onStatus: (cb) => ipcRenderer.on('status', (_e, s) => cb(s)),
  run: (cmd, arg) => ipcRenderer.invoke('cmd', cmd, arg),
});
