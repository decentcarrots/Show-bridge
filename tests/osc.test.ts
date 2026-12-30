import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
const { encodeMessage } = createRequire(import.meta.url)('../electron/osc.cjs')
it('encodes a QLab go message with aligned address and empty tags', () => {
  expect(encodeMessage('/go').toString('hex')).toBe('2f676f002c000000')
})
it('encodes X32 channel fader as a big endian float', () => {
  const packet = encodeMessage('/ch/01/mix/fader', [{ type: 'f', value: 0.75 }])
  expect(packet.subarray(0, 20).toString('hex')).toBe('2f63682f30312f6d69782f666164657200000000')
  expect(packet.subarray(20).toString('hex')).toBe('2c6600003f400000')
})
it('preserves integers, unicode strings, and boolean type tags', () => {
  const packet = encodeMessage('/test', [
    { type: 'i', value: -1 },
    { type: 's', value: 'é' },
    { type: 'T' },
  ])
  expect(packet.length % 4).toBe(0)
  expect(packet.subarray(16).toString('hex')).toBe('ffffffffc3a90000')
})
it('rejects malformed payloads before network use', () => {
  for (const args of [
    [{ type: 'i', value: 1.5 }],
    [{ type: 'f', value: NaN }],
    [{ type: 's', value: 'a\0b' }],
    [{ type: 'i', value: 2 ** 32 }],
    [{ type: 'f', value: 1e100 }],
  ])
    expect(() => encodeMessage('/test', args)).toThrow()
  expect(() => encodeMessage('not/a/path')).toThrow()
})

it('receives actual OSC datagrams on loopback without claiming device confirmation', async () => {
  const { OscTransport } = createRequire(import.meta.url)('../electron/osc-transport.cjs')
  const dgram = await import('node:dgram')
  const receiver = dgram.createSocket('udp4')
  await new Promise<void>((resolve) => receiver.bind(0, '127.0.0.1', resolve))
  const transport = new OscTransport()
  try {
    await transport.connect({ host: '127.0.0.1', port: receiver.address().port })
    const received = new Promise<Buffer>((resolve) => receiver.once('message', resolve))
    expect(await transport.send('/go')).toEqual({ sent: true, confirmed: false })
    expect((await received).toString('hex')).toBe('2f676f002c000000')
  } finally {
    transport.close()
    receiver.close()
  }
})
it('decodes replies and rejects truncated packets', () => {
  const { decodeMessage } = createRequire(import.meta.url)('../electron/osc.cjs')
  const args = [
    { type: 's', value: '{"status":"ok"}' },
    { type: 'i', value: 3 },
  ]
  expect(decodeMessage(encodeMessage('/reply/test', args))).toEqual({
    address: '/reply/test',
    args,
  })
  expect(() => decodeMessage(Buffer.from('/bad'))).toThrow()
})
