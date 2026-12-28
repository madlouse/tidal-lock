// Worst-case residency in the optional CPU renderer, without a GPU.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-unsafe-swiftshader']})
  for(const low of [false,true]){
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0]+'tests/adapter.html')
    await page.waitForFunction(()=>window.inspectKit!=null)
    const r=await page.evaluate(low=>window.inspectKit(low),low)
    console.log(r)
    assert.deepEqual(errors,[])
    assert.ok(r.parts>=(low?70:105))
    assert.equal(r.batches.length,4)
    for(const [vertices,indices] of r.batches){
      assert.ok(vertices<=184000)
      assert.ok(indices<=4800*72)
    }
    assert.equal(r.samples.length,4)
    assert.equal(new Set(r.samples).size,1)
    assert.ok(r.samples[0]<=128*1024*1024)
    if(!low){
      const tint=await page.evaluate(()=>window.inspectShade())
      console.log('Edge shade',tint)
      assert.equal(tint.length,3)
      for(const {mean,peak} of tint)assert.ok(mean<.6 && peak<=2)
      const frames=await page.evaluate(()=>window.inspectStudio())
      console.log('Studio',frames)
      assert.deepEqual(errors,[])
      assert.equal(frames.length,3)
      assert.ok(frames[0][0]<960)
      assert.deepEqual(frames.slice(1).map(row=>row.slice(0,2)),[[1920,1080],[680,1440]])
      for(const [,,fraction] of frames)assert.ok(fraction>.005 && fraction<.75)
      assert.ok(Math.abs(frames[0][2]-frames[1][2])<.002)
    }
    await page.close()
  }
}finally{await browser?.close();await server.close()}
