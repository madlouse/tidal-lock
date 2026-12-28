// Exercise the bundled copy in an isolated browser. Compare every
// decoded pair's source bytes with the files used by the production page.
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {chromium,firefox,webkit,expect} from '@playwright/test'
import config from '../playwright.config.js'

const online=process.argv.includes('--online')
const name=config.use.browserName
const browser=await ({chromium,webkit,firefox})[name].launch(config.use.launchOptions)
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const disk=resolve(process.argv[2]||'dist-offline/Tidal-Lock-quality.html')
  const local=process.argv.includes('--file')
  const url=local?pathToFileURL(disk).href:'http://127.0.0.1/Tidal-Lock-quality.html'
  // Managed desktop browsers may block file: navigation. By default serve
  // only the entry directly from memory, with every other request blocked.
  await page.route('**/*',route=>route.request().url()===url
    ?local?route.continue():route.fulfill({path:disk,contentType:'text/html; charset=utf-8'})
    :route.abort())
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{
    if(req.url()!==url&&!req.url().startsWith('data:'))errors.push(req.url().slice(0,140))
  })
  await page.goto(url)
  const $=id=>page.locator('#'+id)
  const links=await page.locator('a').evaluateAll(items=>items.map(el=>el.getAttribute('href')))
  for(const [link,file] of [['/','Tidal-Lock.html'],['/check.html','Tidal-Lock-test.html'],['/devices.html','Tidal-Lock-devices.html']]){
    assert.ok(links.includes(online?'https://tidal-lock.vercel.app'+link:file),file)
  }
  const digest=data=>createHash('sha256').update(data).digest('hex')
  for(const n of [155,41,179,180,181,182,183,184,185,186,187,188]){
    if(n<=179)await page.locator('[data-scene="'+n+'"]').tap()
    else await $('next').tap()
    await expect($('frame')).toHaveAttribute('data-ready','true')
    await expect($('stage')).toHaveAttribute('data-frame',String(n))
    const sources=await $('stage').locator('img').evaluateAll(imgs=>imgs.map(i=>i.complete&&i.naturalWidth&&i.src))
    assert.equal(sources.length,2)
    for(const [i,src] of sources.entries()){
      assert.ok(src&&src.startsWith('data:image/webp;base64,'))
      const orig=await readFile(new URL('../public/frames/'+n+'-'+(1-i)+'.webp',import.meta.url))
      assert.equal(digest(Buffer.from(src.split(',')[1],'base64')),digest(orig),n+' / '+i)
    }
    if(n===181)await page.setViewportSize({width:844,height:390})
  }
  await $('zoom').tap()
  await expect($('stage')).toHaveAttribute('data-zoom','true')
  await expect($('next')).toBeDisabled()
  assert.deepEqual(errors,[])
  console.log(name,local?'file':'self-contained','24/24 image matches, touch, rotation, zoom and links OK')
}finally{
  await browser.close()
}
