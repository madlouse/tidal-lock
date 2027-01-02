import {chromium}from'playwright'
import {createServer}from'../release/node_modules/vite/dist/node/index.js'
import assert from'node:assert/strict'
import fs from'node:fs'
import path from'node:path'
import {execFileSync}from'node:child_process'
import {createHash}from'node:crypto'
const [id,tag]=process.argv.slice(2)
assert(['release'].includes(id)&&/^[a-zA-Z0-9-]+$/.test(tag))
const root=path.resolve(id),out='proof/prime/'+tag
const file=path.join(root,'src/review-state-reader.js')
const hash=k=>createHash('sha256').update(fs.readFileSync(k)).digest('hex')
const data={id,tree:execFileSync('git',['-C',root,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),source:hash(root+'/src/kit/effects.js'),observer:hash('measure/effects-check.mjs'),runner:hash(import.meta.filename),sessions:[],errors:[]}
fs.mkdirSync('proof/prime',{recursive:true})
assert(!fs.existsSync(out+'.json')&&!fs.existsSync(file))
const headless=process.env.HEADED!=='1'
function checkIdle(){
 const locked=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const thermal=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 assert((headless||locked)&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(thermal))
 return {t:new Date().toISOString(),locked,headless,thermal}
}
const fixed=[0,0,32,32]
const server=await createServer({root,configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false},plugins:[{name:'local-test-only',enforce:'pre',
 resolveId(name){if(name==='/src/review-state-reader.js')return file},
 load(key){if(key===file)return fs.readFileSync('measure/effects-check.mjs','utf8')}
}]})
let b
try{
 data.begin=checkIdle()
 await server.listen()
 b=await chromium.launch({headless,channel:'chrome',args:['--mute-audio','--window-position=0,0']})
 data.version=b.version()
 for(const dpr of [1,2])for(const low of [false,true]){
  const p=await b.newPage({viewport:{width:980,height:620},deviceScaleFactor:dpr})
  p.on('pageerror',e=>data.errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)data.errors.push([new URL(r.url()).pathname,r.status()])})
  const url=server.resolvedUrls.local[0]
  await p.goto(url+'tests/hud.html')
  const session=await p.evaluate(async({dpr,low})=>{
   const v=await import('/src/review-state-reader.js')
   return {...await v.take(dpr,low),focus:document.hasFocus(),visible:!document.hidden}
  },{dpr,low})
  data.sessions.push(session)
  console.log(id,dpr,low,'restored',session.rows.filter(r=>r.same).length,'factory',session.factory.same,'passes',session.factory.calls.length)
  await p.close()
 }
 data.end=checkIdle()
 assert.deepEqual(data.errors,[])
 for(const r of data.sessions){
  assert(r.focus&&r.visible&&r.device.includes('Apple M4')&&r.post===0)
  assert(r.rows.length===8)
  for(const q of r.rows){
   assert(q.before.error===0&&!q.before.lost&&q.before.target&&q.deliberate===q.fault)
   assert.equal(q.calls.length,1);assert(q.calls[0].isolated)
   const s=q.calls[0].reading
   assert.deepEqual(s.viewport,fixed);assert.deepEqual(s.scissor,fixed)
   assert(s.clip&&s.rawTest&&!s.auto&&!s.needs)
   assert.deepEqual(s.rawVP,fixed.map(v=>v*r.dpr))
   assert.deepEqual(s.rawClip,fixed.map(v=>v*r.dpr))
   assert.deepEqual(q.after,q.before)
  }
  assert(r.factory.calls.some(a=>a.clip&&a.viewport.join(',')==='0,0,32,32'&&!a.auto&&!a.needs))
  assert.deepEqual(r.factory.before,r.factory.after)
 }
 data.pass=true
} catch(e){data.failure=String(e);throw e}
finally{
 fs.writeFileSync(out+'.json',JSON.stringify(data)+'\n')
 if(b)await b.close()
 await server.close()
}
