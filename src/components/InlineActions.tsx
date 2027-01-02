import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { banks, faderPath, fromDb, toDb, validateAction, type CueAction, type Target } from '../lib/control'

type Kind = 'qlab' | 'fade' | 'osc' | 'test'
const makeAction = (kind: Kind): CueAction => kind === 'fade'
  ? { kind: 'fade', target: 'x32', address: faderPath('ch', 1), from: null, to: fromDb(0), seconds: 3, curve: 'smooth' }
  : { kind: 'osc', target: kind === 'qlab' ? 'qlab' : 'x32', address: kind === 'qlab' ? '/cue/1/start' : '/info', args: [] }

function summary(action: CueAction) {
  if (action.kind === 'fade') return `X32 · ${action.address} · ${toDb(action.to).toFixed(1)} dB`
  return `${action.target.toUpperCase()} · ${action.address}`
}

export function InlineActions({ actions, testSeconds, onTestSeconds, onChange, onValidChange }: {
  actions: CueAction[]
  testSeconds?: number
  onTestSeconds: (seconds?: number) => void
  onChange: (actions: CueAction[]) => void
  onValidChange: (valid: boolean) => void
}) {
  const [active, setActive] = useState(0)
  const [rawArgs, setRawArgs] = useState(() => JSON.stringify(actions[0]?.kind === 'osc' ? actions[0].args : []))
  const [rawInvalid, setRawInvalid] = useState(false)
  const action = actions[active]
  const update = (next: CueAction) => onChange(actions.map((item, index) => index === active ? next : item))
  const select = (index: number) => {
    setActive(index)
    setRawArgs(JSON.stringify(actions[index]?.kind === 'osc' ? actions[index].args : []))
    setRawInvalid(false)
    onValidChange(true)
  }
  const add = (kind: Kind) => {
    if (kind === 'test') {
      if (!actions.length) onTestSeconds(5)
      return
    }
    if (actions.length >= 8) return
    onTestSeconds(undefined)
    onChange([...actions, makeAction(kind)])
    setActive(actions.length)
    setRawArgs('[]')
    setRawInvalid(false)
    onValidChange(true)
  }
  const remove = () => {
    const next = actions.filter((_, index) => index !== active)
    const nextIndex = Math.max(0, active - 1)
    onChange(next)
    setActive(nextIndex)
    setRawArgs(JSON.stringify(next[nextIndex]?.kind === 'osc' ? next[nextIndex].args : []))
    setRawInvalid(false)
    onValidChange(true)
  }
  const qlab = action?.kind === 'osc' && action.target === 'qlab'
  const fade = action?.kind === 'fade'
  const match = fade ? action.address.match(/^\/(ch|bus|dca|mtx|auxin|fxrtn)\/(\d+)/) : null
  const bank = fade ? match?.[1] || (action.address.includes('/main/m/') ? 'main/m' : action.address.includes('/main/st/') ? 'main/st' : 'ch') : 'ch'
  const channel = match ? Number(match[2]) : 1
  const qlabMatch = qlab ? action.address.match(/^\/cue\/([^/]+)\/([^/]+)$/) : null
  const qlabNumber = qlabMatch?.[1] || '1'
  const qlabCommand = qlabMatch?.[2] || action?.address.split('/').at(-1) || 'start'
  return <div className="inline-actions">
    <div className="inline-actions-top">
      <span>{testSeconds ? 'Timed test cue' : `${actions.length} action${actions.length === 1 ? '' : 's'} in this cue`}</span>
      <select aria-label="Add action" value="" onChange={(event) => add(event.target.value as Kind)} disabled={actions.length >= 8}>
        <option value="">+ Add action…</option>
        <option value="qlab">QLab command</option>
        <option value="fade">X32 fader</option>
        <option value="osc">Advanced OSC</option>
        <option value="test" disabled={actions.length > 0}>Timed test cue</option>
      </select>
    </div>
    {actions.length > 0 && <div className="inline-action-list" aria-label="Actions in cue">
      {actions.map((item, index) => <button key={index} type="button" aria-pressed={index === active} onClick={() => select(index)}>{index + 1}. {summary(item)}</button>)}
    </div>}
    {testSeconds !== undefined && <div className="inline-test-fields"><label>Test length (seconds)<Input type="number" min={0.1} max={3600} step={0.1} value={testSeconds} onChange={(event) => onTestSeconds(Number(event.target.value))} /></label><Button variant="ghost" size="sm" onClick={() => onTestSeconds(undefined)}>Remove test</Button></div>}
    {!action && testSeconds === undefined && <p className="action-hint">Add a command, fader, or timed test. Commands start together when this cue runs.</p>}
    {action && <div className="inline-action-config">
      <div className="inline-action-config-title"><strong>Action {active + 1}</strong><Button variant="ghost" size="icon-sm" aria-label="Remove action" onClick={remove}><Trash2 /></Button></div>
      {fade && <div className="inline-action-fields">
        <label>Fader bank<select value={bank} onChange={(event) => update({ ...action, address: faderPath(event.target.value, 1) })}>{banks.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Strip<Input type="number" min={1} max={banks.find(([id]) => id === bank)?.[2]} value={channel} disabled={bank.startsWith('main/')} onChange={(event) => update({ ...action, address: faderPath(bank, Number(event.target.value)) })} /></label>
        <label className="fader-target">Target dB<div><input type="range" aria-label="Target level fader" min={0} max={1} step={0.001} value={action.to} onChange={(event) => update({ ...action, to: Number(event.target.value) })} /><Input aria-label="Target dB" type="number" min={-90} max={10} step={0.1} value={Math.round(toDb(action.to) * 10) / 10} onChange={(event) => update({ ...action, to: fromDb(Number(event.target.value)) })} /></div></label>
        <label>Fade seconds<Input type="number" min={0} max={3600} step={0.1} value={action.seconds} onChange={(event) => update({ ...action, seconds: Number(event.target.value) })} /></label>
        <label>Curve<select value={action.curve} onChange={(event) => update({ ...action, curve: event.target.value as 'linear' | 'smooth' })}><option value="smooth">Smooth</option><option value="linear">Linear</option></select></label>
        <label>Start<select value={action.from === null ? 'live' : 'explicit'} onChange={(event) => update({ ...action, from: event.target.value === 'live' ? null : fromDb(0) })}><option value="live">Read X32</option><option value="explicit">Set level</option></select></label>
        {action.from !== null && <label>Start dB<Input type="number" min={-90} max={10} step={0.1} value={Math.round(toDb(action.from) * 10) / 10} onChange={(event) => update({ ...action, from: fromDb(Number(event.target.value)) })} /></label>}
      </div>}
      {qlab && <div className="inline-action-fields">
        <label>Target<select value={qlabMatch ? 'cue' : 'workspace'} onChange={(event) => update({ ...action, address: event.target.value === 'cue' ? `/cue/${qlabNumber}/start` : '/go', args: [] })}><option value="cue">Specific cue</option><option value="workspace">Workspace</option></select></label>
        {qlabMatch && <label>QLab cue<Input value={qlabNumber} onChange={(event) => update({ ...action, address: `/cue/${event.target.value}/${qlabCommand}` })} /></label>}
        <label>Command<select value={qlabCommand} onChange={(event) => update({ ...action, address: qlabMatch ? `/cue/${qlabNumber}/${event.target.value}` : `/${event.target.value}`, args: [] })}>{(qlabMatch ? ['start','go','pause','resume','stop','panic','load','reset'] : ['go','pause','resume','stop','panic','reset']).map((command) => <option key={command}>{command}</option>)}</select></label>
      </div>}
      {action.kind === 'osc' && !qlab && <div className="inline-action-fields">
        <label>Device<select value={action.target} onChange={(event) => update({ ...action, target: event.target.value as Target })}><option value="x32">X32</option><option value="qlab">QLab</option></select></label>
        <label>OSC address<Input value={action.address} onChange={(event) => update({ ...action, address: event.target.value })} /></label>
        <label className="inline-args">Typed arguments (JSON)<Input value={rawArgs} aria-invalid={rawInvalid} onChange={(event) => {
          const value = event.target.value
          setRawArgs(value)
          try { update(validateAction({ ...action, args: JSON.parse(value) })); setRawInvalid(false); onValidChange(true) }
          catch { setRawInvalid(true); onValidChange(false) }
        }} /></label>
      </div>}
    </div>}
  </div>
}
