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

const gameScript=/\/game(?:-[\w-]+)?\.js(?:\?.*)?$/
const model=/\/field(?:-[\w-]+)?\.glb(?:\?.*)?$/

// Hold only the first request. A second launch must own its UI and its
// WebGL context even if the old import/fetch completes while it is running.
for(const target of ['script','model']){
  test('单人进场 · 取消等待中的'+(target==='script'?'行动程序':'装备下载')+'后可立即重进',async({page})=>{
    let release,started
    const hold=new Promise(resolve=>{release=resolve})
    const pending=new Promise(resolve=>{started=resolve})
    let attempts=0
    await page.route(target==='script'?gameScript:model,async route=>{
      // Vite's development server also serves a JS module at field.glb?url.
      if(target==='model' && route.request().resourceType()!=='fetch')return route.continue()
      if(++attempts===1){
        started()
        await hold
      }
      await route.continue()
    })
    await page.goto('/')
    await page.locator('#go').click()
    try{
      await pending
      await expect(page.locator('#deployTask')).toContainText(target==='script'?'行动程序':'装备模型')
      await expect(page.locator('#deployCount')).toHaveText('1 / 6')
      await expect(page.locator('#cancelDeploy')).toBeVisible()
      if(target==='script')await page.keyboard.press('Escape')
      else await page.locator('#cancelDeploy').click()
      await expect(page.locator('#modal')).toBeHidden({timeout:1000})
      await expect(page.locator('#field canvas')).toHaveCount(0)
      await page.locator('#history').click()
      await expect(page.locator('.stats b').first()).toHaveText('0')
      await page.keyboard.press('Escape')
      await page.locator('#go').click()
      // No stale pending promise can hold the new attempt hostage.
      await expect(page.locator('#hp')).toHaveText('100',{timeout:20000})
      expect(attempts).toBe(2)
    }finally{release()}
    await expect(page.locator('#hp')).toHaveText('100',{timeout:25000})
    expect(await page.locator('#field canvas').evaluateAll(nodes=>nodes.map(c=>c.id).sort()))
      .toEqual(['radar','scope','world'])
    await page.keyboard.press('Escape')
    await expect(page.locator('#abandon')).toBeVisible()
    await page.locator('#abandon').click()
    await page.locator('#confirmLeave').click()
    await page.locator('#back').click()
    await expect(page.locator('#balance')).toHaveText('0')
    await page.locator('#history').click()
    await expect(page.locator('.entry')).toHaveCount(1)
    expect(await page.pageErrors()).toEqual([])
  })
}

test('可选天光响应一直未到时继续行动，下局重新下载，此后复用',async({page})=>{
  test.setTimeout(100000)
  let release,requests=0
  const hold=new Promise(resolve=>{release=resolve})
  await page.context().route(/\/bank(?:-[\w-]+)?\.webp(?:\?.*)?$/,async route=>{
    if(route.request().resourceType()!=='fetch')return route.continue()
    if(++requests===1)await hold
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  try{
    for(const expected of [1,2,2]){
      await page.locator('#go').click()
      await expect(page.locator('#hp')).toHaveText('100',{timeout:25000})
      await expect(page.locator('#world')).toHaveCount(1)
      expect(requests).toBe(expected)
      await page.keyboard.press('Escape')
      await page.locator('#abandon').click()
      await page.locator('#confirmLeave').click()
      await page.locator('#back').click()
      await expect(page.locator('#field canvas')).toHaveCount(0)
    }
  }finally{release()}
  expect(await page.pageErrors()).toEqual([])
})

test('渲染线程脚本未到时取消，重进避开未完成的下载，后续沿用可用地址',async({page})=>{
  // Select the compatibility branch without changing the actual WebGL device.
  await page.addInitScript(()=>{
    const get=WebGL2RenderingContext.prototype.getParameter
    WebGL2RenderingContext.prototype.getParameter=function(key){
      return key===0x9246?'SwiftShader':get.call(this,key)
    }
  })
  const urls=[]
  let release
  const hold=new Promise(resolve=>{release=resolve})
  await page.context().route(/\/render-worker(?:-[\w-]+)?\.js(?:\?.*)?$/,async route=>{
    const url=route.request().url()
    // The dev server also exposes the page-side module at ?worker&url.
    if(url.includes('?worker&')||url.endsWith('?worker'))return route.continue()
    urls.push(url)
    if(urls.length===1)await hold
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  try{
    await page.locator('#go').click()
    await expect.poll(()=>urls.length).toBe(1)
    await page.keyboard.press('Escape')
    await expect(page.locator('#modal')).toBeHidden({timeout:1000})
    for(let i=0;i<2;i++){
      await page.locator('#go').click()
      await expect.poll(()=>urls.length).toBe(i+2)
      expect(urls[i+1]).not.toBe(urls[0])
      await expect(page.locator('#hp')).toHaveText('100',{timeout:25000})
      await expect(page.locator('#world')).toHaveAttribute('data-thread','worker')
      await page.keyboard.press('Escape')
      await page.locator('#abandon').click()
      await page.locator('#confirmLeave').click()
      await page.locator('#back').click()
      await expect(page.locator('#world')).toHaveCount(0)
    }
    expect(urls[1]).toBe(urls[2])
  }finally{release()}
  expect(await page.pageErrors()).toEqual([])
})

for(const [mode,count] of [['high',6],['low',4]]){
  test('连续取消未完成的装备下载，重试不重复拉取整组模型 · '+mode,async({page})=>{
    const downloads=[]
    let release,block=true
    const gate=new Promise(resolve=>{release=resolve})
    await page.route(/\.glb(?:\?.*)?$/,async route=>{
      const req=route.request()
      if(req.resourceType()!=='fetch')return route.continue()
      downloads.push(req.url())
      if(block)await gate
      await route.continue()
    })
    await page.goto('/')
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
    await page.locator('#settings').click()
    await page.locator('#'+mode).check()
    await page.locator('#done').click()
    try{
      await page.locator('#go').click()
      await expect.poll(()=>downloads.length).toBe(count)
      await page.keyboard.press('Escape')
      await expect(page.locator('#go')).toBeVisible()
      await page.locator('#go').click()
      await expect.poll(()=>downloads.length).toBeGreaterThan(count)
      await expect(page.locator('#deployTask')).toContainText('下载装备模型')
      // Interrupt again while the network is stalled, before the bounded
      // delay can release the rest of the models.
      await page.waitForTimeout(180)
      expect(downloads.length).toBe(count+1)
      await page.locator('#cancelDeploy').click()
      await expect(page.locator('#go')).toBeVisible()
      await expect(page.locator('#world')).toHaveCount(0)
      block=false
      await page.locator('#go').click()
      await expect(page.locator('#hp')).toHaveText('100',{timeout:25000})
      expect(downloads.length).toBe(count*2+1)
      expect(new Set(downloads.slice(count+1)).size).toBe(count)
    }finally{
      release()
    }
    await expect(page.locator('#field #world')).toHaveCount(1)
    expect(await page.pageErrors()).toEqual([])
  })
}
