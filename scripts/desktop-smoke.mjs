import { _electron as electron, expect } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
const data = await mkdtemp(path.join(tmpdir(), 'show-bridge-smoke-'))
const executablePath = process.env.SHOW_BRIDGE_EXECUTABLE
const app = await electron.launch({
  ...(executablePath ? { executablePath } : {}),
  args: executablePath ? ['--ozone-platform=x11'] : ['.', '--ozone-platform=x11'],
  env: { ...process.env, SHOW_BRIDGE_TEST_DATA: data },
})
try {
  const page = await app.firstWindow()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await expect(page.getByTestId('standby-name')).toHaveText('Your first cue starts here.')
  await page.evaluate(({ key, show }) => localStorage.setItem(key, JSON.stringify(show)), { key: 'show-bridge.workspace.v1', show: { version: 1, name: 'Smoke show', subtitle: '', cues: ['House to half', 'Welcome announcement', 'House out', 'Curtain up', 'Opening look', 'Scene change', 'Curtain call', 'House to full'].map((name, i) => ({ id: String(i + 1), number: String(i + 1), name, type: 'Note', notes: '' })) } })
  await page.reload()
  await expect(page.getByTestId('standby-name')).toHaveText('House to half')
  const security = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    const p = w.webContents.getLastWebPreferences()
    return {
      nodeIntegration: p.nodeIntegration,
      contextIsolation: p.contextIsolation,
      sandbox: p.sandbox,
      url: w.webContents.getURL(),
    }
  })
  expect(security.nodeIntegration).toBe(false)
  expect(security.contextIsolation).toBe(true)
  expect(security.sandbox).toBe(true)
  expect(security.url).toMatch(/^file:/)
  expect(await page.evaluate(() => typeof window.require)).toBe('undefined')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('standby-name')).toHaveText('Welcome announcement')
  await page.getByRole('button', { name: 'Show mode', exact: true }).click()
  expect(await app.evaluate(({ powerSaveBlocker }) => powerSaveBlocker.isStarted(0))).toBe(true)
  await page.keyboard.press('Space')
  await expect(page.getByTestId('standby-name')).toHaveText('House out')
  await page.getByRole('button', { name: 'Show mode on', exact: true }).click()
  const destination = path.join(data, 'test.showbridge.json')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, destination)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /Export show/ }).click()
  await expect(page.getByText('Show exported')).toBeVisible()
  expect(JSON.parse(await readFile(destination, 'utf8')).cues).toHaveLength(8)
  await page.getByRole('button', { name: 'Show cue details' }).click()
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue name', { exact: true }).fill('Desktop saved cue')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('option', { name: /Desktop saved cue/ })).toHaveCount(1)
  await app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = async () => ({ canceled: true })
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /Export show/ }).click()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
  await page.getByRole('option').nth(0).click()
  await page.getByRole('option').nth(2).click({ modifiers: ['Shift'] })
  await page.keyboard.press('Control+Delete')
  await expect(page.getByRole('option')).toHaveCount(5)
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('option')).toHaveCount(8)
  // Exercise the native fallback even if a focused widget swallows DOM key events.
  await page.waitForTimeout(120)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.emit('before-input-event', {}, {
      type: 'keyDown', key: 'Delete', code: 'Delete', control: true, meta: false, alt: false, isAutoRepeat: false,
    })
  })
  await expect(page.getByRole('option')).toHaveCount(7)
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('option')).toHaveCount(8)
  await page.screenshot({ path: '/tmp/show-bridge-qa/desktop-native.png' })
  expect(errors).toEqual([])
  console.log(
    JSON.stringify(
      {
        passed: true,
        checks: [
          'packaged local page',
          'sandbox enabled',
          'renderer has no Node access',
          'spacebar advances',
          'show mode prevents display sleep',
          'native export',
          'save cancellation',
          'persisted editing',
          'Ctrl Delete removes multiple cues; Ctrl Z restores them',
        ],
        security,
      },
      null,
      2,
    ),
  )
} finally {
  await app.close()
  await rm(data, { recursive: true, force: true })
}
