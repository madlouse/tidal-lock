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

for(const mode of ['trial','solo'])test(mode+' retries keep the owned fullscreen and landscape lock',async({page})=>{
  test.setTimeout(90000)
  await page.setViewportSize({width:844,height:390})
  await page.addInitScript(()=>{
    let full=null
    window.turnLog=[]
    Object.defineProperties(document,{
      fullscreenEnabled:{value:true},
      fullscreenElement:{get:()=>full},
      exitFullscreen:{value:async()=>{
        turnLog.push('exit')
        await new Promise(resolve=>setTimeout(resolve,80))
        full=null
        document.dispatchEvent(new Event('fullscreenchange'))
      }}
    })
    Element.prototype.requestFullscreen=async function(){full=this;turnLog.push('full')}
    Object.defineProperty(screen,'orientation',{value:{
      lock:async name=>{if(!full)throw Error('requires fullscreen');turnLog.push(name)},
      unlock:()=>turnLog.push('unlock')
    }})
  })
  await page.goto('/')
  const tap=id=>page.locator('#'+id).tap()
  const end=async()=>{
    await tap('pause')
    await tap('abandon')
    if(mode==='solo')await tap('confirmLeave')
    await expect(page.locator('#again')).toBeVisible()
  }
  if(mode==='trial'){await tap('deployPlan');await tap('tryGun')}
  else await tap('go')
  await expect(page.locator('#ammo')).toBeVisible({timeout:30000})
  await end()
  await tap('again')
  await expect(page.locator('#ammo')).toBeVisible({timeout:30000})
  expect(await page.evaluate(()=>window.turnLog)).toEqual(['full','landscape'])
  await end()
  await tap('back')
  await expect(page.locator('#go')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>!document.fullscreenElement)).toBe(true)
  expect(await page.evaluate(()=>window.turnLog)).toEqual(['full','landscape','unlock','exit'])
  expect(await page.pageErrors()).toEqual([])
})
