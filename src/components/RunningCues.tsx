import type { ControlState } from '../lib/control'
import { Button } from './ui/button'
import { Play, Radio, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
export function RunningCues({ state, recentCalls }: { state: ControlState; recentCalls: Array<{ key: string; number: string; name: string; type: string; time: number; action: boolean }> }) {
  const fresh = state.qlab.lastSeen > 0 && state.qlab.status === 'Connected'
  return (
    <aside className="active-pane" aria-label="Running cues">
      <div className="active-heading">
        <Radio size={16} />
        <h2>Active cues</h2>
        <span>{state.qlab.running.length + state.fades.length + recentCalls.length}</span>
      </div>
      <div className="endpoint-state">
        <span className={fresh ? 'connected-dot' : 'offline-dot'} />
        QLab · {state.qlab.status}
      </div>
      <div className="active-scroll">
        {recentCalls.map((cue) => (
          <article className="running-card local-call" key={cue.key}>
            <div className="running-card-title"><Play size={13} fill="currentColor" /><span>{cue.number}</span><strong>{cue.name}</strong></div>
            <p>{cue.type} · Called at {new Date(cue.time).toLocaleTimeString()} · {cue.action ? 'Command sent; playback unconfirmed' : 'Manual cue called'}</p>
          </article>
        ))}
        {state.qlab.running.map((cue) => (
          <article className="running-card" key={cue.uniqueID}>
            <div className="running-card-title">
              <Play size={13} fill="currentColor" />
              <span>{cue.number}</span>
              <strong>{cue.name}</strong>
            </div>
            <p>
              {cue.type} · {fresh ? 'Reported running' : 'Last reported state — connection stale'}
            </p>
            {cue.duration !== undefined && cue.elapsed !== undefined ? (
              <>
                <progress
                  aria-label={`${cue.name} progress`}
                  max={cue.duration || 1}
                  value={cue.elapsed}
                />
                <div className="run-time">
                  {cue.elapsed.toFixed(1)} s <span>/ {cue.duration.toFixed(1)} s</span>
                </div>
              </>
            ) : (
              <span className="run-time">Timing not reported</span>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                try {
                  await window.showBridge?.oscSend('qlab', `/cue_id/${cue.uniqueID}/start`, [])
                } catch (e) {
                  toast.error(String(e))
                }
              }}
            >
              Trigger again
            </Button>
          </article>
        ))}
        {state.fades.map((fade) => (
          <article className="running-card fade-card" key={fade.id}>
            <div className="running-card-title">
              <SlidersHorizontal size={14} />
              <strong>{fade.name}</strong>
            </div>
            <p>X32 fade · {(fade.value * 100).toFixed(0)}% fader travel</p>
            <progress aria-label={`${fade.name} fade progress`} value={fade.progress} max={1} />
            <div className="run-time">
              {(fade.progress * fade.seconds).toFixed(1)} / {fade.seconds.toFixed(1)} s
            </div>
          </article>
        ))}
        {!state.qlab.running.length && !state.fades.length && !recentCalls.length && (
          <div className="active-empty">
            <Radio size={26} />
            <strong>No active cues</strong>
            <p>
              {fresh
                ? 'QLab reports no running cues.'
                : 'Connect QLab in Settings to see live running cues.'}
            </p>
          </div>
        )}
      </div>
      <div className="active-foot">
        <span className={state.x32.status === 'Connected' ? 'connected-dot' : 'offline-dot'} />
        X32 · {state.x32.status}
      </div>
    </aside>
  )
}
