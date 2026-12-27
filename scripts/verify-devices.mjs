// Exercise a built site through its public controls. Sizes and touch are
// browser emulation. The numbers describe the host running this script.
import { chromium, firefox, webkit, expect } from '@playwright/test'
import config from '../playwright.config.js'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const name=config.use.browserName
const root=new URL('/',config.use.baseURL)
const dest=process.env.EVIDENCE_DIR
const cases={desktop:[1280,720,1],phone:[844,390,2],tablet:[1180,820,2],small:[568,320,2]}
const select=process.argv.slice(2)
if(!select.length)select.push(...(name==='firefox'?['desktop']:Object.keys(cases)))
if(dest)await mkdir(dest,{recursive:true})
const browser=await ({chromium,webkit,firefox})[name].launch({
  ...config.use.launchOptions,headless:!process.env.HEADED
})
console.log('Emulated windows',name,browser.version(),root.origin)
try{
  for(const id of select){
    assert.ok(Object.hasOwn(cases,id),'Unknown window '+id)
    const [width,height,dpr]=cases[id],touch=id!=='desktop',prefix=name+'-'+id
    const context=await browser.newContext({
      viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch
    })
    const page=await context.newPage()
    // The extra pass changes CSS env() only. A host renderer still runs
    // the scene, so these are hit tests, never a substitute for device FPS.
    const emulate=process.env.TIDAL_INSETS==='1' && ['phone','tablet'].includes(id)
    if(emulate)assert.equal(name,'chromium','Safe-area overrides require Chromium')
    const cdp=emulate?await context.newCDPSession(page):null
    let bounds={left:0,right:0,top:0,bottom:0}
    async function insets(portrait=false){
      if(!cdp)return
      bounds=id==='tablet'?{left:0,right:0,top:24,bottom:20}:
        portrait?{left:0,right:0,top:47,bottom:34}:{left:47,right:47,top:0,bottom:21}
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:bounds})
    }
    async function unobstructed(selector){
      if(!cdp)return
      const {count,outside,active}=await page.locator(selector).evaluateAll((nodes,b)=>{
        const active=parseFloat(getComputedStyle(document.querySelector('header')).paddingTop)
        const items=nodes.filter(n=>n.clientWidth)
        const outside=items.filter(n=>{
          const r=n.getBoundingClientRect()
          return r.left<b.left-1||r.top<b.top-1||
            r.right>innerWidth-b.right+1||r.bottom>innerHeight-b.bottom+1
        }).map(n=>[n.id||n.dataset.input,n.getBoundingClientRect().toJSON()])
        return {count:items.length,outside,active}
      },bounds)
      assert.equal(active,bounds.top)
      assert.ok(count>0,selector)
      assert.deepEqual(outside,[],prefix+' '+selector+' '+JSON.stringify(outside))
    }
    await insets()
    const errors=[]
    const shot=async stage=>{
      if(dest)await page.screenshot({path:join(dest,prefix+'-'+stage+'.jpg'),quality:92,scale:'css'})
    }
    const $=key=>page.locator('#'+key)
    const press=target=>touch ? target.tap() : target.click()
    const tap=key=>press($(key))
    const state=(key,value)=>expect($('world')).toHaveAttribute('data-'+key,value,{timeout:90000})
    const storage=()=>page.evaluate(()=>localStorage.getItem('tidal-lock-1'))
    const fits=async key=>{
      const rect=await $(key).evaluate(el=>({
        client:el.clientWidth,content:el.scrollWidth,width:el.getBoundingClientRect().width,
        viewport:innerWidth,page:document.documentElement.scrollWidth
      }))
      assert.ok(rect.client+1>=rect.content && rect.viewport+1>=Math.max(rect.page,rect.width),
        prefix+' '+key+' '+JSON.stringify(rect))
    }
    async function rotate(portrait){
      await page.setViewportSize(portrait?{width:height,height:width}:{width,height})
      await insets(portrait)
      await page.waitForFunction(p=>(innerHeight>innerWidth)===p,portrait)
    }
    async function playable(){
      await unobstructed('.hud button,#pad,#contact,#task,.vitals')
      for(const key of ['pause','weapon','aimBtn','cameraBtn','sideBtn','pad']){
        await expect($(key),key).toBeInViewport({ratio:.97})
      }
      await expect(page.locator('[data-input=fire]')).toBeInViewport({ratio:.97})
    }
    page.setDefaultTimeout(50000)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('websocket',()=>errors.push('unexpected connection'))
    page.on('request',r=>{
      const url=new URL(r.url())
      if(/^https?:$/.test(url.protocol) && (r.method()!=='GET'||url.origin!==root.origin)){
        errors.push('unexpected '+r.method()+' '+url.pathname)
      }
    })
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
    try{
      console.log(prefix,'start')
      const lobby=await page.goto(root.href)
      assert.equal(lobby.status(),200)
      const hash=createHash('sha256').update(await lobby.body()).digest('hex')
      assert.equal(await $('localLab').count(),0)
      const pointers=await page.evaluate(()=>({
        max:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,
        any:matchMedia('(any-pointer:coarse)').matches,touch:'ontouchstart' in window
      }))
      console.log(prefix,'input',pointers)
      assert.equal(pointers.coarse||pointers.max>0,touch)
      await unobstructed('#home button')
      await tap('settings')
      await unobstructed('dialog[open]')
      await press(page.locator('label:has(#high)'))
      await expect($('high')).toBeChecked()
      await tap('done')
      const before=await storage()
      assert.equal(JSON.parse(before).quality,'high')
      await tap('settings')
      await tap('testLink')
      await page.waitForURL(new URL('check.html',root).href)
      await $('localLab').waitFor()
      await expect($('testQuality')).toHaveValue('auto')
      await fits('localLab')
      await unobstructed('#localLab,#testAuto')
      await expect($('testAuto')).toBeInViewport({ratio:.98})
      await shot('intro')
      if(touch){
        await rotate(true)
        await fits('localLab')
        await unobstructed('#localLab,#testAuto')
        await shot('upright')
        await rotate(false)
      }
      await tap('testAuto')
      await $('probeTick').waitFor({timeout:90000})
      await $('testResult').waitFor({timeout:90000})
      await expect($('testAuto')).toBeInViewport({ratio:.98})
      await shot('result')
      await fits('localLab')
      await unobstructed('#localLab,#testAuto')
      const blob=page.waitForEvent('download')
      await tap('saveSample')
      const raw=await readFile(await (await blob).path(),'utf8')
      if(dest)await writeFile(join(dest,prefix+'.json'),raw)
      const record=JSON.parse(raw)
      const {base,auto,range,activeMs,requested,resolution,buffer,thread,software,compat,summary,inputs,gaps}=record
      console.log(prefix,JSON.stringify({width,height,dpr,buffer,thread,software,compat,activeMs,summary}))
      assert.equal(hash,base)
      assert.ok(auto && range && !record.interrupted && !record.resized && activeMs>=18000)
      assert.deepEqual(resolution,[width,height])
      assert.equal(record.dpr,dpr)
      assert.equal(requested,'auto')
      assert.equal(typeof software,'boolean')
      assert.equal(typeof compat,'boolean')
      assert.ok(!software || !compat)
      assert.ok(buffer.every(x=>x>0) && gaps.length>0)
      assert.equal(summary.p95,gaps.map(r=>r[1]).sort((a,b)=>a-b)[Math.ceil(.95*gaps.length)-1])
      assert.equal(summary.over50,gaps.filter(g=>g[1]>50).length)
      assert.doesNotMatch(raw,/userAgent|SwiftShader|llvmpipe|Apple GPU|WebGL.*Renderer|GeForce/i)
      for(const key of ['fire','aim','turn','swap'])assert.ok(inputs.some(e=>e.kind===key),key)
      assert.ok(inputs.some(e=>e.kind==='fire' && e.hud>=0 && e.receipt>0))
      await expect($('sceneRate')).toHaveText(String(summary.sceneHz))
      await expect($('gapValue')).toHaveText(summary.p95+' ms')
      await expect($('sampleInfo')).toContainText(software?'软件绘制':compat?'兼容绘制':'WebGL 2')
      await expect($('sampleSize')).toContainText('场景 '+buffer.join(' × ')+' px')
      await expect(page.locator('#receipts tr')).toHaveCount(inputs.length)
      if(touch){
        await rotate(true)
        await fits('localLab')
        await unobstructed('#localLab,#testAuto')
        await shot('report')
        await rotate(false)
      }
      await tap('testReturn')
      await tap('abandon')
      await tap('back')
      await $('home').waitFor()
      await shot('lobby')
      assert.equal(await storage(),before)
      await tap('multi')
      await $('testResult').waitFor()
      await tap('testReturn')
      await tap('hall')
      await page.waitForURL(root.href)
      assert.equal(await storage(),before)
      await tap('settings')
      await expect($('high')).toBeChecked()
      await press(page.locator('label:has(#auto)'))
      await tap('done')
      if(touch){
        // Use the normal lobby and training range. Rotate with a real
        // WebGL scene active and complete a shot after the resize.
        await tap('deployPlan')
        await unobstructed('dialog[open],#tryGun')
        await press(page.locator('#kitForm label:has(input[value=smg])'))
        await tap('tryGun')
        await state('held','smg')
        await state('camera','first')
        await tap('cameraBtn')
        await state('camera','shoulder')
        await playable()
        await tap('sideBtn')
        await expect($('cameraLabel')).toHaveText('左肩')
        await page.waitForFunction(()=>document.querySelector('#world').framing?.side===-1)
        await shot('left')
        await rotate(true)
        await playable()
        await tap('weapon')
        await state('held','sr')
        await shot('vertical')
        await rotate(false)
        await playable()
        await tap('aimBtn')
        await state('camera','scope')
        await playable()
        await shot('scope')
        await press(page.locator('[data-input=fire]'))
        await expect($('ammo')).toHaveText('4')
        await expect($('message')).toContainText('击倒')
        await tap('pause')
        await expect(page.locator('.touchGuide')).toBeVisible()
        await expect(page.locator('.gestures svg')).toHaveCount(5)
        await unobstructed('.pauseActions button')
        await expect($('resume')).toBeInViewport({ratio:.98})
        await expect($('abandon')).toBeInViewport({ratio:.98})
        await shot('pause')
        await tap('abandon')
        await tap('back')
        await $('home').waitFor()
      }
      assert.deepEqual(errors,[])
      if(cdp)console.log('Safe area + rotation verified',prefix)
      console.log('PASS',prefix,'probe, download, separate storage, lobby'+(touch?', touch, rotation and shot':''))
    }catch(err){
      console.error(prefix,errors)
      await shot('failed').catch(()=>{})
      throw err
    }finally{await context.close()}
  }
}finally{await browser.close()}
