import { _electron as electron, expect } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const { devices } = createRequire(import.meta.url)('../tests/fixtures/osc-devices.cjs')
const seconds = Number(process.env.SHOW_BRIDGE_STRESS_SECONDS || 60)
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 14400)
  throw new Error('SHOW_BRIDGE_STRESS_SECONDS must be 1–14400')
const fixture = await devices()
const data = await mkdtemp(path.join(tmpdir(), 'show-bridge-stress-'))
const app = await electron.launch({
  args: ['.', '--ozone-platform=x11'],
  env: { ...process.env, SHOW_BRIDGE_TEST_DATA: data },
})
const errors = []
let iterations = 0
let peakRss = 0
try {
  const page = await app.firstWindow()
  page.on('pageerror', (error) => errors.push(error.message))
  const cues = Array.from({ length: 1000 }, (_, i) => ({
    id: `stress-${i}`,
    number: String(i + 1),
    name: `Stress cue ${i + 1}`,
    type: i % 2 ? 'X32' : 'QLab',
    notes: 'Simulator only',
    ...(i % 2
      ? { action: { kind: 'fade', target: 'x32', address: `/ch/${String(i % 8 + 1).padStart(2, '0')}/mix/fader`, from: 0.75, to: 0.25, seconds: 1, curve: 'smooth' } }
      : { action: { kind: 'osc', target: 'qlab', address: '/cue/42/start', args: [] } }),
  }))
  await page.evaluate((show) => localStorage.setItem('show-bridge.workspace.v1', JSON.stringify(show)), {
    version: 1, name: 'Stress fixture', subtitle: 'Local simulators', cues,
  })
  await page.reload()
  await expect(page.getByRole('option')).toHaveCount(1000)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Port', { exact: true }).fill(String(fixture.qlabPort))
  await page.getByRole('button', { name: 'Connect & verify' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Connected')
  await page.getByLabel('Device', { exact: true }).selectOption('x32')
  await page.getByLabel('IPv4 address').fill('127.0.0.1')
  await page.getByLabel('Port', { exact: true }).fill(String(fixture.x32Port))
  await page.getByRole('button', { name: 'Connect & verify' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Connected')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  const until = Date.now() + seconds * 1000
  while (Date.now() < until) {
    await page.evaluate(async () => {
      const fades = [1, 2, 3, 4].map((channel) => window.showBridge.oscExecute({
        kind: 'fade', target: 'x32', address: `/ch/0${channel}/mix/fader`,
        from: 0.75, to: 0.25, seconds: 2, curve: 'smooth',
      }, `Stress fade ${channel}`))
      await Promise.all(fades)
    })
    expect((await page.evaluate(() => window.showBridge.oscState())).fades.length).toBeGreaterThan(0)
    await page.getByRole('option').nth((iterations * 37) % 1000).click()
    await page.keyboard.press('Space')
    if (iterations % 8 === 0) {
      await page.getByRole('button', { name: 'Expand sidebar' }).click()
      await page.getByRole('button', { name: 'Collapse sidebar' }).click()
      await page.getByRole('separator', { name: 'Resize active cues panel' }).focus()
      await page.keyboard.press('ArrowLeft')
    }
    const state = await page.evaluate(() => window.showBridge.oscState())
    if (state.log.length > 50 || state.qlab.running.length > 500 || state.fades.length > 8)
      throw new Error('Native state exceeded a documented bound')
    peakRss = Math.max(peakRss, await app.evaluate(() => process.memoryUsage().rss))
    iterations++
  }
  expect(errors).toEqual([])
  expect(iterations).toBeGreaterThan(0)
  console.log(JSON.stringify({ passed: true, seconds, iterations, peakRssMiB: Math.round(peakRss / 1048576), oscMessages: fixture.messages.length, note: 'Local OSC simulators; no physical mixer or audio device' }))
} finally {
  await app.close()
  fixture.close()
  await rm(data, { recursive: true, force: true })
}
