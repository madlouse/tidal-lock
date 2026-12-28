import { test,expect } from '@playwright/test'

const stage=page=>page.locator('#stage')
const frame=async(page,n)=>{
  await expect(page.locator('#frame')).toHaveAttribute('data-ready','true')
  await expect(stage(page)).toHaveAttribute('data-frame',String(n))
  const dim=n>=179?[704,622]:[2560,1440]
  const shots=await stage(page).locator('img').evaluateAll(imgs=>imgs.map(i=>[i.src.split('/').pop(),i.naturalWidth,i.naturalHeight]))
  expect(shots).toEqual([[n+'-1.webp',...dim],[n+'-0.webp',...dim]])
}
test('同帧对照能拖动、切整档、逐帧检查，同步两侧并保留暂停位置',async({page})=>{
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>requests.push(new URL(req.url())))
  await page.goto('/compare.html')
  await frame(page,155)
  expect(requests.some(u=>u.pathname.endsWith('188-0.webp'))).toBe(false)
  const rect=await stage(page).boundingBox()
  await page.mouse.move(rect.x+rect.width*.38,rect.y+rect.height*.75)
  await page.mouse.down()
  await page.mouse.move(rect.x+rect.width*.75,rect.y+rect.height*.45,{steps:3})
  await page.mouse.up()
  const value=()=>stage(page).getAttribute('aria-valuenow')
  expect(await value()).toBe('75')
  await stage(page).press('ArrowLeft')
  expect(await value()).toBe('73')
  await page.locator('#fine').click()
  expect(await value()).toBe('0')
  await page.locator('#low').click()
  expect(await value()).toBe('100')
  await page.locator('#reset').click()
  expect(await value()).toBe('38')
  await page.locator('[data-scene="41"]').click()
  await frame(page,41)
  await page.locator('#zoom').click()
  await expect(stage(page)).toHaveAttribute('data-zoom','true')
  await page.locator('[data-scene="179"]').click()
  await frame(page,179)
  await expect(page.locator('#prev')).toBeDisabled()
  await page.locator('#next').click()
  await frame(page,180)
  await page.locator('#prev').click()
  await frame(page,179)
  await page.locator('#scrub').press('End')
  await frame(page,188)
  await expect(page.locator('#next')).toBeDisabled()
  await page.locator('#slow').click()
  await expect(stage(page)).not.toHaveAttribute('data-frame','188')
  await page.locator('#scrub').press('Home')
  await expect(page.locator('#slow')).toHaveAttribute('aria-pressed','false')
  await frame(page,179)
  await page.locator('#expand').click()
  await expect(page.locator('.screen')).toHaveAttribute('aria-modal','true')
  await page.keyboard.press('Escape')
  await expect(page.locator('.screen')).toHaveAttribute('role','group')
  await frame(page,179)
  expect(requests.some(u=>u.origin!==new URL(page.url()).origin||/\.(glb|js|mp3|ogg|wasm)$/.test(u.pathname))).toBe(false)
  await page.locator('.entry a[href="/devices.html"]').click()
  await expect(page.locator('#add')).toBeVisible()
  await expect(page.locator('#slots')).toBeHidden()
  expect(errors).toEqual([])
})
test('从最短横屏的设置进入同帧对照，两个入口与完成按钮可直接点按',async({page})=>{
  await page.goto('/')
  for(const [width,height] of [[320,568],[480,320],[568,320],[844,390],[1180,820]]){
    await page.setViewportSize({width,height})
    await page.locator('#settings').click()
    await expect(page.locator('#qualityLink')).toBeVisible()
    for(const id of ['testLink','qualityLink','done']){
      const target=page.locator('#'+id)
      await expect(target).toBeInViewport({ratio:.99,timeout:2500})
      expect(await target.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.height>=44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })).toBe(true)
    }
    if(width!==568)await page.locator('#done').click()
    else {
      await page.locator('#qualityLink').click()
      await frame(page,155)
      await page.goto('/')
    }
  }
})
test.describe('查看手机与平板画质对照',()=>{
  test.use({hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}})
  test('在慢放中旋转屏幕，分界线和退出键仍能操作',async({page})=>{
    await page.goto('/compare.html#183')
    await frame(page,183)
    await stage(page).tap({position:{x:90,y:96}})
    expect(Number(await stage(page).getAttribute('aria-valuenow'))).toBeCloseTo(25,0)
    await page.locator('#expand').tap()
    for(const [width,height] of [[844,390],[568,320],[480,320],[320,568],[1180,820]]){
      await page.setViewportSize({width,height})
      await expect.poll(()=>page.evaluate(()=>{
        const items=['#stage','#slow','#scrub','#prev','#next','#expand','#zoom','#fine','#low']
        return items.filter(id=>{
          const e=document.querySelector(id),b=e.getBoundingClientRect()
          const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
          return b.width<30||b.x<0||b.y<0||b.right>innerWidth||b.bottom>innerHeight||!e.contains(hit)
        })
      })).toEqual([])
      await page.locator('#next').tap()
      await frame(page,184)
      await page.locator('#prev').tap()
      await frame(page,183)
    }
    await page.locator('#expand').tap()
    await expect(page.locator('.screen')).toHaveAttribute('role','group')
    await page.locator('[data-scene="155"]').tap()
    await frame(page,155)
  })
})
