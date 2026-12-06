const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rwbPrint', { get: () => ipcRenderer.invoke('print', 'get'), print: () => ipcRenderer.invoke('print', 'print'), pdf: () => ipcRenderer.invoke('print', 'pdf') });
