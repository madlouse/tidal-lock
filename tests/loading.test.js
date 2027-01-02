import test from 'node:test'
import assert from 'node:assert/strict'
import { entryModule,retryScopes,milestones,stages,watchEntry,modelBatch } from '../src/loading.js'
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

async function panorama(t){
  const {loadWeather}=await import('../src/weather.js')
  const cache={},calls=[],images=[]
  const bitmap=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap')
  t.after(()=>{
    if(bitmap)Object.defineProperty(globalThis,'createImageBitmap',bitmap)
    else delete globalThis.createImageBitmap
  })
  const io={
    fetch:()=>({ok:true,blob:async()=>new Blob(['sky'])}),
    decode:async blob=>{
      const image={blob,closed:0,close(){this.closed++}}
      images.push(image)
      return image
    }
  }
  t.mock.method(globalThis,'fetch',(url,options)=>{
    assert.ok(url.pathname.endsWith('/bank.webp'))
    calls.push(options?.signal)
    return io.fetch()
  })
  globalThis.createImageBitmap=(blob,settings)=>{
    assert.deepEqual(settings,{colorSpaceConversion:'none',premultiplyAlpha:'none'})
    return io.decode(blob)
  }
  return {load:signal=>loadWeather(cache,signal),cache,calls,images,io}
}

test('each sky has its own bitmap but only successful bytes survive the raid',async t=>{
  const {load,cache,calls,images}=await panorama(t)
  const a=await load()
  a.close()
  const b=await load()
  assert.equal(calls.length,1)
  assert.equal(images.length,2)
  assert.notEqual(a,b)
  assert.equal(cache.bank,b.blob)
  assert.equal(a.blob,b.blob)
  assert.equal(b.closed,0)
  b.close()
})

test('a 503 or corrupt panorama does not poison later attempts',async t=>{
  const {load,cache,calls,io}=await panorama(t)
  const {fetch,decode}=io
  io.fetch=()=>({ok:false,status:503})
  assert.equal(await load(),null)
  assert.equal(cache.bank,undefined)
  io.fetch=fetch
  io.decode=async()=>{throw Error('Bad WebP')}
  assert.equal(await load(),null)
  assert.equal(cache.bank,undefined)
  io.decode=decode
  const good=await load()
  assert.ok(good)
  good.close()
  io.decode=async()=>{throw Error('Cannot decode cached image')}
  assert.equal(await load(),null)
  assert.equal(cache.bank,undefined)
  io.decode=decode
  ;(await load()).close()
  assert.equal(calls.length,4)
})

test('a hanging sky response or body is cancelled within one second and can recover',async t=>{
  const {load,cache,calls,io}=await panorama(t)
  t.mock.timers.enable({apis:['setTimeout']})
  const fetch=io.fetch
  for(const stage of ['headers','body']){
    let resume,reading
    const pending=new Promise(resolve=>{resume=resolve})
    const started=new Promise(resolve=>{reading=resolve})
    io.fetch=()=>{
      if(stage==='headers'){reading();return pending}
      return {ok:true,blob:()=>{reading();return pending}}
    }
    const attempt=load()
    await started
    t.mock.timers.tick(1000)
    assert.equal(await attempt,null)
    assert.ok(calls.at(-1).aborted)
    assert.equal(cache.bank,undefined)
    resume(stage==='headers'?fetch():new Blob(['late']))
  }
  io.fetch=fetch
  ;(await load()).close()
  assert.equal(calls.length,3)
})

test('late decode closes its own bitmap without replacing a newer panorama',async t=>{
  const {load,cache,images,io}=await panorama(t)
  t.mock.timers.enable({apis:['setTimeout']})
  const {decode}=io
  let release,begun
  const waiting=new Promise(resolve=>{release=resolve})
  const started=new Promise(resolve=>{begun=resolve})
  io.decode=blob=>{begun(blob);return waiting}
  const pending=load()
  const stale=await started
  t.mock.timers.tick(1000)
  assert.equal(await pending,null)
  io.decode=decode
  const live=await load()
  const old=await decode(stale)
  release(old)
  await Promise.resolve()
  assert.equal(cache.bank,live.blob)
  assert.deepEqual(images.map(i=>i.closed),[0,1])
  live.close()
})

test('cancelling a raid stops the sky request without discarding good bytes',async t=>{
  const {load,cache,io,calls}=await panorama(t)
  const abort=new AbortController()
  const {fetch}=io
  io.fetch=()=>new Promise(()=>{})
  const pending=load(abort.signal)
  abort.abort()
  assert.equal(await pending,null)
  assert.ok(calls[0].aborted)
  io.fetch=fetch
  const sky=await load()
  sky.close()
  assert.equal(await load(abort.signal),null)
  assert.equal(cache.bank,sky.blob)
  assert.equal(calls.length,2)
})

function equipment(t){
  let time=1000
  t.mock.timers.enable({apis:['setTimeout']})
  t.mock.method(performance,'now',()=>time)
  const tick=ms=>{time+=ms;t.mock.timers.tick(ms)}
  const run=modelBatch()
  const keys=['field','rig','arms']
  const calls=[]
  function start(online=false,items=keys){
    const ctrl=new AbortController()
    const signal=online?undefined:ctrl.signal
    const loaded=run(items,signal,key=>new Promise((resolve,reject)=>{
      calls.push({key,resolve:()=>resolve(key),reject,signal})
      signal?.addEventListener('abort',()=>reject(signal.reason),{once:true})
    }))
    return {loaded,cancel:async()=>{
      ctrl.abort()
      await assert.rejects(loaded,{name:'AbortError'})
    }}
  }
  return {tick,start,calls,keys}
}

test('a quick equipment cancellation limits only this page’s next cold retry',async t=>{
  const {tick,start,calls,keys}=equipment(t)
  const first=start()
  assert.deepEqual(calls.map(x=>x.key),keys)
  tick(200)
  await first.cancel()
  const retry=start()
  assert.equal(calls.length,4)
  assert.notEqual(calls[0].signal,calls[3].signal)
  calls[3].resolve()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls.length,6)
  calls[5].resolve()
  calls[4].resolve()
  assert.deepEqual(await retry.loaded,keys)
  const later=start()
  assert.equal(calls.length,9)
  await later.cancel()
})

test('a second cancellation cannot release queued models or leave a live timer',async t=>{
  const {tick,start,calls}=equipment(t)
  await start().cancel()
  const retry=start()
  tick(510)
  assert.equal(calls.length,4)
  await retry.cancel()
  tick(1500)
  assert.equal(calls.length,4)
  assert.ok(calls.every(v=>v.signal.aborted))
  const third=start()
  assert.equal(calls.length,5)
  tick(850)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls.length,7)
  await third.cancel()
})

test('late retries, rooms, and a single missing model never queue behind a cancelled batch',async t=>{
  const {tick,start,calls,keys}=equipment(t)
  await start().cancel()
  const room=start(true)
  assert.equal(calls.length,6)
  for(const x of calls.slice(3))x.resolve()
  assert.deepEqual(await room.loaded,keys)
  const one=start(false,['arms'])
  assert.equal(calls.length,7)
  calls[6].resolve()
  assert.deepEqual(await one.loaded,['arms'])
  tick(5000)
  const late=start()
  assert.equal(calls.length,10)
  tick(8100)
  await late.cancel()
  const retry=start()
  assert.equal(calls.length,13)
  await retry.cancel()
})

test('an equipment failure rejects immediately and the next batch can start clean',async t=>{
  const {tick,start,calls}=equipment(t)
  await start().cancel()
  const retry=start()
  calls[3].reject(Error('503'))
  await assert.rejects(retry.loaded,/503/)
  tick(1500)
  assert.equal(calls.length,4)
  const again=start()
  assert.equal(calls.length,7)
  await again.cancel()
})

test('partial progress and a pre-aborted signal cannot hold up uncached equipment',async t=>{
  const {tick,start,calls}=equipment(t)
  const first=start()
  calls[2].resolve()
  await new Promise(resolve=>setImmediate(resolve))
  tick(250)
  await first.cancel()
  const retry=start(false,['field','rig'])
  assert.deepEqual(calls.slice(3).map(c=>c.key),['field','rig'])
  await retry.cancel()
  const stopped=AbortSignal.abort()
  await assert.rejects(modelBatch()(['rig','field'],stopped,assert.fail),{name:'AbortError'})
})

test('cancelling a paced retry does not depend on the first transfer settling',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const run=modelBatch()
  const first=new AbortController()
  const pending=run(['field','arms'],first.signal,()=>new Promise((_,reject)=>{
    first.signal.addEventListener('abort',()=>reject(first.signal.reason),{once:true})
  }))
  first.abort()
  await assert.rejects(pending,{name:'AbortError'})
  const second=new AbortController(),seen=[]
  let finish
  const late=new Promise(resolve=>{finish=resolve})
  const retry=run(['field','arms'],second.signal,key=>{seen.push(key);return late})
  second.abort()
  await assert.rejects(retry,{name:'AbortError'})
  t.mock.timers.tick(5000)
  finish()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(seen,['field'])
})
