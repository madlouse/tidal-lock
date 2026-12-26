import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const {EVIDENCE_DIR:dir,OPTIONS:options=''}=process.env
if(!dir)throw Error('Set EVIDENCE_DIR to a fresh directory for rendered frames.')
mkdirSync(dir,{recursive:true})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    ...(process.env.TIDAL_MESA==='1'?{
      args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=headless','--ignore-gpu-blocklist'],
      env:{...process.env,EGL_PLATFORM:'surfaceless',LIBGL_ALWAYS_SOFTWARE:'1'}
    }:{args:['--enable-unsafe-swiftshader']})
  })
  const page=await browser.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())})
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  const params=new URLSearchParams(options), fps=Number(params.get('fps')||24)
  let next=Math.ceil(Number(params.get('from')||0)*fps)
  await page.route('**/review-frame/*',async route=>{
    const n=Number(route.request().url().split('/').at(-1))
    assert.equal(n,next++)
    const buf=route.request().postDataBuffer()
    assert.ok(buf.length>1024)
    writeFileSync(resolve(dir,String(n).padStart(5,'0')+'.jpg'),buf)
    if(n%fps===0)console.log(new Date().toISOString(),n)
    await route.fulfill({status:200,body:'ok'})
  })
  const fixture=params.has('formation')?'formation':'motion'
  await page.goto(server.resolvedUrls.local[0]+'tests/'+fixture+'.html?'+params,{waitUntil:'domcontentloaded'})
  await page.locator('output').filter({hasText:/done|failed/}).waitFor({timeout:3600000})
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('output').textContent(),'done')
  assert.equal(next,Math.ceil(Number(params.get('to')||11)*fps))
  console.log('complete',next)
}finally{
  await browser?.close()
  await server.close()
}
