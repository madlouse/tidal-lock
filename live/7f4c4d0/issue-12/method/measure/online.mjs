// Ordinary front door, fresh Chrome process and no simulation hooks, custom seed, or game state changes.
// Outbound landmarks use metres from the first-person view-projection. Inbound input uses the displayed needle only.
import fs from'node:fs'
import path from'node:path'
import assert from'node:assert/strict'
import {createHash}from'node:crypto'
import {execFileSync}from'node:child_process'
import {chromium}from'playwright'
import {probe}from'./raid/probe.mjs'
const [tag,bank,mode,device,perspective='first',record='images',speed='150',variant='candidate']=process.argv.slice(2)
const term=Number(speed)
assert(['east','west'].includes(bank)&&['standard','lockdown','scout'].includes(mode))
assert(['images','timed','pin','aim','aware'].includes(record)&&term>=50&&term<=325)
assert(/^[a-zA-Z0-9_-]+$/.test(tag))
const [width,height,touch,dpr]=({desk:[1280,720,false,1],full:[1920,1080,false,1],short:[568,320,true,2],phone:[844,390,true,2],tablet:[1180,820,true,2]})[device]
const index=process.env.INDEX_SHA,revision=process.env.REVISION
assert(/^[0-9a-f]{64}$/.test(index)&&/^[0-9a-f]{40}$/.test(revision))
const headless=process.env.HEADED!=='1'
const isNew=mode!=='scout'
const url='https://tidal-lock.vercel.app/',dir='proof/play/'+tag
fs.mkdirSync('proof/play',{recursive:true});fs.mkdirSync(dir)
const save=(name,data)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data)+'\n')
const marker=()=>{
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8000000}))
 const status=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 return {t:new Date().toISOString(),lock,status,headless,ok:(headless||lock)&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(status)}
}
const initial=marker()
assert(initial.ok,'idle device required')
const b=await chromium.launch({channel:'chrome',headless,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
const plan={url,tag,bank,mode,device,perspective,record,term,touch,width,height,dpr,revision,index,initial,version:b.version(),errors:[],actions:[],saved:[]}
const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:dpr})
const session=await p.context().newCDPSession(p)
const dispatch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
const k=p.keyboard,wait=ms=>p.waitForTimeout(ms),$=id=>p.locator('#'+id)
const tap=sel=>touch?sel.tap():sel.click()
const button=id=>tap($(id))
const now=()=>Date.now()
const get=()=>p.evaluate(()=>window.qRead())
const place=async(selector,id=2)=>{
 const v=await p.locator(selector).boundingBox();assert(v&&v.width>0&&v.height>0,selector)
 return {x:v.x+v.width/2,y:v.y+v.height/2,id}
}
const screenshot=async(label,force=false)=>{
 if(!force&&record==='timed')return
 const start=now()
 await p.screenshot({path:dir+'/'+label+'.jpg',quality:91})
 plan.saved.push([label,start,now()-start])
}
let pad,held=[],finger=false
const motion=async(dx,fw)=>{
 const code=(dx?'x'+dx:'')+(fw?'f'+fw:'')
 const move=dx!==0||fw!==0
 if(touch){
  if(!move){if(finger){await dispatch('touchEnd');finger=false};return}
  if(!finger){await dispatch('touchStart',pad);finger=true}
  const r=43/Math.hypot(dx,fw)
  await dispatch('touchMove',{...pad,x:pad.x+dx*r,y:pad.y-fw*r})
 }else{
  const keys=[...(move?['Shift']:[]),...(dx?[dx>0?'d':'a']:[]),...(fw?[fw>0?'w':'s']:[])]
  for(const old of held)if(!keys.includes(old))await k.up(old)
  for(const name of keys)if(!held.includes(name))await k.down(name)
  held=keys
 }
}
const stop=()=>motion(0,0)
async function leg(axis,goal){
 const before=await get()
 if(before.dead||before.ended)return false
 const j=axis==='x'?0:1,dir=Math.sign(goal-before.pos[j])
 if(Math.abs(goal-before.pos[j])<.15)return true
 let after
 await motion(j===0?dir:0,j===1?-dir:0)
 try{
  await p.waitForFunction(({j,dir,goal})=>{const a=qRead();return a.dead||a.ended||(a.pos[j]-goal)*dir>=-.06},{j,dir,goal},{timeout:10500})
 }finally{await stop()}
 await wait(48);after=await get()
 plan.actions.push({kind:axis,goal,...after})
 if(after.dead||after.ended)return false
 assert(Math.abs(after.pos[j]-goal)<1.4,'outbound position '+axis+' '+goal+' '+JSON.stringify(after.pos))
 return true
}
async function loot(order){
 const before=await get()
 if(before.dead||before.ended)return false
 assert(before.hint.includes('物资箱'),'expected case '+JSON.stringify(before))
 if(touch)await dispatch('touchStart',await place('[data-input=search]',4))
 else await k.down('e')
 try{await p.waitForFunction(n=>{const v=qRead();return v.bag===n||v.dead||v.ended},order,{timeout:2350})}
 finally{if(touch)await dispatch('touchEnd');else await k.up('e')}
 await wait(58)
 const after=await get();plan.actions.push({kind:'loot'+order,...after})
 if(after.dead||after.ended)return false
 assert.equal(after.bag,order)
 if(order===2){
  plan.second=after
  if(isNew)assert(after.distance.includes(bank==='east'?'穿箱巷':'绕短墙'),after.distance)
  else assert(after.distance.includes('撤离点'),after.distance)
  await screenshot('opened')
 }
 return true
}
async function home(){
 if(perspective==='third'){
  if(touch)await button('cameraBtn');else await k.press('v')
  await wait(245)
  if(touch)await button('sideBtn');else await k.press('x')
  await wait(235)
 }
 if(record==='pin'){
  for(let i=0;i<3;i++){
   if(touch)await button('routeBtn');else await k.press('g')
   await wait(115)
   const q=await get()
   if(q.dead||q.ended)return
   plan.actions.push({kind:'switch',...q})
   assert(q.distance.includes(['东箱','西箱','撤离点'][i]),q.distance)
   await screenshot('pin-'+i)
  }
 }
 const scoreAt=now();let picture=0,shown=null,pressed=false,prevDir=null,steps=0,seen=new Set()
 try{
  while(now()-scoreAt<26500){
   const clock=now()
   const q=await get()
   if(q.ended||q.dead)break
   if(q.hint.includes('撤离中')||q.hint.includes('保持在圈内')){
    await stop();plan.circle=q;plan.actions.push({kind:'ring',...q})
    if(!pressed&&q.hp<100&&q.meds>0){if(touch)await button('useAid');else await k.press('q')}
    await screenshot('circle')
    return
   }
   const active=q.past.includes('已断视线')
   if(active&&picture===0&&record!=='timed'){picture=1;await screenshot('break')}
   if(active&&q.past.includes('减速'))shown??=q.t
   else shown=null
   if(record==='aware'&&shown!=null&&q.t-shown>=250&&!pressed){
    pressed=true;plan.aid=q
    if(touch){await stop();await button('useAid');prevDir=null}
    else await k.press('q')
   }
   const label=q.distance.split(' · ')[0]
   if(record==='aim'&&active&&!seen.has('aim')){
    seen.add('aim')
    if(touch)await button('aimBtn');else await p.mouse.down({button:'right'})
    await wait(105);plan.aim=await get();await screenshot('aim')
    if(touch)await button('aimBtn');else await p.mouse.up({button:'right'})
   }
   if(!seen.has(label)){
    seen.add(label)
    if(seen.size>1&&seen.size<=4)await screenshot('leg-'+seen.size)
   }
   const angle=q.angle;assert(Number.isFinite(angle))
   const theta=touch?angle:Math.round(angle/(Math.PI/4))*(Math.PI/4)
   const dx=touch?Math.sin(theta):Math.round(Math.sin(theta)),fw=touch?Math.cos(theta):Math.round(Math.cos(theta))
   if(prevDir!==theta){await motion(dx,fw);prevDir=theta}
   plan.actions.push({kind:'steer',...q,dx,fw})
   ++steps
   if(record!=='timed'&&picture===0&&steps===14)await screenshot('approach')
   await wait(Math.max(0,term-(now()-clock)))
  }
 }finally{await stop()}
 const current=await get()
 if(!current.ended&&!current.dead){
  plan.blocked=current;await screenshot('blocked',true)
  throw Error('26.5s after loading without entering circle '+JSON.stringify(current))
 }
}
try{
 const api=await b.newBrowserCDPSession()
 const {gpu}=await api.send('SystemInfo.getInfo')
 plan.renderer=gpu.auxAttributes.glRenderer;assert(plan.renderer.includes('Apple M4'))
 p.on('pageerror',ev=>plan.errors.push(ev.message));p.on('crash',()=>plan.errors.push('crash'))
 p.on('response',ev=>{if(ev.status()>=400)plan.errors.push([new URL(ev.url()).pathname,ev.status()])})
 await p.addInitScript({content:'if(location.pathname==="/"&&self===top)('+probe.toString()+')();'})
 await p.addInitScript(()=>{
  if(self!==top||location.pathname!=='/')return
  const obj=id=>document.getElementById(id)
  const text=id=>obj(id)?.textContent??''
  function pos(){
   const v=obj('world')?.framing?.clip
   if(!v)return [null,null]
   return [0,8].map(j=>Math.round(-100*[0,1,3].reduce((sum,i)=>sum+v[12+i]*v[i+j]/(v[i]**2+v[i+4]**2+v[i+8]**2),0))/100)
  }
  window.qRead=()=>{
   const angle=Number(obj('needle')?.style.transform.match(/rotate\(([^r]+)rad\)/)?.[1])
   const hp=+text('hp')
   return {t:Math.round(performance.now()-(window.readings?.start||0)),pos:pos(),distance:text('distance'),hint:obj('hint')?.hidden?'':text('hint'),past:obj('contact')?.hidden?'':text('pastContact'),live:text('liveContact'),bag:+text('bagCount'),value:text('value'),meds:+text('meds'),hp,dead:hp<=0,ended:!!obj('back'),angle,camera:obj('world')?.dataset.camera,side:obj('world')?.framing?.side}
  }
  let active=false,last
  window.travel=[]
  const note=()=>{
   if(obj('world')?.framing&&window.readings&&obj('hp')&&!obj('back')){
    active=true
    const v=qRead()
    const state=[v.distance.split(' · ')[0],v.past,v.live,v.hp,v.meds,v.hint,v.camera,v.side,v.bag].join('|')
    if(last!==state){last=state;travel.push(v)}
   }
   if(!active||!obj('back'))requestAnimationFrame(note)
  }
  requestAnimationFrame(note)
 })
 const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})
 assert.equal(response.url(),url)
 assert.equal(response.status(),200)
 plan.entrySha=createHash('sha256').update(await response.body()).digest('hex')
 assert.equal(plan.entrySha,index)
 await $('go').waitFor();await button('deployPlan')
 for(const v of [mode,'ar','first'])await p.locator('#kitForm input[value="'+v+'"]').check()
 assert(await $('patrol').isChecked())
 await button('ready')
 const start=now();await button('go');await $('ammo').waitFor({timeout:240000})
 await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2500)
 plan.entry=now()-start
 if(touch)pad=await place('#pad')
 await wait(145);const first=plan.start=await get();assert(Math.abs(first.pos[0])<.16&&Math.abs(first.pos[1]-32)<.16)
 const s=bank==='east'?1:-1
 if(await loot(1)&&await leg('z',35.7)&&await leg('x',s*45.9)&&await leg('z',s===1?-5.45:8.55)&&await leg('x',s*43)&&await loot(2))await home()
 await $('back').waitFor({timeout:14000})
 const game=await p.evaluate(()=>({...readings,travel,focus:document.hasFocus(),visible:!document.hidden}))
 save('play',game)
 assert.equal(game.dataset.software,'false');assert.equal(game.dataset.requested,'auto')
 assert(game.visible&&game.focus&&!game.hidden)
 plan.report=await $('modal').innerText()
 assert(plan.report.includes('命中 0 / 0 发'),plan.report.slice(0,110))
 plan.won=plan.report.includes('撤离成功')
 await screenshot('finish',true)
 await button('back');await $('go').waitFor();const reloadStart=Date.now();const refreshed=await p.reload({timeout:90000});plan.reloadMs=Date.now()-reloadStart;plan.reloadSha=createHash('sha256').update(await refreshed.body()).digest('hex');assert.equal(plan.reloadSha,index);await $('go').waitFor()
 plan.assetBadge=await $('balance').isVisible()
 plan.badgeValue=Number((await $('balance').textContent()).replace(/,/g,''))
 assert.equal(plan.assetBadge,width>760)
 await button('stash')
 const total=p.locator('#sheet .stats .credits').first()
 await total.waitFor()
 assert.equal(await $('modalTitle').innerText(),'物资仓库')
 plan.balance=Number((await total.innerText()).replace(/,/g,''))
 assert.equal(plan.balance,plan.badgeValue)
 assert.equal(plan.balance,plan.won?Number(plan.second.value.replace(/,/g,'')):0)
 await screenshot('warehouse')
 await button('close');await $('modal').waitFor({state:'hidden'})
 await button('history')
 await tap(p.locator('.receipt summary').first())
 const shown=p.locator('.receipt[open] .receiptBody').first()
 await shown.waitFor()
 plan.receipt=await shown.innerText()
 assert(plan.receipt.includes('命中 0 / 0 发'))
 if(plan.second)assert(plan.receipt.includes((plan.won?'带出':'损失')+' 2 件 · '+plan.second.value))
 await screenshot('ledger')
 plan.final=marker()
 assert(plan.final.ok);assert.deepEqual(plan.errors,[])
 console.log(tag,plan.won,plan.balance,plan.second?.hp,plan.circle?.hp,game.travel.filter(r=>r.past.includes('已断视线')).length,game.gaps.length,Math.max(...game.gaps.map(v=>v[1])))
}catch(e){
 plan.problem=String(e)
 try{
  await screenshot('error',true)
  save('failed',await p.evaluate(()=>({...window.readings,travel:window.travel})))
 }catch{}
 throw e
}finally{save('log',plan);await b.close()}
