import { describe, expect, it } from 'vitest'
import {
  blankShow,
  deskFor,
  deskReducer,
  exampleShow,
  formatTime,
  parseShow,
} from '../src/lib/show'
describe('cue execution', () => {
  it('calls once, advances, and does not wrap at the end', () => {
    let d = deskFor(exampleShow())
    const first = d.selected
    d = deskReducer(d, { type: 'go' })
    expect(d.called).toEqual([first])
    expect(d.selected).toBe(d.show.cues[1].id)
    for (let i = 0; i < 20; i++) d = deskReducer(d, { type: 'go' })
    expect(d.called).toHaveLength(8)
    expect(d.selected).toBeNull()
  })
  it('holds without losing selection and resumes', () => {
    let d = deskFor(exampleShow())
    d = deskReducer(d, { type: 'hold' })
    expect(deskReducer(d, { type: 'go' })).toBe(d)
    d = deskReducer(d, { type: 'hold' })
    expect(deskReducer(d, { type: 'go' }).called).toHaveLength(1)
  })
  it('navigates without calling and clamps at either boundary', () => {
    let d = deskFor(exampleShow())
    for (let i = 0; i < 15; i++) d = deskReducer(d, { type: 'step', direction: 1 })
    expect(d.selected).toBe(d.show.cues[7].id)
    expect(d.called).toEqual([])
    for (let i = 0; i < 15; i++) d = deskReducer(d, { type: 'step', direction: -1 })
    expect(d.selected).toBe(d.show.cues[0].id)
  })
  it('resets the run without changing cue content', () => {
    const show = exampleShow()
    const d = deskReducer(deskReducer(deskFor(show), { type: 'go' }), { type: 'reset' })
    expect(d).toEqual(deskFor(show))
  })
  it('handles empty shows and deleted selection', () => {
    let d = deskFor(blankShow())
    expect(deskReducer(d, { type: 'go' })).toEqual(d)
    expect(deskReducer(d, { type: 'step', direction: 1 })).toEqual(d)
    d = deskFor(exampleShow())
    const show = { ...d.show, cues: d.show.cues.slice(1) }
    expect(deskReducer(d, { type: 'edit', show }).selected).toBe(show.cues[0].id)
  })
  it('does not duplicate called markers when recalling', () => {
    let d = deskFor(exampleShow())
    const id = d.selected
    d = deskReducer(d, { type: 'go' })
    d = deskReducer(d, { type: 'select', id })
    d = deskReducer(d, { type: 'go' })
    expect(d.called).toHaveLength(1)
  })
})
describe('file validation', () => {
  it('round trips a portable show', () => {
    const s = exampleShow()
    expect(parseShow(JSON.stringify(s))).toEqual(s)
  })
  it.each(['null', '[]', 'invalid', '{}', '{"version":2,"cues":[]}'])(
    'rejects invalid input: %s',
    (s) => {
      expect(() => parseShow(s)).toThrow()
    },
  )
  it('rejects duplicate ids', () => {
    const s = exampleShow()
    s.cues[1].id = s.cues[0].id
    expect(() => parseShow(JSON.stringify(s))).toThrow('unique')
  })
  it('rejects unbounded fields and unknown cue types', () => {
    const s = exampleShow()
    s.cues[0].name = 'x'.repeat(121)
    expect(() => parseShow(JSON.stringify(s))).toThrow()
    s.cues[0].name = 'Valid'
    ;(s.cues[0] as unknown as { type: string }).type = 'shell'
    expect(() => parseShow(JSON.stringify(s))).toThrow('Unknown')
  })
  it('rejects huge files and too many cues', () => {
    expect(() => parseShow(' '.repeat(2_000_001))).toThrow('2 MB')
    const s = exampleShow()
    s.cues = Array(1001).fill(s.cues[0])
    expect(() => parseShow(JSON.stringify(s))).toThrow('1,000')
  })
  it('accepts bounded timed tests and rejects a test that also sends OSC', () => {
    const s = exampleShow()
    s.cues[0].testSeconds = 5
    expect(parseShow(JSON.stringify(s)).cues[0].testSeconds).toBe(5)
    s.cues[0].action = { kind: 'osc', target: 'qlab', address: '/go', args: [] }
    expect(() => parseShow(JSON.stringify(s))).toThrow('cannot also send')
    delete s.cues[0].action
    s.cues[0].testSeconds = 3601
    expect(() => parseShow(JSON.stringify(s))).toThrow('duration')
  })
  it('drops unknown metadata', () => {
    const s = exampleShow()
    expect(parseShow(JSON.stringify({ ...s, script: 'bad' }))).toEqual(s)
  })
})
it('formats elapsed time consistently', () => {
  expect(formatTime(3661.9)).toBe('01:01:01')
  expect(formatTime(-10)).toBe('00:00:00')
})
