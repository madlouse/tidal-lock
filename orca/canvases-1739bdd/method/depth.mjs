// A Vite test-page observer, local only. It does not change gameplay, material, visibility or geometry.
import fs from 'node:fs'
import path from 'node:path'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const [tag,base,fix]=process.argv.slice(2)
const root='local/'+tag
assert(!fs.existsSync(root))
fs.mkdirSync(root,{recursive:true})
function observe(Sprite) {
 const pending=[]
 let open=null
 const before=Sprite.prototype.onBeforeRender,after=Sprite.prototype.onAfterRender
 Sprite.prototype.onBeforeRender=function(renderer,...a){
  before.call(this,renderer,...a)
  if(window.checking==null||renderer.getRenderTarget()!==null||renderer.getScissorTest())return
  const gl=renderer.getContext()
  if(open||gl.getQuery(gl.ANY_SAMPLES_PASSED,gl.CURRENT_QUERY))throw Error('overlapping probe')
  const q=gl.createQuery()
  if(!q)throw Error('no query')
  gl.beginQuery(gl.ANY_SAMPLES_PASSED,q)
  open={n:window.checking,gl,q,label:this.name||'scope',opacity:this.material.opacity}
 }
 Sprite.prototype.onAfterRender=function(...a){
  if(open){
   open.gl.endQuery(open.gl.ANY_SAMPLES_PASSED)
   pending.push(open)
   open=null
  }
  return after.apply(this,a)
 }
 window.checked=async()=>{
  if(open)throw Error('query not finished')
  let rows=[]
  for(const {gl,q,n,label,opacity}of pending.splice(0)){
   for(let i=0;i<120&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++)await new Promise(requestAnimationFrame)
   if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))throw Error('timed out waiting for GPU')
   rows.push({n,label,opacity,passed:!!gl.getQueryParameter(q,gl.QUERY_RESULT)})
   gl.deleteQuery(q)
  }
  return rows
 }
}
const locked=()=>assert(/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6})))
const scenes={pressure:[27,29,30,31,37,42,50,51,52],boarding:[41,42,43,44,45]}
const log=[]
locked()
const b=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-size=1440,900','--window-position=0,0']})
try{
 for(const [k,dir] of [['base',base],['fix',fix]]){
  const repo=path.resolve(dir)
  const {createServer}=await import(path.join(repo,'node_modules/vite/dist/node/index.js'))
  const server=await createServer({root:repo,configFile:false,server:{port:0,host:'127.0.0.1',hmr:false},plugins:[{name:'qa-depth',transformIndexHtml:{order:'pre',handler(html,ctx){
   if(ctx.path!=='/tests/combat.html')return
   assert(html.includes('const frame=display.draw('))
   return html.replace('<script type="module">','<script type="module">\nimport {Sprite as WatchedSprite} from "three"\n;('+observe.toString()+')(WatchedSprite)\n')
    .replace('const frame=display.draw(','window.checking=draw?n:null; const frame=display.draw(')
  }}}]})
  try{
   await server.listen()
   for(const quality of ['fine','low'])for(const [name,frames]of Object.entries(scenes)){
    locked()
    const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message.slice(0,155))})
    let input
    await p.route('**/review-data/input.json',async route=>{input=JSON.parse(route.request().postData());await route.fulfill({status:200,body:'ok'})})
    const u=new URLSearchParams({[quality]:'1',take:name,samples:frames.join(','),fps:30})
    await p.goto(server.resolvedUrls.local[0]+'tests/combat.html?'+u,{waitUntil:'domcontentloaded'})
    for(const n of frames){
     await p.waitForFunction(n=>['failed','frame'+n].includes(document.querySelector('output').textContent),n,{timeout:30000})
     assert.equal(await p.locator('output').textContent(),'frame'+n)
     const signals=await p.evaluate(()=>window.checked())
     assert(signals.every(x=>x.n===n))
     log.push({k,name,n,quality,signals})
     await p.keyboard.press('Enter')
    }
    await p.waitForFunction(()=>document.querySelector('output').textContent==='done')
    assert(input.capture.renderer.includes('Apple M4')&&!input.capture.software)
    assert.deepEqual(errors,[])
    console.log(k,name,quality,log.length)
    fs.writeFileSync(root+'/depth.json',JSON.stringify(log,null,2)+'\n')
    await p.close()
   }
  }finally{await server.close()}
 }
}finally{await b.close()}
const select=k=>log.filter(x=>x.k===k).map(({k,...fields})=>fields)
assert.deepEqual(select('base'),select('fix'))
for(const name of ['Muzzle flash','Drift','scope']){
 const v=select('fix').filter(q=>q.signals.some(s=>s.label===name&&s.opacity>0&&s.passed))
 console.log(name,v.length)
 assert(v.length)
}
