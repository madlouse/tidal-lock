// Test the built browser files without a room service or application hooks.
// The two embedded cases differ only in permissions granted by the browser.
import {chromium,expect} from '@playwright/test'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile,readdir,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,join,relative,sep} from 'node:path'
import assert from 'node:assert/strict'
const out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const capture=async(page,name)=>{if(out)await page.screenshot({path:join(out,name+'.png')})}
const mime={'.glb':'model/gltf-binary','.woff2':'font/woff2','.js':'text/javascript','.css':'text/css',
  '.html':'text/html; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain','.mp3':'audio/mpeg'}
const root=new URL('../dist/',import.meta.url)
const files=new Map()
for(const path of await readdir(root,{recursive:true,withFileTypes:true})){
  if(!path.isFile())continue
  const source=join(path.parentPath,path.name)
  const url='/'+relative(fileURLToPath(root),source).split(sep).join('/')
  files.set(url,[mime[extname(source)]||'application/octet-stream',await readFile(source)])
}
assert.ok(files.has('/index.html'),'run npm run build first')
files.set('/',files.get('/index.html'))
for(const [path,access] of [['frame','allow-scripts allow-same-origin'],['private','allow-scripts']]){
  files.set('/'+path,[mime['.html'],'<!doctype html><title>Fallback</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="'+access+'" src="/"></iframe>'])
}
const server=createServer((req,res)=>{
  if(!files.has(req.url)){res.writeHead(404);res.end();return}
  const [type,source]=files.get(req.url)
  res.writeHead(200,{'Content-Type':type,'Access-Control-Allow-Origin':'*'});res.end(source)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const run=async(args,check)=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args})
  try {
    const page=await browser.newPage({viewport:{width:960,height:540}})
    page.setDefaultTimeout(35000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await check(page)
    assert.deepEqual(errors,[])
    console.log('PASS no unhandled page exceptions')
  } finally {await browser.close()}
}
try {
  await run(['--disable-webgl'],async page=>{
    await page.goto(url)
    await page.waitForSelector('#sound[aria-pressed=true]')
    await page.locator('#go').click()
    await expect(page.locator('#modalTitle')).toHaveText('无法进入行动',{timeout:45000})
    await expect(page.getByRole('dialog')).toContainText('WebGL 2')
    await capture(page,'webgl-unavailable')
    await page.locator('#understood').click()
    await expect(page.locator('#go')).toBeVisible()
    await expect(page.locator('#field')).toBeHidden()
    console.log('PASS unsupported WebGL 2 shows actionable error and returns to the lobby')
    await page.locator('#multi').click()
    await page.locator('#go').click()
    await page.locator('#create').click()
    await expect(page.locator('#modalTitle')).toHaveText('连接失败',{timeout:15000})
    await capture(page,'connection-failed')
    await page.locator('#retry').click()
    await expect(page.locator('#create')).toBeVisible()
    await page.locator('#close').click()
    await page.locator('#solo').click()
    await expect(page.locator('#go')).toHaveText('开始行动')
    console.log('PASS static server without WS shows failure, retry and solo controls')
  })
  await run([],async page=>{
    await page.goto(url+'/private')
    const frame=page.frameLocator('iframe')
    await frame.locator('#sound[aria-pressed=true]').waitFor()
    await frame.locator('#settings').click()
    await frame.locator('#low').check()
    await capture(page,'storage-unavailable')
    await expect(frame.getByRole('dialog')).toContainText('存储不可用')
    await expect(frame.locator('#storageNote')).toBeVisible()
    await frame.locator('#done').click()
    await frame.locator('#settings').click()
    await expect(frame.locator('#low')).toBeChecked()
    await frame.locator('#done').click()
    await frame.locator('#sound').click()
    await expect(frame.locator('#toast')).toContainText('存储不可用')
    await expect(frame.locator('#sound')).toHaveAttribute('aria-pressed','false')
    await page.reload()
    await expect(frame.locator('#sound')).toHaveAttribute('aria-pressed','true')
    console.log('PASS denied storage shows warning, in-page settings work, reload restores defaults')
  })
  await run(['--enable-unsafe-swiftshader'],async page=>{
    await page.goto(url+'/frame')
    const frame=page.frameLocator('iframe')
    await frame.locator('#sound[aria-pressed=true]').waitFor()
    await frame.locator('#settings').click()
    await frame.locator('#low').check()
    await frame.locator('#enableSound').uncheck()
    await frame.locator('#done').click()
    await frame.locator('#go').click()
    await expect(frame.locator('#hp')).toHaveText('100',{timeout:45000})
    await page.keyboard.press('f')
    await expect(frame.locator('#toast')).toContainText('鼠标未锁定')
    await expect(frame.locator('#ammo')).toHaveText('30')
    await frame.locator('#world').click({position:{x:386,y:252}})
    await expect(frame.locator('#toast')).toContainText('鼠标未锁定')
    await expect(frame.locator('#ammo')).not.toHaveText('30')
    await capture(page,'pointer-lock-denied')
    const arrow=frame.locator('#needle')
    const before=await arrow.getAttribute('style')
    assert.ok(before?.includes('rotate('))
    await page.keyboard.down('ArrowRight')
    try {await expect(arrow).not.toHaveAttribute('style',before,{timeout:5500})}
    finally {await page.keyboard.up('ArrowRight')}
    console.log('PASS browser denied pointer lock, guidance present, keyboard turning updates the navigation arrow')
    await page.keyboard.press('Escape')
    await expect(frame.locator('#modalTitle')).toHaveText('行动暂停')
    console.log('PASS pause remains accessible in embedded mode')
  })
  // Keep the GLB decoder intact. Reject just the optional raster module
  // after identifying its exports, on a browser without an offscreen canvas.
  for(const reject of [false,true])await run(['--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader'],async page=>{
    const warnings=[]
    page.on('console',m=>{if(m.text().includes('Using WebGL for opaque geometry'))warnings.push(m.text())})
    await page.addInitScript(reject=>{
      HTMLCanvasElement.prototype.transferControlToOffscreen=undefined
      const instantiate=WebAssembly.instantiate.bind(WebAssembly)
      window.attempts=0
      WebAssembly.instantiate=async(...args)=>{
        const result=await instantiate(...args)
        if(result.instance?.exports?.storeDock){
          ++window.attempts
          if(reject)throw new Error('test refusal')
        }
        return result
      }
    },reject)
    await page.goto(url)
    await page.locator('#sound[aria-pressed=true]').waitFor()
    await page.locator('#settings').click()
    await page.locator('#low').check()
    await page.locator('#enableSound').uncheck()
    await page.locator('#done').click()
    await page.locator('#go').click()
    const canvas=page.locator('#world[data-thread=page][data-quality=low]')
    await expect(canvas).toBeVisible({timeout:45000})
    await expect(page.locator('#hp')).toHaveText('100')
    const mag=page.locator('#ammo')
    await expect(mag).toHaveText('30')
    await page.keyboard.press('Space')
    await expect(mag).toHaveText('29',{timeout:7000})
    await expect(canvas).toHaveAttribute('data-shot',/^[1-9]/,{timeout:18000})
    // A compositor stall before the tap cannot consume several rounds.
    await expect(page.locator('#watch')).not.toHaveText('03:00',{timeout:7500})
    await expect(mag).toHaveText('29')
    assert.equal(await page.evaluate(()=>window.attempts),1)
    assert.equal(warnings.length,Number(reject))
    if(reject)assert.match(warnings[0],/test refusal/)
    await capture(page,reject?'raster-fallback':'raster-active')
    console.log('PASS shot presented with '+(reject?'WebGL after raster startup refusal':'software raster active'))
  })
} finally {server.closeAllConnections();server.close()}
