const { app, BrowserWindow, Menu, ipcMain, dialog, session, powerSaveBlocker } = require('electron')
const { ControlEngine } = require('./control-engine.cjs')
const control = new ControlEngine((state) => {
  if (win && !win.isDestroyed()) win.webContents.send('osc:state', state)
})
const path = require('node:path')
const fs = require('node:fs/promises')
const { pathToFileURL } = require('node:url')
const entry = path.join(__dirname, '../dist/index.html')
const entryUrl = pathToFileURL(entry).href
let win,
  showMode = false,
  blocker
if (process.env.SHOW_BRIDGE_TEST_DATA) app.setPath('userData', process.env.SHOW_BRIDGE_TEST_DATA)
function trusted(event) {
  return event.sender === win?.webContents && event.senderFrame?.url === entryUrl
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
    callback(false),
  )
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.webRequest.onBeforeRequest((details, callback) =>
    callback({
      cancel: !details.url.startsWith('file://') && !details.url.startsWith('devtools://'),
    }),
  )
  win = new BrowserWindow({
    show: !process.env.SHOW_BRIDGE_TEST_DATA,
    width: 1440,
    height: 940,
    minWidth: 760,
    minHeight: 600,
    backgroundColor: '#111315',
    title: 'Show Bridge',
    frame: process.platform !== 'linux',
    icon: path.join(__dirname, '../dist/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  })
  win.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.meta && !input.control && !input.alt && !input.isAutoRepeat &&
        (input.key === 'Delete' || input.code === 'Delete' || input.key === 'Del')) {
      win.webContents.send('cue:delete-shortcut')
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())
  win.on('close', (event) => {
    if (
      showMode &&
      dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'Leave show mode?',
        message: 'Close Show Bridge?',
        detail: 'Your cues are saved locally. The current run will reset when you reopen.',
        buttons: ['Keep show open', 'Close'],
        defaultId: 0,
        cancelId: 0,
      }) === 0
    )
      event.preventDefault()
  })
  const guarded =
    (fn) =>
    (event, ...args) => {
      if (!trusted(event)) throw new Error('Invalid request')
      return fn(...args)
    }
  ipcMain.handle(
    'osc:connect',
    guarded((target, config) => control.connect(target, config)),
  )
  ipcMain.handle(
    'osc:disconnect',
    guarded((target) => {
      if (!['qlab', 'x32'].includes(target)) throw new Error('Invalid target')
      control.disconnect(target)
    }),
  )
  ipcMain.handle(
    'osc:send',
    guarded((target, address, args) => control.send(target, address, args)),
  )
  ipcMain.handle(
    'osc:execute',
    guarded((action, name) => control.execute(action, name)),
  )
  ipcMain.handle(
    'osc:panic',
    guarded(() => control.panic()),
  )
  ipcMain.handle('osc:cancel-fade', guarded((id) => control.cancelFade(id)))
  ipcMain.handle('window:action', (event, action) => {
    if (!trusted(event) || !['minimize', 'maximize', 'close'].includes(action)) throw new Error('Invalid request')
    if (action === 'minimize') win.minimize()
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize()
    if (action === 'close') win.close()
  })
  ipcMain.handle(
    'osc:state',
    guarded(() => control.state),
  )
  ipcMain.handle('show:mode', (event, enabled) => {
    if (!trusted(event) || typeof enabled !== 'boolean') throw new Error('Invalid request')
    showMode = enabled
    if (enabled && blocker === undefined) blocker = powerSaveBlocker.start('prevent-display-sleep')
    if (!enabled && blocker !== undefined) {
      powerSaveBlocker.stop(blocker)
      blocker = undefined
    }
  })
  ipcMain.handle('show:save', async (event, text, name) => {
    if (
      !trusted(event) ||
      typeof text !== 'string' ||
      Buffer.byteLength(text) > 2_000_000 ||
      typeof name !== 'string'
    )
      throw new Error('Invalid request')
    JSON.parse(text)
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Export show',
      defaultPath: `${name.replace(/[^a-z0-9 _-]/gi, '').slice(0, 80) || 'show'}.showbridge.json`,
      filters: [{ name: 'Show Bridge', extensions: ['json'] }],
    })
    if (canceled || !filePath) return false
    // Write beside the destination, then atomically replace it after the user's save dialog confirms.
    const temporary = `${filePath}.${process.pid}.tmp`
    try {
      await fs.writeFile(temporary, text, { flag: 'wx' })
      await fs.rename(temporary, filePath)
    } finally {
      await fs.unlink(temporary).catch(() => {})
    }
    return true
  })
  win.loadFile(entry)
})
app.on('before-quit', () => control.close())
app.on('window-all-closed', () => app.quit())
