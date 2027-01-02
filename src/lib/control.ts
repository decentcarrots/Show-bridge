export type Target = 'qlab' | 'x32'
export type OscArg = { type: 'i' | 'f' | 's' | 'T' | 'F'; value?: string | number }
export type CueAction =
  | { kind: 'osc'; target: Target; address: string; args: OscArg[] }
  | {
      kind: 'fade'
      additional?: CueAction[]
      target: 'x32'
      address: string
      from: number | null
      to: number
      seconds: number
      curve: 'linear' | 'smooth'
    }
export interface Endpoint {
  host: string
  port: number
  protocol: 'udp' | 'tcp'
  workspace: string
  passcode?: string
}
export interface RemoteCue {
  uniqueID: string
  number: string
  name: string
  type: string
  elapsed?: number
  duration?: number
}
export interface FadeRun {
  id: string
  name: string
  address: string
  progress: number
  value: number
  seconds: number
}
export interface ControlState {
  qlab: { status: string; lastSeen: number; running: RemoteCue[] }
  x32: { status: string; lastSeen: number }
  fades: FadeRun[]
  log: { time: number; target: string; address: string; message: string }[]
}
export const initialControl: ControlState = {
  qlab: { status: 'Disconnected', lastSeen: 0, running: [] },
  x32: { status: 'Disconnected', lastSeen: 0 },
  fades: [],
  log: [],
}
export function validateAction(value: unknown): CueAction {
  if (!value || typeof value !== 'object') throw new Error('Invalid cue action')
  const a = value as CueAction
  if (
    !['qlab', 'x32'].includes(a.target) ||
    typeof a.address !== 'string' ||
    !a.address.startsWith('/') ||
    /[\s\0]/.test(a.address) ||
    a.address.length > 512
  )
    throw new Error('Invalid OSC destination or address')
  if (a.kind === 'osc') {
    if (!Array.isArray(a.args) || a.args.length > 128) throw new Error('Invalid OSC arguments')
    const args = a.args.map((arg) => {
      if (!arg || !['i', 'f', 's', 'T', 'F'].includes(arg.type))
        throw new Error('Invalid OSC argument type')
      if (
        arg.type === 's' &&
        (typeof arg.value !== 'string' || arg.value.length > 8192 || arg.value.includes('\0'))
      )
        throw new Error('Invalid OSC string')
      if (
        ['i', 'f'].includes(arg.type) &&
        (typeof arg.value !== 'number' ||
          !Number.isFinite(arg.value) ||
          Math.abs(arg.value) > 3.4028234663852886e38)
      )
        throw new Error('Invalid OSC number')
      if (
        arg.type === 'i' &&
        (!Number.isInteger(arg.value) ||
          Number(arg.value) < -2147483648 ||
          Number(arg.value) > 2147483647)
      )
        throw new Error('Invalid OSC integer')
      return {
        type: arg.type,
        ...(arg.type === 'T' || arg.type === 'F' ? {} : { value: arg.value }),
      }
    })
    return { kind: 'osc', target: a.target, address: a.address, args }
  }
  if (
    a.kind !== 'fade' ||
    a.target !== 'x32' ||
    !isFader(a.address) ||
    !['linear', 'smooth'].includes(a.curve) ||
    !Number.isFinite(a.seconds) ||
    a.seconds < 0 ||
    a.seconds > 3600 ||
    !inRange(a.to) ||
    (a.from !== null && !inRange(a.from))
  )
    throw new Error('Invalid X32 fader fade')
  let additional: CueAction[] | undefined
  if (a.additional !== undefined) {
    if (!Array.isArray(a.additional) || a.additional.length > 63) throw new Error('Maximum 64 faders per cue')
    const addresses = new Set([a.address])
    additional = a.additional.map(item => {
      if (item?.kind !== 'fade' || item.additional !== undefined) throw new Error('Expected a single fader action')
      const clean = validateAction(item)
      if (addresses.has(clean.address)) throw new Error('Each fader may appear only once in a cue')
      addresses.add(clean.address)
      return clean
    })
  }
  return {
    ...(additional ? { additional } : {}),
    kind: 'fade',
    target: 'x32',
    address: a.address,
    from: a.from,
    to: a.to,
    seconds: a.seconds,
    curve: a.curve,
  }
}
function inRange(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1
}
export function isFader(address: string) {
  return (
    /^\/(ch\/(0[1-9]|[12][0-9]|3[0-2])|bus\/(0[1-9]|1[0-6])|mtx\/0[1-6]|auxin\/0[1-8]|fxrtn\/0[1-8]|main\/(st|m))\/mix\/fader$/.test(
      address,
    ) || /^\/dca\/[1-8]\/fader$/.test(address)
  )
}
export const banks = [
  ['ch', 'Channel', 32],
  ['bus', 'Bus', 16],
  ['dca', 'DCA', 8],
  ['mtx', 'Matrix', 6],
  ['auxin', 'Aux input', 8],
  ['fxrtn', 'FX return', 8],
  ['main/st', 'Main stereo', 1],
  ['main/m', 'Main mono', 1],
] as const
export function faderPath(bank: string, index: number) {
  return bank.startsWith('main/')
    ? `/${bank}/mix/fader`
    : bank === 'dca'
      ? `/dca/${index}/fader`
      : `/${bank}/${String(index).padStart(2, '0')}/mix/fader`
}
export function toDb(value: number) {
  if (value <= 0) return -90
  return value < 0.0625
    ? value * 480 - 90
    : value < 0.25
      ? value * 160 - 70
      : value < 0.5
        ? value * 80 - 50
        : value * 40 - 30
}
export function fromDb(db: number) {
  return Math.max(
    0,
    Math.min(
      1,
      db < -60
        ? (db + 90) / 480
        : db < -30
          ? (db + 70) / 160
          : db < -10
            ? (db + 50) / 80
            : (db + 30) / 40,
    ),
  )
}
export const qlabCommands = [
  'start',
  'go',
  'pause',
  'resume',
  'stop',
  'panic',
  'hardStop',
  'load',
  'reset',
  'devamp',
  'armed',
  'duration',
  'preWait',
  'postWait',
  'name',
  'number',
  'colorName',
  'notes',
  'level',
]
