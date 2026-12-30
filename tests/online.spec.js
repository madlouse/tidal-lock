import { test, expect } from '@playwright/test'
import { join } from 'node:path'

async function rooms(page, play = false) {
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  if (play) {
    // Keep both WebGL views responsive on resource-constrained test hosts.
    await page.locator('#settings').click()
    await page.locator('#low').check()
    await page.locator('#enableSound').uncheck()
    await page.locator('#done').click()
  }
  await page.locator('#multi').click()
  await page.locator('#go').click()
  await expect(page.locator('#create')).toBeVisible()
}

async function createRoom(page) {
  await page.locator('#create').click()
  await expect(page.locator('#code')).toHaveText(/^[1-9]\d{5}$/, {timeout:15_000})
  return page.locator('#code').innerText()
}

async function joinRoom(page, code) {
  await page.getByRole('textbox',{name:'房间码'}).fill(code)
  await page.locator('#enter').click()
}

test('J5 · 输入不完整阻止提交，无效房间有错误提示并可重试', async ({page}) => {
  await rooms(page)
  await joinRoom(page,'12a')
  await expect(page.locator('#roomCode:invalid')).toBeVisible()
  await expect(page.locator('#modalTitle')).toHaveText('在线对战')
  // Codes below 100000 are never allocated.
  await joinRoom(page,'000000')
  await expect(page.getByRole('dialog')).toContainText('房间不存在',{timeout:20_000})
  await page.locator('#retry').click()
  await expect(page.locator('#roomCode')).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(page.locator('#go')).toHaveText('进入房间')
  await expect(page.locator('#field')).toBeHidden()
})

test('J5 · 等待中可取消，原房号不再接受玩家', async ({page}) => {
  await rooms(page)
  const code = await createRoom(page)
  await expect(page.locator('#modalTitle')).toHaveText('等待对手')
  await page.locator('#cancel').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.locator('#go').click()
  await joinRoom(page,code)
  await expect(page.getByRole('dialog')).toContainText('房间不存在',{timeout:20_000})
  await page.locator('#close').click()
  await page.locator('#solo').click()
  await expect(page.locator('#go')).toHaveText('开始行动')
})

test('J14 · 双端开箱，阵亡留下原货，回收后从对岸撤离',async({page:host,browser,baseURL})=>{
  test.setTimeout(100_000)
  const viewport={width:844,height:475}
  const context=await browser.newContext({baseURL,viewport,deviceScaleFactor:1})
  try{
    const guest=await context.newPage()
    await host.setViewportSize(viewport)
    const both=[host,guest]
    await Promise.all(both.map(page=>rooms(page,true)))
    await joinRoom(guest,await createRoom(host))
    const values=await Promise.all(both.map(async page=>{
      await expect(page.locator('#ammo')).toHaveText('30',{timeout:30000})
      await page.keyboard.down('e')
      await expect(page.locator('#bagCount')).toHaveText('1',{timeout:18000})
      await page.keyboard.up('e')
      return Number((await page.locator('#value').textContent()).replace(/\D/g,''))
    }))
    expect(Math.min(...values)).toBeGreaterThan(0)
    // Aimed fire clears both sentries before the five-second truce ends.
    await host.mouse.move(viewport.width/2,viewport.height/2)
    await host.mouse.down({button:'right'})
    await host.keyboard.down('Space')
    await expect(host.locator('#ammo')).toHaveText(/^(?:2[0-4]|1\d)$/)
    await host.keyboard.up('Space')
    // Both wings can now respond to the opening burst. Cross the exposed
    // lane during the truce instead of waiting in the firing position.
    await host.mouse.up({button:'right'})
    await host.keyboard.down('Shift')
    await host.keyboard.down('w')
    await expect(host.locator('#time')).toHaveText(/^02:(?:[0-4]\d|5[0-4])$/,{timeout:10000})
    await host.keyboard.up('w')
    await host.keyboard.up('Shift')
    await host.mouse.down({button:'right'})
    await expect(host.locator('#crosshair')).toBeHidden()
    await host.keyboard.down('Space')
    try{
      await expect(host.locator('#message')).toContainText('击倒玩家',{timeout:9000})
    }finally{
      await host.keyboard.up('Space')
      await host.mouse.up({button:'right'})
    }
    await host.keyboard.down('Shift')
    await host.keyboard.down('w')
    await expect(host.locator('#distance')).toHaveText(/· (?:1[0-3]|\d) m/,{timeout:20000})
    await host.keyboard.up('Shift')
    await expect(host.locator('#distance')).toHaveText(/· [3-6] m/,{timeout:8500})
    await host.keyboard.up('w')
    await expect(host.locator('#hint')).toContainText('对手背包')
    const capture=async key=>{
      if(process.env.EVIDENCE_DIR)await host.screenshot({path:join(process.env.EVIDENCE_DIR,'rival-'+key+'.jpg'),quality:91})
    }
    await capture('approach')
    await host.keyboard.down('e')
    await expect(host.locator('#bagCount')).toHaveText('2')
    await host.keyboard.up('e')
    await expect(host.locator('#message')).toContainText('回收')
    await expect(host.locator('#contact')).not.toContainText('背包报警')
    await capture('claimed')
    const sum=values[0]+values[1]
    const total=sum.toLocaleString('en-US')
    await expect(host.locator('#value')).toHaveText(total)
    await expect(guest.locator('#modalTitle')).toHaveText('行动阵亡')
    await expect(guest.locator('.stats b').last()).toHaveText(values[1].toLocaleString('en-US'))
    await host.keyboard.down('w')
    await expect(host.locator('#distance')).toHaveText(/· [0-2] m/)
    await host.keyboard.up('w')
    await host.keyboard.down('q')
    await expect(host.locator('#modalTitle')).toHaveText('撤离成功',{timeout:17000})
    await host.keyboard.up('q')
    await expect(host.locator('.stats b').last()).toHaveText(total)
    await Promise.all(both.map(page=>page.locator('#back').click()))
    await expect(host.locator('#balance')).toHaveText(total)
    await expect(guest.locator('#balance')).toHaveText('0')
    console.log('Recovered',values,'extracted',sum)
    for(const page of both)expect(await page.pageErrors()).toEqual([])
  }finally{
    await context.close()
  }
})

test('J4 · 两个独立浏览器加入同一局，搜物、实战击倒、双方分别结算', async ({page:host, browser, baseURL}) => {
  test.setTimeout(75_000)
  const viewport = {width:640, height:360}
  const context = await browser.newContext({baseURL, viewport, deviceScaleFactor:1})
  try {
    const guest = await context.newPage()
    await host.setViewportSize(viewport)
    await Promise.all([rooms(host,true), rooms(guest,true)])
    const code = await createRoom(host)
    await joinRoom(guest,code)
    await expect(host.locator('#ammo')).toHaveText('30', {timeout:20_000})
    await host.keyboard.down('e')
    try {
      await Promise.all([
        expect(guest.locator('#ammo')).toHaveText('30', {timeout:20_000}),
        expect(host.locator('#bagCount')).toHaveText('1', {timeout:10_000}),
      ])
    } finally {
      await host.keyboard.up('e')
    }
    // Both spawns and both sentries share the unobstructed north-south lane.
    // The first five seconds protect players only. Wait for the shield to expire.
    await expect(host.locator('#time')).toHaveText(/^02:(?:[0-4]\d|5[0-4])$/, {timeout:8_000})
    await host.keyboard.down('Space')
    try {
      await Promise.all([
        expect(host.locator('#message')).toContainText('击倒玩家',{timeout:12_000}),
        expect(guest.locator('#modalTitle')).toHaveText('行动阵亡',{timeout:12_000}),
      ])
    } finally {
      await host.keyboard.up('Space')
    }
    await expect(guest.getByRole('dialog')).toContainText('仓库资产不变')
    await guest.locator('#back').click()
    await guest.locator('#history').click()
    await expect(guest.locator('.entry')).toHaveCount(1)
    await expect(guest.locator('.entry')).toContainText('在线')

    await host.locator('#pause').click()
    await host.locator('#abandon').click()
    await host.locator('#confirmLeave').click()
    await expect(host.locator('#modalTitle')).toHaveText('放弃行动')
    // During slow first renders the sentries may already be strafing away
    // from the central lane. Assert the confirmed PvP kill and its saved total.
    const kills = await host.locator('.stats b').nth(1).innerText()
    expect(Number(kills)).toBeGreaterThanOrEqual(1)
    await host.locator('#back').click()
    await expect(host.locator('#balance')).toHaveText('0')
    await host.locator('#history').click()
    await expect(host.locator('.entry')).toHaveCount(1)
    await expect(host.locator('.entry')).toContainText(kills + ' 击倒')
    for (const page of [host, guest]) {
      expect((await page.pageErrors()).map(e => e.message)).toEqual([])
    }
  } finally {
    await context.close()
  }
})

test('J4 · 双方沿主路接近，观察两种阵营，房主断开后另一端继续',async({page:host,browser,baseURL})=>{
  test.setTimeout(95000)
  const viewport={width:768,height:432}
  const context=await browser.newContext({baseURL,viewport,deviceScaleFactor:1})
  try {
    const guest=await context.newPage()
    await host.setViewportSize(viewport)
    const both=[host,guest]
    await Promise.all(both.map(p=>rooms(p,true)))
    await joinRoom(guest,await createRoom(host))
    await Promise.all(both.map(p=>expect(p.locator('#ammo')).toHaveText('30',{timeout:25000})))
    // Move from each shore on genuine client inputs. The labels show distance
    // to the opposite exit, so about 41 m leaves the two operators 10 m apart.
    await Promise.all(both.map(async p=>{
      await p.keyboard.down('Shift')
      await p.keyboard.down('w')
      await expect(p.locator('#distance')).toHaveText(/· (?:4[0-9]|[1-3][0-9]) m/,{timeout:13000})
      await p.keyboard.up('Shift')
      await expect(p.locator('#distance')).toHaveText(/· (?:4[0-2]|[1-3][0-9]) m/,{timeout:9500})
      await p.keyboard.up('w')
      // The range is authoritative. Also wait for the stopped pose to finish
      // rendering on slow adapters before inspecting the two silhouettes.
      await expect(p.locator('#world')).toHaveAttribute('data-motion','still',{timeout:6500})
    }))
    for(const p of both) {
      await expect(p.locator('#world')).toBeVisible()
      await expect(p.locator('#ammo')).toHaveText('30')
    }
    if(process.env.EVIDENCE_DIR){
      await Promise.all(both.map((p,i)=>p.screenshot({path:join(process.env.EVIDENCE_DIR,'opponents-'+i+'.png')})))
    }
    await host.close()
    await expect(guest.locator('#message')).toContainText('对手已离开',{timeout:8500})
    await expect(guest.locator('#world')).toBeVisible()
    const clock=await guest.locator('#time').innerText()
    await expect(guest.locator('#time')).not.toHaveText(clock)
    await guest.keyboard.press('Escape')
    await expect(guest.locator('#modalTitle')).toContainText('在线行动')
    const counter=guest.locator('#roomTime'),hp=guest.locator('#roomHealth')
    await expect(counter).toHaveText(/^0[0-3]:[0-5][0-9]$/)
    await expect(hp).toHaveText(/^(?:100|[1-9]\d?)$/)
    await guest.locator('#abandon').click()
    await expect(guest.locator('#hp')).toBeHidden()
    await expect(guest.locator('#world')).toBeVisible()
    await expect(counter).toBeVisible()
    await expect(hp).toBeVisible()
    await guest.locator('#confirmLeave').click()
    await expect(guest.locator('#modalTitle')).toHaveText('放弃行动')
    expect((await guest.pageErrors()).map(e=>e.message)).toEqual([])
  }finally{
    await context.close()
  }
})

const inviteShot=async(page,name)=>{
  if(process.env.EVIDENCE_DIR)await page.screenshot({path:join(process.env.EVIDENCE_DIR,'invite-'+name+'.png')})
}

test('J17 · 复制邀请，横屏触控确认装备，再加入双人实战',async({page:host,browser,baseURL,browserName})=>{
  test.setTimeout(95000)
  const context=await browser.newContext({baseURL,viewport:{width:844,height:390},hasTouch:true})
  const guest=await context.newPage()
  const frames=[]
  guest.on('websocket',socket=>socket.on('framereceived',frame=>{
    const {game}=JSON.parse(frame.payload)
    if(game)frames.push(game)
  }))
  try{
    await guest.goto('/')
    await guest.locator('#settings').tap()
    await guest.locator('#low').check()
    await guest.locator('#done').tap()
    await host.setViewportSize({width:667,height:320})
    await rooms(host,true)
    if(browserName==='chromium')await host.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:baseURL})
    await host.bringToFront()
    const code=await createRoom(host)
    await expect(host.locator('#waitLeft')).toContainText('剩余')
    await expect(host.locator('#cancel')).toBeInViewport({ratio:.99})
    await inviteShot(host,'host')
    await host.locator('#copyLink').click()
    let link
    if(browserName==='chromium'){
      await expect(host.locator('#copyLink')).toHaveText('已复制链接')
      link=await host.evaluate(()=>navigator.clipboard.readText())
    }else link=new URL('/#room='+code,baseURL).href
    expect(link).toBe(new URL('/#room='+code,baseURL).href)
    await guest.bringToFront()
    await guest.goto(link)
    await expect(guest.locator('#roomCode')).toHaveValue(code)
    await expect(guest).toHaveURL(new URL('/',baseURL).href)
    await expect(guest.locator('#enter')).toBeInViewport({ratio:.99})
    await guest.locator('#inviteKit').tap()
    await guest.locator('#kitForm input[value=smg]').tap()
    await guest.locator('#kitForm input[value=third]').tap()
    await guest.locator('#ready').tap()
    await expect(guest.locator('#inviteKit')).toHaveText(/SM-36.*越肩.*标准/)
    await expect(guest.locator('#roomCode')).toHaveValue(code)
    await inviteShot(guest,'guest')
    expect(frames.length).toBe(0)
    await expect(host.locator('#code')).toHaveText(code)
    await guest.locator('#enter').tap()
    const held=(page,id)=>expect(page.locator('#world')).toHaveAttribute('data-held',id,{timeout:30000})
    await Promise.all([held(host,'ar'),held(guest,'smg')])
    await expect(host.locator('#world')).toHaveAttribute('data-camera','first')
    await expect(guest.locator('#world')).toHaveAttribute('data-camera','shoulder')
    expect(frames[0].players.map(p=>p.weapon)).toEqual(['ar','smg'])
    await guest.locator('#weapon').tap()
    await held(guest,'sr')
    await expect(guest.locator('#ammo')).toHaveText('5')
    await guest.locator('#aimBtn').tap()
    await expect(guest.locator('#aimBtn')).toHaveClass(/selected/)
    await guest.locator('[data-input=fire]').tap()
    await expect(guest.locator('#ammo')).toHaveText('4')
    expect(frames.at(-1).players[1].rounds).toBe(1)
    await inviteShot(guest,'action')
    for(const page of [host,guest])expect((await page.pageErrors()).map(e=>e.message)).toEqual([])
  }finally{await context.close()}
})

test('J17 · 邀请只用一次，不能用孤立的房号或外站链接误入对战',async({page,baseURL})=>{
  await page.goto('/#room=102030')
  await expect(page.locator('#roomCode')).toHaveValue('102030')
  await page.locator('#roomCode').fill('287592')
  await page.locator('#inviteKit').click()
  await page.locator('#ready').click()
  await expect(page.locator('#roomCode')).toHaveValue('287592')
  await page.locator('#roomCode').fill('102030')
  await page.locator('#inviteKit').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#roomCode')).toHaveValue('102030')
  await page.keyboard.press('Escape')
  await page.locator('#go').click()
  const input=page.locator('#roomCode')
  await expect(input).toHaveValue('')
  const paste=value=>input.evaluate((field,text)=>{
    const data=new DataTransfer()
    data.setData('text/plain',text)
    field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}))
  },value)
  await paste('https://other.example/#room=102030')
  await expect(page.locator('#roomCode:invalid')).toHaveValue('')
  await paste(new URL('/#room=405060',baseURL).href)
  await expect(page.locator('#roomCode:valid')).toHaveValue('405060')
  await paste(' 012345 ')
  await expect(input).toHaveValue('012345')
  await page.locator('#close').click()
  await page.reload()
  await expect(page.locator('#go')).toHaveText('开始行动')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('J17 · 无剪贴板权限可手动取链接，迟到的复制结果不影响下一屏',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:text=>text.includes('#room=')?Promise.reject(Error('denied')):new Promise(r=>window.endCopy=r)
  }}))
  await rooms(page)
  const code=await createRoom(page)
  await page.locator('#copyLink').click()
  await expect(page.locator('#copyText')).toHaveValue(new URL('/#room='+code,page.url()).href)
  await page.locator('#copy').click()
  await page.locator('#cancel').click()
  await page.evaluate(()=>window.endCopy())
  await page.locator('#go').click()
  await expect(page.locator('#roomCode')).toHaveValue('')
  expect(await page.pageErrors()).toEqual([])
})
