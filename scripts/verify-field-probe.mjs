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
  const onPage=process.argv.includes('--page')
  const paced=process.argv.includes('--cold')
  if(paced){
    // Delay the first new frame, leaving clocks, the game and the test page
    // unmodified. Two scheduled presses used to arrive in one callback.
    await page.addInitScript(()=>{
      const request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame
      let until,serial=0
      const waiting=new Map()
      window.requestAnimationFrame=function(fn){
        const field=document.getElementById('field')
        if(field && !field.hidden && document.getElementById('world'))until??=performance.now()+3350
        if(!until || performance.now()>=until)return request.call(window,fn)
        const id=--serial
        function check(now){
          if(now<until)waiting.set(id,request.call(window,check))
          else {waiting.delete(id);fn.call(window,now)}
        }
        waiting.set(id,request.call(window,check))
        return id
      }
      window.cancelAnimationFrame=function(id){
        cancel.call(window,waiting.get(id)??id)
        waiting.delete(id)
      }
    })
  }
  if(onPage)await page.addInitScript(()=>{
    HTMLCanvasElement.prototype.transferControlToOffscreen=undefined
  })
  page.setDefaultTimeout(60000)
  const errors=[]
  // Keep the test offline. Only emulate the file handoff, never invoke
  // the operating system's share UI or transmit a report.
  await page.addInitScript(()=>{
    Object.defineProperties(navigator,{
      canShare:{value:({files})=>window.allowFiles===true && files[0] instanceof File},
      share:{value:async({files})=>{
        if(window.failShare)throw new DOMException('dismissed',window.failShare)
        const [file]=files
        window.sharedFile={name:file.name,type:file.type,raw:await file.text()}
      }}
    })
  })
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
  // Start an independent timer before the test page installs any listeners
  // for this round. A quick trigger can update the HUD during keydown.
  const counter=await page.evaluateHandle(()=>{
    const rows=[]
    function watch(event){
      if(event.code!=='Space')return
      const mag=document.getElementById('ammo'),rounds=Number(mag.textContent)
      const started=performance.now()
      const row={rounds}
      rows.push(row)
      const change=new MutationObserver(()=>{
        if(Number(mag.textContent)>=rounds)return
        row.elapsed=performance.now()-started
        change.disconnect()
      })
      change.observe(mag,{childList:true,subtree:true,characterData:true})
      if(rows.length===6)removeEventListener('keydown',watch,true)
    }
    addEventListener('keydown',watch,true)
    return rows
  })
  await $('testQuality').selectOption('low')
  await $('testAuto').click()
  await $('world').waitFor()
  await $('probeTick').waitFor()
  await shot('exercise')
  await $('testResult').waitFor({timeout:45000})
  await expect($('shareSample')).toHaveJSProperty('hidden',true)
  await shot('auto')
  const exercise=await download('auto')
  assert.ok(exercise.auto && exercise.range && !exercise.interrupted && exercise.activeMs>=18000)
  const shots=exercise.inputs.filter(e=>e.kind==='fire')
  assert.equal(shots.length,6)
  const [first,wait]=exercise.gaps[0]
  if(paced){
    assert.ok(wait>=3200)
    await expect($('gapLegend')).toContainText('▲ 超过')
  }
  assert.ok(shots[0].at-first>=1209 && shots[1].at-shots[0].at>=330)
  assert.ok(exercise.activeMs-first>=18299)
  await expect($('sampleSize')).toContainText('首次更新 '+wait+' ms')
  if(onPage)assert.equal(exercise.thread,'page')
  const complete=shots.filter(e=>e.drawn!=null)
  assert.ok(complete.length>0)
  if(onPage)assert.ok(complete.some(e=>e.drawn>e.receipt))
  assert.ok(complete.every(e=>e.drawn>=e.receipt && (exercise.thread!=='worker'||e.receipt===e.drawn)))
  await expect($('eventInfo')).toContainText('按下到绘制确认')
  const measured=await counter.jsonValue()
  await counter.dispose()
  assert.equal(measured.length,6)
  assert.deepEqual(shots.map(x=>x.held),['ar','ar','smg','smg','sr','sr'])
  console.log('Counter observer / report',measured.map((r,i)=>[r.elapsed,shots[i].hud]))
  for(const [i,shot] of shots.entries()){
    assert.ok(shot.receipt>0 && shot.hud>=0 && shot.hud<=shot.receipt)
    assert.ok(Math.abs(measured[i].elapsed-shot.hud)<4)
  }
  for(const k of ['turn','aim','swap'])assert.ok(exercise.inputs.some(r=>r.kind===k))
  assert.deepEqual(exercise.resolution,[1280,720])
  assert.deepEqual(exercise.buffer,[640,360])
  assert.equal(exercise.dpr,1)
  assert.equal(exercise.requested,'low')
  assert.equal(exercise.comparisons.length,1)
  await expect($('sampleSize')).toContainText('场景 640 × 360 px')
  await expect($('comparison')).toBeHidden()
  const curves=page.frameLocator('#readFrame')
  await $('readSample').click()
  await expect(curves.locator('#slotB')).toBeHidden()
  await expect(curves.locator('#slotA')).toContainText('本机试射')
  await expect(curves.locator('#compareCloud')).toBeHidden()
  await expect($('testCloud')).toBeHidden()
  await expect(curves.locator('#slotA')).toContainText('首次更新 '+wait+' ms')
  await expect(curves.locator('#pickA option')).toHaveCount(1)
  await expect(curves.locator('#triggers button')).toHaveCount(6)
  await shot('first-curve')
  if(paced){
    const scale=curves.locator('#fullScale'),hint=curves.locator('#caption')
    await expect(hint).toContainText('最长 '+wait+' ms')
    const at=await curves.locator('#cursor').inputValue()
    await scale.click()
    await expect(scale).toHaveAttribute('aria-pressed','true')
    await expect(hint).not.toContainText('▲')
    await expect(curves.locator('#cursor')).toHaveValue(at)
    await shot('full-curve')
    await scale.click()
    await expect(hint).toContainText('▲')
  }
  await curves.locator('#jump').click()
  await expect(curves.locator('#readings')).toBeInViewport()
  await curves.locator('#files').setInputFiles({
    name:'probe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exercise))
  })
  await expect(curves.locator('#pickA option')).toHaveCount(2)
  await expect(curves.locator('#slotB')).toContainText('本地导入')
  await expect(curves.locator('#triggers button')).toHaveCount(6)
  await page.evaluate(()=>{window.allowFiles=true})
  await $('closeReader').click()
  await $('testQuality').selectOption('auto')
  await $('testAuto').click()
  await $('probeTick').waitFor()
  await $('comparison').waitFor({timeout:45000})
  assert.ok(await $('localLab').evaluate(el=>el.scrollHeight<=el.clientHeight+1),
    'the comparison and controls must fit at 1280 × 720')
  await shot('comparison')
  const repeat=await download('repeat')
  await expect($('shareSample')).toBeVisible()
  const tip=await $('shareTip').textContent()
  await page.evaluate(()=>{window.failShare='AbortError'})
  await $('shareSample').click()
  await expect($('shareTip')).toHaveText(tip)
  assert.equal(await page.evaluate(()=>window.sharedFile),undefined)
  await page.evaluate(()=>{window.failShare='NotAllowedError'})
  await $('shareSample').click()
  await expect($('shareTip')).toContainText('保存到本机')
  await page.evaluate(()=>{window.failShare=null})
  await $('shareSample').click()
  await page.waitForFunction(()=>!!window.sharedFile)
  const shared=await page.evaluate(()=>window.sharedFile)
  assert.match(shared.name,/^Tidal-Lock-1280x720-auto-.*[.]json$/)
  assert.equal(shared.type,'application/json')
  assert.deepEqual(JSON.parse(shared.raw),repeat)
  assert.equal(repeat.requested,'auto')
  assert.deepEqual(repeat.comparisons.map(r=>r.requested),['low','auto'])
  assert.equal(repeat.comparisons[0].p95,exercise.summary.p95)
  assert.equal(repeat.comparisons[1].sceneHz,repeat.summary.sceneHz)
  assert.equal(repeat.comparisons[1].median.fire,repeat.summary.median.fire)
  await expect(page.locator('#previous tr.now')).toContainText('自动')
  await expect($('readSample')).toHaveText('对比')
  await $('readSample').click()
  await expect(curves.locator('#slotB')).toBeVisible()
  await expect(curves.locator('#pickA option')).toHaveCount(2)
  await expect(curves.locator('#pickA')).toHaveValue('0')
  await expect(curves.locator('#pickB')).toHaveValue('1')
  await expect(curves.locator('#slotA dd').first()).toContainText(String(exercise.summary.sceneHz))
  await expect(curves.locator('#slotB dd').first()).toContainText(String(repeat.summary.sceneHz))
  await shot('two-curves')
  await $('closeReader').click()
  await $('testReturn').click()
  await $('abandon').click()
  await $('back').click()
  await $('multi').click()
  await $('testQuality').selectOption('low')
  await $('testRaid').click()
  await $('world').waitFor()
  await expect($('world')).toHaveAttribute('data-held','ar',{timeout:60000})
  // A right drag before pointer lock pans vertically. Idle mouse movement
  // must not create a turn. Multiple events must form a single sample.
  await page.mouse.move(632,295)
  await page.mouse.down({button:'right'})
  await page.mouse.move(632,360,{steps:3})
  await page.mouse.up({button:'right'})
  await page.waitForFunction(()=>document.querySelector('#world').framing?.turn>=1)
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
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
  // A real pointer lock may be unavailable. Exercise the locked branch
  // only where the host granted it.
  const lockSerial=await $('world').evaluate(el=>document.pointerLockElement===el?el.framing.turn:null)
  if(lockSerial!=null){
    await page.waitForTimeout(330)
    await page.mouse.move(713,282)
    await page.waitForFunction(s=>document.querySelector('#world').framing?.turn>s,lockSerial)
  }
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
  const turns=manual.inputs.filter(e=>e.kind==='turn')
  assert.equal(turns.length,lockSerial==null?1:2)
  assert.ok(turns.every(r=>r.receipt>0))
  assert.ok(!/clientX|clientY|pointerId|yaw|pitch/.test(JSON.stringify(manual)))
  console.log('Recorded mouse gestures',turns.length,'pointer lock',lockSerial!=null)
  await expect($('readSample')).toHaveText('看曲线')
  await $('readSample').click()
  await expect(curves.locator('#slotA')).toContainText('本机实战')
  await expect(curves.locator('#slotB')).toBeHidden()
  await expect(curves.locator('#pickA option')).toHaveCount(1)
  await expect(curves.locator('#triggers button')).toHaveCount(1)
  const peak=manual.gaps.slice(1).reduce((a,b)=>b[1]>a[1]?b:a)
  const jump=curves.locator('#peaks button')
  await expect(jump).toHaveCount(1)
  await expect(jump).toHaveAttribute('aria-pressed','true')
  await expect(jump).toContainText(peak[1]+' ms')
  await curves.locator('#triggers button').click()
  await jump.click()
  await expect(curves.locator('#cursor')).toHaveValue(String(peak[0]))
  await shot('gap')
  await $('closeReader').click()
  await $('testReturn').click()
  await $('resume').click()
  await page.waitForTimeout(750)
  await page.keyboard.press('Escape')
  await $('localReport').click()
  const again=await download('again')
  assert.equal(again.breaks.length,1)
  assert.equal(again.breaks[0][0],manual.gaps.length)
  await $('readSample').click()
  await expect(curves.locator('#pickA option')).toHaveCount(1)
  await expect(curves.locator('#flags')).toContainText('扣除暂停')
  await $('closeReader').click()
  await $('testReturn').click()
  await $('abandon').click()
  await $('confirmLeave').click()
  await $('again').click()
  await expect($('world')).toHaveAttribute('data-requested','low',{timeout:60000})
  await page.waitForTimeout(850)
  await page.keyboard.press('Escape')
  await $('localReport').click()
  const replay=await download('replay')
  assert.equal(replay.requested,'low')
  assert.equal(replay.entryMs,null)
  assert.equal(replay.inputs.length,0)
  await $('readSample').click()
  await expect(curves.locator('#peaks button')).toHaveCount(1)
  await expect(curves.locator('#shots')).toBeHidden()
  await expect(curves.locator('#triggerKey')).toBeHidden()
  await $('closeReader').click()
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
