import {test,expect} from '@playwright/test'
import {join} from 'node:path'
import {clearLane} from './lane-input.js'

test.use({hasTouch:true})
test('two collected items can be rearranged by tap and keyboard across bag opens',async({page})=>{
  await page.setViewportSize({width:960,height:540})
  await page.goto('/')
  await page.locator('#deployPlan').click()
  await page.locator('#patrol').uncheck()
  await page.locator('[name=level][value=scout]').check()
  await page.locator('#ready').click()
  await page.locator('#go').click()
  await expect(page.locator('#hp')).toHaveText('100')
  async function loot(n){
    await page.keyboard.down('e')
    try{await expect(page.locator('#bagCount')).toHaveText(String(n))}
    finally{await page.keyboard.up('e')}
  }
  await loot(1)
  await clearLane(page)
  await page.keyboard.down('w')
  try{await expect(page.locator('#hint')).toContainText('守卫背包')}
  finally{await page.keyboard.up('w')}
  await loot(2)
  await page.keyboard.press('Tab')
  await page.setViewportSize({width:667,height:320})
  const entries=page.locator('.packList .entry')
  const items=()=>entries.locator('span').allTextContents()
  const before=await items()
  const total=await page.locator('.packStats').innerText()
  await page.locator('#arrange').tap()
  await entries.first().tap()
  await expect(entries.first()).toHaveAttribute('aria-pressed','true')
  await entries.last().press('Enter')
  await expect(entries.first()).toHaveAttribute('data-move','1')
  if(process.env.EVIDENCE_DIR)await page.screenshot({path:join(process.env.EVIDENCE_DIR,'pack.png')})
  await page.locator('#resume').tap()
  await page.locator('#bagBtn').tap()
  expect(await items()).toEqual(before.reverse())
  await page.locator('#byValue').tap()
  const values=(await entries.locator('.credits').allTextContents()).map(v=>Number(v.replace(/,/g,'')))
  expect(values[0]).toBeGreaterThanOrEqual(values[1])
  expect(await page.locator('.packStats').innerText()).toBe(total)
  await page.locator('#resume').tap()
  await expect(page.locator('#modal')).toBeHidden()
  expect(await page.pageErrors()).toEqual([])
})
