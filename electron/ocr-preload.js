const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ocrHost', {
  onJob: fn => ipcRenderer.on('ocr-job', (_e, job) => fn(job)),
  done: (id, res, err) => ipcRenderer.send('ocr-done', { id, res, err }),
  status: (id, msg) => ipcRenderer.send('ocr-status', { id, msg }),
  ready: () => ipcRenderer.send('ocr-ready'),
});
