import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const out=process.env.EVIDENCE_DIR
if(out)mkdirSync(out,{recursive:true})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--enable-unsafe-swiftshader']
  })
  const page=await browser.newPage({viewport:{width:1200,height:800}})
  page.setDefaultTimeout(120000)
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  await page.goto(server.resolvedUrls.local[0]+'tests/kit.html'+(process.env.OPTIONS||''))
  const output=page.locator('output')
  for(;;){
    await page.locator('output:not(:empty)').waitFor({state:'attached'})
    const name=await output.textContent()
    console.log(name)
    assert.notEqual(name,'error')
    if(name==='done')break
    if(out)await page.locator('canvas').screenshot({path:join(out,name+'.png')})
    await page.getByRole('button',{name:'Next'}).click()
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
