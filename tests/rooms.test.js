import test from 'node:test'
import assert from 'node:assert/strict'
import { once, on } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.js'

// Exercise the public wire protocol against a fresh server per test. Port 0
// lets other local development and test servers run concurrently.
async function fixture(t) {
  const server = createServer()
  const rooms = attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = '127.0.0.1:' + server.address().port
  const clients = []
  t.after(async () => {
    for (const socket of clients) socket.terminate()
    for (const socket of rooms.clients) socket.terminate()
    await Promise.all([new Promise(resolve => rooms.close(resolve)),
      new Promise(resolve => server.close(resolve))])
    assert.equal(rooms.clients.size, 0)
  })
  return async function connect() {
    const socket = new WebSocket('ws://' + address + '/api/ws', {origin: 'http://' + address})
    clients.push(socket)
    await once(socket, 'open')
    const messages = on(socket, 'message', {
      signal: AbortSignal.timeout(25_000),
      close: ['close'],
    })
    const send = msg => socket.send(JSON.stringify(msg))
    const next = async () => {
      const {value, done} = await messages.next()
      assert.ok(!done, 'connection ended before the expected message')
      return JSON.parse(value[0])
    }
    const state = async predicate => {
      for (;;) {
        const msg = await next()
        assert.equal(msg.type, 'state')
        if (predicate(msg.game)) return msg.game
      }
    }
    return {socket, send, next, state, closed:once(socket, 'close')}
  }
}

async function pair(connect) {
  const a = await connect()
  a.send({type:'create'})
  const waiting = await a.next()
  assert.equal(waiting.type, 'waiting')
  assert.match(waiting.code, /^[1-9]\d{5}$/)
  const b = await connect()
  b.send({type:'join', code:waiting.code})
  const [host, guest] = await Promise.all([a.next(), b.next()])
  assert.equal(host.type, 'start')
  assert.equal(guest.type, 'start')
  assert.equal(host.index, 0)
  assert.equal(guest.index, 1)
  assert.deepEqual(host.game, guest.game)
  assert.ok(!JSON.stringify(host.game).includes('"_'))
  a.send({type:'input',yaw:0})
  b.send({type:'input',yaw:Math.PI})
  return {a,b,code:waiting.code}
}

test('J5: missing and cancelled rooms reject joins cleanly', async t => {
  const connect = await fixture(t)
  const missing = await connect()
  missing.send({type:'join', code:'654321'})
  assert.deepEqual(await missing.next(), {type:'error',reason:'missing'})
  await missing.closed

  const host = await connect()
  host.send({type:'create'})
  const {code} = await host.next()
  host.send({type:'leave'})
  await host.closed

  const late = await connect()
  late.send({type:'join', code})
  assert.deepEqual(await late.next(), {type:'error',reason:'missing'})
  await late.closed
})

test('J4: a third player cannot join an active room, stale movement stops', async t => {
  const connect = await fixture(t)
  const {a,b,code} = await pair(connect)
  const late = await connect()
  late.send({type:'join', code})
  const denied = await late.next()
  assert.equal(denied.type, 'error')
  assert.ok(['missing','full'].includes(denied.reason))
  await late.closed

  a.send({type:'input', forward:1, yaw:0})
  const walking = await b.state(g => g.players[0].moving)
  assert.ok(walking.players[0].z < 32)
  const stopped = await b.state(g => !g.players[0].moving)
  const later = await b.state(g => g.time > stopped.time + .15)
  assert.equal(stopped.players[0].z, later.players[0].z)
  assert.ok(stopped.players[0].z > 28)
  a.send({type:'leave'})
  await a.closed
  await b.state(g => g.players[0].status === 'abandoned')
})

test('J4: shared loot, host drops, second player fires, crosses the port and extracts', async t => {
  const connect = await fixture(t)
  const {a,b} = await pair(connect)
  let input = {search:true}
  const sendInput = () => {
    if (b.socket.readyState === WebSocket.OPEN) b.send({type:'input',yaw:Math.PI, ...input})
  }
  const timer = setInterval(sendInput, 100)
  try {
    sendInput()
    const looted = g => g.opened.includes(1)
    const [host,guest] = await Promise.all([a.state(looted), b.state(looted)])
    assert.deepEqual(host.players[1].bag, guest.players[1].bag)
    assert.equal(guest.players[1].bag.length, 1)
    assert.equal(host.players[0].bag.length, 0)
    a.socket.terminate()
    await a.closed
    await b.state(g => g.players[0].status === 'abandoned')

    input = {fire:true}
    sendInput()
    const fired = await b.state(g => g.players[1].kills === 2)
    assert.ok(fired.players[1].mag < 30)
    assert.ok(fired.events.some(e => e.type === 'shot' && e.kill && e.who === 1))
    input = {forward:1, sprint:true}
    sendInput()
    const arrived = await b.state(g => g.players[1].z >= 35)
    assert.ok(arrived.players[1].inExit)
    input = {}
    sendInput()
    const result = await b.state(g => g.players[1].status !== 'alive')
    assert.equal(result.players[1].status, 'escaped')
    assert.equal(result.players[1].extract, 1)
    assert.equal(result.players[1].value, host.players[1].value)
    assert.equal(result.players[0].status, 'abandoned')
    const [code] = await b.closed
    assert.equal(code, 1000)
  } finally {
    clearInterval(timer)
  }
})
