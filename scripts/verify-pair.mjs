// An actual keyboard lobby and an emulated touchscreen lobby, in separate
// engines. Only explicit GAME_URL targets are used, including a local preview.
import { chromium, webkit, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import config from '../playwright.config.js'
assert.ok(process.env.GAME_URL,'Set GAME_URL to a preview or an authorized live deployment.')
const {proxy}=config.use.launchOptions
const baseURL=config.use.baseURL
const out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const host=await chromium.launch({
  proxy,args:['--enable-unsafe-swiftshader'],
  executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
})
const errors=[]
const stay=process.argv.includes('--stay')
let tablet
try{
  tablet=await webkit.launch({proxy,executablePath:process.env.WEBKIT_PATH})
  console.log('Room at',new URL(baseURL).origin,'Chromium',host.version(),
    '+ WebKit',tablet.version(),'with emulated tablet input')
  const pages=await Promise.all([
    host.newPage({baseURL,viewport:{width:1280,height:720}}),
    tablet.newPage({baseURL,viewport:{width:1180,height:820},hasTouch:true,isMobile:true,deviceScaleFactor:2})
  ])
  const [a,b]=pages
  const capture=async(step)=>out&&Promise.all(pages.map((p,i)=>p.screenshot({
    path:join(out,(i?'tablet-':'desktop-')+step+'.jpg'),scale:'css',quality:94
  })))
  const press=(p,key)=>p===a?p.locator(key).click():p.locator(key).tap()
  const state=(p,key,s)=>expect(p.locator('#world')).toHaveAttribute('data-'+key,s,{timeout:60000})
  const opened=Date.now()
  const stamps=[[],[]]
  const trace=(i,...parts)=>stamps[i].push([(Date.now()-opened)/1000,...parts])
  const frames=[[],[]]
  try{
    await Promise.all(pages.map(async(p,i)=>{
      p.setDefaultTimeout(30000)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('websocket',socket=>{
        trace(i,'start')
        let first=true
        socket.on('framesent',({payload})=>{
          const {stage,type}=JSON.parse(payload)
          if(stage)trace(i,stage)
          if(first && type==='input'){first=false;trace(i,'input')}
        })
        socket.on('close',()=>trace(i,'close',frames[i].length))
        socket.on('framereceived',({payload})=>{
          const {game}=JSON.parse(payload)
          if(game){
            if(!frames[i].length || (game.time && !frames[i].at(-1).time))trace(i,'sync',game.time)
            frames[i].push(game)
          }
        })
      })
      await p.goto('/')
      assert.equal(await p.evaluate(()=>matchMedia('(pointer:coarse)').matches),!!i)
      await press(p,'#settings')
      await press(p,'label:has(#auto)')
      await press(p,'#done')
      await press(p,'#multi')
      await press(p,'#deployPlan')
      for(const option of i?['smg','third']:['sr','first'])
        await press(p,'#kitForm label:has(input[value='+option+'])')
      await press(p,'#ready')
      await expect(p.locator('#loadoutText')).toContainText('标准')
      await press(p,'#go')
    }))
    await press(a,'#create')
    await expect(a.locator('#code')).toHaveText(/^[1-9]\d{5}$/,{timeout:15000})
    await b.locator('#roomCode').fill(await a.locator('#code').innerText())
    await press(b,'#enter')
    await Promise.all([state(a,'held','sr'),state(a,'camera','first'),
      state(b,'held','smg'),state(b,'camera','shoulder')])
    console.log('Startup',JSON.stringify(stamps))
    console.log('Joined',await Promise.all(pages.map(p=>p.locator('#world').evaluate(e=>
      [e.dataset.quality,e.dataset.thread,e.dataset.software,e.dataset.compat,e.width,e.height]))))
    // The two players can act simultaneously. Do not waste the initial
    // grace period on a screen capture or serial inputs.
    await Promise.all([
      (async()=>{
        await a.keyboard.down('e')
        try{
          await expect(a.locator('#bagCount')).toHaveText('1',{timeout:12000})
        }finally{await a.keyboard.up('e')}
      })(),
      (async()=>{
        await press(b,'#sideBtn')
        await expect(b.locator('#cameraLabel')).toHaveText('左肩')
      })()
    ])
    await Promise.all([a.keyboard.press('2'),press(b,'#weapon')])
    await Promise.all([state(a,'held','smg'),state(b,'held','sr')])
    await expect(a.locator('#ammo')).toHaveText('36')
    await expect(b.locator('#ammo')).toHaveText('5')
    await expect(b.locator('#bagCount')).toHaveText('0')
    const ready=s=>s.players[0].weapon==='smg' && s.players[1].weapon==='sr' &&
      s.opened.length===1 && s.players[0].bag.length===1
    await expect.poll(()=>frames.map(side=>side.some(ready)),{timeout:5000}).toEqual([true,true])
    for(const side of frames){
      assert.ok(side.every(g=>g.difficulty==='standard'))
      assert.deepEqual(side[0].players.map(p=>p.weapon),['sr','smg'])
    }
    const [left,right]=frames.map(side=>side.find(ready))
    assert.deepEqual(left.opened,right.opened)
    assert.deepEqual(left.players.map(p=>p.bag),right.players.map(p=>p.bag))
    const value=left.players[0].value
    assert.ok(value>0)
    assert.equal(Number((await a.locator('#value').innerText()).replace(/\D/g,'')),value)
    console.log('Both report new weapons, same opened case and same loot value',value)
    console.log('Swapped at',left.time,right.time)
    await Promise.all([capture('swapped'),press(b,'#aimBtn')])
    await state(b,'camera','scope')
    await a.close()
    await expect(b.locator('#message')).toContainText('对手已离开',{timeout:9000})
    const clock=b.locator('#time')
    await expect(clock).not.toHaveText(await clock.innerText(),{timeout:6000})
    assert.ok(frames[1].some(g=>g.players[0].status==='abandoned' && g.players[1].status==='alive'))
    await press(b,'[data-input=fire]')
    await expect(b.locator('#ammo')).toHaveText('4',{timeout:6000})
    await press(b,'#pause')
    const title=b.locator('#modalTitle'),remaining=b.locator('#roomTime'),life=b.locator('#roomHealth')
    await expect(title).toContainText('在线行动')
    await expect(remaining).toHaveText(/^0[0-3]:[0-5][0-9]$/)
    await expect(life).toHaveText(/^(?:100|[1-9]\d?)$/)
    await expect(b.locator('#hp')).toBeHidden()
    await expect(b.locator('#world')).toBeVisible()
    await expect(b.locator('#aimBtn')).toBeHidden()
    const firstTime=await remaining.innerText()
    console.log('Menu at',firstTime,'HP',await life.innerText())
    const result=stay?'行动阵亡':'放弃行动'
    if(stay){
      // Room time and health keep changing even during a touch menu.
      await b.evaluate(()=>{
        const panel=document.getElementById('roomVitals')
        const life=document.getElementById('roomHealth')
        const readings=window.menuReadings=[]
        const take=()=>readings.push([Number(life.textContent),panel.classList.contains('critical')])
        take()
        new MutationObserver(take).observe(panel,{childList:true,subtree:true})
      })
      await expect(remaining).not.toHaveText(firstTime,{timeout:6000})
      await expect(remaining).toBeVisible()
      if(out)await b.screenshot({path:join(out,'tablet-active.jpg'),scale:'css',quality:94})
      await expect(title).toHaveText(result,{timeout:50000})
      const readings=await b.evaluate(()=>window.menuReadings)
      assert.ok(readings.some(([hp])=>hp>0 && hp<100))
      assert.ok(readings.every(([hp,red])=>red===(hp<35)))
      console.log('Menu damage / critical',readings)
      const last=frames[1].at(-1)
      assert.equal(last.players[1].status,'dead')
      assert.equal(last.players[1].hp,0)
      await expect(b.locator('.report')).toContainText('命中')
    }else{
      await press(b,'#abandon')
      await expect(title).toContainText('确认放弃')
      await expect(remaining).toBeVisible()
      await press(b,'#confirmLeave')
      await expect(title).toHaveText(result)
    }
    await expect(b.locator('#world')).toBeHidden()
    for(const id of ['hp','aimBtn','hint','task'])await expect(b.locator('#'+id)).toBeHidden()
    if(out)await b.screenshot({path:join(out,'tablet-result.jpg'),scale:'css',quality:94})
    await press(b,'#back')
    await b.reload()
    await expect(b.locator('#balance')).toHaveText('0')
    await press(b,'#history')
    await expect(b.locator('.entry')).toHaveCount(1)
    await expect(b.locator('.entry')).toContainText('在线')
    await expect(b.locator('.entry')).toContainText(result)
    console.log('Last session',result,'shared frames',frames.map(list=>list.length))
    assert.deepEqual(errors,[])
    console.log('PASS J4/J10. Guest stayed connected, scoped, fired once and retained a single online result after reload.')
  }catch(cause){
    console.error('Events',JSON.stringify(stamps))
    console.error('Received frames',frames.map(l=>l.length),errors)
    if(out)await Promise.allSettled(pages.map((p,i)=>p.screenshot({
      path:join(out,'failure-'+i+'.jpg'),timeout:8000,scale:'css'
    })))
    throw cause
  }
}finally{
  await Promise.allSettled([host.close(),tablet?.close()])
}
