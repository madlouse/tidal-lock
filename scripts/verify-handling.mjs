// Read back the generated report in an offline browser. Recount its SVG
// circles and compare with the printed result at all 24 control settings.
import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const report=await readFile(process.argv[2]||'handling.html','utf8')
const out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||
  (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>errors.push(r.url()))
  const capture=async width=>{
    const size=await page.evaluate(()=>[innerWidth,document.body.scrollWidth])
    assert.equal(size[0],size[1])
    if(out)await page.screenshot({path:join(out,'handling-'+width+'.png'),fullPage:true})
  }
  await page.setContent(report)
  await capture(1280)
  const verify=async()=>page.evaluate(()=>{
    return [...document.querySelectorAll('article')].map(article=>{
      const circle=article.querySelector('circle')
      const points=[...article.querySelectorAll('[data-time]')]
      const n=points.filter(p=>Math.hypot(p.cx.baseVal.value,p.cy.baseVal.value)<=circle.r.baseVal.value).length
      const count=article.querySelector('strong').textContent
      if(count!==n+' / '+points.length)throw Error('wrong count '+count+' vs '+n)
      if(points.some(p=>p.hasAttribute('visibility')&&p.getAttribute('visibility')!=='visible'))
        throw Error('point hidden after replay')
      return count
    })
  })
  assert.deepEqual(await verify(),['11 / 30','10 / 36','5 / 5'])
  const click=(name,value)=>page.locator('input[name="'+name+'"][value="'+value+'"]+span').click()
  await click('burst',1)
  assert.deepEqual(await verify(),['30 / 30','35 / 36','5 / 5'])
  const replay=page.locator('#play')
  await replay.click()
  assert.ok(await page.locator('circle[visibility=hidden]').count()>0)
  await replay.click()
  await verify()
  for(const width of [850,705,412,320]){
    await page.setViewportSize({width,height:740})
    await capture(width)
  }
  for(const d of [0,1,2])for(const a of [0,1])for(const m of [0,1])for(const b of [0,1]){
    for(const [key,v] of Object.entries({d,aim:a,move:m,burst:b}))await click(key,v)
    console.log(d,a,m,b,...await verify())
  }
  await replay.click()
  await page.getByRole('button',{name:'逐发回放'}).waitFor()
  assert.deepEqual(await verify(),['13 / 30','24 / 36','1 / 5'])
  assert.deepEqual(errors,[])
  console.log('PASS 24 combinations, 3 groups each, 5 layout widths, interrupted and complete playback')
}finally{await browser.close()}
