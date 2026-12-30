import test from 'node:test'
import assert from 'node:assert/strict'
import { once, on } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.js'
import { roomLink, readInvite } from '../src/invite.js'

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
  assert.deepEqual(host.game.bots.map(b=>b.id),[2,3,4,5,6,7,8,9])
  assert.ok(!JSON.stringify(host.game).includes('"_'))
  a.send({type:'input',yaw:0})
  b.send({type:'input',yaw:Math.PI})
  return {a,b,code:waiting.code}
}

test('J4: both sides receive the same dispatch, without a private route or a second target',async t=>{
  const {a,b}=await pair(await fixture(t))
  const walk=()=>a.send({type:'input',forward:1,yaw:0})
  walk()
  const timer=setInterval(walk,80)
  try{
    const active=g=>g.bots[0].callProgress>0
    const [host,guest]=await Promise.all([a.state(active),b.state(active)])
    assert.deepEqual(host,guest)
    assert.equal(host.bots[0].target,0)
    assert.equal(host.bots[1].callProgress,undefined)
    const order=g=>g.events.find(e=>e.type==='relay')
    const [one,two]=await Promise.all([a.state(order),b.state(order)])
    assert.deepEqual(order(one),order(two))
    assert.equal(order(one).target,0)
    assert.deepEqual(Object.keys(order(one)).sort(),['id','t','target','type','who'])
    assert.equal(one.bots[0].callProgress,null)
    assert.ok(!JSON.stringify(one).includes('"_'))
  }finally{clearInterval(timer)}
})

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


test('J4: both players see the selected weapon, single shot and swap from the same server tick',async t=>{
  const connect=await fixture(t)
  const a=await connect()
  a.send({type:'create',weapon:'sr',difficulty:'scout',mag:100})
  const {code}=await a.next()
  const b=await connect()
  b.send({type:'join',code,weapon:'smg',difficulty:'lockdown',hp:200})
  const [host,guest]=await Promise.all([a.next(),b.next()])
  assert.deepEqual(host.game,guest.game)
  assert.equal(guest.game.difficulty,'standard')
  assert.equal(guest.game.bots.length,8)
  assert.deepEqual(guest.game.bots.slice(0,2).map(b=>[b.id,b.role,b.weapon,b.hp]),[
    [2,'signal','ar',100],[3,'signal','ar',100],
  ])
  assert.deepEqual(guest.game.players.map(p=>[p.weapon,p.mag,p.hp]),[['sr',5,100],['smg',36,100]])
  // Match held ADS on the client, which keeps sending input while the
  // scope rises. A single packet may legitimately go stale after 600 ms.
  const holdAim=()=>a.send({type:'input',ads:true})
  holdAim()
  b.send({type:'input',yaw:Math.PI})
  const held=setInterval(holdAim,70)
  try{await b.state(g=>g.players[0].steady===1)}
  finally{clearInterval(held)}
  a.send({type:'input',fire:true,ads:true,yaw:0,damage:1,rounds:50})
  const [s1,s2]=await Promise.all([a,b].map(s=>s.state(g=>g.players[0].kills===1)))
  assert.deepEqual(s1,s2)
  assert.equal(s1.players[0].mag,4)
  assert.equal(s1.players[0].rounds,1)
  assert.equal(s1.players[0].hits,1)
  assert.equal(s1.players[0].headshots,1)
  const shots=s1.events.filter(x=>x.type==='shot')
  assert.equal(shots.length,1)
  assert.equal(shots[0].damage,150)
  assert.equal(shots[0].weapon,'sr')
  b.send({type:'input',weapon:'ar',yaw:Math.PI})
  b.send({type:'input',weapon:'invalid',yaw:Math.PI,mag:999})
  const [ready1,ready2]=await Promise.all([a,b].map(s=>s.state(g=>g.players[1].weapon==='ar' && !g.players[1].swap)))
  assert.deepEqual(ready1,ready2)
  assert.equal(ready1.players[1].mag,30)
  assert.ok(ready1.events.some(e=>e.type==='switch' && e.weapon==='ar' && e.who===1))
  assert.ok(!JSON.stringify(ready1).includes('"_'))
})

test('a quick tap leaves one pending shot, never a held burst between room packets',async t=>{
  const connect=await fixture(t)
  const a=await connect()
  a.send({type:'create',weapon:'smg'})
  const {code}=await a.next()
  const b=await connect()
  b.send({type:'join',code,weapon:'ar'})
  await Promise.all([a.next(),b.next()])
  a.send({type:'input',fire:false,trigger:true})
  b.send({type:'input',fire:false,trigger:'true',yaw:Math.PI})
  const samples=await Promise.all([a,b].map(s=>s.state(g=>g.time>=.38)))
  for(const game of samples){
    assert.deepEqual(game.players.map(p=>p.mag),[35,30])
    assert.equal(game.players[0].rounds,1)
    assert.equal(game.events.filter(e=>e.type==='shot' && e.who===0).length,1)
  }
})

test('J4: preparation messages never start the raid or queue an early shot',async t=>{
  const connect=await fixture(t)
  const host=await connect()
  host.send({type:'create'})
  const {code}=await host.next()
  const guest=await connect()
  guest.send({type:'join',code})
  await Promise.all([host.next(),guest.next()])
  host.send({type:'input',trigger:true})
  guest.send({type:'loading',stage:'port',fire:true})
  const signals=await Promise.all([host,guest].map(s=>s.next()))
  assert.ok(signals.every(msg=>msg.game.time===0))
  await new Promise(resolve=>setTimeout(resolve,800))
  // A fresh selection of the same weapon must not renew the earlier tap.
  host.send({type:'input',weapon:'ar'})
  guest.send({type:'loading',stage:'present'})
  assert.equal((await guest.next()).game.time,0)
  guest.send({type:'input',yaw:Math.PI})
  const started=await guest.state(game=>game.time>.15)
  assert.deepEqual(started.players.map(p=>p.rounds),[0,0])
  assert.equal(started.players[0].weapon,'ar')
})

test('J4: opening a guard pack reaches both clients without sending responder orders',async t=>{
  const {a,b}=await pair(await fixture(t))
  let input={fire:true}
  const send=()=>a.send({type:'input',yaw:0,...input})
  const keep=setInterval(send,80)
  try {
    send()
    await a.state(g=>g.players[0].kills===2)
    input={forward:1,sprint:true}
    send()
    await a.state(g=>g.players[0].near==='body')
    input={search:true}
    send()
    const alarm=g=>g.events.some(e=>e.type==='loot' && e.who===0 && e.caseId==null)
    const [local,remote]=await Promise.all([a.state(alarm),b.state(alarm)])
    input={}
    send()
    assert.deepEqual(local.players[0].bag,remote.players[0].bag)
    assert.equal(local.players[0].bag.length,1)
    assert.equal(remote.players[1].bag.length,0)
    assert.deepEqual(local.events.filter(e=>e.type==='loot'),remote.events.filter(e=>e.type==='loot'))
    for(const g of [local,remote]){
      assert.equal(g.bots.filter(b=>b.looted).length,1)
      assert.ok(!JSON.stringify(g).includes('"_'))
    }
  } finally {
    clearInterval(keep)
  }
})

test('J15: both sockets receive the same eastern alarm, only its opener receives the chart',async t=>{
  const {a,b}=await pair(await fixture(t))
  let input={sprint:true,right:1}
  const send=()=>a.send({type:'input',yaw:0,...input})
  const keep=setInterval(send,75)
  try{
    send()
    await a.state(g=>g.players[0].x>=17.75)
    input={sprint:true,forward:1}
    send()
    await a.state(g=>g.players[0].seal===5)
    input={search:true}
    send()
    const alarm=g=>g.events.some(e=>e.type==='loot' && e.caseId===5)
    const [host,peer]=await Promise.all([a.state(alarm),b.state(alarm)])
    for(const game of [host,peer]){
      assert.deepEqual(game.opened,[5])
      assert.deepEqual(game.players.map(p=>p.value),[6800,0])
      assert.equal(game.players[0].bag[0].name,'引航密钥')
      assert.ok(!JSON.stringify(game).includes('"_'))
    }
    assert.deepEqual(host.events.filter(e=>e.type==='loot'),peer.events.filter(e=>e.type==='loot'))
  }finally{clearInterval(keep)}
})

test('J17: only an exact local invitation carries a room code, no identity or game parameters',()=>{
  const origin='https://tidal-lock.vercel.app',code='604203',url=roomLink(origin,code)
  assert.equal(url,origin+'/#room=604203')
  assert.equal(readInvite(url,origin),code)
  assert.equal(readInvite(new URL(url).hash,origin),code)
  for(const bad of [url+'4',url+'&weapon=sr',url+'/','https://other.example/#room=604203',
    '#room=004203','#room=60420','#room=604203#','#room=604203&room=604208','604203',origin+'/?room=604203'])
    assert.equal(readInvite(bad,origin),'')
})
