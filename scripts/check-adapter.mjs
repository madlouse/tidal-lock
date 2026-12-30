// Worst-case residency in the optional CPU renderer, without a GPU.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import {BoxGeometry} from 'three'
import {BLOCKS} from '../src/map.js'
import {freight,barricade} from '../src/freight.js'

// Door decals vary by serial number, so the two halves need not have
// identical vertex counts. Count the unbatched source once in map order.
const box=new BoxGeometry(), total=[0,0]
const count={
  box(){this.add(box)},
  add(g){
    total[0]+=g.attributes.position.count
    total[1]+=g.index.count
  },
}
let serial=0
for(const block of BLOCKS){
  if(block.type==='wall')barricade(count,block,true)
  else for(let i=0;i<Math.round(block.h/3.05);i++)freight(count,block,i,serial++,true)
}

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
    assert.equal(r.batches.length,5)
    const [,yard,mirror]=r.batches
    assert.ok(yard[0]>0 && mirror[0]>0)
    assert.deepEqual(yard.map((x,i)=>x+mirror[i]),total,'missing or duplicated freight geometry')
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
      assert.deepEqual(tint.map(x=>x.lens),[false,true,true,false,true,false])
      for(const {mean,peak} of tint)assert.ok(mean<.6 && peak<=2)
      const glass=await page.evaluate(()=>window.inspectGlass())
      console.log('Glass',glass)
      const {width,height}=page.viewportSize()
      assert.deepEqual(glass,[width,height])
      // An oversized display defers the first raster. Returning to a
      // small, rotated viewport still needs one fresh, centred bitmap.
      await page.setViewportSize({width:2400,height:1700})
      const held=await page.evaluate(async()=>{
        const {scopeGlass}=await import('/src/sights.js')
        const sheet=Object.assign(document.createElement('canvas'),{hidden:true})
        const raise=scopeGlass(sheet,true)
        window.showLens=scoped=>{
          raise({scoped})
          return [sheet.width,sheet.height,sheet.hidden]
        }
        return [sheet.width,sheet.height,sheet.hidden]
      })
      assert.deepEqual(held,[300,150,true])
      assert.deepEqual(await page.evaluate(()=>window.showLens(true)),[2400,1700,false])
      await page.setViewportSize({width:390,height:844})
      assert.deepEqual(await page.evaluate(()=>window.showLens(true)),[390,844,false])
      assert.deepEqual(await page.evaluate(()=>window.showLens(false)),[390,844,true])
      await page.setViewportSize({width,height})
      const frames=await page.evaluate(()=>window.inspectStudio())
      console.log('Studio',frames)
      assert.deepEqual(errors,[])
      assert.equal(frames.length,4)
      assert.ok(frames[0][0]<960)
      assert.deepEqual(frames.slice(1).map(row=>row.slice(0,2)),[[1920,1080],[1920,1080],[680,1440]])
      for(const [,,fraction] of frames)assert.ok(fraction>.005 && fraction<.75)
      assert.ok(Math.abs(frames[0][2]-frames[1][2])<.002)
    }
    await page.close()
  }
}finally{await browser?.close();await server.close()}
