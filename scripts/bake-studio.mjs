// Render the studio's empty port once. Store linear RGBA in cube-face order.
// Pass a fresh output path. No network, clock or player state is used.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const out=process.argv[2]
assert.ok(out && !existsSync(out),'Expected an unused path for the studio probe')
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:process.env.TIDAL_MESA?['--use-angle=gl-egl','--use-gl=angle','--ozone-platform=headless','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']
  })
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]+'studio-probe'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">' }))
  await page.goto(url)
  const {faces,adapter}=await page.evaluate(async()=>{
    const {capture}=await import('/artwork/rig/probe.js')
    const {renderer,probe}=await capture()
    const gl=renderer.getContext()
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const adapter=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unreported'
    const faces=[]
    for(let i=0;i<6;i++){
      const bytes=new Uint8Array(probe.width*probe.height*4)
      renderer.readRenderTargetPixels(probe,0,0,probe.width,probe.height,bytes,i)
      if(gl.getError()!==gl.NO_ERROR || !bytes.some(v=>v>0))throw Error('Missing face '+i)
      let binary=''
      for(let k=0;k<bytes.length;k+=8192)binary+=String.fromCharCode(...bytes.subarray(k,k+8192))
      faces.push(btoa(binary))
    }
    probe.dispose()
    renderer.dispose()
    return {faces,adapter}
  })
  assert.deepEqual(errors,[])
  const raw=Buffer.concat(faces.map(f=>Buffer.from(f,'base64')))
  assert.equal(raw.length,192*192*4*6)
  const packed=gzipSync(raw,{level:9})
  await writeFile(out,packed,{flag:'wx'})
  console.log({adapter,faces:faces.length,bytes:raw.length,compressed:packed.length,out})
}finally{
  await browser?.close()
  await server.close()
}
