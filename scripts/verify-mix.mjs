import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { writeFile,mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const out=resolve(process.env.EVIDENCE_DIR||'test-results/mix')
await mkdir(out,{recursive:true})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  const page=await browser.newPage()
  await page.route('**/review-mix/*',async route=>{
    const id=route.request().url().split('/').at(-1)
    assert.match(id,/^((ar|sr|smg)(-reload)?|cache|seal|dressing|demo|quay|watch|exchange|wash|radio)$/)
    await writeFile(resolve(out,id+'.wav'),route.request().postDataBuffer())
    await route.fulfill({status:200,body:'ok'})
  })
  for(const name of ['audio','mix']){
    await page.goto(server.resolvedUrls.local[0]+'tests/'+name+'.html')
    await page.locator('output').filter({hasText:/done|error/}).waitFor()
    const report=JSON.parse(await page.locator('output').textContent())
    console.log(name,report)
    await writeFile(resolve(out,name+'.json'),JSON.stringify(report,null,2))
    assert.equal(report.done,true,report.error)
  }
}finally{await browser?.close();await server.close()}
