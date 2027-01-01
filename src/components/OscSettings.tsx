import { useState } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Field, FieldLabel, FieldGroup } from './ui/field'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog'
import { toast } from 'sonner'
import type { ControlState, Endpoint, Target } from '../lib/control'
import { Settings } from 'lucide-react'
const defaults: Record<Target, Endpoint> = {
  qlab: { host: '127.0.0.1', port: 53000, protocol: 'tcp', workspace: '' },
  x32: { host: '192.168.1.100', port: 10023, protocol: 'udp', workspace: '' },
}
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem('show-bridge.connections.v1') || '{}')
    const result = { ...defaults }
    for (const target of ['qlab', 'x32'] as const) {
      const c = saved?.[target]
      if (
        c &&
        typeof c.host === 'string' &&
        typeof c.port === 'number' &&
        ['tcp', 'udp'].includes(c.protocol) &&
        typeof c.workspace === 'string'
      )
        result[target] = {
          host: c.host,
          port: c.port,
          protocol: c.protocol,
          workspace: c.workspace,
        }
    }
    return result
  } catch {
    return defaults
  }
}
export function OscSettings({ state }: { state: ControlState }) {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<Target>('qlab')
  const [endpoints, setEndpoints] = useState(load)
  const [passcode, setPasscode] = useState('')
  const [busy, setBusy] = useState(false)
  const config = endpoints[target]
  function edit(partial: Partial<Endpoint>) {
    setEndpoints((s) => ({ ...s, [target]: { ...s[target], ...partial } }))
  }
  async function connect() {
    setBusy(true)
    try {
      if (!window.showBridge) throw new Error('Connections require the desktop app')
      await window.showBridge.oscConnect(target, {
        ...config,
        passcode: target === 'qlab' ? passcode : undefined,
      })
      localStorage.setItem('show-bridge.connections.v1', JSON.stringify(endpoints))
      toast.success(`${target.toUpperCase()} replied`)
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button variant="outline" size="icon" aria-label="Settings" title="Settings" onClick={() => setOpen(true)}>
        <Settings />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connections & settings</DialogTitle>
            <DialogDescription>
              Settings are saved on this computer. Connections start only when you click Connect. No
              local audio playback.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="osc-target">Device</FieldLabel>
              <select
                id="osc-target"
                value={target}
                onChange={(e) => setTarget(e.target.value as Target)}
              >
                <option value="qlab">QLab on your Mac</option>
                <option value="x32">Behringer X32</option>
              </select>
            </Field>
            <div className="form-pair">
              <Field>
                <FieldLabel htmlFor="osc-host">IPv4 address</FieldLabel>
                <Input
                  id="osc-host"
                  value={config.host}
                  onChange={(e) => edit({ host: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="osc-port">Port</FieldLabel>
                <Input
                  id="osc-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={config.port}
                  onChange={(e) => edit({ port: Number(e.target.value) })}
                />
              </Field>
            </div>
            {target === 'qlab' && (
              <>
                <Field>
                  <FieldLabel htmlFor="osc-protocol">Transport</FieldLabel>
                  <select
                    id="osc-protocol"
                    value={config.protocol}
                    onChange={(e) => edit({ protocol: e.target.value as 'tcp' | 'udp' })}
                  >
                    <option value="tcp">TCP — recommended for running cue feedback</option>
                    <option value="udp">UDP — large replies may be incomplete</option>
                  </select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="osc-workspace">Workspace unique ID (optional)</FieldLabel>
                  <Input
                    id="osc-workspace"
                    value={config.workspace}
                    onChange={(e) => edit({ workspace: e.target.value })}
                  />
                  <p className="action-hint">
                    If blank, commands can reach every workspace listening on this port. Set a
                    workspace ID when several are open.
                  </p>
                </Field>
                <Field>
                  <FieldLabel htmlFor="osc-passcode">QLab OSC passcode (session only)</FieldLabel>
                  <Input
                    id="osc-passcode"
                    type="password"
                    autoComplete="off"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                  />
                </Field>
                <p className="action-hint">
                  In QLab, enable OSC control and view access under Workspace Settings → Network →
                  OSC Access. Allow the chosen port through the Mac firewall.
                </p>
              </>
            )}
            <p role="status" className="connection-status">
              {state[target].status}
            </p>
            <div className="connection-actions">
              <Button disabled={busy} onClick={connect}>
                {busy ? 'Connecting…' : 'Connect & verify'}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void window.showBridge?.oscDisconnect(target)}
              >
                Disconnect
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  try {
                    localStorage.setItem('show-bridge.connections.v1', JSON.stringify(endpoints))
                    toast.success('Connection settings saved')
                  } catch {
                    toast.error('Could not save settings')
                  }
                }}
              >
                Save settings
              </Button>
            </div>
          </FieldGroup>
          <details>
            <summary>Recent OSC activity</summary>
            <div className="osc-log">
              {state.log.slice(0, 15).map((entry, i) => (
                <p key={i}>
                  <b>{entry.target.toUpperCase()}</b> {entry.address} — {entry.message}
                </p>
              ))}
            </div>
          </details>
        </DialogContent>
      </Dialog>
    </>
  )
}
