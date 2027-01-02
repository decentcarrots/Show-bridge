const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('showBridge', {
  onDeleteShortcut: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('cue:delete-shortcut', listener)
    return () => ipcRenderer.removeListener('cue:delete-shortcut', listener)
  },
  customTitlebar: process.platform === 'linux',
  oscConnect: (target, endpoint) => ipcRenderer.invoke('osc:connect', target, endpoint),
  oscSend: (target, address, args) => ipcRenderer.invoke('osc:send', target, address, args),
  oscDisconnect: (target) => ipcRenderer.invoke('osc:disconnect', target),
  oscExecute: (action, name) => ipcRenderer.invoke('osc:execute', action, name),
  oscPanic: () => ipcRenderer.invoke('osc:panic'),
  oscCancelFade: (id) => ipcRenderer.invoke('osc:cancel-fade', id),
  oscState: () => ipcRenderer.invoke('osc:state'),
  onOscState: (callback) => {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('osc:state', listener)
    return () => ipcRenderer.removeListener('osc:state', listener)
  },
  save: (text, name) => ipcRenderer.invoke('show:save', text, name),
  setShowMode: (enabled) => ipcRenderer.invoke('show:mode', enabled),
  windowAction: (action) => ipcRenderer.invoke('window:action', action),
})
