// The few things the page may ask the window to do
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'win' : 'linux',
  open: url => ipcRenderer.send('open', String(url)), // in your browser
  restart: () => ipcRenderer.send('restart'), // with the update
  on: then => ipcRenderer.on('say', (e, what, on) => then(String(what), !!on)),
});
