// Decode the four linked chapters offline. Compare every per-shot seek with
// the frame delivered by the media pipeline, not only the scrubber value.
import {chromium} from '@playwright/test'
import {existsSync} from 'node:fs'
import {readFile, mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'

const data=await readFile(process.argv[2]||'Tidal-Lock-review.html')
const {shots,frames,chapters,labels,scaledFrom}=JSON.parse(await readFile(
  join(dirname(process.argv[2]||'Tidal-Lock-review.html'),'review.json')))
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
  page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url().split('#')[0]!==origin)errors.push(r.url())})
  page.setDefaultTimeout(90000)
  const entry=chapters.find(c=>c.name==='pressure').first+127
  await page.addInitScript(()=>{
    window.addEventListener('DOMContentLoaded',()=>{
      const film=document.querySelector('video')
      const seen=(_,info)=>{
        window.displayed=Math.round(info.mediaTime*30)
        film.requestVideoFrameCallback(seen)
      }
      film.requestVideoFrameCallback(seen)
    })
  })
  await page.goto(origin+'#pressure/127')
  await new Promise(resolve=>server.close(resolve))
  await page.context().setOffline(true)

  const film=page.locator('video')
  await page.waitForFunction(()=>{
    const v=document.querySelector('video')
    return v.error || v.readyState>=2
  })
  assert.equal(await film.evaluate(v=>v.error?.message??null),null)
  const decoded=await film.evaluate(v=>[v.videoWidth,v.videoHeight,Math.round(v.duration*30)])
  for(const {name,stats:{capture}} of chapters){
    const {width,height,dpr=1}=capture
    const original=[width*dpr,height*dpr]
    if(scaledFrom)assert.deepEqual(scaledFrom,original)
    assert.deepEqual(decoded,[...(scaledFrom?[960,540]:original),frames.length],name+' frame size or count')
  }
  assert.equal(chapters.length,4)
  const state=()=>page.evaluate(()=>{
    const pick=k=>document.getElementById(k)
    return [+pick('seek').value,pick('weapon').textContent,Number(pick('hp').textContent),
      pick('pose').textContent,pick('action').textContent,pick('hurt').classList.contains('on'),
      pick('whiz').classList.contains('on'),pick('ammo').textContent]
  })
  await page.waitForFunction(entry=>{
    const v=document.querySelector('video')
    return v.paused&&!v.seeking&&window.displayed===entry
  },entry)
  assert.equal((await state())[0],entry)
  console.log('cold link, paused on decoded frame',entry)
  let current=entry
  async function verify(n,seek){
    assert.notEqual(current,n,'seek requires a frame change')
    await page.evaluate(()=>{
      const v=document.querySelector('video')
      window.decoded=null
      v.requestVideoFrameCallback((_,data)=>{window.decoded=Math.round(data.mediaTime*30)})
    })
    await seek()
    await page.waitForFunction(()=>window.decoded!=null && !document.querySelector('video').seeking)
    assert.equal(await page.evaluate(()=>window.decoded),n,'decoded frame for '+n)
    current=n
    const f=frames[n]
    assert.deepEqual(await state(),[n,labels[f.id],f.hp,f.pose,f.verb,f.hurt,f.whiz,f.mag+' / '+f.reserve])
  }
  const chaptersUI=page.locator('nav button'),strip=page.locator('#events button')
  await verify(chapters[1].first,()=>page.keyboard.press('2'))
  for(const [i,c] of chapters.entries()){
    await verify(c.first,()=>chaptersUI.nth(i).click())
    const group=shots.filter(s=>s.n>=c.first&&s.n<c.first+c.length)
    assert.equal(await strip.count(),group.length)
    assert.equal(await page.locator('#where').textContent(),'尚未开火')
    for(const [j,shot] of group.entries()){
      await verify(shot.n,()=>strip.nth(j).click())
      assert.equal(await page.locator('#power').textContent(),shot.damage?shot.damage+' 伤害':'')
      if(shot.target)assert.ok((await page.locator('#where').textContent()).includes(shot.target))
      assert.equal(await strip.nth(j).getAttribute('aria-current'),'true')
    }
    console.log('decoded',c.name,group.length,'shot links')
  }
  // Links from the offline booklet use a segment-local frame number.
  for(const [i,j] of [[0,78],[1,82],[2,127],[3,31]]){
    const c=chapters[i]
    await verify(c.first+j,()=>page.evaluate(hash=>{location.hash=hash},'#'+c.name+'/'+j))
    assert.ok(await film.evaluate(v=>v.paused))
  }
  for(const hash of ['#deck/225','#boarding/-1','#unknown/19','#pressure/1junk','#lookout/176','#deck/1.2','#deck/1/2']){
    await page.evaluate(hash=>new Promise(resolve=>{
      addEventListener('hashchange',()=>requestAnimationFrame(()=>resolve()),{once:true})
      location.hash=hash
    }),hash)
    assert.equal((await state())[0],current)
  }
  console.log('PASS local frame bookmarks and invalid bookmark handling')
  await verify(shots.at(-1).n,()=>strip.last().click())
  const before=shots.at(-2).n,after=shots.at(-1).n
  await verify(before,()=>page.click('#prevShot'))
  await verify(after,()=>page.click('#nextShot'))
  await verify(after-1,()=>page.click('#back'))
  await verify(after,()=>page.keyboard.press('ArrowRight'))
  await verify(after+1,()=>page.click('#next'))
  await verify(after,()=>page.keyboard.press('ArrowLeft'))
  const cross=frames.findIndex(f=>f.whiz&&f.hurt)
  assert.ok(cross>=0)
  await verify(cross,()=>page.locator('#seek').fill(String(cross)))
  for(const width of [1440,1024,880,844,390,320]){
    await page.setViewportSize({width,height:width===844?390:900})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'width '+width)
    if(out)await page.screenshot({path:join(out,'fight-'+width+'.png'),fullPage:true})
  }
  await page.keyboard.press('f')
  assert.equal(await page.getByRole('button',{name:'缩回'}).count(),1)
  for(const [width,height] of [[320,548],[390,844],[568,320],[844,390],[880,540],[1280,720],[1536,864]]){
    await page.setViewportSize({width,height})
    const fits=await page.evaluate(()=>{
      const stage=document.querySelector('#stage').getBoundingClientRect()
      const controls=document.querySelector('.controls').getBoundingClientRect()
      return [...document.querySelectorAll('#stage,.controls > *,#seek')].every(e=>{
        const r=e.getBoundingClientRect()
        return r.left>=-.2 && r.top>=-.2 && r.right<=innerWidth+.2 && r.bottom<=innerHeight+.2
      }) && (controls.top>=stage.bottom||controls.left>=stage.right) &&
        Math.abs(stage.width/stage.height-16/9)<.01 && stage.width>290
    })
    assert.ok(fits,'film and controls must fit '+width+'x'+height)
    if(out && [320,844,1280].includes(width))await page.screenshot({path:join(out,'wide-'+width+'.png')})
  }
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#expand').getAttribute('aria-pressed'),'false')
  await page.setViewportSize({width:1280,height:880})
  // Keep the crop fixed across consecutive decoded frames. Panning
  // must not toggle playback, seek the video or pull its edges into view.
  const stage=page.locator('#stage')
  await page.click('#zoom')
  const rect=await stage.boundingBox()
  const clip=()=>film.evaluate(v=>{
    const r=v.getBoundingClientRect(),box=v.parentElement.getBoundingClientRect()
    return [r.width/box.width,(box.left-r.left)/box.width,(box.top-r.top)/box.height,v.paused]
  })
  assert.deepEqual(await clip(),[2,.5,.5,true])
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+rect.width*.26,y-rect.height*.2,{steps:4})
  await page.mouse.up()
  const cropped=await clip()
  assert.ok(cropped[1]>.22 && cropped[1]<.26 && cropped[2]>.68 && cropped[2]<.72 && cropped[3])
  await verify(cross+1,()=>page.keyboard.press('ArrowRight'))
  assert.deepEqual(await clip(),cropped)
  if(out)await page.screenshot({path:join(out,'fight-zoom.png'),fullPage:true})
  await page.keyboard.press('Shift+ArrowLeft')
  assert.ok((await clip())[1]<cropped[1])
  await page.click('#expand')
  assert.equal(await page.locator('#stage').getAttribute('class'),'zoomed')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#expand').getAttribute('aria-pressed'),'true')
  await page.click('#expand')
  assert.deepEqual(await clip(),[1,0,0,true])
  await verify(cross,()=>page.keyboard.press('ArrowLeft'))
  for(const rate of [.25,.5,1]){
    await page.selectOption('#speed',String(rate))
    assert.equal(await film.evaluate(v=>v.playbackRate),rate)
  }
  await page.click('#sound')
  assert.ok(await film.evaluate(v=>v.muted))
  await page.keyboard.press('m')
  assert.equal(await film.evaluate(v=>v.muted),false)
  await verify(0,()=>page.keyboard.press('1'))
  const quality=()=>film.evaluate(v=>{
    const q=v.getVideoPlaybackQuality()
    return [q.totalVideoFrames,q.droppedVideoFrames]
  })
  const [framesBefore,dropsBefore]=await quality()
  await page.click('#play')
  await page.waitForFunction(()=>document.querySelector('video').ended)
  assert.equal((await state())[0],frames.length-1)
  const [total,dropped]=await quality()
  console.log('1x playback excluding seeks',{total:total-framesBefore,dropped:dropped-dropsBefore,
    seconds:await film.evaluate(v=>v.duration)})
  await page.click('#play')
  await page.waitForFunction(()=>+document.querySelector('#seek').value>0 &&
    +document.querySelector('#seek').value<45)
  await page.keyboard.press('Space')
  assert.ok(await film.evaluate(v=>v.paused))
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('#status').textContent(),'')
  console.log('PASS chapter controls, enlarged film, fixed crop and pan, exact frame seeks, mobile widths, mute, speed, playback, restart')
}finally{
  server.close()
  await browser?.close()
}
