import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('show-bridge.workspace.v1')) localStorage.setItem('show-bridge.workspace.v1', JSON.stringify({
      version: 1, name: 'Action check', subtitle: '', cues: [
        { id: 'first', number: '1', name: 'Opening', type: 'Note', notes: '' },
      ],
    }))
  })
  await page.goto('/')
})

test('configures two actions in the panel and sends both on GO', async ({ page }) => {
  const details = page.getByLabel('Cue details', { exact: true })
  await expect(page.getByRole('button', { name: 'Inspector' })).toBeVisible()
  await details.getByRole('tab', { name: 'Action' }).click()
  await details.getByLabel('Add action').selectOption('qlab')
  await details.getByLabel('QLab cue').fill('12')
  await details.getByLabel('Add action').selectOption('fade')
  await details.getByLabel('Target dB').fill('-12')
  await details.getByRole('button', { name: 'Save actions' }).click()
  await expect(details.getByLabel('Actions in cue').getByRole('button')).toHaveCount(2)
  await expect.poll(() => details.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0)
  await page.reload()
  await expect(page.getByLabel('Cue details', { exact: true }).getByRole('tab', { name: 'Action' })).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!).cues[0].actions)
  expect(saved).toHaveLength(2)
  expect(saved[0].address).toBe('/cue/12/start')
  await page.evaluate(() => {
    ;(window as typeof window & { calls: unknown[] }).calls = []
    window.showBridge = { oscExecute: async (action: unknown) => {
      ;(window as typeof window & { calls: unknown[] }).calls.push(action)
      return { sent: true }
    } } as typeof window.showBridge
  })
  await page.getByRole('button', { name: 'GO — call selected cue' }).click()
  await expect.poll(() => page.evaluate(() => (window as typeof window & { calls: unknown[] }).calls.length)).toBe(2)
  await expect(page.getByText('1 of 1 cues called')).toBeVisible()
})

test('saving a timed cue name retains its duration', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('show-bridge.workspace.v1', JSON.stringify({
    version: 1, name: 'Timed check', subtitle: '', cues: [
      { id: 'timed', number: '1', name: 'Practice', type: 'Note', notes: '', testSeconds: 5 },
    ],
  })))
  await page.reload()
  const details = page.getByLabel('Cue details', { exact: true })
  await expect(details.getByLabel('Cue name')).toHaveValue('Practice')
  await details.getByLabel('Cue name').fill('New name')
  await details.getByRole('button', { name: 'Save cue' }).click()
  await expect(page.getByTestId('standby-name')).toHaveText('New name')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!).cues[0])
  expect(saved.testSeconds).toBe(5)
})
