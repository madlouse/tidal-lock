// Play the 30 s range through the touch controls. No game state injection,
// synthetic kills, simulator clock or cursor math from the game. These
// Chromium profiles test layout and input, never physical device speed.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import config from '../playwright.config.js'

const url=config.use.baseURL
const dest=process.env.EVIDENCE_DIR
const profiles={
  // Width, height, device scale, then left/right/top/bottom safe area.
  phone:[844,390,2,47,47,0,21], small:[568,320,2], bars:[667,287,2],
  island:[932,430,3,59,59,0,21], tablet:[1180,820,2,0,0,24,20],
  portrait:[390,844,3,0,0,47,34], pad:[768,1024,2,0,0,20,20]
}
const selected=process.argv.slice(2)
if(!selected.length)selected.push(...Object.keys(profiles))
for(const id of selected)assert.ok(Object.hasOwn(profiles,id),'Unknown window '+id)
assert.equal(config.use.browserName,'chromium','Touch and safe-area overrides require Chromium')
if(dest)await mkdir(dest,{recursive:true})
const browser=await chromium.launch({...config.use.launchOptions,headless:!process.env.HEADED})
console.log('Emulated touch',browser.version(),url)
const failed=[]
try{
  for(const id of selected){
    const [width,height,dpr,left=0,right=0,top=0,bottom=0]=profiles[id]
    const context=await browser.newContext({
      viewport:{width,height},deviceScaleFactor:dpr,isMobile:true,hasTouch:true
    })
    try{await play(id,context,{width,height,dpr,left,right,top,bottom})}
    catch(error){failed.push(id);console.error(id,error)}
    finally{await context.close()}
  }
}finally{await browser.close()}
console.log('Touch clear',selected.length-failed.length,'failed',failed.length)
assert.deepEqual(failed,[])

async function play(key,context,profile){
  const {width,height,left,right,top,bottom}=profile
  const page=await context.newPage()
  const cdp=await context.newCDPSession(page)
  const record={key,...profile,frames:[],events:[],errors:[]}
  const $=id=>page.locator('#'+id)
  const tap=id=>$(id).tap()
  const held=id=>expect($('world')).toHaveAttribute('data-held',id,{timeout:45000})
  const score=n=>expect($('totalTargets')).toHaveText(n+' / 3')
  const start=Date.now()
  const stamp=()=>Date.now()-start
  let finger=0
  page.on('pageerror',e=>record.errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')record.errors.push(e.text())})
  async function capture(id){
    const data=await page.evaluate(()=>{
      const label=k=>document.getElementById(k)?.textContent
      const state=document.getElementById('world')?.dataset
      const tag=document.getElementById('identify')
      const box=s=>document.querySelector(s)?.getBoundingClientRect()
      const report=document.querySelector('.breakdown')
      const gap=box('#weapon')?.top-Math.max(box('[data-input=fire]')?.bottom,box('[data-input=reload]')?.bottom)
      return {
        gap,overflow:report?report.scrollHeight-report.clientHeight:null,
        time:label('time'),ammo:label('ammo'),counter:label('totalTargets'),
        weapon:state?.held,camera:state?.camera,pose:state?.weapon,
        tag:tag&&!tag.hidden?tag.innerText:null,
        match:[...document.querySelectorAll('.entry')].map(e=>e.innerText)
      }
    })
    record.frames.push({t:stamp(),id,...data})
    console.log(key,id,data.camera,data.weapon,data.ammo,data.counter,data.tag||'')
    if(id==='score')assert.ok(data.overflow===0,key+': range report clipped by '+data.overflow+'px')
    if(['smg','sr','ar'].includes(id))assert.ok(data.gap>=5,key+': weapon switch gap '+data.gap+'px')
    if(!dest)return
    if(['smg','sr','ar'].includes(id))
      await page.screenshot({path:join(dest,key+'-'+id+'.png'),scale:'device'})
    await page.screenshot({path:join(dest,key+'-'+id+'.jpg'),quality:95,scale:'css'})
  }
  async function send(type,touchPoints){
    record.events.push([stamp(),type,touchPoints.map(p=>[p.x,p.y])])
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  }
  // Swipe a reproducible distance in CSS pixels. A narrow screen requires
  // several independent strokes. Start each one on the live game surface.
  async function drag(remaining){
    while(Math.abs(remaining)>.01){
      const dx=Math.min(width*.225,Math.abs(remaining))*Math.sign(remaining)
      const point={x:width*.54,y:height*.5,id:++finger}
      assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.id,point),'world')
      await send('touchStart',[point])
      for(let i=1;i<=5;i++)await send('touchMove',[{...point,x:point.x+dx*i/5}])
      await send('touchEnd',[])
      remaining-=dx
    }
  }
  async function fire(ms){
    const rect=await page.locator('[data-input=fire]').boundingBox()
    assert.ok(rect,'Trigger is hidden')
    await send('touchStart',[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:++finger}])
    await page.waitForTimeout(ms)
    await send('touchEnd',[])
  }
  async function identify(label){
    await expect($('identify')).toBeVisible()
    await expect($('identify')).toContainText(label)
  }
  try{
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left,right,top,bottom}})
    await page.goto(url,{timeout:55000})
    await tap('deployPlan')
    await page.locator('#kitForm [value="smg"]').tap()
    await tap('tryGun')
    await held('smg')
    await expect($('time')).toHaveText('00:30')
    await expect($('totalTargets')).toBeVisible()
    await tap('cameraBtn')
    await expect($('world')).toHaveAttribute('data-camera','shoulder')
    await tap('sideBtn')
    await expect($('cameraLabel')).toHaveText('左肩')
    await capture('entry')

    await tap('aimBtn')
    await identify('巡卫')
    await drag(-108)
    await identify('突击手')
    await capture('smg')
    await fire(105)
    await score(1)
    await capture('released')

    await tap('weapon')
    await held('sr')
    await expect($('world')).toHaveAttribute('data-camera','scope')
    await drag(346)
    await identify('狙击手')
    await capture('sr')
    await fire(48)
    await score(2)

    await tap('weapon')
    await held('ar')
    await expect($('world')).toHaveAttribute('data-weapon','sighted')
    await drag(-28)
    await identify('巡卫')
    await capture('ar')
    await fire(146)
    await score(3)
    await expect($('modalTitle')).toHaveText('试射达成')
    await capture('score')
    const result=page.locator('.entry')
    await expect(result).toHaveCount(3)
    for(const row of await result.all())await expect(row).toContainText('1 击倒')
    assert.deepEqual(record.errors,[])
    record.pass=true
  }catch(error){
    record.error=String(error.stack||error)
    await capture('stopped').catch(()=>{})
    throw error
  }finally{
    if(dest)await writeFile(join(dest,key+'.json'),JSON.stringify(record))
  }
}
