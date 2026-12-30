// OSC 1.0 message encoding. No network side effects in this module.
function oscString(value) {
  if (typeof value !== 'string' || value.includes('\0') || Buffer.byteLength(value) > 8192)
    throw new Error('Invalid OSC string')
  const text = Buffer.from(value, 'utf8')
  const result = Buffer.alloc(Math.ceil((text.length + 1) / 4) * 4)
  text.copy(result)
  return result
}
function encodeMessage(address, args = []) {
  if (typeof address !== 'string' || !address.startsWith('/') || /[\s\0]/u.test(address))
    throw new Error('Invalid OSC address')
  if (!Array.isArray(args) || args.length > 128) throw new Error('Invalid OSC arguments')
  const tags = []
  const payloads = args.map((arg) => {
    if (!arg || !['i', 'f', 's', 'T', 'F'].includes(arg.type))
      throw new Error('Unsupported OSC type')
    tags.push(arg.type)
    if (arg.type === 's') return oscString(arg.value)
    if (arg.type === 'T' || arg.type === 'F') return Buffer.alloc(0)
    if (typeof arg.value !== 'number' || !Number.isFinite(arg.value))
      throw new Error('Invalid OSC number')
    const result = Buffer.alloc(4)
    if (arg.type === 'i') {
      if (!Number.isInteger(arg.value) || arg.value < -2147483648 || arg.value > 2147483647)
        throw new Error('OSC integer out of range')
      result.writeInt32BE(arg.value)
    } else {
      if (Math.abs(arg.value) > 3.4028234663852886e38) throw new Error('OSC float out of range')
      result.writeFloatBE(arg.value)
    }
    return result
  })
  const packet = Buffer.concat([oscString(address), oscString(',' + tags.join('')), ...payloads])
  if (packet.length > 16384) throw new Error('OSC message too large')
  return packet
}
module.exports = { encodeMessage }

function decodeMessage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > 2_000_000) throw new Error('Invalid OSC packet')
  let offset = 0
  function string() {
    const end = buffer.indexOf(0, offset)
    if (end < offset) throw new Error('Unterminated OSC string')
    const text = buffer.toString('utf8', offset, end)
    offset = Math.ceil((end + 1) / 4) * 4
    if (offset > buffer.length) throw new Error('Truncated OSC string')
    return text
  }
  const address = string()
  if (!address.startsWith('/')) throw new Error('Expected OSC message')
  const tags = string()
  if (!tags.startsWith(',')) throw new Error('Missing OSC tags')
  const args = [...tags.slice(1)].map((type) => {
    if (type === 's') return { type, value: string() }
    if (type === 'T' || type === 'F') return { type, value: type === 'T' }
    if (!['i', 'f'].includes(type) || offset + 4 > buffer.length)
      throw new Error('Unsupported or truncated OSC value')
    const value = type === 'i' ? buffer.readInt32BE(offset) : buffer.readFloatBE(offset)
    offset += 4
    return { type, value }
  })
  return { address, args }
}
module.exports.decodeMessage = decodeMessage
