const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rwb', { call: (m, a) => ipcRenderer.invoke('rpc', m, a) });
