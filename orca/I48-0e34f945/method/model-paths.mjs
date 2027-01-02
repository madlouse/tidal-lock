// Node >=22.15 diagnostic. Resolve the Vite ?url imports only, and feed actual
// repository GLBs through deliberately suspended local reads in this process.
import {registerHooks}from'node:module'
import {readFileSync,writeFileSync}from'node:fs'
import {pathToFileURL}from'node:url'
import {resolve,basename,join}from'node:path'
import {createHash}from'node:crypto'
import assert from'node:assert/strict'
import {setImmediate as next}from'node:timers/promises'
const [project,out]=process.argv.slice(2)
const base=pathToFileURL(resolve(project,'src')+'/')
const names=['rig','field','far','arms','armsField','armsFar']
const low=names.map((n,i)=>i%3===0?null:n)
const raw=Object.fromEntries(names.map(n=>[n,readFileSync(new URL('kit/'+n+'.glb',base))]))
const hash=bytes=>createHash('sha256').update(Buffer.from(bytes)).digest('hex')
const assetHook=registerHooks({load(url,context,load){
 if(!url.endsWith('.glb?url'))return load(url,context)
 assert(url.startsWith(base.href+'kit/'))
 const n=basename(new URL(url).pathname,'.glb')
 assert(names.includes(n))
 return {shortCircuit:true,format:'module',source:'export default '+JSON.stringify(n)}
}})
const record={node:process.version,hashes:Object.fromEntries(names.map(x=>[x,hash(raw[x])])),steps:[]}
let pending=[]
globalThis.fetch=(name,{signal})=>new Promise((resolve,reject)=>{
 assert(names.includes(name))
 const call={name,signal}
 pending.push(call)
 call.send=(bytes=raw[name])=>resolve({ok:true,arrayBuffer:async()=>Uint8Array.from(bytes).buffer})
 signal?.addEventListener('abort',()=>reject(signal.reason),{once:true})
})
const {encodedModels,forgetModels}=await import(new URL('models.js',base))
assetHook.deregister()
const active=(lo=false)=>{
 const c=new AbortController(),begin=pending.length,counts=[]
 const work=encodedModels(lo,{signal:c.signal,download:n=>counts.push(n)})
 const still=()=>pending.slice(begin)
 const snapshot=state=>record.steps.push({mode:lo?'low':'high',state,requests:still().map(v=>v.name),progress:counts})
 return {
  valid:async()=>{
   const bytes=await work
   const slots=lo?low:names
   assert.deepEqual(bytes.map(x=>x?hash(x):null),slots.map(x=>x?hash(raw[x]):null))
   assert.deepEqual(counts,Array.from({length:still().length},(_,i)=>still().length-i))
   snapshot('complete')
  },
  stop:async()=>{
   c.abort()
   await assert.rejects(work,{name:'AbortError'})
   assert(still().every(k=>k.signal.aborted))
   snapshot('cancelled')
  },
  bad:async()=>{
   await assert.rejects(work,/Incomplete equipment/)
   c.abort()
   snapshot('invalid')
  },still
 }
}
let d=active()
assert.equal(d.still().length,6)
await d.stop()
d=active(true)
assert.deepEqual(d.still().map(x=>x.name),['field'])
d.still()[0].send()
await next()
assert.equal(d.still().length,4)
for(const x of d.still().slice(1).reverse())x.send()
await d.valid()
d=active()
assert.deepEqual(d.still().map(x=>x.name).sort(),['arms','rig'])
d.still()[0].send()
await next()
await d.stop()
d=active()
assert.equal(d.still().length,1)
d.still()[0].send()
await d.valid()
await active().valid()
await active(true).valid()
forgetModels()
d=active()
for(const x of d.still())if(['field','far'].includes(x.name))x.send()
await next()
await d.stop()
d=active()
assert.deepEqual(d.still().map(x=>x.name).sort(),['arms','armsFar','armsField','rig'])
for(const x of d.still().reverse())x.send()
await d.valid()
forgetModels()
d=active()
d.still()[0].send(raw.field.subarray(0,42))
await d.bad()
d=active()
assert.equal(d.still().length,6)
for(const x of d.still())x.send()
await d.valid()
record.pass=true
writeFileSync(join(out,'model-paths.json'),JSON.stringify(record,null,2)+'\n')
console.log('PASS',record.steps.map(x=>x.requests.length).join('/'),'6 GLBs, tier switches, interrupted subsets, retry and byte identity')
