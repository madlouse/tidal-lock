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
    // Test the space used by the third action without invoking a share
    // sheet or sending a file. This extra pass is reported separately.
    const sharing=touch && process.env.TIDAL_TEST_SHARE==='1'
    if(sharing)await page.addInitScript(()=>{
      Object.defineProperties(navigator,{
        canShare:{value:({files})=>files.length===1},
        share:{value:async({files})=>{window.testShare=await files[0].text()}}
      })
    })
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
      const {fused,gradient}=await page.evaluate(()=>{
        const {thread,software,compat}=document.querySelector('#world').dataset
        const fused=thread==='page' && (software==='true'||compat==='true')
        return {fused,gradient:getComputedStyle(document.querySelector('.hud'),'::before').display!=='none'}
      })
      assert.equal(gradient,!fused,'Exactly one edge shade on the playfield')
      await unobstructed('.hud button,#pad,#contact,#task,.vitals')
      for(const key of ['pause','weapon','aimBtn','cameraBtn','sideBtn','pad']){
        await expect($(key),key).toBeInViewport({ratio:.97})
      }
      await expect(page.locator('[data-input=fire]')).toBeInViewport({ratio:.97})
    }
    page.setDefaultTimeout(50000)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('websocket',()=>errors.push('unexpected connection'))
    let posters=0
    page.on('request',r=>{
      const url=new URL(r.url())
      if(url.pathname==='/port.webp')posters++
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
      // In a separate pass, model the missing compatibility click after
      // a fast pan. Only the browser's synthesized click is suppressed.
      // Keep the real tap, navigation, report, file and storage checks.
      const direct=touch && process.env.TIDAL_DIRECT_TAPS==='1'
      if(direct)await page.evaluate(()=>{
        window.menuClicks=[]
        window.addEventListener('touchend',event=>{
          if(event.cancelable && event.target.closest('dialog button'))event.preventDefault()
        },{passive:false})
        window.addEventListener('click',event=>{
          const button=event.target.closest('dialog button')
          if(button)window.menuClicks.push(button.id)
        },true)
      })
      await expect($('testQuality')).toHaveValue('auto')
      await fits('localLab')
      await unobstructed('#localLab,#testAuto')
      await expect($('testAuto')).toBeInViewport({ratio:.98})
      await expect($('testCloud')).toBeHidden()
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
      async function exportTrial(){
        const [file]=await Promise.all([page.waitForEvent('download'),tap('saveSample')])
        return readFile(await file.path(),'utf8')
      }
      const raw=await exportTrial()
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
      const pulls=inputs.filter(e=>e.kind==='fire')
      assert.deepEqual(pulls.map(e=>e.held),['ar','ar','smg','smg','sr','sr'])
      assert.ok(pulls.every(e=>Number.isFinite(e.hud) && e.hud>=0 && e.hud<=e.receipt && e.receipt>0))
      assert.ok(pulls[0].at-gaps[0][0]>=1209 && activeMs-gaps[0][0]>=18299)
      await expect($('sampleSize')).toContainText('首次更新 '+gaps[0][1]+' ms')
      console.log(prefix,'first update',gaps[0][1],'ammo',pulls.map(e=>e.hud).join(' '))
      await expect($('sceneRate')).toHaveText(String(summary.sceneHz))
      await expect($('gapValue')).toHaveText(summary.p95+' ms')
      await expect($('sampleInfo')).toContainText(software?'软件绘制':compat?'兼容绘制':'WebGL 2')
      await expect($('sampleSize')).toContainText('场景 '+buffer.join(' × ')+' px')
      await expect(page.locator('#receipts tr')).toHaveCount(inputs.length)
      const completed=inputs.filter(e=>e.drawn!=null)
      assert.ok(completed.length,'no WebGL completion observed')
      for(const e of completed){
        assert.equal(e.kind,'fire')
        assert.ok(e.receipt>=0 && e.drawn>=e.receipt && e.drawn<=3000)
        if(thread==='worker')assert.equal(e.drawn,e.receipt)
      }
      const ms=completed.map(e=>e.drawn).sort((a,b)=>a-b)
      assert.equal(summary.drawn,ms[Math.ceil(ms.length*.5)-1])
      console.log(prefix,'confirmed',ms.length,summary.drawn)
      await expect(page.locator('#eventInfo')).toContainText('按下到绘制确认')
      await expect($('readSample')).toHaveText('看曲线')
      await unobstructed('#readSample,#saveSample,#shareSample')
      if(sharing){
        await expect($('shareSample')).toBeInViewport({ratio:.98})
        await tap('shareSample')
        await page.waitForFunction(()=>window.testShare)
        assert.deepEqual(JSON.parse(await page.evaluate(()=>window.testShare)),record)
      }
      const reader=page.frameLocator('#readFrame')
      const cloudButton=$('testCloud')
      if(process.env.TIDAL_CLOUD==='1')await expect(cloudButton).toBeVisible()
      const paired=await cloudButton.isVisible()
      if(paired){
        await unobstructed('#testCloud,#scheme')
        await expect(cloudButton).toBeInViewport({ratio:.98})
        await tap('testCloud')
        await expect(reader.locator('#compareCloud')).toHaveAttribute('aria-pressed','true')
        await expect(reader.locator('#slotA')).toContainText('本机试射')
        await expect(reader.locator('#slotB .detail')).toContainText('云电脑')
        await expect(reader.locator('#benchRead')).toContainText('Linux 软件绘制')
        await tap('closeReader')
        await expect($('readDialog')).toBeHidden()
      }
      await tap('readSample')
      await expect(reader.locator('#slots')).toBeVisible()
      await expect(reader.locator('#slotB')).toBeHidden()
      await expect(reader.locator('#pickA option')).toHaveCount(1)
      await expect(reader.locator('#slotA')).toContainText('本机试射')
      await expect(reader.locator('#slotA dd').first()).toContainText(String(summary.sceneHz))
      await expect(reader.locator('#triggers button')).toHaveCount(inputs.filter(i=>i.kind==='fire').length)
      await unobstructed('#readDialog,#closeReader')
      await expect(reader.locator('#chart')).toBeInViewport({ratio:.87})
      await shot('trace')
      const toggle=reader.locator('#compareCloud')
      if(process.env.TIDAL_CLOUD==='1')await expect(toggle).toBeVisible()
      if(await toggle.isVisible()){
        const window=id==='small'?cases.phone:cases[id]
        const cloudSize=window.slice(0,2).join(' × ')
        const selection=reader.locator('#pickB')
        await expect(toggle).toBeInViewport({ratio:.95})
        await press(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed','true')
        await expect(selection.locator('option')).toHaveCount(4)
        await expect(reader.locator('#slotA')).toContainText('本机试射')
        await expect(reader.locator('#slotB .detail')).toContainText('云电脑')
        await expect(reader.locator('#slotB .detail')).toContainText(cloudSize)
        await expect(reader.locator('#benchRead')).toContainText('软件绘制')
        await expect(reader.locator('#source')).toContainText('6 轮')
        const spread=reader.locator('#spread')
        await expect(spread).toBeVisible()
        await expect(spread.locator('.group svg')).toHaveCount(3)
        await expect(spread.locator('.group svg').first().locator('line')).toHaveCount(9)
        await expect(reader.locator('#key')).toContainText(base+'　/　B 入口摘要　'+base)
        await expect(reader.locator('#chart')).toBeInViewport({ratio:.87})
        await shot('reference')
        const jump=reader.locator('#jumpSpread')
        await press(jump)
        await expect(spread).toBeFocused()
        await expect(spread.locator('.group')).toBeInViewport({ratio:.98})
        await shot('spread')
        await press(spread.locator('button'))
        await expect(jump).toBeFocused()
        await expect(reader.locator('#chart')).toBeInViewport({ratio:.87})
        assert.ok(await reader.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
        await press(reader.locator('#triggers button').last())
        await expect(reader.locator('#response>div')).toHaveCount(2)
        await selection.selectOption({index:window===cases.desktop?2:1})
        await expect(reader.locator('#slotB .detail')).not.toContainText(cloudSize)
        await reader.locator('#pickA').selectOption({index:window===cases.desktop?1:2})
        await expect(spread).toBeHidden()
        await expect(reader.locator('#benchRead')).toContainText('1280 × 720')
        await expect(reader.locator('#benchRead')).toContainText('844 × 390')
        await expect(reader.locator('#source')).toContainText('模拟窗口')
        await press(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed','false')
        await expect(reader.locator('#slotB')).toBeHidden()
        await expect(reader.locator('#pickA option')).toHaveCount(1)
        await reader.locator('#files').setInputFiles({name:'local.json',mimeType:'application/json',buffer:Buffer.from(raw)})
        await expect(reader.locator('#slotB')).toContainText('本地导入')
        await press(toggle)
        await expect(reader.locator('#slotB .detail')).toContainText('云电脑')
        await press(toggle)
        await expect(reader.locator('#slotB')).toContainText('本地导入')
        console.log(prefix,'same-build cloud overlay and import restore',cloudSize)
      }
      const excess=await reader.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth)
      assert.ok(excess<=1,'overflow '+excess)
      await press(reader.locator('#triggers button').last())
      await expect(reader.locator('#triggers button').last()).toHaveAttribute('aria-pressed','true')
      await tap('closeReader')
      await expect($('readDialog')).toBeHidden()
      if(touch){
        await rotate(true)
        await fits('localLab')
        await unobstructed('#localLab,#testAuto')
        await expect($('testReturn')).toBeInViewport({ratio:.97})
        if(sharing){
          await unobstructed('#readSample,#saveSample,#shareSample')
          await expect($('shareSample')).toBeInViewport({ratio:.98})
        }
        await shot('report')
        await rotate(false)
      }
      await tap('testReturn')
      await expect($('localLab')).toBeHidden()
      await expect($('resume')).toBeVisible()
      await expect($('localReport')).toBeInViewport({ratio:.98})
      await expect($('abandon')).toBeInViewport({ratio:.98})
      await unobstructed('#localReport,#abandon,#resume')
      await shot('test-pause')
      if(touch && name==='chromium'){
        // Continue after the automatic trial. A vertical pan used to be
        // invisible to the timing page. No game state is injected.
        const touchSession=cdp||await context.newCDPSession(page)
        await tap('resume')
        await expect($('modal')).toBeHidden()
        const turn=await $('world').evaluate(el=>el.framing?.turn??0)
        const touchAt=(type,y)=>touchSession.send('Input.dispatchTouchEvent',{type,
          touchPoints:y==null?[]:[{x:Math.round(width*.55),y:Math.round(height*y),id:1}]})
        await touchAt('touchStart',.52)
        await touchAt('touchMove',.41)
        await touchAt('touchMove',.37)
        await touchAt('touchEnd')
        await page.waitForFunction(n=>document.querySelector('#world').framing?.turn>n,turn)
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
        await tap('pause')
        await expect($('resume')).toBeVisible()
        const remaining=await $('time').textContent()
        await tap('localReport')
        await expect($('localLab')).toBeVisible()
        await expect($('readSample')).toBeHidden()
        await expect($('testCloud')).toBeHidden()
        const live=JSON.parse(await exportTrial())
        const extra=live.inputs.slice(inputs.length)
        assert.ok(live.resumed && extra.length===1 && extra[0].kind==='turn' && extra[0].receipt>0,JSON.stringify(extra))
        assert.ok(!/clientX|clientY|pointerId|yaw|pitch/.test(JSON.stringify(live)))
        console.log(prefix,'manual vertical swipe confirmed',extra[0].receipt)
        await tap('testReturn')
        await expect($('localLab')).toBeHidden()
        await expect($('abandon')).toBeVisible()
        await expect($('time')).toHaveText(remaining)
        // A real pan can suppress a subsequent tap's compatibility click.
        // Check both directions before leaving the range. Use the unchanged
        // button coordinates and vary the delay after the camera has moved.
        const cycles=Number(process.env.TIDAL_TOUCH_CYCLES??0)
        assert.ok(Number.isInteger(cycles) && cycles>=0 && cycles<=14)
        for(let i=0;i<cycles;i++){
          await tap('resume')
          await expect($('modal')).toBeHidden()
          const prev=await $('world').evaluate(el=>el.framing?.turn??0)
          const offset=(i%2?-1:1)*.134
          await touchAt('touchStart',.5)
          await touchAt('touchMove',.5+offset*.61)
          await touchAt('touchMove',.5+offset)
          await touchAt('touchEnd')
          await page.waitForFunction(n=>document.querySelector('#world').framing?.turn>n,prev)
          await page.evaluate(async n=>{
            for(let j=0;j<n;j++)await new Promise(done=>requestAnimationFrame(()=>done()))
          },i===0?2:[0,1,2,4][i%4])
          await tap('pause')
          await expect($('resume')).toBeVisible()
        }
        if(cycles)console.log(prefix,'continued, panned and paused again',cycles)
        if(!cdp)await touchSession.detach()
      }
      await tap('abandon')
      await expect($('back')).toBeInViewport({ratio:.97})
      await expect($('localReport')).toBeInViewport({ratio:.98})
      await shot('test-end')
      // Revalidate neither the poster nor a CSS fallback on return.
      // The response can land after the empty lobby is already visible.
      const beforeBack=posters
      const port=$('port')
      assert.ok(await port.evaluate(img=>img.complete && img.naturalWidth>0))
      await tap('back')
      await $('home').waitFor()
      await shot('lobby')
      await expect(port).toBeVisible()
      assert.ok(await port.evaluate(img=>img.complete && img.naturalWidth>0))
      assert.equal(posters,beforeBack,'Returned lobby had to request its poster again')
      assert.equal(await storage(),before)
      if(direct){
        const clicks=await page.evaluate(()=>window.menuClicks)
        // Starting the fixed run also commits its settings and launches
        // the range. Count these two programmatic clicks separately.
        const expected=['testAuto','done','tryGun','saveSample',...(sharing?['shareSample']:[]),
          ...(paired?['testCloud','closeReader']:[]),'readSample','closeReader','testReturn']
        if(name==='chromium'){
          expected.push('resume','localReport','saveSample','testReturn')
          for(let i=0;i<Number(process.env.TIDAL_TOUCH_CYCLES??0);i++)expected.push('resume')
        }
        expected.push('abandon','back')
        assert.deepEqual(clicks,expected)
        console.log(prefix,'dialog taps without compatibility clicks',clicks.length-2)
      }
      await tap('multi')
      await $('testResult').waitFor()
      await unobstructed('#testTitle,#scheme,#testAuto,#testReturn,#testCloud')
      const exits=page.locator('#testResult #testExit')
      await expect(exits.locator('a')).toHaveCount(2)
      await exits.scrollIntoViewIfNeeded()
      await unobstructed('#testResult #testExit a')
      assert.ok(await exits.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await tap('testReturn')
      assert.equal(posters,beforeBack,'Reopened report revalidated the lobby poster')
      await tap('hall')
      // Some WebKit ports defer the top-level load event on a return
      // navigation, even after the lobby has bound its controls. Check
      // content readiness directly, including the mark and title font.
      await page.waitForURL(root.href,{waitUntil:'domcontentloaded'})
      await page.waitForFunction(()=>document.querySelector('#sound')?.hasAttribute('aria-pressed') &&
        typeof document.querySelector('#settings')?.onclick==='function' &&
        document.querySelector('header img')?.naturalWidth>0 && document.fonts.status==='loaded' &&
        document.fonts.check('900 24px Tide'))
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
        const path=await $('world').evaluate(c=>[c.width,c.height,c.dataset.software,c.dataset.compat])
        await expect($('raidQuality')).toContainText(path.slice(0,2).join(' × '))
        await expect($('raidQuality')).toContainText(path[2]==='true'?'软件绘制':path[3]==='true'?'兼容绘制':'WebGL 2')
        await expect($('scenePace')).toBeVisible()
        await expect($('scenePace')).toHaveText(/^(场景更新样本不足|近 [\d.]+ 秒 · 场景 [\d.]+ 次\/秒 最长间隔 \d+ ms)$/)
        await expect(page.locator('.gestures svg')).toHaveCount(5)
        await unobstructed('.pauseActions button')
        await expect($('resume')).toBeInViewport({ratio:.98})
        await expect($('abandon')).toBeInViewport({ratio:.98})
        await shot('pause')
        if(name==='webkit'){
          // WebKit can drive taps without a Chromium debugging session.
          await tap('resume')
          await expect($('modal')).toBeHidden()
          await tap('pause')
          await expect($('resume')).toBeVisible()
        }
        // A real resize can happen while *both* thumbs are still down.
        // Use Chromium's multi-contact input on the running range, check a
        // live timer as well as the stopped controls, then take another shot.
        if(name==='chromium'){
          const session=cdp||await context.newCDPSession(page)
          const point=async(el,id)=>{
            const box=await el.boundingBox()
            assert.ok(box)
            return {id,x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)}
          }
          const contact=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
          await tap('resume')
          await tap('weapon')
          await state('held','ar')
          await expect($('ammo')).toHaveText('30')
          await state('motion','still')
          const trigger=page.locator('[data-input=fire]')
          const pad=await point($('pad'),1),fire=await point(trigger,2)
          const walk={...pad,y:pad.y-21}
          await contact('touchStart',pad)
          await contact('touchMove',walk)
          await contact('touchStart',walk,fire)
          await state('motion','moving')
          await expect($('ammo')).not.toHaveText('30')
          await rotate(true)
          await state('motion','still')
          await expect($('pad')).not.toHaveClass(/outer/)
          await contact('touchCancel')
          const left=Number(await $('ammo').innerText())
          assert.ok(left>0 && left<30)
          const clock=await $('time').innerText()
          await expect($('time')).not.toHaveText(clock)
          await expect($('ammo')).toHaveText(String(left))
          await shot('released')
          await trigger.tap()
          await expect($('ammo')).toHaveText(String(left-1))
          await rotate(false)
          await playable()
          await tap('pause')
          if(!cdp)await session.detach()
          console.log(prefix,'turned mid-burst, stopped both inputs, tapped again',left,left-1)
        }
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
