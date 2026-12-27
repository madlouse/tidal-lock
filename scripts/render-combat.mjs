// Record the visible web game frame (including DOM sights) with a fixed
// simulation clock. An unskipped run also writes the event-timed stereo mix.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { takes } from '../tests/scenarios.js'
import { spawnSync } from 'node:child_process'
import { broadcast } from './encode-video.mjs'

const dir=process.env.EVIDENCE_DIR
if(!dir)throw Error('Set EVIDENCE_DIR to a fresh output directory.')
const params=new URLSearchParams(process.env.OPTIONS)
const width=Number(params.get('width')||960),fps=Number(params.get('fps')||30)
const height=width*9/16,deviceScaleFactor=Number(params.get('dpr')||1)
assert.ok([1,2].includes(deviceScaleFactor),'Supported device pixel ratios are 1 and 2')
const format=params.get('lossless')==='1'?'png':'jpg'
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    ...(process.env.TIDAL_MESA==='1'?{
      args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=headless','--ignore-gpu-blocklist'],
      env:{...process.env,EGL_PLATFORM:'surfaceless',LIBGL_ALWAYS_SOFTWARE:'1'}
    }:{args:['--enable-unsafe-swiftshader']})
  })
  const scenes=params.get('take')?.split(',')??Object.keys(takes)
  const samples=params.get('samples')?.split(',').map(Number)
  for(const take of scenes){
    const p=new URLSearchParams(params)
    const out=resolve(dir,take),errors=[]
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor})
    // A full-resolution readback may wait for software rasterization.
    const budget=width*deviceScaleFactor>2000?120000:60000
    page.setDefaultTimeout(budget)
    assert.ok(!existsSync(out),'Use an empty capture directory for '+take)
    await mkdir(out,{recursive:true})
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
    page.on('console',m=>{
      if(m.type()==='error'||(m.type()==='warning' && m.text().includes('Using WebGL for opaque geometry'))){errors.push(m.text());console.error(m.text())}
      if(m.type()==='log')console.log(m.text())
    })
    await page.route('**/review-data/*',async route=>{
      const name=route.request().url().split('/').at(-1)
      assert.ok(['sound.wav','input.json'].includes(name))
      await writeFile(resolve(out,name),route.request().postDataBuffer())
      await route.fulfill({status:200,body:'ok'})
    })
    p.set('take',take)
    await page.goto(server.resolvedUrls.local[0]+'tests/combat.html?'+p,{waitUntil:'domcontentloaded'})
    const frames=samples||Array.from({length:Math.round(takes[take].seconds*fps)},(_,i)=>i)
    for(const n of frames){
      // A cold software renderer can spend over a minute compiling the first
      // environment probe. Frame cadence is measured only in live sessions.
      const timeout=n===frames[0]?(width*deviceScaleFactor>2000?300000:180000):budget
      await page.waitForFunction(v=>['frame'+v,'failed','done'].includes(document.querySelector('output').textContent),n,{timeout})
      assert.equal(await page.locator('output').textContent(),'frame'+n)
      if(n%fps===0||samples)console.log(new Date().toISOString(),take,n)
      const filename=resolve(out,String(n).padStart(5,'0'))
      await page.screenshot(samples||format==='png'?{path:filename+'.png'}:{path:filename+'.jpg',quality:96})
      await page.keyboard.press('Enter')
    }
    await page.waitForFunction(()=>['done','failed'].includes(document.querySelector('output').textContent))
    assert.equal(await page.locator('output').textContent(),'done')
    assert.deepEqual(errors,[])
    await page.close()
    if(!samples){
      const res=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-y','-filter_threads','2','-framerate',String(fps),'-threads','2','-i','%05d.'+format,
        '-i','sound.wav','-vf',broadcast(format),'-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-threads','2','-crf','15',
        // Reserve headroom for AAC overshoot and end on a complete frame.
        '-af','volume=-2dB,apad,atrim=duration='+frames.length/fps,'-c:a','aac','-b:a','160k','-movflags','+faststart',take+'.mp4'],{cwd:out,timeout:width*deviceScaleFactor>2000?600000:180000,stdio:'inherit'})
      if(res.error)throw res.error
      assert.equal(res.status,0)
    }
    console.log('PASS',take,frames.length)
  }
}finally{await browser?.close();await server.close()}
