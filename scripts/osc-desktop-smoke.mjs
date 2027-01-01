import { _electron as electron, expect } from '@playwright/test'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
const { devices } = createRequire(import.meta.url)('../tests/fixtures/osc-devices.cjs')
const fixture = await devices()
const data = await mkdtemp(path.join(tmpdir(), 'show-bridge-osc-'))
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
  await page.evaluate(() => localStorage.setItem('show-bridge.workspace.v1', JSON.stringify({
    version: 1, name: 'OSC smoke show', subtitle: '', cues: [
      { id: '1', number: '1', name: 'House to half', type: 'QLab', notes: '' },
      { id: '2', number: '2', name: 'Welcome announcement', type: 'X32', notes: '' },
      ...Array.from({ length: 18 }, (_, i) => ({ id: String(i + 3), number: String(i + 3), name: ['Scene change', 'Lighting look', 'Stage standby', 'Sound effect'][i % 4], type: ['Stage', 'Lighting', 'Note', 'Sound'][i % 4], notes: '' })),
    ],
  })))
  await page.reload()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Port', { exact: true }).fill(String(fixture.qlabPort))
  await page.getByLabel('Workspace unique ID (optional)').fill('fixture-workspace')
  await page.getByRole('button', { name: 'Connect & verify' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Connected')
  await page.getByLabel('Device', { exact: true }).selectOption('x32')
  await page.getByLabel('IPv4 address').fill('127.0.0.1')
  await page.getByLabel('Port', { exact: true }).fill(String(fixture.x32Port))
  await page.getByRole('button', { name: 'Connect & verify' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Connected')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Show cue details' }).click()
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue action', { exact: true }).selectOption('qlab')
  await page.getByLabel('QLab cue number').fill('42')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('standby-name')).toHaveText('Welcome announcement')
  await expect(
    page
      .getByLabel('Running cues', { exact: true })
      .getByText('Fixture remote cue', { exact: true }),
  ).toBeVisible()
  expect(
    fixture.messages.some((m) => m.address === '/workspace/fixture-workspace/cue/42/start'),
  ).toBe(true)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue action', { exact: true }).selectOption('fade')
  await page.getByLabel('Fade time (seconds)').fill('2')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.keyboard.press('Space')
  await expect(
    page
      .getByLabel('Running cues', { exact: true })
      .locator('.fade-card')
      .getByText('Welcome announcement', { exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByLabel('Running cues', { exact: true })
      .getByText('Fixture remote cue', { exact: true }),
  ).toBeVisible()
  await mkdir('/tmp/show-bridge-qa', { recursive: true })
  await page.getByRole('button', { name: 'Hide cue details' }).click()
  await page.screenshot({ path: '/tmp/show-bridge-qa/osc-connected.png' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 700))
  await page.screenshot({ path: '/tmp/show-bridge-qa/osc-compact-900.png' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1440, 940))
  await page.getByRole('button', { name: 'Show mode', exact: true }).click()
  await expect(page.getByLabel('Cue details', { exact: true })).not.toBeVisible()
  await page.screenshot({ path: '/tmp/show-bridge-qa/osc-show-mode.png' })
  await page.keyboard.press('Escape')
  await expect(
    page
      .getByLabel('Running cues', { exact: true })
      .getByText('Fixture remote cue', { exact: true }),
  ).not.toBeVisible()
  const calls = fixture.messages.filter(
    (m) => m.address === '/workspace/fixture-workspace/cue/42/start',
  ).length
  await page.getByRole('option', { name: /Cue 1: House to half/ }).click()
  await page.getByRole('button', { name: 'GO — call selected cue' }).click()
  await expect(
    page
      .getByLabel('Running cues', { exact: true })
      .getByText('Fixture remote cue', { exact: true }),
  ).toBeVisible()
  expect(
    fixture.messages.filter((m) => m.address === '/workspace/fixture-workspace/cue/42/start'),
  ).toHaveLength(calls + 1)
  await page.getByRole('button', { name: 'Show mode on', exact: true }).click()
  expect(errors).toEqual([])
  console.log(
    'PASS: desktop settings → QLab handshake → configured GO → reported running cue → overlapping X32 fade → minimal show mode → panic → replay. Local simulators only.',
  )
} finally {
  await app.close()
  fixture.close()
  await rm(data, { recursive: true, force: true })
}
