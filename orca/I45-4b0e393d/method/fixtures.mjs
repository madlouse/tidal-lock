import {chromium,webkit} from 'playwright'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {join,resolve} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
export {assert,fs,wait,join}
export const digest=v=>createHash('sha256').update(v).digest('hex')
export const root=process.cwd()
export const status=()=>({
  utc:new Date().toISOString(),
  lock:/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6})),
  thermal:execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
})
const type=name=>({js:'application/javascript',css:'text/css',html:'text/html; charset=utf-8',webp:'image/webp',glb:'model/gltf-binary',svg:'image/svg+xml',ttf:'font/ttf',woff2:'font/woff2',png:'image/png',jpg:'image/jpeg',webmanifest:'application/manifest+json',wasm:'application/wasm'})[name.split('.').at(-1)]||'application/octet-stream'
export const assets={
 style:/^\/assets\/(?:hud|game)-[\w-]+\.css$/,models:/^\/assets\/models-[\w-]+\.js$/,core:/^\/assets\/three\.core-[\w-]+\.js$/,hud:/^\/assets\/hud-[\w-]+\.js$/,effect:/^\/assets\/effects-[\w-]+\.js$/,camera:/^\/assets\/camera-[\w-]+\.js$/,game:/^\/assets\/game-[\w-]+\.js$/,rig:/^\/assets\/rig-[\w-]+\.glb$/,field:/^\/assets\/field-[\w-]+\.glb$/,bank:/^\/assets\/bank-[\w-]+\.webp$/,render:/^\/assets\/render-(?!worker-)[\w-]+\.js$/,worker:/^\/assets\/render-worker-[\w-]+\.js$/
}
export async function fixture({build,output,tag,width=1280,height=720,touch=false,engine='chrome',manage,headless=false,live=false,init=null,worker=false}){
 if(engine==='chrome'&&process.env.HEADED!=='1')headless=true
 if(!headless)assert(status().lock,'Foreground reserved for a locked desktop')
 const dir=join(output,tag); fs.mkdirSync(output,{recursive:true}); fs.mkdirSync(dir)
 const manifest=join(output,'manifest.json')
 const files=new Map()
 for (const path of fs.readdirSync(build,{recursive:true}))if(fs.statSync(join(build,path)).isFile())files.set('/'+path,fs.readFileSync(join(build,path)))
 const index=digest(files.get('/index.html'))
 const pack=Object.fromEntries([...files].map(([f,b])=>[f.slice(1),[b.length,digest(b)]]))
 if(fs.existsSync(manifest))assert.deepEqual(JSON.parse(fs.readFileSync(manifest)),pack)
 else fs.writeFileSync(manifest,JSON.stringify(pack,null,2))
 const start=Date.now(),t=()=>Date.now()-start
 const log={tag,start:status(),index,width,height,touch,engine,headless,live,worker,events:[],checks:[],errors:[],warnings:[],passed:false}
 const counts=new Map()
 const activeTimers=new Set()
 const server=live?null:createServer(async(req,res)=>{
  const ref=new URL(req.url,'http://127.0.0.1/')
  const path=ref.pathname==='/'?'/index.html':ref.pathname
  const body=files.get(path)
  if(!body){res.writeHead(404).end();return}
  const key=Object.keys(assets).find(k=>assets[k].test(path))||path
  const n=(counts.get(key)||0)+1
  counts.set(key,n)
  const e={t:t(),path,key,n,retry:ref.search==='?retry'};log.events.push(e)
  const action=manage?.(key,n,e)||{}
  res.on('close',()=>{if(!res.writableFinished)e.aborted=t()})
  if(action.delay){
    e.delay=action.delay
    await new Promise(done=>{const alarm=setTimeout(()=>{activeTimers.delete(alarm);done()},action.delay);activeTimers.add(alarm)})
  }
  if(action.offline){e.drop=true;res.destroy();return}
  const data=action.data||body
  e.at=t();e.status=action.status??200;e.bytes=data.length
  if(res.destroyed)return
  res.writeHead(e.status,{'Content-Type':type(path),'Content-Length':data.length,'Cache-Control':'no-store'}).end(data)
 })
 if(server)await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const url=live?'https://tidal-lock.vercel.app/':'http://127.0.0.1:'+server.address().port+'/'
 let b,p
 async function done(err){
  if(err){log.failure=String(err.stack).split('\n').slice(0,5).join('\n').replaceAll(process.cwd(),'[fixture]').replaceAll('file://'+root,'[fixture]')
   if(p&&!p.isClosed())await p.screenshot({path:dir+'/unexpected.jpg',quality:86,timeout:3200}).catch(()=>{})
  }else log.passed=true
  if(process.env.EVENTS==='1'&&p)log.actions=await p.evaluate(()=>window.testActions).catch(()=>[])
  if(b)await b.close().catch(()=>{})
  if(server){server.closeAllConnections();server.close()}
  for(const timer of activeTimers)clearTimeout(timer)
  log.finish=status()
  fs.writeFileSync(join(dir,'log.json'),JSON.stringify(log,null,2))
 }
 try{
  b=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless,args:['--mute-audio','--window-size='+Math.max(width,1280)+','+Math.max(height,810),'--window-position=0,0']})
  p=await b.newPage({viewport:{width,height},hasTouch:touch,deviceScaleFactor:1})
  p.setDefaultTimeout(live?60000:10000)
  p.on('pageerror',e=>log.errors.push(e.message.slice(0,150)))
  p.on('console',msg=>{if(['error','warning'].includes(msg.type()))log.warnings.push(msg.text().replaceAll(url,'[base]/').slice(0,170))})
  p.on('worker',w=>{log.workers=(log.workers||0)+1;w.on('close',()=>log.workerEnds=(log.workerEnds||0)+1)})
  log.chrome=b.version()
  if(engine==='chrome'){
   const cdp=await b.newBrowserCDPSession(),gpu=(await cdp.send('SystemInfo.getInfo')).gpu
   log.renderer=gpu.auxAttributes.glRenderer
   assert(log.renderer.includes('Apple M4'))
  }
  if(worker){
   // Force the host's software-path selection only. Worker WebGL itself and all rendering are real.
   await p.addInitScript(()=>{
    const get=WebGL2RenderingContext.prototype.getParameter
    WebGL2RenderingContext.prototype.getParameter=function(name){
      if(name===0x9246)return 'SwiftShader (worker-path control)'
      return get.call(this,name)
    }
   })
  }
  if(process.env.EVENTS==='1')await p.addInitScript(()=>{
   window.testActions=[]
   for(const name of ['click','cancel','close','visibilitychange','keydown','pointerlockchange'])document.addEventListener(name,e=>{
    window.testActions.push({at:Math.round(performance.now()),name,id:e.target?.id||'',key:e.code==='Escape'?'Esc':undefined})
   },true)
  })
  if(init)await p.addInitScript(init)
  const home=await p.goto(url,{waitUntil:'domcontentloaded'})
  assert.equal(digest(await home.body()),index)
  const at=s=>p.locator('#'+s)
  await at('sound').waitFor()
  await p.waitForFunction(()=>document.getElementById('sound')?.hasAttribute('aria-pressed'))
  const click=id=>touch?at(id).tap():at(id).click()
  const snap=async(stage,screen=true)=>{
   const data=await p.evaluate(()=>{
    const $=s=>document.getElementById(s)
    const buttons=[...document.querySelectorAll('#modal[open] button')].filter(b=>b.offsetHeight).map(b=>{const {height,width,x,y}=b.getBoundingClientRect();return {id:b.id,text:b.innerText,height,width,x,y,exposed:b.contains(document.elementFromPoint(x+width/2,y+height/2))}})
    const d=$('modal')
    return {visible:!document.hidden,focus:document.hasFocus(),dialog:d.open?d.innerText:'',open:d.open,scrollable:d.scrollHeight-d.clientHeight,stage:$('deployTask')?.textContent,step:$('deployCount')?.textContent,buttons,worlds:document.querySelectorAll('canvas#world').length,canvases:[...document.querySelectorAll('#field canvas')].map(n=>n.id).sort(),thread:$('world')?.dataset.thread,quality:$('world')?.dataset.quality,balance:$('balance')?.textContent,hp:$('hp')?.textContent}
   })
   const out={label:stage,t:t(),ms:t()-(log.click||0),...data}
   log.checks.push(out)
   if(screen)await p.screenshot({path:join(dir,stage+'.jpg'),quality:88})
   assert(out.visible&&out.focus,'page lost focus')
   return out
  }
  return {log,p,b,snap,dir,t,at,click,done,counts,url}
 }catch(err){await done(err);throw err}
}
