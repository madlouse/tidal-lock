import { test, expect } from '@playwright/test'

// A 200 response can still be a truncated download or a loading page.
// Fail one equipment request in this browser only, then use the real file.
test('J5 · 模型下载损坏后在同一标签页重试，不留旧画布或失败战绩',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  const loading=[]
  await page.route(/\/field(?:-[\w-]+)?\.glb(?:\?.*)?$/,async route=>{
    if(route.request().resourceType()!=='fetch')return route.continue()
    // While the first mesh request is still in flight, neither an initial
    // launch nor a retry can claim that the loading stage is complete.
    loading.push(await page.locator('.deployTrack').evaluate(track=>{
      const active=track.querySelector('.working')
      return [
        document.getElementById('deployCount').textContent,
        track.childElementCount,track.querySelectorAll('.complete').length,
        active===track.firstElementChild,getComputedStyle(active,'::before').animationName,
        document.querySelector('.deployTip').textContent
      ]
    }))
    if(loading.length===1)return route.fulfill({status:200,contentType:'model/gltf-binary',body:'glTF'})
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
  expect(loading).toHaveLength(2)
  expect(loading[0]).toEqual(['1 / 6',6,0,true,'none',expect.stringContaining('按住 E 搜索')])
  expect(loading[0].at(-1)).toContain('按 F 锁定鼠标')
  expect(loading[1]).toEqual(loading[0])
  await expect(page.locator('.deployTrack')).toBeHidden()
  expect(await page.pageErrors()).toEqual([])
})
