// From the repository root, with the same Chromium as the game checks.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile,writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import config from '../../playwright.config.js'

const [source,out]=process.argv.slice(2)
assert.ok(source && out && !existsSync(out),'Expected a source bank and a new probe path')
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch(config.use.launchOptions)
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]
  await page.route(url+'light',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">'}))
  await page.route(url+'sky.rgb',async r=>r.fulfill({contentType:'application/octet-stream',body:await readFile(source)}))
  await page.goto(url+'light')
  const {w,h,peak,blob}=await page.evaluate(async()=>{
    const {filterSky}=await import('/artwork/weather/probe.js')
    return filterSky()
  })
  assert.deepEqual(errors,[])
  assert.deepEqual([w,h],[336,256])
  assert.ok(peak>1,'Sunlight clipped before filtering')
  await writeFile(out,Buffer.from(blob,'base64'),{flag:'wx'})
  console.log('Linear RGB9_E5',w,h,'peak',peak)
}finally{
  await browser?.close()
  await server.close()
}
