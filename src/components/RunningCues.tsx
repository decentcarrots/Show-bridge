import { useEffect, useState, type ReactNode, type CSSProperties } from 'react'
import { Pause, Play, Radio, SlidersHorizontal, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ControlState } from '../lib/control'
import { Button } from './ui/button'

type Call = { key: string; number: string; name: string; time: number; testSeconds: number }

export function RunningCues({ state, recentCalls, onDismiss, transport }: {
  transport?: ReactNode
  state: ControlState
  recentCalls: Call[]
  onDismiss: (key: string) => void
}) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!recentCalls.some((cue) => cue.testSeconds && Date.now() - cue.time < cue.testSeconds * 1000)) return
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (!recentCalls.some((cue) => cue.testSeconds && current - cue.time < cue.testSeconds * 1000)) clearInterval(timer)
    }, 100)
    return () => clearInterval(timer)
  }, [recentCalls])
  const timed = recentCalls.filter((cue) => cue.testSeconds && now - cue.time < cue.testSeconds * 1000)
  const fresh = state.qlab.lastSeen > 0 && state.qlab.status === 'Connected'
  const count = timed.length + state.qlab.running.length + state.fades.length
  return (
    <aside className="active-pane" aria-label="Running cues">
      {transport}
      <div className="active-heading"><Radio size={16} /><h2>Active cues</h2><span>{count}</span></div>
      <div className="endpoint-state"><span className={fresh ? 'connected-dot' : 'offline-dot'} />QLab · {state.qlab.status}</div>
      <div className="active-scroll">
        {state.qlab.running.map((cue) => (
          <article className="running-card compact-cue remote-cue" key={cue.uniqueID} style={{ '--cue-progress': `${cue.duration ? Math.min(100, Math.max(0, (cue.elapsed ?? 0) / cue.duration * 100)) : 0}%` } as CSSProperties}>
            <div className="compact-line">
              <span className="cue-round-icon"><Pause size={11} fill="currentColor" aria-hidden="true" /></span>
              <span className="compact-number">{cue.number || '—'}</span>
              <strong title={cue.name}>{cue.name}</strong>
              <Button variant="ghost" size="icon-sm" title={`Stop ${cue.name} in QLab`} aria-label={`Stop ${cue.name} in QLab`} disabled={!fresh} onClick={async () => {
                try { await window.showBridge?.oscSend('qlab', `/cue_id/${cue.uniqueID}/stop`, []) }
                catch (e) { toast.error(String(e)) }
              }}><X size={13} /></Button>
            </div>
            <div className="compact-meta">{fresh ? cue.type : 'Last reported · connection stale'}
              {cue.duration !== undefined && cue.elapsed !== undefined && <span>{cue.elapsed.toFixed(1)}s · −{Math.max(0, cue.duration - cue.elapsed).toFixed(1)}s</span>}
            </div>
            {cue.duration !== undefined && cue.elapsed !== undefined && <progress className="sr-only" aria-label={`${cue.name} progress`} max={cue.duration || 1} value={cue.elapsed} />}
          </article>
        ))}
        {state.fades.map((fade) => (
          <article className="running-card compact-cue fade-card" key={fade.id} style={{ '--cue-progress': `${Math.min(100, Math.max(0, fade.progress * 100))}%` } as CSSProperties}>
            <div className="compact-line">
              <span className="cue-round-icon"><SlidersHorizontal size={11} aria-hidden="true" /></span>
              <strong title={fade.name}>{fade.name}</strong>
              <Button variant="ghost" size="icon-sm" title={`Cancel ${fade.name}`} aria-label={`Cancel ${fade.name}`} onClick={async () => {
                try { await window.showBridge?.oscCancelFade(fade.id) }
                catch (e) { toast.error(String(e)) }
              }}><X size={14} /></Button>
            </div>
            <div className="compact-meta">X32 fade <span>{(fade.progress * fade.seconds).toFixed(1)}s · −{Math.max(0, (1 - fade.progress) * fade.seconds).toFixed(1)}s</span></div>
            <progress className="sr-only" aria-label={`${fade.name} fade progress`} value={fade.progress} max={1} />
          </article>
        ))}
        {timed.map((cue) => {
          const elapsed = Math.min(cue.testSeconds!, (now - cue.time) / 1000)
          return <article className="running-card compact-cue test-cue" key={cue.key} style={{ '--cue-progress': `${Math.min(100, Math.max(0, elapsed / cue.testSeconds! * 100))}%` } as CSSProperties}>
            <div className="compact-line">
              <span className="cue-round-icon"><Play size={10} fill="currentColor" aria-hidden="true" /></span>
              <span className="compact-number">{cue.number}</span>
              <strong title={cue.name}>{cue.name}</strong>
              <Button variant="ghost" size="icon-sm" title={`Remove ${cue.name} from active cues`} aria-label={`Remove ${cue.name} from active cues`} onClick={() => onDismiss(cue.key)}><X size={14} /></Button>
            </div>
            <div className="compact-meta">Timed test <span>{elapsed.toFixed(1)}s · −{Math.max(0, cue.testSeconds! - elapsed).toFixed(1)}s</span></div>
            <progress className="sr-only" aria-label={`${cue.name} progress`} max={cue.testSeconds} value={elapsed} />
          </article>
        })}
        {!count && <div className="active-empty"><Radio size={22} /><strong>No active cues</strong><p>{fresh ? 'QLab reports no running cues.' : 'Connect QLab in Settings to see live running cues.'}</p></div>}
      </div>
      <div className="active-foot"><span className={state.x32.status === 'Connected' ? 'connected-dot' : 'offline-dot'} />X32 · {state.x32.status}</div>
    </aside>
  )
}
