// Observe a complete game on the built local preview or on the specified
// deployment. Touch profiles are Chromium viewports, not physical devices.
// Every round uses a new context and leaves the game in charge of its seed.
import {join} from 'node:path'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {chromium,webkit,expect} from '@playwright/test'
import config from '../playwright.config.js'
import {clearLane,confirmPost} from '../tests/lane-input.js'

const target=new URL(config.use.baseURL)
assert.ok(['http:','https:'].includes(target.protocol)&&target.href===target.origin+'/','GAME_URL must be the site root')
const output=process.env.EVIDENCE_DIR||'test-results/raid'
const digest=async res=>{
  assert.equal(res.status(),200)
  return createHash('sha256').update(await res.body()).digest('hex')
}
const [preset='phone',round='1',chosen='auto']=process.argv.slice(2)
const sizes={phone:[844,390,2],tablet:[1180,820,2],desktop:[1280,720,1]}
assert.ok(Object.hasOwn(sizes,preset))
const [width,height,dpr]=sizes[preset]
const engine=config.use.browserName,touch=preset!=='desktop'
assert.ok(engine==='chromium'||engine==='webkit'&&!touch)
assert.ok(['low','auto','high'].includes(chosen))
assert.ok(/^[1-9]$/.test(round))
const id=[engine,preset,chosen,round].join('-')
const dir=join(output,id)
await mkdir(output,{recursive:true})
await mkdir(dir)
const browser=await ({chromium,webkit})[engine].launch({...config.use.launchOptions,headless:true})
const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch})
const page=await ctx.newPage()
const failures=[]
const record={id,engine,version:browser.version(),preset,touch,window:[width,height],dpr,round:Number(round),requested:chosen,origin:target.origin,events:[]}
const L=id=>page.locator('#'+id)
const press=id=>L(id)[touch?'tap':'click']()
const save=(name,value)=>writeFile(join(dir,name+'.json'),JSON.stringify(value)+'\n')
const snap=key=>page.screenshot({path:join(dir,key+'.jpg'),quality:94,scale:'css',timeout:6500})
page.setDefaultTimeout(18000)
page.on('pageerror',e=>failures.push(e.message))
page.on('console',m=>{if(m.type()==='error')failures.push(m.text())})
page.on('websocket',()=>failures.push('Unexpected open socket'))
page.on('request',req=>{
 const u=new URL(req.url())
 if(/^https?:/.test(u.protocol)&&(u.origin!==target.origin||req.method()!=='GET'))failures.push('Unexpected HTTP request')
})
page.on('response',r=>{if(r.status()>=400)failures.push('HTTP '+r.status())})
const profile=()=>page.evaluate(()=>localStorage.getItem('tidal-lock-1'))
const mark=(event,values)=>{record.events.push([event,Date.now(),values]);console.log(event,JSON.stringify(values))}
try{
 record.page=await digest(await page.goto(new URL('/check.html',target).href,{waitUntil:'domcontentloaded'}))
 if(process.env.TEST_PAGE_SHA)assert.equal(record.page,process.env.TEST_PAGE_SHA)
 const original=await profile()
 await L('testQuality').selectOption(chosen)
 await press('testRaid')
 await L('world').waitFor({timeout:80000})
 await expect(L('hp')).toHaveText('100')
 await expect(L('ammo')).toHaveText('30')
 // Observe only presented, visible HUD values. The probe already on the page
 // keeps the ground truth for frame times and reportable firing inputs.
 const watcher=await page.evaluateHandle(()=>{
   const byId=id=>document.getElementById(id)
   const world=byId('world')
   const begin=performance.now()
   const rows=[],log=[],range=byId('distance'),hp=byId('hp'),hint=byId('hint'),note=byId('actionNote')
   const contact=byId('contact')
   let frame,seen=world.framing,last=''
   const t=()=>Math.round((performance.now()-begin)*10)/10
   function loop(){
     if(!world.isConnected)return
     if(world.framing!==seen){
       seen=world.framing
       const v=range.textContent.match(/· (\d+) m/)
       const tnow=t()
       rows.push([tnow,v?Number(v[1]):null,Number(hp.textContent),Number(byId('ammo').textContent),world.dataset.camera])
       const joined=[hint,note,contact].map(el=>el.hidden?'':el.textContent).join('|')
       if(last!==joined){log.push([tnow,joined]);last=joined}
     }
     frame=requestAnimationFrame(loop)
   }
   frame=requestAnimationFrame(loop)
   return {finish(){cancelAnimationFrame(frame);return {rows,log}}}
 })
 mark('deploy',await L('world').evaluate(w=>[w.width,w.height,w.dataset.quality,w.dataset.thread]))
 const approach=limit=>page.waitForFunction(d=>{
   if(document.getElementById('back'))return true
   const t=document.getElementById('distance')?.textContent.match(/· (\d+) m/)
   return t && Number(t[1])<=d
 },limit,{timeout:24500})
 if(touch){
   const session=await ctx.newCDPSession(page)
   const contact=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
   const point=async(selector,id)=>{
     const rect=await page.locator(selector).boundingBox()
     assert.ok(rect)
     return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,id}
   }
   async function hold(selector){
     const at=await point(selector,7)
     await contact('touchStart',at)
     return at
   }
   const release=()=>contact('touchEnd')
   const turn=async dx=>{
     const at={x:Math.round(width/2),y:Math.round(height/2),id:7}
     await contact('touchStart',at)
     for(const m of [3,1])await contact('touchMove',{...at,x:at.x+m*dx})
     await release()
   }
   const shoot=async count=>{
     await hold('[data-input=fire]')
     try {await confirmPost(page,count)}
     finally {await release()}
     mark('post-'+count,await L('ammo').innerText())
   }
   await hold('[data-input=search]')
   await expect(L('bagCount')).toHaveText('1')
   await release()
   await shoot(1)
   await turn(-10)
   await press('aimBtn')
   await page.waitForTimeout(270)
   await shoot(2)
   await press('aimBtn')
   await turn(10)
   const heal=await point('[data-input=heal]',8)
   const stick=await hold('#pad')
   const move=(x,y)=>({...stick,x:stick.x+x,y:stick.y-y})
   const walk=move(0,32)
   await contact('touchMove',move(0,44))
   mark('sprint')
   await approach(18)
   await contact('touchMove',move(14,40))
   await approach(13)
   await contact('touchMove',move(-14,40))
   await approach(8)
   await contact('touchMove',walk)
   await approach(4)
   await contact('touchStart',walk,heal)
   await approach(2)
   await release()
   if(await L('hint').isVisible())await page.locator('[data-input=heal]').tap({timeout:1100}).catch(()=>{})
   await session.detach()
 }else{
   const k=page.keyboard
   await k.down('e')
   await expect(L('bagCount')).toHaveText('1')
   await k.up('e')
   await clearLane(page)
   mark('post-2',await L('ammo').innerText())
   await k.down('Shift')
   await k.down('w')
   mark('sprint')
   await approach(7)
   await k.up('Shift')
   await approach(4)
   await k.press('q')
   await approach(2)
   await k.up('w')
 }
 await L('back').waitFor({timeout:18000})
 record.hud=await watcher.evaluate(x=>x.finish())
 const title=(await L('modalTitle').innerText()).trim().split(/\s*本机表现$/)
 assert.equal(title.length,2)
 const res=title[0]
 const stats=await page.locator('.stats').innerText(),after=await page.locator('.report').innerText()
 mark('result',[res,stats,after])
 assert.ok(['撤离成功','行动阵亡'].includes(res))
 const success=res==='撤离成功'
 const value=await page.locator('.entry .credits').innerText()
 await snap('result')
 await press('localReport')
 await expect(L('sampleInfo')).toContainText('手动实战')
 const wait=page.waitForEvent('download')
 await press('saveSample')
 const data=JSON.parse(await readFile(await(await wait).path(),'utf8'))
 await save('route',data)
 await snap('readings')
 record.base=data.base
 assert.equal(data.range,false)
 assert.equal(data.auto,false)
 assert.equal(data.requested,chosen)
 assert.deepEqual(data.resolution,[width,height])
 const peak=data.gaps.slice(1).reduce((a,b)=>b[1]>a[1]?b:a)
 assert.ok(!data.breaks?.length)
 assert.ok(!data.resized)
 const curves=page.frameLocator('#readFrame')
 const jump=curves.locator('#peaks button')
 const cursor=curves.locator('#cursor')
 await press('readSample')
 await expect(jump).toHaveCount(1)
 await expect(curves.locator('#triggers button')).toHaveCount(2)
 const choose=locator=>locator[touch?'tap':'click']()
 await choose(curves.locator('#triggers button').last())
 await choose(jump)
 await expect(cursor).toHaveValue(String(peak[0]))
 await expect(jump).toHaveAttribute('aria-pressed','true')
 await expect(jump).toContainText(peak[1]+' ms')
 await expect(curves.locator('#response')).toContainText((data.inputs.filter(i=>i.kind==='fire').at(-1).at/1000).toFixed(2)+' s')
 if(preset==='phone'){
   const layout=await jump.evaluate(btn=>{
     const rect=id=>document.getElementById(id).getBoundingClientRect()
     const bar=rect('chart'),key=btn.getBoundingClientRect(),info=rect('response')
     return {
       overflow:document.documentElement.scrollWidth>innerWidth,
       visible:Math.min(key.top,bar.top,info.top)>=0 && Math.max(key.bottom,bar.bottom,info.bottom)<=innerHeight,
       separate:bar.right<=key.left && bar.right<=info.left
     }
   })
   assert.deepEqual(layout,{overflow:false,visible:true,separate:true})
 }
 await snap('route-chart')
 await press('closeReader')
 await press('testReturn')
 await press('back')
 await L('home').waitFor()
 assert.equal(await profile(),original)
 if(success)await expect(L('balance')).toHaveText(value)
 await press('history')
 await expect(page.locator('.entry')).toHaveCount(1)
 await expect(page.locator('.entry')).toContainText(res)
 await press('close')
 const first=page.waitForResponse(r=>r.url()===target.href && r.request().isNavigationRequest())
 await press('hall')
 await page.waitForURL(target.href,{waitUntil:'domcontentloaded'})
 await L('settings').waitFor()
 assert.equal(await digest(await first),data.base)
 assert.equal(await profile(),original)
 await expect(L('balance')).toHaveText('0')
 const fires=data.inputs.filter(e=>e.kind==='fire')
 const movement=record.hud.rows.filter(row=>row[1]!=null&&row[1]<64&&row[1]>=10)
 const summary={success,peak,scene:data.summary.sceneHz,p95:data.summary.p95,seconds:data.activeMs/1000,actions:fires.map(x=>[x.at,x.hud,x.receipt,x.drawn]),
   movement:movement.length>1?+((movement.length-1)*1000/(movement.at(-1)[0]-movement[0][0])).toFixed(2):null,
   value:success?Number(value.replace(/,/g,'')):0}
 record.summary=summary
 assert.ok(movement.length>5||!success)
 assert.equal(fires.length,2)
 assert.ok(fires.every(x=>x.drawn!=null&&x.drawn>=x.receipt&&x.receipt>=x.hud))
 assert.deepEqual(failures,[])
 console.log('COMPLETED',id,JSON.stringify(summary))
}catch(error){
 await snap('failure').catch(()=>{})
 record.error=String(error.message).slice(0,330)
 throw error
}finally{
 record.events=record.events.map(([n,t,v])=>[n,t-record.events[0][1],v])
 record.errors=failures
 await save('witness',record)
 await browser.close()
}
