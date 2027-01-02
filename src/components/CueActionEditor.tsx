import { type CueType } from '../lib/show'
import { useState } from 'react'
import { Field, FieldGroup, FieldLabel } from './ui/field'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import {
  type CueAction,
  type OscArg,
  banks,
  faderPath,
  toDb,
  fromDb,
  validateAction,
} from '../lib/control'
function SingleCueActionEditor({
  action,
  cueType,
  onCueType,
  onChange,
  testSeconds,
  onTestSeconds,
}: {
  cueType?: CueType
  onCueType?: (type: CueType) => void
  action?: CueAction
  onChange: (action?: CueAction) => void
  testSeconds?: number
  onTestSeconds: (seconds?: number) => void
}) {
  const [editor, setEditor] = useState(
    testSeconds ? 'test' : action?.kind === 'fade'
      ? 'fade'
      : action?.target === 'qlab' &&
          /^(\/cue\/[^/]+)?\/(start|go|pause|resume|stop|panic|hardStop|load|reset|devamp|armed|preWait|postWait|duration|name|notes|colorName|save)$/.test(
            action.address,
          )
        ? 'qlab'
        : action
          ? 'raw'
          : `manual:${cueType || 'Stage'}`,
  )
  const match = action?.address.match(/^\/(ch|bus|mtx|auxin|fxrtn|dca)\/(\d+)\//)
  const [bank, setBank] = useState(
    match?.[1] ||
      (action?.address.startsWith('/main/m/')
        ? 'main/m'
        : action?.address.startsWith('/main/st/')
          ? 'main/st'
          : 'ch'),
  )
  const [channel, setChannel] = useState(Number(match?.[2] || 1))
  const [cueNumber, setCueNumber] = useState(action?.address.match(/^\/cue\/([^/]+)\//)?.[1] || '1')
  const [command, setCommand] = useState(action?.address.split('/').at(-1) || 'start')
  const [scope, setScope] = useState<'cue' | 'workspace'>(
    action?.address.startsWith('/cue/') ? 'cue' : 'workspace',
  )
  const [raw, setRaw] = useState(JSON.stringify(action?.kind === 'osc' ? action.args : []))
  function choose(kind: string) {
    setEditor(kind)
    onCueType?.(kind.startsWith('manual:') ? kind.slice(7) as CueType : kind === 'qlab' ? 'QLab' : kind === 'fade' ? 'X32' : kind === 'raw' ? 'OSC' : 'Note')
    onTestSeconds(kind === 'test' ? 5 : undefined)
    if (kind.startsWith('manual:') || kind === 'none' || kind === 'test') onChange(undefined)
    else if (kind === 'fade')
      onChange({
        kind: 'fade',
        target: 'x32',
        address: faderPath(bank, channel),
        from: null,
        to: 0,
        seconds: 3,
        curve: 'smooth',
      })
    else if (kind === 'qlab') {
      setScope('cue')
      setCommand('start')
      onChange({ kind: 'osc', target: 'qlab', address: `/cue/${cueNumber}/start`, args: [] })
    } else {
      setRaw('[]')
      onChange({ kind: 'osc', target: 'x32', address: '/info', args: [] })
    }
  }
  function qlab(
    scopeValue = scope,
    commandValue = command,
    number = cueNumber,
    args: OscArg[] = [],
  ) {
    onChange({
      kind: 'osc',
      target: 'qlab',
      address: scopeValue === 'cue' ? `/cue/${number}/${commandValue}` : `/${commandValue}`,
      args,
    })
  }
  return (
    <FieldGroup className="action-editor">
      <Field>
        <FieldLabel htmlFor="cue-action">Cue action</FieldLabel>
        <select id="cue-action" value={editor} onChange={(e) => choose(e.target.value)}>
          {(['Stage', 'Lighting', 'Sound', 'Note', 'QLab', 'X32', 'OSC'] as const).map(type => <option key={type} value={`manual:${type}`}>{type} — manual call</option>)}
          <option value="test">Timed test cue — no network command</option>
          <option value="qlab">QLab command</option>
          <option value="fade">X32 fader / timed fade</option>
          <option value="raw">Advanced OSC command</option>
        </select>
      </Field>
      {editor === 'test' && (
        <Field>
          <FieldLabel htmlFor="test-duration">Test cue length (seconds)</FieldLabel>
          <Input id="test-duration" type="number" min="0.1" max="3600" step="0.1" required
            value={testSeconds ?? 5}
            onChange={(e) => onTestSeconds(Number(e.target.value))} />
          <p className="action-hint">Shows a timed progress card in Active cues. No audio or OSC is sent.</p>
        </Field>
      )}
      {editor === 'qlab' && action?.kind === 'osc' && (
        <>
          <div className="form-pair">
            <Field>
              <FieldLabel htmlFor="qlab-scope">Target</FieldLabel>
              <select
                id="qlab-scope"
                value={scope}
                onChange={(e) => {
                  const s = e.target.value as 'cue' | 'workspace'
                  setScope(s)
                  setCommand(s === 'cue' ? 'start' : 'go')
                  qlab(s, s === 'cue' ? 'start' : 'go')
                }}
              >
                <option value="cue">Specific cue number</option>
                <option value="workspace">Workspace</option>
              </select>
            </Field>
            {scope === 'cue' && (
              <Field>
                <FieldLabel htmlFor="qlab-cue">QLab cue number</FieldLabel>
                <Input
                  id="qlab-cue"
                  required
                  pattern="[^\s/]+"
                  value={cueNumber}
                  onChange={(e) => {
                    setCueNumber(e.target.value)
                    qlab(scope, command, e.target.value)
                  }}
                />
              </Field>
            )}
          </div>
          <Field>
            <FieldLabel htmlFor="qlab-command">Command</FieldLabel>
            <select
              id="qlab-command"
              value={command}
              onChange={(e) => {
                setCommand(e.target.value)
                qlab(
                  scope,
                  e.target.value,
                  cueNumber,
                  ['armed', 'preWait', 'postWait', 'duration'].includes(e.target.value)
                    ? [{ type: e.target.value === 'armed' ? 'i' : 'f', value: 1 }]
                    : ['name', 'notes', 'colorName'].includes(e.target.value)
                      ? [{ type: 's', value: '' }]
                      : [],
                )
              }}
            >
              {(scope === 'cue'
                ? [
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
                    'preWait',
                    'postWait',
                    'duration',
                    'name',
                    'notes',
                    'colorName',
                  ]
                : ['go', 'pause', 'resume', 'stop', 'panic', 'hardStop', 'reset', 'save']
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          {action.args.length > 0 && (
            <Field>
              <FieldLabel htmlFor="qlab-value">Value</FieldLabel>
              <Input
                id="qlab-value"
                type={action.args[0].type === 's' ? 'text' : 'number'}
                step="any"
                value={action.args[0].value ?? ''}
                onChange={(e) =>
                  qlab(scope, command, cueNumber, [
                    {
                      type: action.args[0].type,
                      value: action.args[0].type === 's' ? e.target.value : Number(e.target.value),
                    },
                  ])
                }
              />
            </Field>
          )}
          <p className="action-hint">
            Start triggers a cue without moving QLab’s playhead. GO also advances QLab’s cue list.
            Already-running cues obey QLab’s second-trigger settings.
          </p>
        </>
      )}
      {editor === 'fade' && action?.kind === 'fade' && (
        <>
          <div className="form-pair">
            <Field>
              <FieldLabel htmlFor="fader-bank">Fader bank</FieldLabel>
              <select
                id="fader-bank"
                value={bank}
                onChange={(e) => {
                  setBank(e.target.value)
                  setChannel(1)
                  onChange({ ...action, address: faderPath(e.target.value, 1) })
                }}
              >
                {banks.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="fader-channel">Channel / strip</FieldLabel>
              <Input
                id="fader-channel"
                type="number"
                min={1}
                max={banks.find((b) => b[0] === bank)?.[2]}
                value={channel}
                onChange={(e) => {
                  setChannel(Number(e.target.value))
                  onChange({ ...action, address: faderPath(bank, Number(e.target.value)) })
                }}
              />
            </Field>
          </div>
          <div className="fader-editor">
            <div className="fader-scale">
              <span>+10</span>
              <span>0</span>
              <span>−10</span>
              <span>−30</span>
              <span>−∞</span>
            </div>
            <input
              className="vertical-fader"
              aria-label="Target fader level"
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={action.to}
              onChange={(e) => onChange({ ...action, to: Number(e.target.value) })}
            />
            <div className="fader-values">
              <strong>{action.to === 0 ? '−∞' : toDb(action.to).toFixed(1)} dB</strong>
              <Field>
                <FieldLabel htmlFor="fade-db">Target dB (−90 = off)</FieldLabel>
                <Input
                  id="fade-db"
                  type="number"
                  min={-90}
                  max={10}
                  step={0.1}
                  value={Math.round(toDb(action.to) * 10) / 10}
                  onChange={(e) => onChange({ ...action, to: fromDb(Number(e.target.value)) })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="fade-seconds">Fade time (seconds)</FieldLabel>
                <Input
                  id="fade-seconds"
                  type="number"
                  min={0}
                  max={3600}
                  step={0.1}
                  value={action.seconds}
                  onChange={(e) => onChange({ ...action, seconds: Number(e.target.value) })}
                />
              </Field>
            </div>
          </div>
          <div className="form-pair">
            <Field>
              <FieldLabel htmlFor="fade-curve">Curve</FieldLabel>
              <select
                id="fade-curve"
                value={action.curve}
                onChange={(e) =>
                  onChange({ ...action, curve: e.target.value as 'linear' | 'smooth' })
                }
              >
                <option value="smooth">Smooth ease in/out</option>
                <option value="linear">Linear fader travel</option>
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="fade-from">Start position</FieldLabel>
              <select
                id="fade-from"
                value={action.from === null ? 'live' : 'explicit'}
                onChange={(e) =>
                  onChange({ ...action, from: e.target.value === 'live' ? null : 0 })
                }
              >
                <option value="live">Read from X32</option>
                <option value="explicit">Set explicit start</option>
              </select>
            </Field>
          </div>
          {action.from !== null && (
            <Field>
              <FieldLabel htmlFor="start-db">Start dB (will jump to this position)</FieldLabel>
              <Input
                id="start-db"
                type="number"
                min={-90}
                max={10}
                value={toDb(action.from)}
                onChange={(e) => onChange({ ...action, from: fromDb(Number(e.target.value)) })}
              />
            </Field>
          )}
          <p className="action-hint">
            0 seconds sets the level immediately. Other faders continue independently. Read-from-X32
            fades fail safely if no level reply arrives.
          </p>
        </>
      )}
      {editor === 'raw' && action?.kind === 'osc' && (
        <>
          <Field>
            <FieldLabel htmlFor="raw-device">Destination</FieldLabel>
            <select
              id="raw-device"
              value={action.target}
              onChange={(e) => onChange({ ...action, target: e.target.value as 'qlab' | 'x32' })}
            >
              <option value="qlab">QLab</option>
              <option value="x32">X32</option>
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="raw-address">OSC address</FieldLabel>
            <Input
              id="raw-address"
              required
              value={action.address}
              onChange={(e) => onChange({ ...action, address: e.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="raw-args">Arguments — typed JSON</FieldLabel>
            <Textarea
              id="raw-args"
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value)
                try {
                  const args = JSON.parse(e.target.value)
                  validateAction({ ...action, args })
                  e.target.setCustomValidity('')
                  onChange({ ...action, args })
                } catch {
                  e.target.setCustomValidity('Enter a valid array of typed OSC arguments')
                }
              }}
            />
          </Field>
          <p className="action-hint">
            Types: i (integer), f (float), s (string), T/F (boolean). Example: [
            {'{"type":"f","value":0.75}'}]. Use any documented QLab or X32 address, including mutes,
            pan, sends, EQ, dynamics and scene commands. Empty arguments query a parameter where
            supported.
          </p>
          <div className="raw-presets">
            <label htmlFor="raw-preset">Quick examples</label>
            <select
              id="raw-preset"
              defaultValue=""
              onChange={(e) => {
                const [address, args] = JSON.parse(e.target.value)
                setRaw(JSON.stringify(args))
                onChange({ kind: 'osc', target: 'x32', address, args })
              }}
            >
              <option value="" disabled>
                Choose an X32 example…
              </option>
              {[
                ['Channel 1 mute', '/ch/01/mix/on', [{ type: 'i', value: 0 }]],
                ['Channel 1 unmute', '/ch/01/mix/on', [{ type: 'i', value: 1 }]],
                ['Channel 1 centre pan', '/ch/01/mix/pan', [{ type: 'f', value: 0.5 }]],
                ['Channel 1 → bus 1 send', '/ch/01/mix/01/level', [{ type: 'f', value: 0.75 }]],
              ].map(([name, address, args]) => (
                <option key={String(name)} value={JSON.stringify([address, args])}>
                  {String(name)}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      {action && (
        <code className="action-address">
          {action.target.toUpperCase()} · {action.address}
        </code>
      )}
    </FieldGroup>
  )
}

export function CueActionEditor(props: Parameters<typeof SingleCueActionEditor>[0]) {
  const [editing, setEditing] = useState(0)
  const action = props.action
  if (action?.kind !== 'fade') return <SingleCueActionEditor {...props} />
  const { additional, ...first } = action
  const actions = [first, ...(additional || [])] as Extract<CueAction, { kind: 'fade' }>[]
  const index = Math.min(editing, actions.length - 1)
  function update(next: typeof actions) {
    if (!next.length) { props.onChange(undefined); setEditing(0); return }
    props.onChange({ ...next[0], additional: next.slice(1) })
  }
  function move(direction: number) {
    const next = [...actions]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    update(next)
    setEditing(index + direction)
  }
  return <div className="multi-faders">
    <p className="action-hint">Add faders to this cue below. Each has its own target level and fade time; use 0 seconds for an immediate level change. All run together.</p>
    <div aria-label="Fader actions">
      {actions.map((item, i) => <button type="button" key={i} aria-pressed={i === index} onClick={() => setEditing(i)}>Fader {i + 1}: {item.address} · {toDb(item.to).toFixed(1)} dB</button>)}
    </div>
    <div className="raw-presets">
      <button type="button" disabled={actions.length >= 64} onClick={() => {
        const used = new Set(actions.map(a => a.address))
        const address = banks.flatMap(([bank, , count]) => Array.from({ length: count }, (_, i) => faderPath(bank, i + 1))).find(path => !used.has(path))
        if (address) { update([...actions, { ...first, address }]); setEditing(actions.length) }
      }}>Add fader</button>
      <button type="button" disabled={index === 0} onClick={() => move(-1)}>Move fader up</button>
      <button type="button" disabled={index === actions.length - 1} onClick={() => move(1)}>Move fader down</button>
      <button type="button" onClick={() => { update(actions.filter((_, i) => i !== index)); setEditing(Math.max(0, index - 1)) }}>Remove fader</button>
    </div>
    <SingleCueActionEditor key={`${index}-${actions.length}`} {...props} action={actions[index]} onChange={next => {
      if (next?.kind !== 'fade') { props.onChange(next); setEditing(0) }
      else update(actions.map((a, i) => i === index ? next : a))
    }} />
  </div>
}
