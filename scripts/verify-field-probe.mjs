import { chromium,expect } from '@playwright/test'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const root=process.argv[2]||'dist-offline',dest=process.env.EVIDENCE_DIR
if(dest)await mkdir(dest,{recursive:true})
const file=await readFile(join(root,'Tidal-Lock-test.html'))
const originHash=createHash('sha256').update(await readFile(join(root,'Tidal-Lock.html'))).digest('hex')
const server=createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',Connection:'close'})
  res.end(file)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||
  (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(60000)
  const errors=[]
  const $=s=>page.locator('#'+s)
  const url='http://127.0.0.1:'+server.address().port+'/'
  const shot=async key=>{if(dest)await page.screenshot({path:join(dest,key+'.png')})}
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==url)errors.push(r.url())})
  await page.goto(url)
  await new Promise(resolve=>server.close(resolve))
  await page.context().setOffline(true)
  await $('localLab').waitFor()
  await shot('intro')
  async function download(name){
    const wait=page.waitForEvent('download')
    await $('saveSample').click()
    const item=await wait
    const raw=await readFile(await item.path(),'utf8')
    if(dest)await writeFile(join(dest,name+'.json'),raw)
    const record=JSON.parse(raw)
    assert.equal(record.base,originHash)
    const {activeMs,gaps,summary,inputs}=record
    console.log(name,JSON.stringify({activeMs,gaps:gaps.length,summary,inputs}))
    assert.ok(activeMs>400 && gaps.length>0)
    assert.equal(summary.sceneHz,Math.round(gaps.length*10000/activeMs)/10)
    assert.equal(summary.over50,gaps.filter(r=>r[1]>50).length)
    assert.equal(summary.p95,gaps.map(e=>e[1]).sort((a,b)=>a-b)[Math.ceil(.95*gaps.length)-1])
    return record
  }
  await $('testQuality').selectOption('low')
  await $('testAuto').click()
  await $('world').waitFor()
  await $('probeTick').waitFor()
  await shot('exercise')
  await $('testResult').waitFor({timeout:45000})
  await shot('auto')
  const exercise=await download('auto')
  assert.ok(exercise.auto && exercise.range && !exercise.interrupted && exercise.activeMs>=18000)
  const shots=exercise.inputs.filter(e=>e.kind==='fire')
  assert.equal(shots.length,6)
  assert.ok(shots.some(e=>e.hud>=0 && e.receipt>0))
  for(const k of ['turn','aim','swap'])assert.ok(exercise.inputs.some(r=>r.kind===k))
  assert.deepEqual(exercise.resolution,[1280,720])
  assert.deepEqual(exercise.buffer,[640,360])
  assert.equal(exercise.dpr,1)
  assert.equal(exercise.requested,'low')
  assert.equal(exercise.comparisons.length,1)
  await expect($('sampleSize')).toContainText('场景 640 × 360 px')
  await expect($('comparison')).toBeHidden()
  await $('testQuality').selectOption('auto')
  await $('testAuto').click()
  await $('probeTick').waitFor()
  await $('comparison').waitFor({timeout:45000})
  assert.ok(await $('localLab').evaluate(el=>el.scrollHeight<=el.clientHeight+1),
    'the comparison and controls must fit at 1280 × 720')
  await shot('comparison')
  const repeat=await download('repeat')
  assert.equal(repeat.requested,'auto')
  assert.deepEqual(repeat.comparisons.map(r=>r.requested),['low','auto'])
  assert.equal(repeat.comparisons[0].p95,exercise.summary.p95)
  assert.equal(repeat.comparisons[1].sceneHz,repeat.summary.sceneHz)
  assert.equal(repeat.comparisons[1].median.fire,repeat.summary.median.fire)
  await expect(page.locator('#previous tr.now')).toContainText('自动')
  await $('testReturn').click()
  await $('abandon').click()
  await $('back').click()
  await $('multi').click()
  await $('testQuality').selectOption('low')
  await $('testRaid').click()
  await $('world').waitFor()
  await expect($('world')).toHaveAttribute('data-held','ar',{timeout:60000})
  // Independent observer on an ordinary mouse input, a settled shot
  // and the acknowledged change to the active weapon. No mocked clock.
  const clicks=await page.evaluateHandle(()=>{
    const canvas=document.getElementById('world'),mag=document.getElementById('ammo')
    const times={old:canvas.dataset.shot,mag:mag.textContent}
    const watch=new MutationObserver(()=>{
      if(times.start==null)return
      const ms=performance.now()-times.start
      if(times.hud==null && mag.textContent!==times.mag)times.hud=ms
      if(times.frame==null && canvas.dataset.shot!==times.old)times.frame=ms
    })
    watch.observe(mag,{childList:true})
    watch.observe(canvas,{attributes:true,attributeFilter:['data-shot']})
    window.addEventListener('mousedown',e=>{if(e.target===canvas)times.start=performance.now()},{once:true,capture:true})
    return times
  })
  await page.mouse.click(628,281)
  await expect($('ammo')).toHaveText('29',{timeout:10000})
  await expect($('world')).toHaveAttribute('data-shot',/\d+/,{timeout:10000})
  await page.keyboard.press('Digit2')
  await expect($('world')).toHaveAttribute('data-held','smg',{timeout:12000})
  await page.keyboard.press('Escape')
  await $('localReport').click()
  await shot('manual')
  const manual=await download('manual')
  assert.ok(!manual.auto && !manual.range)
  await expect($('testAuto')).toBeHidden()
  await expect($('comparison')).toBeHidden()
  assert.deepEqual(manual.comparisons,[])
  const independent=await clicks.jsonValue()
  const trigger=manual.inputs.find(e=>e.kind==='fire')
  console.log('observer',independent,'reported',trigger)
  assert.ok(Math.abs(independent.hud-trigger.hud)<4 && Math.abs(independent.frame-trigger.receipt)<4)
  assert.ok(manual.inputs.some(e=>e.kind==='swap'&&e.receipt>0))
  await $('testReturn').click()
  await $('abandon').click()
  await $('confirmLeave').click()
  await $('back').click()
  await $('multi').click()
  await expect($('sampleInfo')).toContainText('手动实战')
  assert.equal(await page.evaluate(()=>localStorage.getItem('tidal-lock-1')),null)
  assert.deepEqual(errors,[])
  console.log('PASS single file, offline, fixed drill, manual mouse, counters, export and separate storage')
}finally{
  await browser.close()
  if(server.listening)server.close()
}
