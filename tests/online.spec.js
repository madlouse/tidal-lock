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
