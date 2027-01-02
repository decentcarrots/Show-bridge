import { validateAction, type CueAction } from './control'
export const cueTypes = ['QLab', 'X32', 'OSC', 'Lighting', 'Sound', 'Stage', 'Note'] as const
export type CueType = (typeof cueTypes)[number]
export interface Cue {
  id: string
  number: string
  name: string
  type: CueType
  notes: string
  action?: CueAction
  actions?: CueAction[]
  testSeconds?: number
}
export interface Show {
  version: 1
  name: string
  subtitle: string
  cues: Cue[]
}
export interface Desk {
  show: Show
  selected: string | null
  called: string[]
  last: string | null
  held: boolean
}
export const STORAGE_KEY = 'show-bridge.workspace.v1'
export const MAX_FILE_BYTES = 2_000_000
export function newCue(number: string): Cue {
  return { id: crypto.randomUUID(), number, name: 'Untitled cue', type: 'Note', notes: '', testSeconds: 5 }
}
export function blankShow(): Show {
  return { version: 1, name: 'Untitled show', subtitle: 'Main cue list', cues: [] }
}
export function exampleShow(): Show {
  return {
    version: 1,
    name: 'Opening night',
    subtitle: 'Main stage · Evening performance',
    cues: [
      ['1', 'House to half', 'Lighting', 'On house manager clearance. Take house lights to 50%.'],
      [
        '2',
        'Welcome announcement',
        'Sound',
        'Stand by for the welcome announcement. Wait for house lights to settle.',
      ],
      ['3', 'House out', 'Lighting', 'On the end of the announcement. Fade house lights to black.'],
      ['4', 'Curtain up', 'Stage', 'Confirm stage clear with both wings, then call curtain.'],
      ['5', 'Opening look', 'Lighting', 'Warm centre special. On the first step downstage.'],
      [
        '6',
        'Scene change',
        'Stage',
        'On the final line. Stand by deck crew and confirm all clear.',
      ],
      [
        '7',
        'Curtain call',
        'Lighting',
        'Bring up the full-stage bow look on the company entrance.',
      ],
      [
        '8',
        'House to full',
        'Lighting',
        'Once the company has cleared the stage. Thank you, everyone.',
      ],
    ].map(([number, name, type, notes]) => ({
      id: crypto.randomUUID(),
      number,
      name,
      type: type as CueType,
      notes,
    })),
  }
}
function boundedText(value: unknown, limit: number, field: string, required = false): string {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim()))
    throw new Error(`Invalid ${field}.`)
  return value
}
export function parseShow(text: string): Show {
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES)
    throw new Error('Show files must be smaller than 2 MB.')
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('This is not a valid Show Bridge JSON file.')
  }
  if (!value || typeof value !== 'object') throw new Error('Invalid show file.')
  const o = value as Record<string, unknown>
  if (o.version !== 1 || !Array.isArray(o.cues) || o.cues.length > 1000)
    throw new Error('Expected a version 1 show with up to 1,000 cues.')
  const ids = new Set<string>()
  const cues = o.cues.map((item: unknown): Cue => {
    if (!item || typeof item !== 'object') throw new Error('Invalid cue.')
    const c = item as Record<string, unknown>
    const id = boundedText(c.id, 80, 'cue ID', true)
    if (!/^[a-zA-Z0-9_-]+$/.test(id))
      throw new Error('Cue IDs must use letters, numbers, hyphens or underscores.')
    if (ids.has(id)) throw new Error('Cue IDs must be unique.')
    ids.add(id)
    if (!cueTypes.includes(c.type as CueType)) throw new Error('Unknown cue type.')
    if (c.action !== undefined && c.testSeconds !== undefined)
      throw new Error('A timed test cue cannot also send an OSC command.')
    if (c.actions !== undefined && (c.action !== undefined || c.testSeconds !== undefined))
      throw new Error('Use one action format per cue.')
    if (c.actions !== undefined && (!Array.isArray(c.actions) || c.actions.length > 8))
      throw new Error('A cue can have up to eight actions.')
    const actions = c.actions === undefined ? undefined : c.actions.map((action) => validateAction(action))
    const faders = actions?.flatMap((action) => action.kind === 'fade' ? [action.address, ...(action.additional ?? []).map((item) => item.address)] : []) ?? []
    if (new Set(faders).size !== faders.length) throw new Error('Each X32 fader may appear only once in a cue.')
    return {
      id,
      number: boundedText(c.number, 16, 'cue number', true),
      name: boundedText(c.name, 120, 'cue name', true),
      type: c.type as CueType,
      notes: boundedText(c.notes, 4000, 'cue notes'),
      ...(c.action === undefined ? {} : { action: validateAction(c.action) }),
      ...(actions === undefined ? {} : { actions }),
      ...(c.testSeconds === undefined ? {} : { testSeconds: validTestSeconds(c.testSeconds) }),
    }
  })
  return {
    version: 1,
    name: boundedText(o.name, 120, 'show name', true),
    subtitle: boundedText(o.subtitle, 160, 'show subtitle'),
    cues,
  }
}
function validTestSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 3600)
    throw new Error('Test cue duration must be between 0 and 3,600 seconds.')
  return value
}
export function deskFor(show: Show): Desk {
  return { show, selected: show.cues[0]?.id ?? null, called: [], last: null, held: false }
}
export type Action =
  | { type: 'go'; id?: string }
  | { type: 'select'; id: string | null }
  | { type: 'step'; direction: 1 | -1 }
  | { type: 'hold' }
  | { type: 'reset' }
  | { type: 'replace'; show: Show }
  | { type: 'edit'; show: Show; selected?: string | null }
export function deskReducer(state: Desk, action: Action): Desk {
  const { cues } = state.show
  switch (action.type) {
    case 'go': {
      const id = action.id ?? state.selected
      if (state.held || !id) return state
      const index = cues.findIndex((c) => c.id === id)
      if (index < 0) return state
      return {
        ...state,
        called: state.called.includes(id) ? state.called : [...state.called, id],
        last: id,
        selected: cues[index + 1]?.id ?? null,
      }
    }
    case 'select':
      return {
        ...state,
        selected:
          action.id === null || cues.some((c) => c.id === action.id) ? action.id : state.selected,
      }
    case 'step': {
      if (!cues.length) return state
      const index =
        state.selected === null ? cues.length : cues.findIndex((c) => c.id === state.selected)
      return {
        ...state,
        selected: cues[Math.max(0, Math.min(cues.length - 1, index + action.direction))].id,
      }
    }
    case 'hold':
      return { ...state, held: !state.held }
    case 'reset':
      return deskFor(state.show)
    case 'replace':
      return deskFor(action.show)
    case 'edit': {
      const selected = action.selected === undefined ? state.selected : action.selected
      return {
        ...state,
        show: action.show,
        selected: action.show.cues.some((c) => c.id === selected)
          ? selected
          : (action.show.cues[0]?.id ?? null),
        called: state.called.filter((id) => action.show.cues.some((c) => c.id === id)),
        last: action.show.cues.some((c) => c.id === state.last) ? state.last : null,
      }
    }
  }
}
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
