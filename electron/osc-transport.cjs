const dgram = require('node:dgram')
const net = require('node:net')
const { encodeMessage, decodeMessage } = require('./osc.cjs')
function slip(packet) {
  const bytes = [192]
  for (const n of packet) {
    if (n === 192) bytes.push(219, 220)
    else if (n === 219) bytes.push(219, 221)
    else bytes.push(n)
  }
  bytes.push(192)
  return Buffer.from(bytes)
}
class OscTransport {
  constructor(onMessage = () => {}) {
    this.onMessage = onMessage
    this.socket = null
    this.target = null
    this.pending = new Map()
  }
  async connect(target) {
    if (
      !target ||
      net.isIP(target.host) !== 4 ||
      !Number.isInteger(target.port) ||
      target.port < 1 ||
      target.port > 65535
    )
      throw new Error('Enter an IPv4 address and a port between 1 and 65535')
    this.close()
    this.target = { ...target }
    const tcp = target.protocol === 'tcp'
    this.tcp = tcp
    const socket = tcp ? new net.Socket() : dgram.createSocket('udp4')
    this.socket = socket
    socket.on('error', (e) => this.onMessage({ error: e.message }))
    socket.on('close', () => {
      if (this.socket === socket) {
        this.onMessage({ error: 'Connection closed' })
        this.close()
      }
    })
    if (tcp) {
      let frame = [],
        escaped = false
      socket.on('data', (data) => {
        for (const n of data) {
          if (n === 192) {
            if (frame.length) this.receive(Buffer.from(frame))
            frame = []
            escaped = false
            continue
          }
          if (escaped) {
            if (n === 220) frame.push(192)
            else if (n === 221) frame.push(219)
            else {
              frame = []
            }
            escaped = false
          } else if (n === 219) escaped = true
          else frame.push(n)
          if (frame.length > 2_000_000) {
            socket.destroy(new Error('OSC frame too large'))
            return
          }
        }
      })
    } else
      socket.on('message', (packet, remote) => {
        if (remote.address === this.target?.host && remote.port === this.target?.port)
          this.receive(packet)
      })
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('Connection timed out'))
          this.close()
        }, 4000)
        const fail = (e) => {
          clearTimeout(timer)
          reject(e)
        }
        socket.once('error', fail)
        const ready = () => {
          clearTimeout(timer)
          socket.off('error', fail)
          resolve()
        }
        if (tcp) socket.connect(target.port, target.host, ready)
        else socket.bind(0, '0.0.0.0', ready)
      })
    } catch (e) {
      this.close()
      throw e
    }
    return socket.address().port
  }
  receive(packet) {
    try {
      const message = decodeMessage(packet)
      const listeners = this.pending.get(message.address)
      if (listeners) for (const fn of [...listeners]) fn(message)
      this.onMessage(message)
    } catch {}
  }
  wait(address, timeout = 2500) {
    let finish
    const promise = new Promise((resolve, reject) => {
      let set = this.pending.get(address)
      if (!set) {
        set = new Set()
        this.pending.set(address, set)
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error('No reply from device'))
      }, timeout)
      const cleanup = () => {
        clearTimeout(timer)
        set.delete(finish)
        if (!set.size) this.pending.delete(address)
      }
      finish = (message) => {
        cleanup()
        resolve(message)
      }
      finish.cancel = () => {
        cleanup()
        reject(new Error('Connection closed'))
      }
      set.add(finish)
    })
    return promise
  }
  async query(address, args = [], reply = address) {
    const pending = this.wait(reply)
    try {
      await this.send(address, args)
    } catch (e) {
      pending.catch(() => {})
      throw e
    }
    return pending
  }
  async send(address, args = []) {
    if (!this.socket || !this.target) throw new Error('Connect the OSC endpoint first')
    const packet = encodeMessage(address, args)
    await new Promise((resolve, reject) => {
      const done = (e) => (e ? reject(e) : resolve())
      if (this.tcp) this.socket.write(slip(packet), done)
      else this.socket.send(packet, this.target.port, this.target.host, done)
    })
    return { sent: true, confirmed: false }
  }
  close() {
    for (const set of this.pending.values()) for (const fn of [...set]) fn.cancel()
    this.pending.clear()
    if (this.socket) {
      const socket = this.socket
      this.socket = null
      if (this.tcp) socket.destroy()
      else
        try {
          socket.close()
        } catch {}
    }
    this.target = null
  }
}
module.exports = { OscTransport, slip }
