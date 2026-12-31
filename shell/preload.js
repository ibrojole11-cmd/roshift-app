// The few things the page may ask the window to do
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'win' : 'linux',
  open: url => ipcRenderer.send('open', String(url)), // in your browser
  restart: () => ipcRenderer.send('restart'), // with the update
  app: { // updates, and deleting Roshift. Each one answers with how things are now: { version, auto, ready, found, part, busy, can }
    now: () => ipcRenderer.invoke('app', 'now'), auto: on => ipcRenderer.invoke('app', 'auto', !!on), check: () => ipcRenderer.invoke('app', 'check'), update: () => ipcRenderer.invoke('app', 'update'), remove: all => ipcRenderer.invoke('app', 'remove', !!all),
    on: then => ipcRenderer.on('app', (e, x) => then({ ...x })),
  },
  pay: { // Stripe's page, inside the window
    open: (url, home, top) => ipcRenderer.send('pay', { do: 'open', url: String(url), home: String(home), top: +top }), close: () => ipcRenderer.send('pay', { do: 'close' }), place: top => ipcRenderer.send('pay', { do: 'place', top: +top }),
    on: then => ipcRenderer.on('pay', (e, x) => then({ ...x })),
  },
  on: then => ipcRenderer.on('say', (e, what, on) => then(String(what), !!on)),
});
