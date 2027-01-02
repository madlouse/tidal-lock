import test from 'node:test'
import assert from 'node:assert/strict'
import { entryModule,retryScopes,milestones,stages,watchEntry } from '../src/loading.js'
import { loadWindow } from '../server/rooms.js'

test('TL-07: a worker restart does not duplicate completed stages or reset the watchdog',()=>{
  const seen=[]
  const post=milestones((stage,n)=>seen.push([stage,n]))
  assert.ok(post('decode'))
  assert.ok(post('port'))
  for(const stage of [null,'decode','port','other',true])assert.equal(post(stage),false)
  for(const stage of ['actors','frame','present'])assert.ok(post(stage))
  assert.deepEqual(seen,stages.map((stage,i)=>[stage,i+1]))
})

test('TL-08: genuine progress renews only this player’s startup window',()=>{
  const host=loadWindow(0,1000),guest=loadWindow(0,1000)
  guest.advance('decode',10000)
  guest.advance('port',24000)
  assert.ok(host.expired(21000))
  assert.ok(!guest.expired(43999))
  for(const stage of [0,[],null,'decode','port','unknown'])guest.advance(stage,42000)
  assert.ok(guest.expired(44000))
  guest.advance('actors',44001)
  assert.ok(guest.expired(44002))
})

test('TL-08: preserve the complete raid clock after a slow start or a late join',()=>{
  for(const [joined,last] of [[0,60000],[40000,100000],[70000,110000],[90000,110000]]){
    const clock=loadWindow(0,joined)
    for(const [i,name] of stages.entries())clock.advance(name,joined+10000*(i+1))
    assert.ok(!clock.expired(last-1))
    assert.ok(clock.expired(last))
    assert.ok(last+180000+10000<=300000)
  }
})

test('TL-08: page stalled during first-frame setup may resume within the server grace period',async t=>{
  // The WebSocket and its timeout callbacks run on the same JS thread.
  // Reproduce a timer task running before queued snapshots after a stall.
  t.mock.timers.enable({apis:['setTimeout']})
  const {connect}=await import('../src/network.js')
  const old=Object.getOwnPropertyDescriptors(globalThis)
  let socket,started=0
  class Channel {
    constructor(){this.readyState=1;socket=this}
    send(){}
    close(){this.readyState=3;this.onclose()}
    deliver(type,time){this.onmessage({data:JSON.stringify({type,index:0,game:{time}})})}
  }
  for(const [name,value] of Object.entries({
    location:{protocol:'http:',host:'localhost'},WebSocket:Channel
  })){
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{
      if(old[name])Object.defineProperty(globalThis,name,old[name])
      else delete globalThis[name]
    })
  }
  const room=connect('123456',{start:()=>started++,failure:assert.fail})
  socket.onopen()
  socket.deliver('start',0)
  room.preparing('port')
  t.mock.timers.tick(11900)
  assert.equal(room.lost,false)
  socket.deliver('state',0)
  room.preparing('frame')
  t.mock.timers.tick(19800)
  assert.equal(room.lost,false)
  socket.deliver('state',.0333)
  assert.equal(started,1)
  assert.equal(room.state.time,.0333)
  t.mock.timers.tick(9999)
  assert.equal(room.lost,false)
  t.mock.timers.tick(1)
  assert.equal(room.lost,true)
  assert.equal(socket.readyState,3)
  const stalled=connect('123456',{start:()=>started++,failure:assert.fail})
  socket.deliver('start',0)
  t.mock.timers.tick(23000)
  assert.equal(stalled.lost,true)
  assert.equal(socket.readyState,3)
})

test('single-player preparation renews its own deadline on progress, not on a timer tick',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const events=[]
  const request=watchEntry(()=>events.push('slow'),()=>events.push('expired'))
  t.mock.timers.tick(7999)
  assert.deepEqual(events,[])
  t.mock.timers.tick(1)
  assert.deepEqual(events,['slow'])
  request.advance()
  t.mock.timers.tick(24999)
  assert.deepEqual(events,['slow','slow'])
  t.mock.timers.tick(1)
  assert.deepEqual(events,['slow','slow','expired'])
  assert.ok(request.signal.aborted)
  request.advance()
  t.mock.timers.tick(30000)
  assert.equal(events.length,3)
})

test('finishing and cancelling preparation both disarm late callbacks',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const stopped=watchEntry(assert.fail,assert.fail)
  const ready=watchEntry(assert.fail,assert.fail)
  stopped.cancel()
  ready.finish()
  for(const r of [stopped,ready])r.advance()
  t.mock.timers.tick(30000)
  assert.ok(stopped.signal.aborted)
  assert.equal(ready.signal.aborted,false)
})

test('a cancelled import does not delay or overwrite a successful retry',async()=>{
  let release,count=0
  const waiting=new Promise(resolve=>{release=resolve})
  const load=entryModule(()=>waiting,async()=>++count)
  const first=new AbortController()
  const stale=load(first.signal)
  first.abort()
  assert.equal(await load(),1)
  release(42)
  await stale
  assert.equal(await load(),1)
  assert.equal(count,1)
})

test('failed imports have a second path and completed modules are reused',async()=>{
  let calls=0
  const load=entryModule(async()=>{throw Error('network')},async()=>++calls)
  await assert.rejects(load(),/network/)
  assert.equal(await load(),1)
  assert.equal(await load(),1)
})

test('only the unresolved static dependency and its parents have retry URLs',async()=>{
  const {entryPlans}=await import('../vite.config.js')
  const chunk=(fileName,imports=[])=>({type:'chunk',fileName,imports})
  const plans=entryPlans({
    home:{...chunk('home'),isEntry:true},
    game:{...chunk('game',['hud','home','icon']),facadeModuleId:'/src/game.js'},
    retry:{...chunk('retry',['hud','home','icon']),facadeModuleId:'/src/game.js?retry'},
    hud:{...chunk('hud',['home','models','actions']),dynamicImports:['render']},
    models:chunk('models',['hud']),
    actions:chunk('actions'),
    render:chunk('render'),
    icon:{type:'asset'}
  })
  assert.deepEqual(Object.keys(plans.game.graph).sort(),['/actions','/game','/hud','/models'])
  assert.deepEqual(retryScopes(plans.game,new Set(['/game'])),{})
  assert.deepEqual(retryScopes(plans.game,new Set(['/models'])),{
    '/retry':{'/hud':'/hud?retry'},
    '/hud?retry':{'/models':'/models?retry'},
    '/models?retry':{'/hud':'/hud?retry'}
  })
})

test('a delayed preload never evaluates stale code or keeps a load handler',async t=>{
  const nodes=[]
  const script={game:{primary:'/entry',retry:'/backup',graph:{'/entry':['/a','/b'],'/a':[],'/b':[]}}}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'document',old)
    else delete globalThis.document
  })
  globalThis.document={
    getElementById:()=>({textContent:JSON.stringify(script)}),
    createElement:()=>({relList:{supports:()=>true}}),
    head:{appendChild(node){nodes.push(node)}}
  }
  const load=entryModule(assert.fail,async()=>42,'game')
  const abort=new AbortController()
  const pending=load(abort.signal)
  const [entry,held,shared]=nodes
  entry.onload()
  shared.onload()
  abort.abort()
  await assert.rejects(pending,{name:'AbortError'})
  assert.equal(await load(),42)
  held.onload()
  assert.deepEqual(JSON.parse(nodes[3].textContent),{scopes:{'/backup':{'/a':'/a?retry'}}})
  assert.equal(await load(),42)
  assert.equal(nodes.length,4)
  for(const link of [entry,shared,held]){
    assert.equal(link.onload,null)
    assert.equal(link.onerror,null)
  }
})
