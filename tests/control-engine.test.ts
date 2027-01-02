import { createRequire } from 'node:module'
import { it, expect } from 'vitest'
import dgram from 'node:dgram'
import net from 'node:net'
const require = createRequire(import.meta.url)
const { ControlEngine } = require('../electron/control-engine.cjs')
const { encodeMessage, decodeMessage } = require('../electron/osc.cjs')
const { slip } = require('../electron/osc-transport.cjs')
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function x32() {
  const socket = dgram.createSocket('udp4')
  const messages: any[] = []
  let responsive = true
  socket.on('message', (packet, r) => {
    const m = decodeMessage(packet)
    messages.push(m)
    if (!responsive) return
    if (m.address === '/info')
      socket.send(encodeMessage('/info', [{ type: 's', value: 'X32 fixture' }]), r.port, r.address)
    else if (!m.args.length)
      socket.send(encodeMessage(m.address, [{ type: 'f', value: 0.75 }]), r.port, r.address)
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    socket,
    messages,
    setResponsive: (value: boolean) => { responsive = value },
    config: { host: '127.0.0.1', port: socket.address().port, protocol: 'udp', workspace: '' },
  }
}
async function qlab() {
  const messages: any[] = []
  const sockets: net.Socket[] = []
  const server = net.createServer((socket) => {
    sockets.push(socket)
    let bytes: number[] = []
    let escaped = false
    socket.on('data', (data) => {
      for (const n of data) {
        if (n === 192) {
          if (bytes.length) {
            const m = decodeMessage(Buffer.from(bytes))
            messages.push(m)
            const data = m.address.endsWith('/connect')
              ? 'ok'
              : m.address.endsWith('/runningCues/shallow')
                ? [{ uniqueID: 'id-1', number: '1', name: 'Remote sound', type: 'Audio' }]
                : m.address.endsWith('/currentDuration')
                  ? 60
                  : m.address.endsWith('/actionElapsed')
                    ? 12
                    : undefined
            const reply = {
              status: 'ok',
              address: m.address,
              ...(data === undefined ? {} : { data }),
            }
            socket.write(
              slip(
                encodeMessage('/reply' + m.address, [{ type: 's', value: JSON.stringify(reply) }]),
              ),
            )
          }
          bytes = []
          escaped = false
        } else if (escaped) {
          bytes.push(n === 220 ? 192 : 219)
          escaped = false
        } else if (n === 219) escaped = true
        else bytes.push(n)
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    messages,
    config: {
      host: '127.0.0.1',
      port: (server.address() as net.AddressInfo).port,
      protocol: 'tcp',
      workspace: 'ws-1',
    },
    dropConnections: () => sockets.forEach((s) => s.destroy()),
    close: () => {
      sockets.forEach((s) => s.destroy())
      server.close()
    },
  }
}
it('authenticates QLab, receives real running cues, and scopes commands without stopping other cues', async () => {
  const fixture = await qlab()
  const engine = new ControlEngine()
  try {
    await engine.connect('qlab', fixture.config)
    expect(engine.state.qlab.running[0].name).toBe('Remote sound')
    await engine.execute({ kind: 'osc', target: 'qlab', address: '/cue/2/start', args: [] })
    await sleep(50)
    expect(fixture.messages.some((m: any) => m.address === '/workspace/ws-1/cue/2/start')).toBe(
      true,
    )
    expect(fixture.messages.some((m: any) => /\/(stop|panic)$/.test(m.address))).toBe(false)
    expect(engine.state.qlab.running[0].elapsed).toBe(12)
    await engine.panic()
    await sleep(30)
    expect(fixture.messages.some((m: any) => m.address === '/workspace/ws-1/panic')).toBe(true)
  } finally {
    engine.close()
    fixture.close()
  }
})
it('cancels X32 fades on stale replies and resumes when heartbeat replies return', async () => {
  const fixture = await x32()
  const engine = new ControlEngine()
  try {
    await engine.connect('x32', fixture.config)
    await engine.execute({ kind: 'fade', target: 'x32', address: '/ch/01/mix/fader', from: 0.5, to: 0, seconds: 10, curve: 'linear' })
    fixture.setResponsive(false)
    engine.state.x32.lastSeen = Date.now() - 7000
    await sleep(3200)
    expect(engine.state.x32.status).toBe('No recent reply')
    expect(engine.state.fades).toHaveLength(0)
    await expect(engine.send('x32', '/info')).rejects.toThrow('not ready')
    fixture.setResponsive(true)
    await sleep(3200)
    expect(engine.state.x32.status).toBe('Connected')
  } finally {
    engine.close()
    fixture.socket.close()
  }
}, 10000)
it('reconnects QLab after a dropped TCP connection and restores reported state', async () => {
  const fixture = await qlab()
  const engine = new ControlEngine()
  try {
    await engine.connect('qlab', fixture.config)
    fixture.dropConnections()
    await sleep(100)
    expect(engine.state.qlab.status).toBe('Reconnecting…')
    await sleep(2400)
    expect(engine.state.qlab.status).toBe('Connected')
    expect(engine.state.qlab.running[0].name).toBe('Remote sound')
  } finally {
    engine.close()
    fixture.close()
  }
})
it('queries X32 current position and runs independent fader fades to exact targets', async () => {
  const fixture = await x32()
  const engine = new ControlEngine()
  try {
    await engine.connect('x32', fixture.config)
    for (const channel of ['01', '02'])
      await engine.execute(
        {
          kind: 'fade',
          target: 'x32',
          address: `/ch/${channel}/mix/fader`,
          from: null,
          to: 0.25,
          seconds: 0.15,
          curve: 'smooth',
        },
        `Fader ${channel}`,
      )
    expect(engine.state.fades.length).toBe(2)
    await sleep(260)
    expect(engine.state.fades).toHaveLength(0)
    for (const channel of ['01', '02']) {
      const messages = fixture.messages.filter((m: any) => m.address === `/ch/${channel}/mix/fader`)
      expect(messages[0].args).toEqual([])
      expect(messages.at(-1).args[0].value).toBe(0.25)
    }
  } finally {
    engine.close()
    fixture.socket.close()
  }
})
it('a new ramp replaces only the same fader, and panic cancels local ramps', async () => {
  const fixture = await x32()
  const engine = new ControlEngine()
  try {
    await engine.connect('x32', fixture.config)
    const fade = {
      kind: 'fade',
      target: 'x32',
      address: '/ch/01/mix/fader',
      from: 0.75,
      to: 0,
      seconds: 10,
      curve: 'linear',
    }
    await engine.execute(fade)
    await engine.execute({ ...fade, to: 0.5 })
    expect(engine.state.fades).toHaveLength(1)
    await engine.panic()
    expect(engine.state.fades).toHaveLength(0)
    await sleep(50)
    const count = fixture.messages.length
    await sleep(100)
    expect(fixture.messages.length).toBe(count)
  } finally {
    engine.close()
    fixture.socket.close()
  }
})
it('cancels one active X32 fade without touching another', async () => {
  const fixture = await x32()
  const engine = new ControlEngine()
  try {
    await engine.connect('x32', fixture.config)
    const fade = { kind: 'fade', target: 'x32', from: 0.5, to: 0, seconds: 10, curve: 'linear' }
    await engine.execute({ ...fade, address: '/ch/01/mix/fader' }, 'one')
    await engine.execute({ ...fade, address: '/ch/02/mix/fader' }, 'two')
    const one = engine.state.fades.find((run: { name: string }) => run.name === 'one')
    expect(engine.cancelFade(one.id)).toBe(true)
    expect(engine.state.fades.map((run: { name: string }) => run.name)).toEqual(['two'])
  } finally {
    engine.close()
    fixture.socket.close()
  }
})
it('rejects invalid destinations and fades before transmitting', async () => {
  const engine = new ControlEngine()
  await expect(
    engine.connect('x32', { host: 'not-an-ip', port: 10023, protocol: 'udp', workspace: '' }),
  ).rejects.toThrow()
  await expect(
    engine.execute({
      kind: 'fade',
      target: 'x32',
      address: '/ch/99/mix/fader',
      from: 0,
      to: 1,
      seconds: 1,
      curve: 'linear',
    }),
  ).rejects.toThrow()
  await expect(engine.send('qlab', '/go')).rejects.toThrow('Connect')
  engine.close()
})

it('executes multiple faders and rejects duplicates before sending', async () => {
  const fixture = await x32()
  const engine = new ControlEngine(() => {})
  const first = { kind: 'fade', target: 'x32', address: '/auxin/01/mix/fader', from: 0, to: 0.8, seconds: 0, curve: 'linear' }
  try {
    await engine.connect('x32', fixture.config)
    await expect(engine.execute({ ...first, additional: [first] })).rejects.toThrow('duplicate')
    expect(fixture.messages.some(m => m.address === first.address)).toBe(false)
    await engine.execute({ ...first, additional: [{ ...first, address: '/auxin/04/mix/fader', to: 0.9 }] })
    await sleep(30)
    expect(fixture.messages.some(m => m.address === first.address && m.args[0]?.value > 0.79)).toBe(true)
    expect(fixture.messages.some(m => m.address === '/auxin/04/mix/fader' && m.args[0]?.value > 0.89)).toBe(true)
    await engine.execute({ ...first, seconds: 10, additional: [{ ...first, address: '/auxin/04/mix/fader', seconds: 20 }] })
    expect(engine.fades.size).toBe(2)
    expect([...engine.fades.values()].map((fade: any) => fade.seconds)).toEqual([10, 20])
  } finally { engine.close(); fixture.socket.close() }
})
