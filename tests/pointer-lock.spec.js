import { test,expect } from '@playwright/test'

const initial='按 F 锁定鼠标 · 右键瞄准'
const fallback='按住右键拖动或用方向键转向'
const retry=fallback+' · F 重试锁定'
const untouched=async page=>{
  await expect(page.locator('#trialGoal')).toContainText('首发计时')
  await expect(page.locator('#time')).toHaveText('00:30')
  await expect(page.locator('#ammo')).toHaveText('30')
}

async function start(page){
  await page.setViewportSize({width:960,height:540})
  await page.goto('/')
  await page.locator('#settings').click()
  await page.locator('#low').check()
  await page.locator('#done').click()
  await page.locator('#deployPlan').click()
  await page.locator('#tryGun').click()
  const world=page.locator('#world')
  await expect(world).toHaveAttribute('data-camera','first',{timeout:25000})
  await expect(page.locator('#hint')).toHaveText(initial)
  // Inject denial on this canvas only. Leave the browser's grant and exit
  // paths intact. Some engines deliver both a rejection and an error event.
  await world.evaluate(el=>{
    el.requestPointerLock=()=>{
      queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockerror')))
      return Promise.reject(new DOMException('Denied for test','NotAllowedError'))
    }
    el.onTurn=()=>{}
  })
  await page.keyboard.press('f')
  await expect(page.locator('#hint')).toHaveText(retry)
  await expect(page.locator('#toast')).toBeVisible()
  await expect(page.locator('#toast')).toContainText(fallback)
  await expect.poll(()=>page.evaluate(()=>document.pointerLockElement===null)).toBe(true)
  await untouched(page)
  return world
}

test('denied lock keeps usable controls on both shoulders after the toast expires',async({page})=>{
  const world=await start(page)
  const hint=page.locator('#hint')
  for(const [key,label] of [['v','右肩'],['x','左肩'],['v','第一人称']]){
    await page.keyboard.press(key)
    await expect(page.locator('#cameraLabel')).toHaveText(label)
    await expect(hint).toHaveText(retry)
  }
  await expect(page.locator('#toast')).toBeHidden()
  await expect(hint).toBeVisible()
  await expect(hint).toHaveText(retry)
  await page.keyboard.press('f')
  await untouched(page)
  await page.mouse.move(480,270)
  await page.mouse.down({button:'right'})
  await page.mouse.move(525,270)
  await expect(world).toHaveAttribute('data-weapon','sighted')
  const turn=()=>world.evaluate(el=>el.framing.turn||0)
  await expect.poll(turn).toBeGreaterThan(0)
  const drag=await turn()
  await page.mouse.up({button:'right'})
  await expect(hint).toHaveText(retry)
  await page.keyboard.down('ArrowLeft')
  try{await expect.poll(turn).toBeGreaterThan(drag)}
  finally{await page.keyboard.up('ArrowLeft')}
  await untouched(page)
  await page.keyboard.press('Space')
  await expect(page.locator('#ammo')).not.toHaveText('30')
  await expect(page.locator('#trialGoal')).toContainText('命中')
  await expect(hint).not.toHaveText(retry)
  expect(await page.pageErrors()).toEqual([])
})

test('retry grants native lock without firing, Escape, resume and a fresh trial have no stale advice',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Native Pointer Lock may be restricted in headless browsers')
  test.setTimeout(95000)
  const world=await start(page)
  const locked=()=>world.evaluate(el=>document.pointerLockElement===el)
  const checkGrant=async()=>{
    await expect.poll(locked).toBe(true)
    await expect(page.locator('#hint')).toContainText('开火后移动')
    await expect(page.locator('#toast')).toBeHidden()
    await untouched(page)
  }
  await world.evaluate(el=>delete el.requestPointerLock)
  await page.keyboard.press('f')
  await checkGrant()
  await page.mouse.move(430,240)
  await page.mouse.move(470,240)
  await expect.poll(()=>world.evaluate(el=>el.framing.turn||0)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('#modalTitle')).toHaveText('试射暂停')
  await expect.poll(locked).toBe(false)
  await expect(page.locator('#toast')).toBeHidden()
  await page.locator('#resume').click()
  await checkGrant()
  await page.mouse.click(480,270)
  await expect(page.locator('#ammo')).not.toHaveText('30')
  await page.keyboard.press('Escape')
  await page.locator('#abandon').click()
  await page.locator('#again').click()
  await expect(page.locator('#hint')).toHaveText(initial,{timeout:25000})
  // An unsupported API must also leave a working fallback. Abandon while
  // the toast is still up so the next trial cannot inherit it.
  await world.evaluate(el=>{el.requestPointerLock=undefined})
  await page.keyboard.press('f')
  await expect(page.locator('#toast')).toBeVisible()
  await expect(page.locator('#hint')).toHaveText(retry)
  await page.keyboard.press('Escape')
  await page.locator('#abandon').click()
  await expect(page.locator('#toast')).toBeHidden()
  await page.locator('#again').click()
  await expect(page.locator('#hint')).toHaveText(initial,{timeout:25000})
  await untouched(page)
  expect(await page.pageErrors()).toEqual([])
})
