const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('driftNative', {
  quit: () => ipcRenderer.send('quit'),
  toggleFullscreen: () => ipcRenderer.send('fullscreen')
});
