const dgram = require('node:dgram')
const net = require('node:net')
const { encodeMessage, decodeMessage } = require('../../electron/osc.cjs')
const { slip } = require('../../electron/osc-transport.cjs')
async function devices() {
  const messages = []
  const running = new Map()
  const sockets = []
  const qlab = net.createServer((socket) => {
    sockets.push(socket)
    let frame = [],
      escaped = false
    socket.on('data', (bytes) => {
      for (const byte of bytes) {
        if (byte === 192) {
          if (frame.length) {
            const m = decodeMessage(Buffer.from(frame))
            messages.push({ target: 'qlab', ...m })
            if (m.address.endsWith('/start'))
              running.set('id-42', {
                uniqueID: 'id-42',
                number: '42',
                name: 'Fixture remote cue',
                type: 'Audio',
              })
            if (m.address.endsWith('/panic')) running.clear()
            let data
            if (m.address.endsWith('/connect')) data = 'ok'
            if (m.address.endsWith('/runningCues/shallow')) data = [...running.values()]
            if (m.address.endsWith('/actionElapsed')) data = 5
            if (m.address.endsWith('/currentDuration')) data = 30
            socket.write(
              slip(
                encodeMessage('/reply' + m.address, [
                  { type: 's', value: JSON.stringify({ status: 'ok', address: m.address, data }) },
                ]),
              ),
            )
          }
          frame = []
          escaped = false
        } else if (escaped) {
          frame.push(byte === 220 ? 192 : 219)
          escaped = false
        } else if (byte === 219) escaped = true
        else frame.push(byte)
      }
    })
  })
  const x32 = dgram.createSocket('udp4')
  x32.on('message', (packet, r) => {
    const m = decodeMessage(packet)
    messages.push({ target: 'x32', ...m })
    if (m.address === '/info' || !m.args.length)
      x32.send(
        encodeMessage(
          m.address,
          m.address === '/info'
            ? [{ type: 's', value: 'X32 fixture' }]
            : [{ type: 'f', value: 0.75 }],
        ),
        r.port,
        r.address,
      )
  })
  await Promise.all([
    new Promise((resolve) => qlab.listen(0, '127.0.0.1', resolve)),
    new Promise((resolve) => x32.bind(0, '127.0.0.1', resolve)),
  ])
  return {
    messages,
    qlabPort: qlab.address().port,
    x32Port: x32.address().port,
    close() {
      sockets.forEach((s) => s.destroy())
      qlab.close()
      x32.close()
    },
  }
}
module.exports = { devices }
