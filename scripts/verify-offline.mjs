import {chromium} from '@playwright/test'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const file=resolve(process.argv[2]||'dist-offline/Tidal-Lock.html')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-unsafe-swiftshader']})
 const data=await readFile(file)
 const server=createServer((req,res)=>{
   if(req.url!=='/'){res.writeHead(404);res.end();return}
   res.writeHead(200,{'Content-Type':'text/html; charset=UTF-8','Connection':'close'})
   res.end(data)
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port+'/'
 const page=await browser.newPage({viewport:{width:920,height:540}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==origin)errors.push(r.url())})
 await page.goto(origin)
 await new Promise(resolve=>server.close(resolve))
 await page.context().setOffline(true)
 console.log('One HTML file served from loopback. Server stopped, browser network disabled.')
 console.log('Offline',await page.title())
 await page.waitForSelector('#sound[aria-pressed=true]',{timeout:4000})
 await page.click('#multi')
 await page.click('#go')
 assert.equal(await page.getByRole('link',{name:'打开在线版'}).getAttribute('href'),'https://tidal-lock.vercel.app/')
 await page.click('#close')
 await page.click('#solo')
 await page.click('#settings')
 await page.check('#low')
 await page.click('#done')
 await page.click('#go')
 await page.waitForSelector('#hp')
 console.log('hp',await page.innerText('#hp'))
 await page.keyboard.down('e')
 await page.waitForSelector('#bagCount:text-is("1")')
 await page.keyboard.up('e')
 console.log('loot',await page.innerText('#value'))
 await page.keyboard.down('Space')
 await page.waitForSelector('#message:has-text("击倒")')
 await page.keyboard.up('Space')
 console.log('shot feedback',await page.innerText('#message'))
 if(process.env.OFFLINE_CAPTURE)await page.screenshot({path:process.env.OFFLINE_CAPTURE})
 await page.keyboard.down('Shift')
 await page.keyboard.down('w')
 await page.getByText(/撤离点 · (1[0-5]|[0-9]) m/).waitFor()
 await page.keyboard.up('Shift')
 await page.getByText(/撤离点 · [0-2] m/).waitFor()
 await page.keyboard.up('w')
 await page.waitForSelector('#modalTitle:text-is("撤离成功")',{timeout:14000})
 console.log('result',await page.innerText('#sheet'))
 await page.click('#back')
 assert.deepEqual(errors,[])
 console.log('No external requests or unhandled errors.')
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
