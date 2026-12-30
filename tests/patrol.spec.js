import {test,expect} from '@playwright/test'
import {join} from 'node:path'
test('standard deployment starts quiet and moving brings the patrol into contact',async({page})=>{
  await page.goto('/')
  await page.locator('#deployPlan').click()
  await expect(page.locator('#patrol')).toBeChecked()
  await expect(page.locator('#challengeHint')).toContainText('巡逻哨')
  await page.locator('#ready').click()
  await page.locator('#go').click()
  await expect(page.locator('#hp')).toHaveText('100')
  const take=async id=>{
    if(process.env.EVIDENCE_DIR)await page.screenshot({path:join(process.env.EVIDENCE_DIR,id+'.png')})
  }
  await page.keyboard.down('e')
  await expect(page.locator('#bagCount')).toHaveText('1')
  await page.keyboard.up('e')
  await expect(page.locator('#contact')).toBeHidden()
  await take('quiet')
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  try{
    await expect(page.locator('#liveContact')).toHaveText(/锁定|瞄准|呼援|狙击|脚步/,{timeout:6500})
    await take('contact')
  }finally{await page.keyboard.up('w');await page.keyboard.up('Shift')}
  expect(await page.pageErrors()).toEqual([])
})
