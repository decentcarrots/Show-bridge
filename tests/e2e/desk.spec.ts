import { exampleShow, STORAGE_KEY } from '../../src/lib/show'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const standby = (page: import('@playwright/test').Page) => page.getByTestId('standby-name')
const openDetails = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Show cue details' }).click()
test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ key, show }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(show)) }, { key: STORAGE_KEY, show: exampleShow() })
  await page.goto('/')
})
test('loads without errors; Space calls and advances exactly once', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await expect(page).toHaveTitle('Show Bridge')
  await expect(standby(page)).toHaveText('House to half')
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('Welcome announcement')
  await expect(page.getByText('1 of 8 cues called')).toBeVisible()
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  await expect(standby(page)).toHaveText('House out')
  expect(errors).toEqual([])
})
test('arrows select without calling, panic does not block GO, and run ends without wrap', async ({
  page,
}) => {
  await page.keyboard.press('ArrowDown')
  await expect(standby(page)).toHaveText('Welcome announcement')
  await expect(page.getByText('0 of 8 cues called')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('House out')
  await expect(page.getByRole('button', { name: 'GO — call selected cue' })).toBeEnabled()
  await page.keyboard.press('Escape')
  for (let i = 0; i < 10; i++) await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('That’s a wrap.')
  await page.getByRole('button', { name: 'Reset run', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset run' }).click()
  await expect(standby(page)).toHaveText('House to half')
  await expect(page.getByText('0 of 8 cues called')).toBeVisible()
})
test('edit fields accept spaces without firing, save persists across reload', async ({ page }) => {
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue name', { exact: true }).fill('Opening')
  await page.keyboard.press('Space')
  await page.keyboard.type('look')
  await expect(page.getByLabel('Cue name', { exact: true })).toHaveValue('Opening look')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(standby(page)).toHaveText('Opening look')
  await expect(page.getByText('0 of 8 cues called')).toBeVisible()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await expect(standby(page)).toHaveText('Opening look')
})
test('add, move, duplicate, delete and undo update real cues', async ({ page }) => {
  await openDetails(page)
  await page.getByRole('button', { name: 'Add cue', exact: true }).click()
  await page.getByLabel('Cue name', { exact: true }).fill('Fly rail')
  await page.getByLabel('Cue number', { exact: true }).fill('1.5')
  await page.getByRole('dialog').getByRole('button', { name: 'Add cue', exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(9)
  await expect(standby(page)).toHaveText('Fly rail')
  await page.getByRole('button', { name: 'Move cue up' }).click()
  await expect(page.getByRole('option').first()).toContainText('Fly rail')
  await page.getByRole('button', { name: 'Duplicate cue' }).click()
  await expect(page.getByRole('option')).toHaveCount(10)
  await page.getByRole('button', { name: 'Delete cue' }).click()
  await expect(page.getByRole('option')).toHaveCount(9)
  await page.getByRole('button', { name: 'Undo last edit' }).click()
  await expect(page.getByRole('option')).toHaveCount(10)
})
test('show mode locks edits while preserving keyboard GO', async ({ page }) => {
  await page.getByRole('button', { name: 'Show mode', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add cue', exact: true })).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete cue' })).not.toBeVisible()
  await page.keyboard.press('n')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('Welcome announcement')
  await page.getByRole('button', { name: 'Show mode on', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add cue', exact: true })).toBeEnabled()
})
test('ordinary focused buttons keep accessible Space activation', async ({ page }) => {
  await page.getByRole('button', { name: 'Add cue', exact: true }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText('0 of 8 cues called')).toBeVisible()
})
test('invalid imports preserve the workspace, valid import requires confirmation', async ({
  page,
}) => {
  await page.getByLabel('Import show file').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2}'),
  })
  await expect(page.getByText('Expected a version 1 show with up to 1,000 cues.')).toBeVisible()
  await expect(standby(page)).toHaveText('House to half')
  const show = {
    version: 1,
    name: 'Tour show',
    subtitle: 'Small stage',
    cues: [{ id: 'tour-1', number: 'A', name: 'Places', type: 'Stage', notes: 'Stand by' }],
  }
  await page.getByLabel('Import show file').setInputFiles({
    name: 'tour.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(show)),
  })
  await page.getByRole('dialog').getByRole('button', { name: 'Open show', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tour show', exact: true })).toBeVisible()
  await expect(standby(page)).toHaveText('Places')
})
test('export downloads a valid show, new show has a useful empty state', async ({ page }) => {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export show/ }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('Opening night.showbridge.json')
  const stream = await download.createReadStream()
  let text = ''
  for await (const chunk of stream!) text += chunk
  expect(JSON.parse(text).cues).toHaveLength(8)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'New show', exact: true }).click()
  await page.getByRole('button', { name: 'Create new show' }).click()
  await expect(page.getByText('A clear stage.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'GO — call selected cue' })).toBeDisabled()
  await page.getByRole('button', { name: 'Add first cue' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})
test('desktop and edit dialog pass automated WCAG checks', async ({ page }) => {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations).toEqual([])
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([])
})
test('mobile layout is usable without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(standby(page)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'GO — call selected cue' }).click()
  await expect(standby(page)).toHaveText('Welcome announcement')
  await page.getByRole('button', { name: 'Quick guide', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([])
})
test('dialogs block cue shortcuts and long lists scroll to selected cue', async ({ page }) => {
  await page.keyboard.press('?')
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('House to half')
  await page.keyboard.press('Escape')
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown')
  await expect(standby(page)).toHaveText('House to full')
  await expect(page.getByRole('option', { selected: true })).toBeInViewport()
})

test('empty state and mobile main screen pass accessibility checks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([])
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'New show', exact: true }).click()
  await page.getByRole('button', { name: 'Create new show' }).click()
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([])
})

test('corrupt local data is retained and not overwritten by the example', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('show-bridge.workspace.v1', 'broken original'))
  await page.reload()
  await expect(page.getByText('Workspace save needs attention')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('show-bridge.workspace.v1'))).toBe(
    'broken original',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'New show', exact: true }).click()
  await page.getByRole('button', { name: 'Create new show' }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!).name),
  ).toBe('Untitled show')
})

test('1,000-cue list keeps keyboard selection visible at the end', async ({ page }) => {
  const show = {
    version: 1,
    name: 'Long run',
    subtitle: 'Stress fixture',
    cues: Array.from({ length: 1000 }, (_, i) => ({
      id: `cue-${i}`,
      number: String(i + 1),
      name: `Cue ${i + 1}`,
      type: 'Stage',
      notes: '',
    })),
  }
  await page.getByLabel('Import show file').setInputFiles({
    name: 'long.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(show)),
  })
  await page.getByRole('dialog').getByRole('button', { name: 'Open show', exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(1000)
  await page.getByRole('option').nth(998).click()
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('Cue 1000')
  await expect(page.getByRole('option', { selected: true })).toBeInViewport()
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('That’s a wrap.')
})

test('QLab action saves and failing dispatch preserves the playhead', async ({ page }) => {
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue action', { exact: true }).selectOption('qlab')
  await page.getByLabel('QLab cue number').fill('42')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.keyboard.press('Space')
  await expect(standby(page)).toHaveText('House to half')
  await expect(
    page.getByText('Error: Network cues require the desktop app and a configured connection'),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!).cues[0].action.address,
    ),
  ).toBe('/cue/42/start')
})
test('X32 fader editor persists bus, target and fade settings', async ({ page }) => {
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await page.getByLabel('Cue action', { exact: true }).selectOption('fade')
  await page.getByLabel('Fader bank').selectOption('bus')
  await page.getByLabel('Channel / strip').fill('4')
  await page.getByLabel('Target dB (−90 = off)').fill('-10')
  await page.getByLabel('Fade time (seconds)').fill('5')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await expect(page.getByLabel('Fader bank')).toHaveValue('bus')
  await expect(page.getByLabel('Channel / strip')).toHaveValue('4')
  await expect(page.getByLabel('Fade time (seconds)')).toHaveValue('5')
  const a = await page.evaluate(
    () => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!).cues[0].action,
  )
  expect(a).toMatchObject({ address: '/bus/04/mix/fader', from: null, to: 0.5, seconds: 5 })
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([])
})
test('show view retains information and allows completed cues to be selected again', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Show mode', exact: true }).click()
  await expect(page.getByLabel('Running cues', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Cue details', { exact: true })).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).not.toBeVisible()
  await page.getByRole('option', { name: /Cue 1: House to half/ }).click()
  await page.getByRole('button', { name: 'GO — call selected cue' }).click()
  await expect(standby(page)).toHaveText('Welcome announcement')
})
test('settings save endpoints without connecting or saving passcodes', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel('IPv4 address').fill('192.168.1.45')
  await page.getByLabel('QLab OSC passcode (session only)').fill('private-test')
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  const stored = await page.evaluate(() => localStorage.getItem('show-bridge.connections.v1'))
  expect(stored).toContain('192.168.1.45')
  expect(stored).not.toContain('private-test')
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Disconnected')
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([])
})

test('workspace menu aligns with the left edge and panels resize', async ({ page }) => {
  await openDetails(page)
  await expect(page.locator('.window-title h1')).toHaveText('Opening night')
  expect((await page.getByRole('option').first().boundingBox())!.height).toBeLessThan(32)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  const sidebar = page.getByLabel('Workspace', { exact: true })
  await expect(sidebar).toBeVisible()
  expect((await sidebar.boundingBox())?.x).toBe(0)
  const active = page.getByRole('separator', { name: 'Resize active cues panel' })
  await active.focus()
  const before = Number(await active.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowLeft')
  expect(Number(await active.getAttribute('aria-valuenow'))).toBe(before + 16)
  const details = page.getByRole('separator', { name: 'Resize cue details panel' })
  await details.focus()
  const height = Number(await details.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowUp')
  expect(Number(await details.getAttribute('aria-valuenow'))).toBe(height + 16)
})

test('compact workspace fits a 900-pixel show window', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 })
  await expect(page.getByRole('button', { name: 'GO — call selected cue' })).toBeVisible()
  await expect(page.getByLabel('Running cues', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Cue details', { exact: true })).not.toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('timed test cue runs with progress and can be removed', async ({ page }) => {
  await page.getByRole('button', { name: 'Add cue', exact: true }).click()
  await page.getByLabel('Cue name', { exact: true }).fill('Five second check')
  await page.getByLabel('Cue action', { exact: true }).selectOption('test')
  await page.getByLabel('Test cue length (seconds)').fill('5')
  await page.getByRole('dialog').getByRole('button', { name: 'Add cue', exact: true }).click()
  await page.keyboard.press('Space')
  await expect(page.getByRole('progressbar', { name: 'Five second check progress' })).toBeVisible()
  expect((await page.locator('.test-cue').boundingBox())!.height).toBeLessThan(65)
  await page.getByRole('button', { name: 'Remove Five second check from active cues' }).click()
  await expect(page.getByRole('progressbar', { name: 'Five second check progress' })).toHaveCount(0)
  await page.reload()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('show-bridge.workspace.v1')!))
  expect(saved.cues.find((cue: { name: string }) => cue.name === 'Five second check').testSeconds).toBe(5)
})

test('timed test cue leaves active cues when its duration ends', async ({ page }) => {
  await page.getByRole('button', { name: 'Add cue', exact: true }).click()
  await page.getByLabel('Cue name', { exact: true }).fill('Short check')
  await page.getByLabel('Cue action', { exact: true }).selectOption('test')
  await page.getByLabel('Test cue length (seconds)').fill('0.5')
  await page.getByRole('dialog').getByRole('button', { name: 'Add cue', exact: true }).click()
  await page.keyboard.press('Space')
  await expect(page.getByRole('progressbar', { name: 'Short check progress' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Short check progress' })).toHaveCount(0)
})

test('Ctrl Delete removes a cue and Ctrl Z restores it', async ({ page }) => {
  await page.keyboard.press('Control+Delete')
  await expect(page.getByRole('option')).toHaveCount(7)
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('option')).toHaveCount(8)
})

test('multiple selection supports range, toggle, delete and undo', async ({ page }) => {
  const rows = page.getByRole('option')
  await rows.nth(0).click()
  await rows.nth(2).click({ modifiers: ['Shift'] })
  await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(3)
  await rows.nth(1).click({ modifiers: ['Control'] })
  await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(2)
  await page.keyboard.press('Control+Delete')
  await expect(rows).toHaveCount(6)
  await page.keyboard.press('Control+z')
  await expect(rows).toHaveCount(8)
})

test('show title opens rename and is locked in show mode', async ({ page }) => {
  const title = page.locator('.window-title h1 button')
  await title.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Show mode', exact: true }).click()
  await expect(title).toBeDisabled()
})

test('unified action selection saves multiple reordered faders', async ({ page }) => {
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await expect(page.getByLabel('Department', { exact: true })).toHaveCount(0)
  await page.getByLabel('Cue action', { exact: true }).selectOption('fade')
  await page.getByLabel('Target dB (−90 = off)').fill('5')
  await page.getByRole('button', { name: 'Add fader', exact: true }).click()
  await page.getByLabel('Fader bank').selectOption('auxin')
  await page.getByLabel('Channel / strip').fill('4')
  await page.getByLabel('Target dB (−90 = off)').fill('6')
  await page.getByRole('button', { name: 'Move fader up', exact: true }).click()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.reload()
  await openDetails(page)
  await page.getByRole('button', { name: 'Edit selected cue' }).click()
  await expect(page.getByLabel('Fader bank')).toHaveValue('auxin')
  await expect(page.getByLabel('Channel / strip')).toHaveValue('4')
  await expect(page.getByRole('button', { name: /Fader 2:/ })).toBeVisible()
  await page.getByRole('button', { name: 'Remove fader', exact: true }).click()
  await expect(page.getByRole('button', { name: /Fader 2:/ })).toHaveCount(0)
})

test('window controls are at far right and connection statuses at bottom in both modes', async ({ page }) => {
  await page.evaluate(() => { (window as any).showBridge = { customTitlebar: true, windowAction: async () => {}, setShowMode: async () => {} } })
  await page.getByRole('option').nth(1).click()
  for (const showMode of [false, true]) {
    if (showMode) await page.getByRole('button', { name: 'Show mode', exact: true }).click()
    const close = await page.getByRole('button', { name: 'Close window' }).boundingBox()
    expect(close!.x + close!.width).toBeGreaterThan(page.viewportSize()!.width - 20)
    await expect(page.locator('.transport-tools')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Active cues', exact: true })).toHaveCount(0)
    const qlab = await page.locator('.active-pane > .endpoint-state').boundingBox()
    const x32 = await page.locator('.active-foot').boundingBox()
    expect(qlab!.y).toBeLessThan(x32!.y)
    expect(qlab!.y).toBeGreaterThan(page.viewportSize()!.height - 150)
    const go = await page.getByRole('button', { name: 'GO — call selected cue' }).boundingBox()
    expect(go!.width).toBeGreaterThanOrEqual(118)
  }
})


test('only Control Delete deletes cues, and new cues offer no manual actions', async ({ page }) => {
  await page.getByRole('option').first().click()
  await page.keyboard.press('Meta+Delete')
  await expect(page.getByRole('option')).toHaveCount(8)
  await page.keyboard.press('Control+Delete')
  await expect(page.getByRole('option')).toHaveCount(7)
  await page.keyboard.press('n')
  await expect(page.getByLabel('Cue action', { exact: true })).toHaveValue('test')
  expect(await page.locator('#cue-action option').allTextContents()).not.toEqual(expect.arrayContaining([expect.stringMatching(/manual/i)]))
})
