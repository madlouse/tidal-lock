import { test, expect } from '@playwright/test'
import { join } from 'node:path'

const capture=async(page,name)=>{
  if(process.env.EVIDENCE_DIR)await page.screenshot({path:join(process.env.EVIDENCE_DIR,name+'.png')})
}
test.afterEach(async({page})=>{
  expect((await page.pageErrors()).map(e=>e.message)).toEqual([])
  expect((await page.consoleMessages()).filter(e=>e.type()==='error').map(e=>e.text())).toEqual([])
})

test('J6 · 装备检视切换角色、举枪、换弹、旋转和复位',async({page})=>{
  test.setTimeout(115000)
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  const open=page.getByRole('button',{name:'装备检视'})
  await open.click()
  const view=page.locator('#studio canvas')
  await expect(view).toBeVisible({timeout:35000})
  await expect(page.locator('#unitLabel')).toHaveText('回收员')
  await expect(page.locator('#gearNote')).toContainText('橙色臂带')
  await capture(page,'inspect-operator')
  const box=await view.boundingBox()
  await page.mouse.move(box.x+box.width*.42,box.y+box.height*.43)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width*.73,box.y+box.height*.5,{steps:4})
  await page.mouse.up()
  await view.press('ArrowRight')
  await view.press('=')
  await page.locator('#resetView').click()
  await page.getByRole('button',{name:'港区守卫'}).click()
  await expect(page.locator('#gearNote')).toContainText('红色臂带')
  await page.locator('#raise').click()
  await expect(page.locator('#raise')).toHaveAttribute('aria-pressed','true')
  await page.waitForTimeout(750)
  await capture(page,'inspect-guard')
  await page.locator('#swap').click()
  await page.getByRole('button',{name:'AR-30'}).click()
  await expect(page.locator('#raise')).toBeHidden()
  await expect(page.locator('#gearNote')).toContainText('反射式瞄具')
  await page.locator('#swap').click()
  await page.waitForTimeout(770)
  await capture(page,'inspect-rifle')
  await page.keyboard.press('Escape')
  await expect(view).toHaveCount(0)
  await expect(open).toBeFocused()
  await open.click()
  await expect(page.locator('#unitLabel')).toHaveText('回收员',{timeout:25000})
  await expect(page.locator('#raise')).toHaveAttribute('aria-pressed','false')
  await page.locator('#close').click()
  await expect(page.locator('#modal')).toBeHidden()
})

test.describe('触摸检视',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  test('J6 · 手机旋转屏幕后仍能操作和关闭装备检视',async({page})=>{
    test.setTimeout(90000)
    await page.goto('/')
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
    await page.locator('#inspect').tap()
    await expect(page.locator('#studio canvas')).toBeVisible({timeout:35000})
    await page.locator('[data-model="1"]').tap()
    await page.locator('#zoomOut').tap()
    for(const name of ['portrait','landscape']){
      if(name==='landscape')await page.setViewportSize({width:844,height:390})
      for(const selector of ['#studio','#raise','#swap','#zoomOut','#zoomIn','#close','[data-model="2"]']){
        await expect(page.locator(selector)).toBeInViewport({ratio:.96})
      }
      await page.locator('#raise').tap()
      await capture(page,'inspect-'+name)
    }
    await page.locator('#close').tap()
    await expect(page.locator('#go')).toBeVisible()
  })
})

test('J3 · 精细画质实战开镜、击倒与换弹',async({page})=>{
  test.setTimeout(120000)
  await page.setViewportSize({width:768,height:432})
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  await page.locator('#settings').click()
  await page.locator('#high').check()
  await page.locator('#done').click()
  await page.reload()
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  await page.locator('#go').click()
  await expect(page.locator('#world')).toHaveAttribute('data-quality','high',{timeout:45000})
  await capture(page,'full-spawn')
  await page.mouse.move(384,216)
  await page.mouse.down({button:'right'})
  await expect(page.locator('#crosshair')).toBeHidden({timeout:20000})
  await capture(page,'full-scope')
  await page.keyboard.down('Space')
  await expect(page.locator('#message')).toContainText('击倒')
  await page.keyboard.up('Space')
  await expect(page.locator('#world[data-shot]')).toHaveAttribute('data-weapon','sighted',{timeout:15000})
  await capture(page,'full-sighted-shot')
  await page.mouse.up({button:'right'})
  await expect(page.locator('#crosshair')).toBeVisible()
  await capture(page,'full-shot')
  // Polling the DOM at long intervals can miss a complete rendered frame.
  // Observe every change to the pose acknowledged by the WebGL renderer
  // with the ammunition and the hint on the very same browser turn.
  const timeline=await page.evaluateHandle(()=>{
    const records=[]
    const nodes=['#world','#hint','#ammo','#reserve'].map(x=>document.querySelector(x))
    const observe=new MutationObserver(()=>{
      const [world,hint,ammo,reserve]=nodes
      const entry={pose:world.dataset.weapon,hint:hint.textContent,ammo:+ammo.textContent,reserve:+reserve.textContent}
      if(JSON.stringify(records.at(-1))!==JSON.stringify(entry))records.push(entry)
    })
    for(const el of nodes)observe.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['data-weapon']})
    return records
  })
  const before=Number(await page.locator('#ammo').textContent())
  await page.keyboard.press('r')
  await expect(page.locator('#hint')).toContainText('更换弹匣')
  await page.waitForFunction(log=>log.some(x=>x.pose==='magazine-out'),timeline,{polling:16,timeout:6000})
  const suffix=test.info().repeatEachIndex
  await capture(page,'magazine-'+suffix+'-out')
  await expect(page.locator('#ammo')).toHaveText('30')
  await expect(page.locator('#reserve')).toHaveText(String(90-(30-before)))
  await expect(page.locator('#world')).toHaveAttribute('data-weapon','ready')
  await expect(page.locator('#hint')).not.toContainText('更换弹匣')
  const records=await timeline.jsonValue()
  await test.info().attach('reload-poses',{body:JSON.stringify(records),contentType:'application/json'})
  const out=records.filter(x=>x.pose==='magazine-out')
  expect(out.length).toBeGreaterThan(0)
  for(const entry of out){
    expect(entry.ammo).toBe(before)
    expect(entry.ammo).toBeLessThan(30)
    expect(entry.reserve).toBe(90)
    expect(entry.hint).toContain('更换弹匣')
  }
  await capture(page,'magazine-'+suffix+'-complete')
  await page.keyboard.press('Escape')
  await expect(page.locator('#modalTitle')).toHaveText('行动暂停')
})
