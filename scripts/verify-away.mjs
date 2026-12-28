// Run one instance per machine. The host publishes a short-lived code in its
// evidence directory. The guest plays via the same multitouch controls as a phone.
// Observe room state for assertions, but use only the normal UI for input.
import {chromium,expect} from '@playwright/test'
import config from '../playwright.config.js'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
assert.ok(process.env.GAME_URL,'Set GAME_URL to a local preview or an authorized deployment.')
assert.equal(config.use.browserName,'chromium')
const id=process.argv[2],out=process.env.EVIDENCE_DIR,host=id==='host'
assert.ok(out && (host || /^[1-9][0-9]{5}$/.test(id)), 'Set EVIDENCE_DIR and specify host or the room code.')
await mkdir(out,{recursive:true})
const baseURL=config.use.baseURL
const browser=await chromium.launch(config.use.launchOptions)
const t=Date.now(),snap=[],errors=[]
let first
const page=await browser.newPage({baseURL,...(host?{viewport:{width:1280,height:720}}:{viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2})})
page.setDefaultTimeout(18000)
const shot=key=>page.screenshot({path:join(out,key+'.jpg'),quality:96,scale:'css',timeout:5500})
const log=(...args)=>console.log((Date.now()-t)/1000,...args)
page.on('pageerror',e=>errors.push(e.message))
page.on('websocket',ws=>{
 log('websocket',new URL(ws.url()).pathname)
 ws.on('framereceived',({payload})=>{
   const {game:g,type,index,reason}=JSON.parse(payload)
   if(type==='error'){log('error',reason);return}
   if(type==='start'){first=index;log('joined',first)}
   if(!g)return
   const players=g.players.map(p=>[p.weapon,p.kills,p.hp,p.value,p.status,Number(p.z.toFixed(1)),p.bag.map(x=>x.name)])
   snap.push([g.time,players,g.opened])
 })
 ws.on('close',()=>log('closed',snap.length,snap.at(-1)?.[0]))
})
const L=key=>page.locator('#'+key)
const press=key=>host?L(key).click():L(key).tap()
try{
 log(browser.version(),host?'keyboard':'phone')
 await page.goto('/')
 await press('multi')
 await press('go')
 if(host){
   await press('create')
   await expect(L('code')).toHaveText(/^[1-9]\d{5}$/,{timeout:15000})
   const code=await L('code').innerText()
   await writeFile(join(out,'invite.txt'),code,{mode:0o600,flag:'wx'})
   log('ready','invite.txt')
 }else{
   await L('roomCode').fill(id)
   await press('enter')
 }
 await Promise.race([L('world').waitFor({timeout:81000}),L('retry').waitFor({timeout:81000}).then(()=>{throw Error('join error')})])
 await expect(L('ammo')).toHaveText('30')
 assert.equal(first,host?0:1)
 log('visible',await L('world').evaluate(e=>[e.width,e.height,e.dataset.thread]))
 const result=async(word)=>{
    await expect(L('modalTitle')).toHaveText(word,{timeout:18000})
    log('outcome',word,(await page.locator('.stats').innerText()).replaceAll('\n',' '))
    await shot('result')
    await press('back')
    await page.reload()
    await press('history')
    const entry=page.locator('.entry')
    await expect(entry).toHaveCount(1)
    await expect(entry).toContainText(word)
    await expect(entry).toContainText('在线')
    await shot('history')
    log('history',(await entry.innerText()).replaceAll('\n',' '))
    await page.reload()
 }
 if(host){
   await page.keyboard.down('e')
   await expect(L('bagCount')).toHaveText('1',{timeout:20000})
   await page.keyboard.up('e')
   await page.keyboard.press('2')
   await expect(L('ammo')).toHaveText('36')
   // Move away from the line of fire, before the 5 second truce ends.
   await page.keyboard.down('a')
   await page.waitForTimeout(815)
   await page.keyboard.up('a')
   const ready=f=>f[1][0][0]==='smg' && f[2].length===2 && f[1].every(p=>p[3]>0)
   await expect.poll(()=>snap.some(ready),{timeout:12000}).toBe(true)
   await shot('both')
   log('shared',JSON.stringify(snap.find(ready)))
   await press('pause')
   await press('abandon')
   await press('confirmLeave')
   await result('放弃行动')
   await expect(L('balance')).toHaveText('0')
 }else{
   const session=await page.context().newCDPSession(page)
   const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
   const point=async(selector,id)=>{
     const b=await page.locator(selector).boundingBox()
     assert.ok(b,selector)
     return {x:b.x+b.width/2,y:b.y+b.height/2,id}
   }
   await touch('touchStart',await point('[data-input=search]',1))
   await expect(L('bagCount')).toHaveText('1',{timeout:20000})
   await touch('touchEnd')
   log('collected')
   await touch('touchStart',await point('[data-input=fire]',2))
   await expect(L('actionNote')).toHaveText(/击倒守卫\s*×\s*2/,{timeout:6800})
   await touch('touchEnd')
   log('two down')
   const p=await point('#pad',3),fwd={...p,y:p.y-44},walk={...p,y:p.y-32}
   const range=m=>page.waitForFunction(n=>{
     const match=document.getElementById('distance')?.textContent.match(/· (\d+) m/)
     return match && +match[1]<=n
   },m,{timeout:15500})
   await touch('touchStart',p)
   await touch('touchMove',fwd)
   // Acknowledge both messages independently, including when the server
   // reports them in opposite orders, and keep sprinting through the prompt.
   await expect(L('peerNotice')).toBeVisible({timeout:5300})
   await expect(L('peerNotice')).toHaveText('对手已离开')
   const summary=(await L('message').innerText()).replaceAll('\n',' / ')
   log('notice',summary)
   await shot('notice')
   await range(42)
   await shot('run')
   await range(10)
   await touch('touchMove',walk)
   await range(5)
   await touch('touchStart',walk,await point('[data-input=heal]',4))
   await range(2)
   await touch('touchEnd')
   await page.locator('[data-input=heal]').tap()
   await expect(L('hint')).toContainText('撤离中')
   log('entered')
   await shot('exit')
   await result('撤离成功')
   const common=snap.find(f=>f[1][0][0]==='smg'&&f[1].every(p=>p[3]>0)&&f[2].length===2)
   assert.ok(common)
   log('shared',JSON.stringify(common))
   assert.ok(snap.some(f=>f[1][0][4]==='abandoned' && f[1][1][4]==='alive'))
   const own=common[1][1],value=own[3].toLocaleString('en-US')
   await expect(L('balance')).toHaveText(value)
   assert.ok(snap.some(f=>f[1][1][1]===2 && f[1][1][4]==='escaped'))
   await press('stash')
   const entry=page.locator('.entry')
   await expect(entry).toHaveCount(1)
   await expect(entry.locator('.credits')).toHaveText(value)
   await expect(entry.locator('span')).toContainText(own[6][0])
   await shot('stash')
   log('saved',value,own[6])
 }
 assert.deepEqual(errors,[])
 log('PASS',host?'HOST':'GUEST')
}catch(e){
 log('failure',String(e).slice(0,740),snap.at(-1),errors)
 await shot('failure').catch(()=>{})
 process.exitCode=1
}finally{
 await writeFile(join(out,'track.json'),JSON.stringify(snap))
 await browser.close()
}
