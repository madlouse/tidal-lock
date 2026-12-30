import {test,expect} from '@playwright/test'
test.use({hasTouch:true})
for(const [w,h] of [[390,844],[820,1180]])test('portrait rotates safely with denied lock '+w,async({page})=>{
  await page.setViewportSize({width:w,height:h})
  await page.addInitScript(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false})
    Object.defineProperty(screen,'orientation',{value:{lock:async value=>{
      document.body.dataset.request=value
      throw Error('unsupported')
    }}})
  })
  await page.goto('/')
  await expect(page.locator('#rotateTip')).toBeVisible()
  await page.locator('#go').tap()
  await expect(page.locator('body')).toHaveAttribute('data-request','landscape')
  await expect(page.locator('#hp')).toBeVisible()
  await page.setViewportSize({width:h,height:w})
  await expect(page.locator('#rotateTip')).toHaveAttribute('hidden','')
  await expect(page.locator('#world')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})
