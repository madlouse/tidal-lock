// Verify the offline film, seek targets and the action map in a real decoder.
import {chromium} from '@playwright/test'
import {existsSync} from 'node:fs'
import {readFile, mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const data=await readFile(process.argv[2]||'formation.html')
const out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const server=createServer((req,res)=>{
  if(req.url!=='/'){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Connection':'close'})
  res.end(data)
})
let browser
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port+'/'
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH ||
    (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==origin)errors.push(r.url())})
  await page.goto(origin)
  await new Promise(resolve=>server.close(resolve))
  await page.context().setOffline(true)
  const state=()=>page.evaluate(()=>['seek','orders','eyes','life'].map(id=>{
    const el=document.getElementById(id)
    return Number(el.value||el.textContent)
  }))
  await page.waitForFunction(()=>{
    const v=document.querySelector('video')
    return !v.seeking && v.videoWidth===960 && v.readyState>=2 && v.currentTime>=8
  })
  assert.deepEqual(await state(),[510,3,3,77])
  const size=await page.locator('video').evaluate(v=>[v.duration,v.videoWidth,v.videoHeight])
  assert.deepEqual(size,[11,960,540])
  for(const width of [1280,844,390,320]){
    await page.setViewportSize({width,height:width===844?390:850})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
    if(out)await page.screenshot({path:join(out,'formation-'+width+'.png'),fullPage:true})
  }
  console.log('PASS 960×540 film. No horizontal overflow at 1280, 844, 390 or 320 px.')
  await page.setViewportSize({width:1100,height:840})
  const buttons=page.locator('nav button')
  assert.equal(await buttons.count(),6)
  for(const [index,expected] of [[301,3,1,100],[308,3,2,100],[437,3,3,100],[451,3,3,93],[510,3,3,77],[572,3,3,52]].entries()){
    await page.evaluate(()=>{
      const v=document.querySelector('video')
      window.presented=null
      v.requestVideoFrameCallback((_,info)=>{window.presented=info.mediaTime})
    })
    await buttons.nth(index).click()
    await page.waitForFunction(()=>window.presented!=null)
    const presented=await page.evaluate(()=>Math.round(window.presented*30)+270)
    assert.equal(presented,expected[0])
    assert.deepEqual(await state(),expected)
    assert.equal(await page.locator('#lines line').evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).display!=='none').length),expected[2])
    console.log('PASS decoded step',presented,'orders, sight, hp',expected.slice(1))
  }
  assert.deepEqual(await page.locator('.rounds').allTextContents(),['0 发','4 发','6 发'])
  await page.click('#prev')
  assert.equal((await state())[0],571)
  await page.keyboard.press('ArrowRight')
  assert.equal((await state())[0],572)
  await page.click('#next')
  assert.equal((await state())[0],573)
  for(const rate of [.5,.25,1]){
    await page.click('#rate')
    assert.equal(await page.locator('video').evaluate(v=>v.playbackRate),rate)
  }
  await page.click('#restart')
  await page.waitForFunction(()=>document.getElementById('seek').valueAsNumber>274)
  await page.click('#play')
  assert.ok(await page.locator('video').evaluate(v=>v.paused))
  const [first]=await state()
  assert.ok(first<301)
  await page.locator('#seek').focus()
  await page.keyboard.press('End')
  assert.deepEqual(await state(),[599,3,3,43])
  await page.keyboard.press('Home')
  assert.deepEqual(await state(),[270,0,0,100])
  await page.keyboard.press('Space')
  await page.waitForFunction(()=>document.querySelector('video').ended,null,{timeout:20000})
  assert.deepEqual(await state(),[599,3,3,43])
  assert.equal(await page.isVisible('#failure'),false)
  assert.deepEqual(errors,[])
  console.log('PASS step, speed, seek, keyboard, pause, replay and full offline playback.')
}finally{
  await browser?.close()
  if(server.listening)server.close()
}
