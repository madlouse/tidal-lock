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
  // Vite can spend the first navigation compiling the scene on slow CPUs.
  page.setDefaultNavigationTimeout(120000)
  const errors=[]
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())})
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);page.close().catch(()=>{})})
  page.on('console',m=>{if(m.type()==='error'||(m.type()==='warning' && m.text().includes('Using WebGL for opaque geometry'))){console.error(m.text());errors.push(m.text())}})
  const params=new URLSearchParams(options), fps=Number(params.get('fps')||24)
  const harbor=params.has('harbor'),bed=harbor&&params.has('bed')
  const recordings=new Set()
  const samples=(params.has('formation')||params.has('crew')||harbor) && params.has('samples')?params.get('samples').split(',').map(Number):null
  let rendered=0
  let next=Math.ceil(Number(params.get('from')||0)*fps)
  await page.route('**/review-frame/*',async route=>{
    const n=Number(route.request().url().split('/').at(-1))
    assert.equal(n,samples?samples[rendered++]:next++)
    const buf=route.request().postDataBuffer()
    assert.ok(buf.length>1024)
    writeFileSync(resolve(dir,String(n).padStart(5,'0')+'.jpg'),buf)
    if(samples || n%fps===0)console.log(new Date().toISOString(),n)
    await route.fulfill({status:200,body:'ok'})
  })
  await page.route('**/review-audio/*',async route=>{
    const name=route.request().url().split('/').at(-1)
    assert.ok(['sound.wav','track.json'].includes(name))
    const buffer=route.request().postDataBuffer()
    assert.ok(buffer.length>0)
    writeFileSync(resolve(dir,name),buffer)
    recordings.add(name)
    await route.fulfill({status:200,body:'ok'})
  })
  const fixture=harbor?'harbor':params.has('crew')?'crew':params.has('formation')?'formation':'motion'
  await page.goto(server.resolvedUrls.local[0]+'tests/'+fixture+'.html?'+params,{waitUntil:'domcontentloaded'})
  // A software-rendered long take can take hours at full resolution.
  // Time out only on a stalled capture. Animation still advances one
  // requested sample at a time, independently of the wall clock.
  const finished=page.locator('output').filter({hasText:/done|failed/})
  for(;;){
    const previous=next+rendered+recordings.size
    try{
      await finished.waitFor({timeout:180000})
      break
    }catch(error){
      if(error.name!=='TimeoutError' || previous===next+rendered+recordings.size)throw error
    }
  }
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('output').textContent(),'done')
  if(bed)assert.deepEqual(recordings,new Set(['sound.wav','track.json']))
  else if(samples)assert.equal(rendered,samples.length)
  else assert.equal(next,Math.ceil(Number(params.get('to')||(harbor?16:11))*fps))
  console.log('complete',bed?'audio':samples?rendered:next)
}finally{
  await browser?.close()
  await server.close()
}
