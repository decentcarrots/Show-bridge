import { expect, it } from 'vitest'
import { validateAction, faderPath, fromDb, toDb } from '../src/lib/control'
import { exampleShow, parseShow } from '../src/lib/show'
it('round trips OSC actions in existing show files without losing old cue content', () => {
  const show = exampleShow()
  show.cues[0].action = { kind: 'osc', target: 'qlab', address: '/cue/1/start', args: [] }
  expect(parseShow(JSON.stringify(show))).toEqual(show)
})
it('validates normalized faders and disallows invalid mixer strips', () => {
  for (const address of [
    '/ch/01/mix/fader',
    '/bus/16/mix/fader',
    '/dca/8/fader',
    '/main/st/mix/fader',
  ])
    expect(
      validateAction({
        kind: 'fade',
        target: 'x32',
        address,
        from: null,
        to: 0,
        seconds: 3,
        curve: 'smooth',
      }).kind,
    ).toBe('fade')
  expect(() =>
    validateAction({
      kind: 'fade',
      target: 'x32',
      address: '/ch/99/mix/fader',
      from: null,
      to: 0,
      seconds: 3,
      curve: 'smooth',
    }),
  ).toThrow()
})
it('maps X32 fader values and dB breakpoints correctly', () => {
  expect(fromDb(0)).toBe(0.75)
  for (const db of [-90, -60, -30, -10, 0, 10]) expect(toDb(fromDb(db))).toBeCloseTo(db)
  expect(faderPath('dca', 1)).toBe('/dca/1/fader')
  expect(faderPath('main/st', 1)).toBe('/main/st/mix/fader')
})

it('marks the executed cue when selection changes during an asynchronous dispatch', async () => {
  const { deskFor, deskReducer } = await import('../src/lib/show')
  let desk = deskFor(exampleShow())
  const executed = desk.show.cues[0].id
  desk = deskReducer(desk, { type: 'select', id: desk.show.cues[5].id })
  desk = deskReducer(desk, { type: 'go', id: executed })
  expect(desk.called).toEqual([executed])
  expect(desk.selected).toBe(desk.show.cues[1].id)
})

it('round trips multiple faders and rejects nested or duplicate actions', () => {
  const first = { kind: 'fade' as const, target: 'x32' as const, address: '/auxin/01/mix/fader', from: null, to: 0.8, seconds: 1, curve: 'linear' as const }
  const show = exampleShow()
  show.cues[0].action = { ...first, additional: [{ ...first, address: '/auxin/04/mix/fader' }] }
  expect(parseShow(JSON.stringify(show))).toEqual(show)
  expect(() => validateAction({ ...first, additional: [first] })).toThrow('only once')
  expect(() => validateAction({ ...first, additional: [{ ...first, additional: [] }] })).toThrow('single fader')
})
