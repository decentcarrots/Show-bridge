const { OscTransport } = require('./osc-transport.cjs')
const { encodeMessage } = require('./osc.cjs')
const { randomUUID } = require('node:crypto')
const faderPattern =
  /^\/(?:ch\/(?:0[1-9]|[12][0-9]|3[0-2])|bus\/(?:0[1-9]|1[0-6])|mtx\/0[1-6]|auxin\/0[1-8]|fxrtn\/0[1-8]|main\/(?:st|m))\/mix\/fader$|^\/dca\/[1-8]\/fader$/
const inRange = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1
class ControlEngine {
  constructor(publish = () => {}) {
    this.publish = publish
    this.endpoints = new Map()
    this.fades = new Map()
    this.reconnectConfig = new Map()
    this.reconnectTimers = new Map()
    this.state = {
      qlab: { status: 'Disconnected', lastSeen: 0, running: [] },
      x32: { status: 'Disconnected', lastSeen: 0 },
      fades: [],
      log: [],
    }
  }
  emit() {
    this.state.fades = [...this.fades.values()].map(
      ({ id, name, address, progress, value, seconds }) => ({
        id,
        name,
        address,
        progress,
        value,
        seconds,
      }),
    )
    this.publish(this.state)
  }
  log(target, address, message) {
    this.state.log.unshift({
      time: Date.now(),
      target,
      address,
      message: String(message).slice(0, 500),
    })
    this.state.log.length = Math.min(50, this.state.log.length)
    this.emit()
  }
  scope(address) {
    if (
      ['/version', '/workspaces', '/alwaysReply', '/udpReplyPort', '/replyFormat'].includes(address)
    )
      return address
    const w = this.endpoints.get('qlab')?.config.workspace
    return w && !address.startsWith('/workspace/') ? `/workspace/${w}${address}` : address
  }
  async connect(target, config, retry = false) {
    if (
      !['qlab', 'x32'].includes(target) ||
      !config ||
      !['tcp', 'udp'].includes(config.protocol) ||
      typeof config.workspace !== 'string' ||
      !/^[a-zA-Z0-9_-]{0,100}$/.test(config.workspace) ||
      (config.passcode !== undefined &&
        (typeof config.passcode !== 'string' || config.passcode.length > 200))
    )
      throw new Error('Invalid connection settings. Use a workspace unique ID.')
    this.disconnect(target, retry)
    const endpoint = { config: { ...config }, transport: null, timer: null, busy: false }
    endpoint.transport = new OscTransport((message) => this.receive(target, message))
    this.endpoints.set(target, endpoint)
    this.state[target].status = 'Connecting…'
    this.emit()
    try {
      const port = await endpoint.transport.connect({
        ...config,
        protocol: target === 'x32' ? 'udp' : config.protocol,
      })
      if (target === 'qlab') {
        if (config.protocol === 'udp')
          await endpoint.transport.send('/udpReplyPort', [{ type: 'i', value: port }])
        const reply = await endpoint.transport.query(
          this.scope('/connect'),
          config.passcode ? [{ type: 's', value: config.passcode }] : [],
          `/reply${this.scope('/connect')}`,
        )
        const result = this.qlabReply(reply)
        if (result.status !== 'ok' || result.data === 'badpass')
          throw new Error('QLab denied access. Check the passcode and OSC permissions.')
        await endpoint.transport.send('/alwaysReply', [{ type: 'i', value: 1 }])
        this.state.qlab.status = 'Connected'
        this.reconnectConfig.set('qlab', { ...config })
        endpoint.timer = setInterval(() => void this.poll(), 750)
        await this.poll()
      } else {
        await endpoint.transport.query('/info')
        this.state.x32.status = 'Connected'
        endpoint.timer = setInterval(() => {
          if (Date.now() - this.state.x32.lastSeen > 6000) {
            if (this.state.x32.status !== 'No recent reply') {
              for (const key of [...this.fades.keys()]) this.cancelAddress(key)
              this.state.x32.status = 'No recent reply'
              this.log('x32', '/info', 'X32 replies stopped; fades cancelled')
            }
          }
          void endpoint.transport.send('/info').catch((e) => this.log('x32', '/info', e.message))
        }, 3000)
      }
      this.emit()
      return { connected: true }
    } catch (e) {
      this.disconnect(target, true)
      this.state[target].status = e.message
      this.log(target, 'connect', e.message)
      if (retry) this.scheduleReconnect(target)
      throw e
    }
  }
  scheduleReconnect(target) {
    const config = this.reconnectConfig.get(target)
    if (!config || this.reconnectTimers.has(target)) return
    this.disconnect(target, true)
    this.state[target].status = 'Reconnecting…'
    this.emit()
    const timer = setTimeout(() => {
      this.reconnectTimers.delete(target)
      if (this.reconnectConfig.get(target) !== config) return
      void this.connect(target, config, true).catch(() => {})
    }, 2000)
    timer.unref?.()
    this.reconnectTimers.set(target, timer)
  }
  qlabReply(message) {
    const value = message.args?.[0]?.value
    if (typeof value !== 'string') throw new Error('Invalid QLab reply')
    const reply = JSON.parse(value)
    if (!reply || typeof reply !== 'object') throw new Error('Invalid QLab reply')
    return reply
  }
  receive(target, message) {
    if (message.error) {
      this.state[target].status = message.error
      this.emit()
      if (target === 'qlab') this.scheduleReconnect(target)
      return
    }
    this.state[target].lastSeen = Date.now()
    if (target === 'x32') {
      this.state.x32.status = 'Connected'
      this.emit()
      return
    }
    try {
      if (!message.address.startsWith('/reply/')) return
      const reply = this.qlabReply(message)
      if (reply.status !== 'ok') {
        this.state.qlab.status = `QLab ${reply.status || 'error'}`
        this.log(
          target,
          reply.address || message.address,
          typeof reply.data === 'string' ? reply.data : 'Command rejected',
        )
        return
      }
      if (reply.address?.endsWith('/runningCues/shallow') && Array.isArray(reply.data)) {
        const old = new Map(this.state.qlab.running.map((c) => [c.uniqueID, c]))
        this.state.qlab.running = reply.data
          .slice(0, 500)
          .filter((c) => typeof c.uniqueID === 'string')
          .map((c) => ({
            ...old.get(c.uniqueID),
            uniqueID: c.uniqueID,
            number: String(c.number || ''),
            name: String(c.name || 'Unnamed cue'),
            type: String(c.type || 'Cue'),
          }))
        this.state.qlab.status = 'Connected'
      } else {
        const match = String(reply.address).match(
          /\/cue_id\/([^/]+)\/(actionElapsed|currentDuration)$/,
        )
        if (match && typeof reply.data === 'number' && Number.isFinite(reply.data)) {
          const cue = this.state.qlab.running.find((c) => c.uniqueID === match[1])
          if (cue) cue[match[2] === 'actionElapsed' ? 'elapsed' : 'duration'] = reply.data
        }
      }
      this.emit()
    } catch {
      /* Ignore unexpected replies; never invent remote state. */
    }
  }
  async poll() {
    const e = this.endpoints.get('qlab')
    if (!e || e.busy) return
    e.busy = true
    try {
      await e.transport.query(
        this.scope('/runningCues/shallow'),
        [],
        `/reply${this.scope('/runningCues/shallow')}`,
      )
      for (const cue of this.state.qlab.running.slice(0, 32)) {
        if (!/^[a-zA-Z0-9_-]+$/.test(cue.uniqueID)) continue
        await e.transport.send(this.scope(`/cue_id/${cue.uniqueID}/actionElapsed`))
        await e.transport.send(this.scope(`/cue_id/${cue.uniqueID}/currentDuration`))
      }
    } catch (error) {
      this.state.qlab.status = error.message
      this.emit()
      this.scheduleReconnect('qlab')
    } finally {
      e.busy = false
    }
  }
  async send(target, address, args = []) {
    if (!['qlab', 'x32'].includes(target)) throw new Error('Invalid target')
    const endpoint = this.endpoints.get(target)
    if (!endpoint)
      throw new Error(`Connect ${target === 'qlab' ? 'QLab' : 'the X32'} in settings first`)
    if (this.state[target].status !== 'Connected')
      throw new Error(`${target === 'qlab' ? 'QLab' : 'X32'} connection is not ready`)
    encodeMessage(address, args)
    const destination = target === 'qlab' ? this.scope(address) : address
    await endpoint.transport.send(destination, args)
    this.log(target, address, 'Sent')
    return { sent: true, confirmed: false }
  }
  async execute(action, name = 'Cue') {
    if (!action || typeof action !== 'object') throw new Error('Invalid cue action')
    if (action.kind === 'fade' && action.additional !== undefined) {
      if (!Array.isArray(action.additional) || action.additional.length > 63) throw new Error('Maximum 64 faders per cue')
      const { additional, ...first } = action
      const actions = [first, ...additional]
      const addresses = new Set()
      for (const item of actions) {
        if (!item || item.kind !== 'fade' || item.additional !== undefined || item.target !== 'x32' ||
            typeof item.address !== 'string' || !faderPattern.test(item.address) ||
            !inRange(item.to) || (item.from !== null && !inRange(item.from)) ||
            !Number.isFinite(item.seconds) || item.seconds < 0 || item.seconds > 3600 ||
            !['linear', 'smooth'].includes(item.curve) || addresses.has(item.address))
          throw new Error('Invalid or duplicate fader in cue')
        addresses.add(item.address)
      }
      const results = await Promise.allSettled(actions.map(item => this.execute(item, name)))
      const failures = results.flatMap((result, i) => result.status === 'rejected' ? [`${actions[i].address}: ${result.reason.message}`] : [])
      if (failures.length) {
        for (const item of actions) this.cancelAddress(item.address)
        throw new Error(`Fader cue partly failed; remaining ramps cancelled. Levels already sent are not reversed. ${failures.join('; ')}`)
      }
      return { sent: true }
    }
    if (action.kind === 'osc') return this.send(action.target, action.address, action.args)
    if (
      action.kind !== 'fade' ||
      action.target !== 'x32' ||
      typeof action.address !== 'string' ||
      !faderPattern.test(action.address) ||
      !inRange(action.to) ||
      (action.from !== null && !inRange(action.from)) ||
      !Number.isFinite(action.seconds) ||
      action.seconds < 0 ||
      action.seconds > 3600 ||
      !['linear', 'smooth'].includes(action.curve)
    )
      throw new Error('Invalid X32 fade')
    const endpoint = this.endpoints.get('x32')
    if (!endpoint) throw new Error('Connect the X32 in settings first')
    if (this.state.x32.status !== 'Connected') throw new Error('X32 connection is not ready')
    // Reserve the fader before reading: a second cue replaces its previous ramp, not unrelated ramps.
    const key = action.address
    this.cancelAddress(key)
    const run = {
      id: randomUUID(),
      name: String(name).slice(0, 120),
      address: key,
      seconds: action.seconds,
      progress: 0,
      value: 0,
      timer: null,
    }
    this.fades.set(key, run)
    try {
      let from = action.from
      if (from === null) {
        const reply = await endpoint.transport.query(key)
        from = reply.args?.[0]?.value
        if (!inRange(from)) throw new Error('X32 did not return a valid fader level')
      }
      if (this.fades.get(key) !== run) return { cancelled: true }
      const began = performance.now()
      run.value = from
      this.emit()
      const tick = async () => {
        if (this.fades.get(key) !== run) return
        const progress =
          action.seconds === 0
            ? 1
            : Math.min(1, (performance.now() - began) / (action.seconds * 1000))
        const curved =
          action.curve === 'smooth' ? progress * progress * (3 - 2 * progress) : progress
        const value = from + (action.to - from) * curved
        try {
          await endpoint.transport.send(key, [{ type: 'f', value }])
          if (this.fades.get(key) !== run) return
          Object.assign(run, { progress, value })
          if (progress === 1) {
            this.fades.delete(key)
            this.log('x32', key, 'Fade commands sent; end level not confirmed')
          } else {
            this.emit()
            run.timer = setTimeout(tick, 50)
          }
        } catch (e) {
          this.cancelAddress(key)
          this.log('x32', key, e.message)
        }
      }
      await tick()
      return { started: true }
    } catch (e) {
      if (this.fades.get(key) === run) this.fades.delete(key)
      this.emit()
      throw e
    }
  }
  cancelAddress(key) {
    const previous = this.fades.get(key)
    if (previous) {
      clearTimeout(previous.timer)
      this.fades.delete(key)
    }
  }
  cancelFade(id) {
    if (typeof id !== 'string') throw new Error('Invalid fade ID')
    for (const [key, run] of this.fades) {
      if (run.id === id) {
        this.cancelAddress(key)
        this.log('x32', key, 'Fade cancelled by operator; last commanded level may remain')
        return true
      }
    }
    return false
  }
  async panic() {
    for (const key of this.fades.keys()) this.cancelAddress(key)
    this.emit()
    if (this.endpoints.has('qlab')) await this.send('qlab', '/panic')
    else this.log('qlab', '/panic', 'Not connected; local fader ramps cancelled')
  }
  disconnect(target, preserveReconnect = false) {
    if (!preserveReconnect) {
      this.reconnectConfig.delete(target)
      clearTimeout(this.reconnectTimers.get(target))
      this.reconnectTimers.delete(target)
    }
    for (const key of this.fades.keys()) if (target === 'x32') this.cancelAddress(key)
    const e = this.endpoints.get(target)
    if (e) {
      clearInterval(e.timer)
      this.endpoints.delete(target)
      e.transport.close()
    }
    if (this.state[target]) {
      this.state[target].status = 'Disconnected'
      this.state[target].lastSeen = 0
      if (target === 'qlab') this.state.qlab.running = []
    }
    this.emit()
  }
  close() {
    this.disconnect('qlab')
    this.disconnect('x32')
  }
}
module.exports = { ControlEngine }
