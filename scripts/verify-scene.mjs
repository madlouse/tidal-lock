// Component-level WebGL checks. The player journeys run separately in npm run e2e.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const fixture = process.argv.includes('--audio') ? 'audio' :
  process.argv.includes('--combat') ? 'encounter' :
  process.argv.includes('--backdrop') ? 'backdrop' : 'scene'
const turn = process.argv.includes('--turn')
const fire = process.argv.includes('--passing-shot')
const out = process.env.EVIDENCE_DIR
if (out) mkdirSync(out, {recursive:true})
const server = await createServer({
  configFile:false, server:{host:'127.0.0.1', port:0, hmr:false},
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args:['--enable-unsafe-swiftshader'],
  })
  for (const quality of fixture==='audio'?['stereo']:['low', 'full']) {
    const page = await browser.newPage({viewport:{width:880,height:560}})
    page.setDefaultTimeout(90000)
    const errors = []
    page.on('pageerror', e=>errors.push(e.message))
    page.on('console', m=>{if (m.type()==='error') errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'tests/'+fixture+'.html?quality='+quality+(turn?'&turn':'')+(fire?'&fire':''))
    const output = page.locator('output')
    for (;;) {
      await page.locator('output:not(:empty)').waitFor({state:'attached'})
      const data = JSON.parse(await output.textContent())
      assert.ok(!data.error, data.error)
      console.log(quality, fixture==='audio'?JSON.stringify(data):data)
      if (data.done) break
      if (out) await page.locator('canvas').screenshot({path:join(out,quality+'-'+data.frame+'.png')})
      await page.getByRole('button', {name:'Next'}).click()
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
