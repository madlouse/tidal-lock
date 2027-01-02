import {routeOne}from'./public-routes.mjs'
import {fixture,assert,fs,wait,join} from './fixtures.mjs'
const [build,output,...tags]=process.argv.slice(2)
// Only observe the real panorama. A slow-decoder control holds its success
// notification after the browser has actually decoded the bitmap.
function instrument(){
 const info=window.panorama={entries:[],closes:[],uploads:[]}
 const stamp=()=>Math.round(performance.now())
 const request=window.fetch
 info.requests=[]
 window.fetch=async function(file,options){
   if(!String(file).match(/\/bank-[\w-]+\.webp/))return request.call(this,file,options)
   const row={start:stamp()}
   info.requests.push(row)
   options?.signal?.addEventListener('abort',()=>{row.abort=stamp()},{once:true})
   try{
     const r=await request.call(this,file,options)
     row.headers=stamp();row.status=r.status;return r
   }catch(e){row.failed=stamp();row.reason=e.name;throw e}
 }
 const native=window.createImageBitmap
 const ids=new WeakMap()
 window.createImageBitmap=async function(blob,...args){
   if(blob?.size!==info.bytes)return native.call(this,blob,...args)
   const e={index:info.entries.length+1,begin:stamp()};info.entries.push(e)
   const image=await native.call(this,blob,...args)
   ids.set(image,e.index)
   if(info.slow&&e.index===1)await new Promise(ok=>setTimeout(ok,2700))
   e.end=stamp();return image
 }
 const close=ImageBitmap.prototype.close
 ImageBitmap.prototype.close=function(){
   const id=ids.get(this)
   if(id)info.closes.push({id,t:stamp()})
   return close.call(this)
 }
 const proto=WebGL2RenderingContext.prototype
 for(const name of ['texImage2D','texSubImage2D']){
  const fn=proto[name]
  proto[name]=function(...args){
   const id=ids.get(args.at(-1))
   if(id)info.uploads.push({id,t:stamp()})
   return fn.apply(this,args)
  }
 }
}
for(const tag of tags){
 const [scenario,quality='auto',mode='page',engine='chrome']=tag.split('-')
 const worker=mode==='worker'
 const error=['late','error','corrupt','slowdecode','drop','closed'].includes(scenario)
 const old=scenario==='old'
 function manage(key,n){
  if(key!=='bank')return
  if(n>1&&(scenario==='warm'||old))return {delay:13000}
  if(n!==1)return
  if(scenario==='late')return {delay:13000}
  if(scenario==='error')return {data:Buffer.from('Unavailable'),status:503}
  if(scenario==='corrupt')return {data:Buffer.from('RIFF0000WEBP')}
  if(scenario==='drop')return {offline:true}
 }
 const f=await fixture({build,output,tag,live:true,worker,engine,manage,width:1280,height:720,headless:true,init:instrument})
 const {p,b,log,click,snap,at,counts,dir,t}=f
 try{
  if(scenario==='closed')await p.route(/\/bank-[\w-]+\.webp$/,async route=>{await route.abort('internetdisconnected')},{times:1})
  await routeOne(f,output,'bank',manage,scenario!=='normal')
  const manifest=JSON.parse(fs.readFileSync(join(output,'manifest.json')))
  const bank=Object.keys(manifest).find(k=>k.match(/\/bank-.*\.webp$/))
  await p.evaluate(({bytes,slow})=>Object.assign(panorama,{bytes,slow}),{bytes:manifest[bank][0],slow:scenario==='slowdecode'})
  if(quality!=='auto'){await click('settings');await at(quality).check();await click('done')}
  log.raids=[]
  const observer=()=>p.evaluate(()=>window.panorama)
  for(let i=1;i<=(error?3:4);i++){
   const k=String(i)
   log.click=t();await click('go')
   await at('hp').waitFor({timeout:32000})
   const ms=t()-log.click
   const during=await snap('raid-'+k,false)
   assert.equal(during.worlds,1)
   assert.equal(during.thread,worker?'worker':'page')
   assert.equal(during.hp,'100')
   const reading={round:i,ms,quality:during.quality,thread:during.thread,bank:counts.get('bank'),active:await observer()}
   log.raids.push(reading)
   await p.screenshot({path:join(dir,'raid-'+k+'.png')})
   await p.keyboard.press('Escape');await click('abandon');await click('confirmLeave');await click('back')
   const closed=await snap('returned-'+k,false)
   assert(!closed.worlds&&!closed.canvases.length)
   reading.disposed=await observer()
   console.log(tag,k,ms,reading.bank,reading.active.entries.length,reading.active.uploads.length,reading.disposed.closes.length)
  }
  if(scenario==='late'||scenario==='slowdecode'){
    const oldRequest=log.events.find(e=>e.key==='bank')
    await wait(Math.max(0,oldRequest.t+(scenario==='late'?13500:3300)-t()))
    assert.equal((await snap('after-late')).worlds,0)
  }
  log.final=await observer()
  assert.deepEqual(log.errors,[])
  if(!worker){
   const ids=log.final.entries.map(e=>e.index)
   const recoveredDrop=scenario==='drop'&&log.raids[0].active.uploads.length===1&&log.raids[0].bank===2
   assert.equal(ids.length,log.raids.length-(error&&scenario!=='slowdecode'&&!recoveredDrop?1:0))
   assert.deepEqual(log.final.closes.map(e=>e.id).sort(),ids)
   if(scenario==='slowdecode')assert(!log.final.uploads.some(e=>e.id===1))
  }
  assert.equal(counts.get('bank'),old?4:scenario==='closed'?1:error?2:1)
  if(scenario==='late'){
    const bank=log.events.find(e=>e.key==='bank')
    const now=log.final.requests?.[0]
    console.log('latency',tag,'route-released',bank.released-bank.t,'client',now?.abort-now?.start,'rejected',now?.failed-now?.start)
    if(!worker)assert(now?.abort-now?.start<=1000,'browser deadline')
    assert(bank.released>=bank.t+12900)
    assert.equal(log.raids[0].active.uploads.length,0)
    assert(log.raids[1].active.uploads.length>0)
  }
  if(!old&&scenario==='warm')assert(log.raids.every(({ms})=>ms<13000))
  assert(log.events.some(e=>e.key==='bank'&&e.matched),'no verified bank response')
  if(worker)await wait(150)
  await f.done()
 }catch(err){await f.done(err);console.log('FAIL',tag,err.message.slice(0,133));process.exitCode=1}
}
