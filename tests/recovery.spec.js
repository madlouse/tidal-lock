import { test, expect } from '@playwright/test'

// A 200 response can still be a truncated download or a loading page.
// Fail one equipment request in this browser only, then use the real file.
test('J5 · 模型下载损坏后在同一标签页重试，不留旧画布或失败战绩',async({page})=>{
  let attempts=0
  await page.route(/\/field(?:-[\w-]+)?\.glb(?:\?.*)?$/,async route=>{
    if(route.request().resourceType()!=='fetch')return route.continue()
    attempts++
    if(attempts===1)return route.fulfill({status:200,contentType:'model/gltf-binary',body:'glTF'})
    await route.continue()
  })
  await page.setViewportSize({width:640,height:360})
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  await page.locator('#settings').click()
  await page.locator('#low').check()
  await page.locator('#done').click()
  await page.locator('#go').click()
  await expect(page.locator('#modalTitle')).toHaveText('无法进入行动',{timeout:20000})
  await expect(page.locator('#field canvas')).toHaveCount(0)
  await page.locator('#understood').click()
  await page.locator('#history').click()
  await expect(page.locator('.stats b').first()).toHaveText('0')
  await page.keyboard.press('Escape')
  await page.locator('#go').click()
  await expect(page.locator('#world')).toBeVisible({timeout:25000})
  await expect(page.locator('#hp')).toHaveText('100')
  expect(attempts).toBe(2)
  expect(await page.pageErrors()).toEqual([])
})
