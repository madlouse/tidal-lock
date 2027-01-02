import {capture}from'./cycle-telemetry.mjs'
import {fixture,assert,fs,wait,join}from'./fixtures.mjs'
import {classify}from'./kinds.mjs'
const [build,output,tag='cancellations',address]=process.argv.slice(2)
const n=Number(process.env.NTRIES||12),live=address==='prod'
const f=await fixture({build,output,tag,live,manage:(key,index)=>key==='field'&&index<=n?{delay:35000}:null})
const {log,t,p,at,click,counts,dir,snap}=f
try{
 const stop=await capture(f)
 let routed=0
 if(live&&!process.env.NATURAL){
  await p.route(/\/field-[\w-]+\.glb$/,async route=>{
   if(++routed>n)return route.continue()
   if(process.env.ABORT){await wait(330);await route.abort().catch(()=>{});return}
   await Promise.race([p.waitForEvent('requestfailed',{predicate:req=>req===route.request(),timeout:35000}).catch(()=>{}),p.waitForEvent('close')])
   if(!p.isClosed())await route.continue().catch(()=>{})
  })
 }
 const c=await p.context().newCDPSession(p)
 const memory=async()=>{
  await c.send('HeapProfiler.collectGarbage')
  await wait(180)
  await c.send('HeapProfiler.collectGarbage')
  const d=await c.send('Memory.getDOMCounters')
  const usage=await c.send('Runtime.getHeapUsage')
  return {...d,usedSize:usage.usedSize,backing:usage.backingStorageSize}
 }
 log.runs=[]
 for(let i=1;i<=n;i++){
  log.click=t()
  const pending=p.waitForRequest(r=>r.resourceType()==='fetch'&&/\/field-.*\.glb/.test(r.url()),{timeout:live?35000:7000})
  await click('go');await pending
  const s=await snap('pending-'+i,i===1||i===n)
  assert.equal(s.step,'1 / 6');assert(s.stage.includes('装备模型'));assert.equal(s.worlds,0)
  const start=t()
  if(i%2)await p.keyboard.press('Escape')
  else await click('cancelDeploy')
  await at('modal').waitFor({state:'hidden',timeout:920})
  await click('history')
  await p.locator('.stats b').first().waitFor({timeout:920})
  const delta=t()-start
  assert(delta<1000)
  assert.equal(await p.locator('.stats b').first().textContent(),'0')
  assert.equal(await at('balance').textContent(),'0')
  await p.keyboard.press('Escape')
  const state=await snap('home-'+i,i===n)
  assert.equal(state.canvases.length,0)
  const data={n:i,method:i%2?'Esc':'button',cancel:delta,entry:s.ms,...await memory()}
  log.runs.push(data)
  console.log(i,delta,data.nodes,data.jsEventListeners)
 }
 const stable=log.runs.slice(3)
 if(n>=5)assert.equal(new Set(stable.map(x=>x.jsEventListeners)).size,1)
 if(n>=5)assert(Math.max(...stable.map(x=>x.nodes))<=stable[0].nodes+5)
 await classify(c,(key,x)=>{log[key]=x})
 assert(!Object.keys(log.detached.groups).some(k=>k.startsWith('CANVAS')))
 log.click=t()
 await click('go');await at('ammo').waitFor({timeout:live?60000:18000})
 log.enterMs=t()-log.click
 await stop()
 const match=await snap('match')
 assert.equal(match.worlds,1)
 assert.deepEqual(match.canvases,['radar','scope','world'])
 await p.keyboard.press('Escape')
 await click('abandon');await click('confirmLeave');await click('back');await click('history')
 assert.equal(await p.locator('.entry').count(),1)
 await snap('ledger')
 await p.keyboard.press('Escape')
 await wait(1200)
 log.final=await memory()
 await classify(c,(key,x)=>{log.last=x})
 assert(!Object.keys(log.last.groups).some(k=>k.startsWith('CANVAS')))
 assert.equal(log.net.filter(x=>/^\/assets\/field-.*\.glb$/.test(x.path)).length,n+1)
 if(!process.env.NATURAL)assert.equal(live?routed:counts.get('field'),n+1)
 assert.deepEqual(log.errors,[])
 assert(!log.warnings.some(x=>/Too many active WebGL contexts/.test(x)))
 console.log('PASS',tag,log.enterMs,log.detached.total,log.last.total)
 await f.done()
}catch(e){await f.done(e);throw e}
