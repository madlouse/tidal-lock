import {routeOne}from'./public-routes.mjs'
import {fixture,assert,fs,wait,join}from'./fixtures.mjs'
const [build,output,...tags]=process.argv.slice(2)
for(const tag of tags){
 const [key,operation,layout,forced]=tag.split('-')
 const touch=layout==='touch'||layout==='mini'
 const worker=forced==='worker'
 const failure=['bad','error','offline'].includes(operation)
 const delayed=!failure&&operation!=='ok'
 function manage(k,n){
   if(k!==key||n>1)return
   if(operation==='bad')return {data:Buffer.from('glTF')}
   if(operation==='error')return {status:503,data:Buffer.from('Service unavailable')}
   if(operation==='offline')return {offline:true}
   if(delayed)return {delay:35000}
 }
 const f=await fixture({build,output,tag,live:true,touch,worker,width:layout==='mini'?568:touch?640:1280,height:layout==='mini'?320:touch?360:720,manage})
 const {p,b,dir,snap,log,t,at,click,counts}=f
 const start=async button=>{log.click=t();await click(button)}
 const depart=async()=>{
   await p.keyboard.press('Escape');await click('abandon');await click('confirmLeave');await click('back')
   await click('history');await p.locator('.stats b').first().waitFor()
   const state=await snap('ledger')
   assert.equal(await p.locator('.entry').count(),1)
   assert.equal(state.balance,'0');assert.equal(state.worlds,0)
   await p.keyboard.press('Escape')
 }
 try{
  await routeOne(f,output,key,manage)
  await p.evaluate(()=>{
    const states=window.entryRecords=[]
    let last=''
    const record=()=>{
      const step=document.getElementById('deployTask')?.innerText||''
      const retry=document.getElementById('retryDeploy')
      const visible=Boolean(retry&&retry.getClientRects().length)
      const failed=Boolean(document.getElementById('tryAgain')?.getClientRects().length)
      const key=step+'|'+visible+'|'+failed
      if(key===last)return
      last=key
      states.push({at:Math.round(performance.now()),step,visible,failed})
    }
    new MutationObserver(record).observe(document.querySelector('#modal'),{childList:true,subtree:true,characterData:true,attributes:true})
    document.addEventListener('click',e=>{
      if(e.target.closest?.('#go'))window.entryOrigin??=Math.round(performance.now())
    },true)
  })
  async function clock(){
    const a=await p.evaluate(()=>window.entryRecords.map(e=>({...e,ms:e.at-window.entryOrigin})))
    assert(a.length && a.every(e=>Number.isFinite(e.ms)))
    log.progress=a
    const j=a.findIndex(e=>e.visible)
    if(j<=0)return
    const notice=a[j],last=a[j-1],expired=a.find(e=>e.failed)
    log.interval={fromClick:notice.ms,lastProgress:last.ms,fromLast:notice.ms-last.ms,expired:expired?.ms,expiredFromLast:expired?expired.ms-last.ms:undefined}
  }
  await start('go')
  log.click0=log.click
  if(delayed){
   for(let cursor=0;cursor<260&&!counts.has(key);cursor++)await wait(15)
   assert(counts.has(key))
   await wait(240)
   const first=await snap('preparing')
   assert(first.buttons.some(x=>x.id==='cancelDeploy'&&x.exposed))
   assert.equal(first.worlds,0)
   if(key==='game')assert.match(first.stage,/行动程序/)
   if(key==='field')assert.match(first.stage,/装备模型/)
   if(['render','core','worker'].includes(key))assert.match(first.stage,/场景程序/)
   if(operation!=='quick'){
    await at('retryDeploy').waitFor({timeout:9700})
    const slow=await snap('slow')
    assert(slow.buttons.some(x=>x.id==='retryDeploy'&&x.exposed))
    assert(slow.buttons.some(x=>x.id==='cancelDeploy'&&x.exposed))
    assert.equal(slow.step,first.step)
    await clock()
    assert(log.interval.fromLast>0 && log.interval.fromLast<10000)
    log.clickGate=slow.ms<10000
    console.log('observation',tag,slow.ms,JSON.stringify(log.interval))
   }
   if(operation==='timeout'){
    await at('tryAgain').waitFor({timeout:21300})
    const timed=await snap('expired')
    await clock()
    assert(log.interval.expiredFromLast>=24900&&log.interval.expiredFromLast<26000)
    assert(timed.ms>=24900&&timed.ms<29600);assert.match(timed.dialog,/超时/)
    assert.equal(timed.worlds,0)
    await start('tryAgain')
   }else if(operation==='retry')await start('retryDeploy')
   else {
    const cancelled=t()
    if(touch||operation==='quick')await click('cancelDeploy')
    else await p.keyboard.press('Escape')
    await p.locator('#modal').waitFor({state:'hidden',timeout:950})
    await click('history')
    await p.locator('.stats b').first().waitFor({timeout:900})
    log.cancelMs=t()-cancelled
    const empty=await snap('empty')
    assert.equal(empty.worlds,0);assert.equal(empty.balance,'0')
    assert.equal(await p.locator('.stats b').first().textContent(),'0')
    assert(log.cancelMs<1000)
    await p.keyboard.press('Escape')
    await start('go')
   }
  }
  await p.locator('#hp,#tryAgain').first().waitFor({timeout:41000})
  if(await at('tryAgain').isVisible()){
   await snap('error')
   assert(failure,'immediate restart failed')
   await start('tryAgain');await at('hp').waitFor({timeout:25000})
  }
  log.arrivedMs=t()-log.click
  const live=await snap('arrived')
  assert.deepEqual(live.canvases,['radar','scope','world'])
  assert.equal(live.worlds,1)
  if(worker)assert.equal(live.thread,'worker')
  else assert.equal(live.thread,'page')
  if(delayed){
   await p.keyboard.press('Escape')
   await at('resume').waitFor()
   const old=log.events.find(e=>e.key===key&&e.n===1)
   await wait(Math.max(old.t+35400-t(),10))
   const late=await snap('late')
   assert.equal(late.worlds,1);assert.deepEqual(live.canvases,late.canvases);assert(late.open&&late.dialog.includes('继续行动'))
   await click('resume')
  }
  await depart()
  assert.deepEqual(log.errors,[])
  const selected=log.events.filter(e=>e.key===key)
  assert(selected[0].delay===35000||selected[0].synthetic||operation==='offline')
  assert(selected.some(e=>e.matched),'no verified retry response')
  if(delayed)assert(selected[0].released>=selected[0].t+34900)
  assert(!log.warnings.some(x=>x.includes('Multiple instances of Three')))
  await clock()
  if(delayed&&operation!=='quick')assert(log.clickGate,'probe wall time from start exceeded 10 seconds')
  await f.done()
  console.log('PASS',tag,'cancel',log.cancelMs,'wait',log.arrivedMs,'requests',counts.get(key),'late',log.checks.find(x=>x.label==='late')?.t)
 }catch(err){
  await f.done(err);console.log('FAIL',tag,err.message.slice(0,135));process.exitCode=1
 }
}
