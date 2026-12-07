const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: p => ipcRenderer.invoke('settings:set', p),
  pickFolder: t => ipcRenderer.invoke('folder:pick', t),
  defaults: () => ipcRenderer.invoke('folder:defaults'),
  rootDirs: r => ipcRenderer.invoke('root:dirs', r),
  rootLoose: r => ipcRenderer.invoke('root:loose', r),
  moveInto: o => ipcRenderer.invoke('file:moveInto', o),
  readFile: p => ipcRenderer.invoke('file:read', p),
  exists: p => ipcRenderer.invoke('file:exists', p),
  save: o => ipcRenderer.invoke('file:save', o),
  open: p => ipcRenderer.invoke('shell:open', p),
  show: p => ipcRenderer.invoke('shell:show', p),
  watchStart: d => ipcRenderer.invoke('watch:start', d),
  watchStop: () => ipcRenderer.invoke('watch:stop'),
  watchScan: d => ipcRenderer.invoke('watch:scan', d),
  onWatchFile: cb => ipcRenderer.on('watch-file', (e, p) => cb(p)),
  ocr: bytes => ipcRenderer.invoke('ocr:run', bytes),
  info: () => ipcRenderer.invoke('app:info'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  reload: () => ipcRenderer.invoke('app:reload'),
  onUpdateReady: cb => ipcRenderer.on('update-ready', (e, r) => cb(r)),
  pathOf: f => { try { return webUtils.getPathForFile(f); } catch (e) { return ''; } }
});
