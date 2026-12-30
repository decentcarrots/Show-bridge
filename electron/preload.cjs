const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('showBridge', {
  save: (text, name) => ipcRenderer.invoke('show:save', text, name),
  setShowMode: (enabled) => ipcRenderer.invoke('show:mode', enabled),
})
