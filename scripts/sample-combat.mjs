// Opt-in, local timing probe. Reads the same HUD and frame receipt already
// used by the game. No special render mode, changes to clocks, remote logging
// or input to a public room. Has no part in the shipped bundle.
import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const origin=process.env.GAME_URL||'http://127.0.0.1:3000/'
const dir=process.env.EVIDENCE_DIR
const quality=process.argv.slice(2).find(a=>!a.startsWith('--'))||'auto'
const shoulder=process.argv.includes('--shoulder')
assert.ok(['127.0.0.1','[::1]','localhost'].includes(new URL(origin).hostname))
assert.ok(['auto','low','high'].includes(quality))
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  headless:!process.argv.includes('--headed'),args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin)
  await page.locator('#settings').click()
  await page.locator('#'+quality).check()
  await page.locator('#enableSound').uncheck()
  await page.locator('#done').click()
  await page.locator('#deployPlan').click()
  const start=Date.now()
  await page.locator('#tryGun').click()
  await page.locator('#world').waitFor({timeout:60000})
  const entry=Date.now()-start
  await page.waitForTimeout(1500)
  const recorder=await page.evaluateHandle(()=>{
    const world=document.querySelector('#world')
    const ammo=document.querySelector('#ammo')
    const frames=[],paint=[],shots=[]
    let lastFrame=world.framing,shot,raf
    const start=performance.now()
    const t=()=>Math.round((performance.now()-start)*10)/10
    const key=event=>{
      if(event.code==='Space' && !event.repeat){
        shot={start:t(),ammo:ammo.textContent,id:world.dataset.shot}
        shots.push(shot)
      }
    }
    const observer=new MutationObserver(()=>{
      if(!shot)return
      if(shot.hud==null && shot.ammo!==ammo.textContent)shot.hud=t()
      if(shot.frame==null && shot.id!==world.dataset.shot)shot.frame=t()
    })
    observer.observe(ammo,{childList:true,characterData:true,subtree:true})
    observer.observe(world,{attributes:true,attributeFilter:['data-shot']})
    addEventListener('keydown',key,true)
    function loop(){
      const now=t()
      paint.push(now)
      if(world.framing!==lastFrame){
        frames.push([now,world.dataset.camera,world.dataset.motion,world.dataset.held])
        lastFrame=world.framing
      }
      raf=requestAnimationFrame(loop)
    }
    loop()
    return {stop(){
      observer.disconnect()
      removeEventListener('keydown',key,true)
      cancelAnimationFrame(raf)
      return {frames,paint,shots,elapsed:t(),thread:world.dataset.thread,detail:world.dataset.quality}
    }}
  })
  // Live wall time: idle, fire, strafe and turn, aim, swap shoulders and gun.
  const wait=ms=>page.waitForTimeout(ms)
  const k=page.keyboard
  if(shoulder){
    await k.press('v')
    await wait(950)
    for(let i=0;i<3;i++){
      if(i===1)await k.press('x')
      if(i===2)await k.press('2')
      await wait(1040)
      await k.down('Space')
      await wait(1120)
      await k.up('Space')
      await wait(990)
    }
  }else{
    await wait(1200)
    await k.down('Space')
    await wait(490)
    await k.up('Space')
    await wait(920)
    await k.down('KeyD')
    await wait(440)
    await k.up('KeyD')
    await k.down('ArrowLeft')
    await wait(360)
    await k.up('ArrowLeft')
    await page.mouse.move(640,360)
    await page.mouse.down({button:'right'})
    await wait(900)
    await k.press('Space')
    await wait(850)
    await page.mouse.up({button:'right'})
    await k.press('v')
    await wait(820)
    await k.press('x')
    await k.press('2')
    await wait(1140)
    await k.down('Space')
    await wait(640)
    await k.up('Space')
    await wait(1500)
  }
  const raw=await recorder.evaluate(r=>r.stop())
  const stats=times=>{
    const dt=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
    const p=q=>dt.length?+dt[Math.floor(q*(dt.length-1))].toFixed(1):null
    return {observed:times.length,perSecond:+(times.length*1000/raw.elapsed).toFixed(1),medianGap:p(.5),p95Gap:p(.95)}
  }
  const summary={sequence:shoulder?'shoulder':'mixed',requested:quality,detail:raw.detail,thread:raw.thread,entryMs:entry,sampleMs:raw.elapsed,
    animationFrame:stats(raw.paint),world:stats(raw.frames.map(f=>f[0])),
    triggerMs:raw.shots.map(({start,hud,frame})=>[hud,frame].map(t=>t==null?null:Math.round(t-start)))}
  console.log(JSON.stringify(summary))
  if(dir){
    await mkdir(dir,{recursive:true})
    await writeFile(join(dir,'timing-'+quality+(shoulder?'-shoulder':'')+'.json'),JSON.stringify({summary,raw,errors}))
  }
  assert.deepEqual(errors,[])
  assert.ok(raw.frames.length>0,'no presented scene observed')
  assert.ok(raw.shots.length===3 && raw.shots.every(s=>s.hud!=null),'missing HUD response')
}finally{await browser.close()}
