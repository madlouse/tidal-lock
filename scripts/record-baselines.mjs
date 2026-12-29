// Run in a Linux software-rendered Chromium session restricted to CPUs
// 0-3. Each input directory holds one independent verify-sessions run.
// Keep an entire trial. Never sort or splice individual frames or shots.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const [folder,out='scripts/cloud-trials.json']=process.argv.slice(2)
assert(folder,'Provide the directory containing 01-desktop, 02-phone, ...')
const windows={desktop:[1280,720,1],phone:[844,390,2],tablet:[1180,820,2]}
const order='dpt ptd tdp pdt dtp tpd'.replaceAll(' ','')
const keys=Object.keys(windows)
const rows=Object.fromEntries(keys.map(k=>[k,[]]))
const sha=createHash('sha256').update(await readFile('dist/index.html')).digest('hex')
const fields='base auto range complete quality requested software compat thread resolution buffer dpr ticks entryMs activeMs inputs gaps'.split(' ')
const round=x=>Math.round(x*10)/10
let version
for(let i=0;i<order.length;i++){
  const preset=keys.find(k=>k.startsWith(order[i]))
  const read=async file=>JSON.parse(await readFile(join(folder,String(i+1).padStart(2,'0')+'-'+preset,file+'.json'),'utf8'))
  const meta=await read('series'),sample=await read('trial-001')
  assert.equal(meta.preset,preset)
  assert.equal(meta.engine,'chromium')
  assert.equal(meta.version,version??=meta.version)
  assert.equal(meta.rows.length,1)
  assert.equal(meta.quality,'auto')
  assert.equal(meta.base,sha)
  assert.equal(sample.base,sha)
  assert.deepEqual([...sample.resolution,sample.dpr],windows[preset])
  assert(sample.software && sample.quality==='low' && sample.requested==='auto')
  assert(sample.auto && sample.complete && sample.range && !sample.resized && !sample.interrupted && !sample.resumed)
  assert(sample.activeMs>=18000 && sample.gaps.length>1)
  const shots=sample.inputs.filter(e=>e.kind==='fire')
  assert.deepEqual(shots.map(s=>s.held),['ar','ar','smg','smg','sr','sr'])
  assert(shots.every(s=>s.drawn>=s.receipt && Number.isFinite(s.receipt) && Number.isFinite(s.drawn)))
  const hz=round(1000*sample.gaps.length/sample.activeMs)
  assert.equal(hz,meta.rows[0].sceneHz)
  const data=Object.fromEntries(fields.map(k=>[k,sample[k]]))
  const {p95,fireMs}=meta.rows[0]
  // Match the viewer's nearest-rank estimator (third of six shots).
  assert.equal(fireMs,shots.map(s=>s.receipt).sort((a,b)=>a-b)[2])
  assert.equal(p95,sample.gaps.map(g=>g[1]).sort((a,b)=>a-b)[Math.ceil(.95*sample.gaps.length)-1])
  rows[preset].push({hz,p95,fireMs,data,id:i+1})
}
const selected=keys.map(preset=>{
  const runs=rows[preset],n=runs.length
  assert.equal(n,6)
  const rates=runs.map(r=>r.hz).sort((a,b)=>a-b)
  // Compare in half-tenths. The median of 20.2 and 20.3 is 20.25,
  // so both runs are equally close. Prefer the earlier run on a tie.
  const middle=Math.round(rates[2]*10)+Math.round(rates[3]*10)
  const median=middle/20
  const distance=r=>Math.abs(Math.round(r.hz*20)-middle)
  const {data,id,hz}=[...runs].sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0]
  console.log(preset,rates,'median',median,'selected',id,hz)
  const series=runs.map(({hz,p95,fireMs})=>({hz,p95,fireMs}))
  return {title:'云电脑 · '+data.resolution.join(' × '),cloud:{n,median,version:version.split('.')[0],id,series},data}
})
await writeFile(out,JSON.stringify(selected)+'\n')
