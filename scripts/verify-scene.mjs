// Component-level WebGL checks. The player journeys run separately in npm run e2e.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'
import config from '../playwright.config.js'
import { createServer } from 'vite'

const fixture = process.argv.includes('--audio') ? 'audio' :
  process.argv.includes('--adaptive') ? 'adaptive' :
  process.argv.includes('--combat') ? 'encounter' :
  process.argv.includes('--backdrop') ? 'backdrop' : 'scene'
const timings=process.argv.includes('--timings')
if(timings)assert.equal(fixture,'adaptive','Pass --adaptive to measure scene sizes')
const turn = process.argv.includes('--turn')
const fire = process.argv.includes('--passing-shot')
const shadows = process.argv.includes('--compare-shadows')
const port = process.argv.includes('--compare-port')
const shore = process.argv.includes('--shore')
if (shadows || port || shore) assert.equal(fixture,'encounter','Pass comparisons and shore views require --combat')
const out = process.env.EVIDENCE_DIR
if (out) mkdirSync(out, {recursive:true})
const server = await createServer({
  configFile:false, server:{host:'127.0.0.1', port:0, hmr:false},
})
let browser
try {
  await server.listen()
  const engine=config.use.browserName
  const mesa=engine==='chromium' && process.env.TIDAL_MESA==='1'
  browser = await ({chromium,firefox,webkit})[engine].launch({
    ...config.use.launchOptions,headless:!process.env.HEADED,
    ...(mesa?{
      args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=headless','--ignore-gpu-blocklist'],
      env:{...process.env,EGL_PLATFORM:'surfaceless',LIBGL_ALWAYS_SOFTWARE:'1'}
    }:{})
  })
  console.log('Component checks',engine,browser.version(),fixture)
  for (const quality of fixture==='audio'?['stereo']:timings?['full']:['low', 'full']) {
    const page = await browser.newPage({viewport:{width:880,height:560}})
    page.setDefaultTimeout(120000)
    page.setDefaultNavigationTimeout(120000)
    const errors = [], samples = []
    page.on('pageerror', e=>errors.push(e.message))
    page.on('console', m=>{if (m.type()==='error'||(m.type()==='warning' && m.text().includes('Using WebGL for opaque geometry'))) errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'tests/'+fixture+'.html?quality='+quality+
      (turn?'&turn':'')+(fire?'&fire':'')+(shadows?'&compare-shadows':'')+(port?'&compare-port':'')+(shore?'&shore':'')+
      (timings?'&timings':'')+(fixture==='audio' && process.argv.includes('--live')?'&live':''))
    if(fixture==='audio'){
      await page.locator('button:visible, output:not(:empty)').first().waitFor({state:'attached'})
      if(await page.locator('button').isVisible())await page.getByRole('button').click()
    }
    const output = page.locator('output')
    for (;;) {
      await page.locator('output:not(:empty)').waitFor({state:'attached'})
      const data = JSON.parse(await output.textContent())
      assert.ok(!data.error, data.error)
      if(timings){
        if(data.done){
          assert.equal(data.passes,6)
          const rows=['pass,width,tick,ms']
          for(const [i,{width,ms}] of samples.entries())for(const [tick,t] of ms)rows.push([i+1,width,tick,t].join(','))
          for(const size of [1600,1280,1024]){
            const v=samples.filter(x=>x.width===size).flatMap(x=>x.ms.map(m=>m[1])).sort((a,b)=>a-b)
            assert.equal(v.length,32)
            console.log(size,'median ms with readback',(v[15]+v[16])/2)
          }
          if(out)writeFileSync(join(out,'timing.csv'),rows.join('\n')+'\n')
          break
        }
        samples.push(data.timing)
        console.log('Pass',samples.length,data.timing.width,JSON.stringify(data.timing.ms))
      }else if (fixture==='encounter' && data.split) {
        samples.push(data)
        console.log(quality,data.frame,data.calls,'calls',data.triangles,'triangles',
          Object.entries(data.split).map(([k,x])=>k+'='+x.calls).join(' '))
      } else console.log(quality, fixture==='audio'||fixture==='adaptive'?JSON.stringify(data):data)
      if (data.done && samples.length && out)
        writeFileSync(join(out,quality+'-passes.json'),JSON.stringify({quality,samples,disposed:data},null,2)+'\n')
      if (data.done) break
      if (out && !timings) await page.locator('canvas').screenshot({path:join(out,quality+'-'+data.frame+'.png')})
      await page.getByRole('button', {name:'Next'}).click()
    }
    if(shadows || port){
      assert.ok(samples.every(s=>s.saved?.changed===0))
      assert.ok(samples.some(s=>s.saved.triangles>0))
      const mean=key=>samples.reduce((n,s)=>n+s.saved[key],0)/samples.length
      console.log(samples.length,'identical pairs. Mean reference minus optimized',mean('triangles'),'triangles and',mean('calls'),'calls')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
