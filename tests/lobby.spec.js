import { test, expect } from '@playwright/test'
import { join } from 'node:path'

test.beforeEach(async ({page}) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/潮汐禁区.*TIDAL LOCK/)
  await expect(page.getByRole('heading', {level:1})).toHaveText('潮汐禁区')
  // The sound button is initialized by the app after the module graph loads.
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('#field')).toBeHidden()
  await expect(page.locator('#port')).toBeVisible()
  expect(await page.locator('#port').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true)
})

test.afterEach(async ({page}) => {
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect((await page.pageErrors()).map(e => e.message)).toEqual([])
  const errors = (await page.consoleMessages()).filter(line => line.type() === 'error')
  expect(errors.map(line => line.text())).toEqual([])
})

async function capture(page, variant) {
  if (process.env.EVIDENCE_DIR) {
    await page.screenshot({path:join(process.env.EVIDENCE_DIR,'lobby-' + variant + '.png')})
  }
}

test('J6 · 大厅默认单人、双人模式和返回键盘焦点', async ({page}) => {
  const solo = page.getByRole('button',{name:'单人行动'})
  const online = page.getByRole('button',{name:'在线对战'})
  const go = page.locator('#go')
  await expect(solo).toHaveAttribute('aria-pressed','true')
  await expect(online).toHaveAttribute('aria-pressed','false')
  await expect(go).toHaveText('开始行动')
  await expect(go).toBeInViewport()
  await expect(page.locator('#deployPlan')).toHaveAccessibleName(/出战配置.*试射/)
  await capture(page,'desktop')
  await online.click()
  await expect(page.locator('#deployPlan')).toHaveAccessibleName('出战配置')
  await expect(online).toHaveAttribute('aria-pressed','true')
  await expect(solo).toHaveAttribute('aria-pressed','false')
  await expect(go).toHaveText('进入房间')
  await go.click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText(/两(名玩家|人).*港口两端/)
  await expect(dialog).toContainText('打开菜单仍会计时')
  await expect(dialog.getByRole('button',{name:'创建房间'})).toBeEnabled()
  await expect(dialog.getByRole('textbox',{name:'房间码'})).toBeEditable()
  await expect(dialog.getByRole('button',{name:'加入房间'})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(go).toBeFocused()
  await solo.click()
  await expect(go).toHaveText('开始行动')
})

test('J6 · 仓库、资产入口、战绩空状态及操作指南', async ({page}) => {
  const dialog = page.getByRole('dialog')
  await expect(page.locator('#balance')).toHaveText('0')
  for (const selector of ['#stash','#assets']) {
    await page.locator(selector).click()
    await expect(dialog).toContainText('物资仓库')
    await expect(dialog).toContainText('仓库暂时为空')
    await dialog.getByRole('button',{name:'关闭'}).click()
    await expect(dialog).toBeHidden()
  }
  await page.locator('#history').click()
  await expect(dialog).toContainText('还没有行动记录')
  await expect(dialog.locator('.entry')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'操作指南'}).click()
  await expect(dialog.locator('#understood')).toBeInViewport({ratio:.98})
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2)
  for (const hint of ['WASD','长按 E','换弹','治疗','3 秒','锁定鼠标','左键会开火']) {
    await expect(dialog).toContainText(hint)
  }
  await dialog.getByRole('button',{name:'明白了'}).click()
  await page.getByRole('button',{name:'封锁港行动简报'}).click()
  for (const hint of ['03:00','搜索物资','突破封锁','安全撤离']) {
    await expect(dialog).toContainText(hint)
  }
  await dialog.getByRole('button',{name:'明白了'}).click()
  await expect(dialog).toBeHidden()
})

test('J6 · 静音与画质、灵敏度可修改，刷新后仍保留', async ({page}) => {
  const sound = page.getByRole('button',{name:'声音'})
  await sound.click()
  await expect(sound).toHaveAttribute('aria-pressed','false')
  await expect(page.getByRole('status')).toHaveText('已静音')
  const settings = page.getByRole('button',{name:'设置'})
  await settings.click()
  await expect(page.locator('#qualityLink')).toHaveAttribute('href','/compare.html')
  await expect(page.locator('#testLink')).toHaveAttribute('href','/check.html')
  const slider = page.getByRole('slider')
  const audio = page.getByRole('checkbox',{name:'音效'})
  const low = page.getByRole('radio',{name:'节能画质'})
  await expect(audio).not.toBeChecked()
  await expect(slider).toHaveValue('100')
  await slider.press('ArrowRight')
  await expect(page.locator('#pct')).toHaveText('101%')
  await expect(page.locator('#auto')).toBeChecked()
  await low.check()
  await page.getByRole('button',{name:'完成'}).click()
  await page.reload()
  await expect(sound).toHaveAttribute('aria-pressed','false')
  await settings.click()
  await expect(slider).toHaveValue('101')
  await expect(audio).not.toBeChecked()
  await expect(low).toBeChecked()
  await audio.check()
  await page.getByRole('button',{name:'完成'}).click()
  await expect(sound).toHaveAttribute('aria-pressed','true')
})

test('J6 · 分屏和收起地址栏后，标题避开人物，主操作仍能点中', async ({page}) => {
  await page.evaluate(()=>document.fonts.ready)
  for(const [width,height,top=0,bottom=0] of [
    [600,601,24,20],[480,481,24,20],[375,523,44,34],[390,459,42,21],
    [320,350,24,20],[320,284,24,20],[485,475],[568,266],[667,365,24,20],
    [844,390,24,20],[1512,621],[1280,720]
  ]){
    await page.setViewportSize({width,height})
    const problems=await page.evaluate(({top,bottom})=>{
      document.documentElement.style.cssText='--safe-top:'+top+'px;--safe-bottom:'+bottom+'px'
      const failures=[]
      const rect=n=>n.getBoundingClientRect()
      const blocks=[...document.querySelectorAll('#home button,.brand,header img')].filter(b=>b.offsetWidth)
      for(const [i,node] of blocks.entries()){
        const a=rect(node),name=node.id||node.tagName
        if(a.top<top-1 || a.bottom>innerHeight-bottom+1 || a.left<0 || a.right>innerWidth+1)failures.push(name+' clipped')
        if(node.tagName==='BUTTON' && !node.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)))
          failures.push(name+' covered')
        for(const other of blocks.slice(i+1)){
          const b=rect(other)
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
            failures.push(name+' overlaps '+(other.id||other.tagName))
        }
      }
      const plan=document.getElementById('deployPlan')
      if(plan.scrollWidth>plan.clientWidth+2)failures.push('loadout overflows')
      // The visor of the actual 1672 × 941 cover, before object-fit.
      const image=document.getElementById('port'),p=rect(image)
      const scale=Math.max(p.width/image.naturalWidth,p.height/image.naturalHeight)
      const x=p.left+(p.width-image.naturalWidth*scale)*parseFloat(getComputedStyle(image).objectPosition)/100+1201*scale
      const y=p.top+182*scale
      if(x<0 || x>innerWidth || y<rect(document.querySelector('header')).bottom)failures.push('visor cropped')
      const title=rect(document.querySelector('h1'))
      if(x+55*scale>=title.left && x-55*scale<=title.right && y+24*scale>=title.top && y-24*scale<=title.bottom)
        failures.push('title covers visor')
      return failures
    },{top,bottom})
    expect(problems,width+'x'+height).toEqual([])
  }
})

test.describe('触屏大厅', () => {
  test.use({hasTouch:true, isMobile:true, viewport:{width:390,height:844}})
  test('J6 · 小屏配装、试射与换肩提示完整显示', async ({page}) => {
    for(const [width,height] of [[320,568],[568,320],[430,932]]){
      await page.setViewportSize({width,height})
      const button=page.locator('#deployPlan')
      const inside=await button.evaluate(b=>b.scrollWidth<=b.clientWidth)
      expect(inside).toBe(true)
      const gap=await page.locator('#brief').evaluate(b=>{
        const a=b.getBoundingClientRect(),d=document.querySelector('.deploy').getBoundingClientRect()
        return Math.max(d.top-a.bottom,a.left-d.right)
      })
      expect(gap).toBeGreaterThan(5)
      await button.tap()
      await page.locator('[name="primary"][value="sr"]').tap()
      await expect(page.locator('#challengeHint')).toContainText('右上角切视角或换肩')
      for(const id of ['tryGun','tryCover','ready','close'])await expect(page.locator('#'+id)).toBeInViewport({ratio:.99})
      await capture(page,'fit-'+width)
      await page.locator('#close').tap()
      await expect(page.locator('#loadoutText')).toContainText('AR-30')
    }
  })
  test('J6 · 竖屏和横屏主操作均可触达，指南可滚动关闭', async ({page}) => {
    for (const [variant,width,height] of [['mobile',390,844],['landscape',844,390]]) {
      await page.setViewportSize({width,height})
      for (const id of ['help','settings','sound','stash','history','inspect','go','solo','multi','brief']) {
        await expect(page.locator('#'+id)).toBeInViewport({ratio:.95})
      }
      await capture(page,variant)
      await page.locator('#help').tap()
      const sheet=page.getByRole('dialog')
      await expect(sheet.locator('.touchGuide')).toBeVisible()
      await expect(sheet).toContainText('左侧摇杆')
      await expect(sheet.locator('.gestures svg')).toHaveCount(8)
      await expect(sheet.locator('#understood')).toBeInViewport({ratio:.98})
      await expect(sheet.locator('.grid')).toBeHidden()
      await sheet.locator('summary').tap()
      await expect(sheet.locator('.grid')).toBeVisible()
      expect(await sheet.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2)
      await sheet.locator('summary').tap()
      await page.locator('#understood').tap()
      await expect(page.getByRole('dialog')).toBeHidden()
      await page.locator('#multi').tap()
      await page.locator('#go').tap()
      await expect(page.getByRole('textbox',{name:'房间码'})).toBeVisible()
      await page.locator('#close').tap()
      await page.locator('#solo').tap()
      await expect(page.locator('#go')).toHaveText('开始行动')
    }
  })
  test('J6 · 屏幕开孔和手势区避让导航、配装及设置', async ({page,browserName}) => {
    test.skip(browserName!=='chromium','CSS inset emulation uses Chromium CDP')
    const cdp=await page.context().newCDPSession(page)
    for(const [width,height,left,top,bottom,right=left] of [
      [844,390,47,0,21],[932,430,59,0,21],[740,360,33,0,16,0],[740,360,0,0,16,33],
      [812,320,44,0,21],[390,844,0,47,34],[430,932,0,59,34],[375,635,0,44,34],
      [1024,768,0,24,20],[820,1180,0,24,20]
    ]){
      const insets={left,top,right,bottom}
      await page.setViewportSize({width,height})
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets})
      const safe=async selector=>{
        const boxes=await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>n.clientWidth).map(n=>{
          const {left,top,right,bottom}=n.getBoundingClientRect()
          return {id:n.id||n.tagName,left,top,right,bottom}
        }))
        expect(boxes.length).toBeGreaterThan(0)
        const off=boxes.filter(b=>b.left<left-1||b.top<top-1||b.right>width-right+1||b.bottom>height-bottom+1)
        expect.soft(off,width+'x'+height+' '+selector).toEqual([])
      }
      await safe('#home button,.brand')
      await capture(page,'edges-'+width+'x'+height+'-'+left)
      await page.locator('#deployPlan').tap()
      await safe('dialog[open],#tryGun,#kitForm .planActions button')
      await capture(page,'kit-'+width+'x'+height+'-'+left)
      await page.keyboard.press('Escape')
      await page.locator('#settings').tap()
      await safe('dialog[open],#testLink,#qualityLink,#done')
      await capture(page,'settings-'+width+'x'+height+'-'+left)
      await page.locator('#done').tap()
    }
  })
})

test('J18 · 残缺旧档可以进大厅，保留仓库和历史，在窄屏查看战利品',async({page})=>{
  const date=Date.now()
  const item={name:'潮汐底图',rarity:'epic',value:6800}
  const old={status:'escaped',time:67,date,value:6800,kills:2}
  const recent={status:'dead',online:true,date,time:30,headshots:2,hits:3,rounds:9,bag:[item]}
  await page.evaluate(data=>localStorage.setItem('tidal-lock-1',JSON.stringify(data)),{
    quality:'low',weapon:'smg',matches:2,wins:1,kills:2,
    history:[null,{},recent,old],stock:[null,{...item,count:1},0,{name:'坏记录'}]
  })
  await page.setViewportSize({width:320,height:568})
  await page.reload()
  await expect(page.locator('#balance')).toHaveText('6,800')
  await expect(page.locator('#loadoutText')).toContainText('SM-36')
  await page.locator('#history').click()
  await expect(page.locator('.entry')).toHaveCount(2)
  await expect(page.locator('.receipt')).toHaveCount(1)
  await page.locator('summary.entry').press('Enter')
  await expect(page.locator('.receiptBody')).toBeVisible()
  await expect(page.locator('.receiptBody strong')).toHaveText('损失 1 件 · 6,800')
  await expect(page.locator('.receiptBody small')).toContainText('命中 3 / 9 发 · 头部 2 发')
  await expect(page.locator('.receiptBody li')).toContainText(item.name)
  await expect(page.locator('.entry').last()).toContainText('撤离成功')
  expect(await page.locator('#modal').evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true)
  await capture(page,'receipts')
  await page.locator('#close').click()
  await page.locator('#stash').click()
  await expect(page.locator('.entry')).toHaveCount(1)
  await expect(page.locator('.entry span')).toHaveText('潮汐底图 × 1')
  await page.locator('#close').click()
  await expect(page.locator('#go')).toBeEnabled()
})
