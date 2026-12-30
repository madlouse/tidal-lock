// Independent audit of recorded data. Can be used from method/ in a downloaded evidence folder.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const base=process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const read=f=>fs.readFileSync(path.join(base,f),'utf8')
const records=fs.readdirSync(path.join(base,'data','trials')).filter(n=>n.endsWith('.ndjson')).sort().flatMap(n=>read('data/trials/'+n).trim().split('\n').map(JSON.parse))
const result=JSON.parse(read('data/result.json'))
const n=records.length,clock=x=>Math.round(x*1000)/1000
assert.equal(n,result.rounds)
let active=0
const rows=read('stats/groups.csv').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(x=>x.split(','))
const names=rows.shift()
const stats=rows.map(x=>Object.fromEntries(x.map((v,i)=>[names[i],v])))
const tr=!!records[0].signals
const buckets={all:{},first:{},third:{}},same=[]
const add=(b,k,vals)=>{b[k]??=[];for(const v of vals)b[k].push(v)}
for(const [idx,row] of records.entries()){
 const run=row.run||row,mode=run.meta.view
 assert(['first','third'].includes(mode))
 assert.equal(run.meta.n??run.meta.number,idx+1)
 assert(run.init.visible&&run.init.focus)
 const gap=[]
 let prev=0
 for(const [tick,span] of run.gaps){
  assert(tick>prev && span>0 && Math.abs(tick-prev-span)<0.101)
  prev=tick
  gap.push(span)
 }
 active+=prev
 for(const tag of ['all',mode]){
  add(buckets[tag],'scene',gap)
  if(tr)for(const [k,times]of Object.entries(row.signals.clockTimes)){
   const later=times.map(t=>Math.round(t*1000))
   const span=later.slice(1).map((e,i)=>(e-later[i])/1000)
   assert(span.every(v=>v>0))
   add(buckets[tag],k,span)
  }
 }
 if(run.meta.mode!=='lockdown'||run.meta.style!=='clear'||run.meta.swap)continue
 const w=run.inputs.find(v=>v.action==='keydown'&&v.key==='KeyW').at
 const match={i:idx+1,mode,total:0,window:0,same:0,exact:0,span:[],long:0}
 for(const [stop,dur] of run.gaps){
  const start=Math.round(10*(stop-dur))/10
  if(start<w)continue
  const hud=run.events.findLast(e=>e[0]<=start)
  if(!hud)continue
  if(start<=w+4007.7&&w+4007.7<stop)match.window++
  ++match.total
  if(hud[5]!=='0'||!hud[8].includes('多名守卫锁定')||!hud[8].includes('身后脚步'))continue
  const d=Number(/(\d+) m$/.exec(hud[2])?.[1])
  if(!(d>=30&&d<=42&&+hud[1]>0&&+hud[1]<=20))continue
  match.span.push(dur)
  ++match.same
  if(mode==='third'&&d===37&&hud[1]==='11')++match.exact
  if(dur>100)++match.long
 }
 same.push(match)
}
assert(Math.abs(active-result.active_ms)<0.2)
for(const [tag,group] of Object.entries(buckets))for(const [metric,values] of Object.entries(group)){
 const sorted=values.sort((a,b)=>a-b)
 const row=stats.find(o=>o.group===tag && (!tr || o.signal===metric))
 assert(row,tag+' '+metric)
 assert.equal(+row.intervals,values.length)
 assert.equal(+row.peak_ms,sorted.at(-1))
 assert.equal(+row.p95_ms,sorted[Math.ceil(sorted.length*95/100)-1])
 for(const k of [25,50,100])assert.equal(+row['over'+k],values.filter(v=>v>k).length)
 if(tag==='all')console.log(metric,values.length,sorted[Math.ceil(values.length*.95)-1],sorted.at(-1),row.over100)
}
for(const mode of ['first','third']){
 const x=same.filter(k=>k.mode===mode)
 const count=k=>x.filter(m=>m[k]>0).length
 console.log(mode,'path',x.length,'W+4007.7',count('window'),'similar',count('same'),'exact',count('exact'),'long',count('long'))
}
if(tr)for(const [condition,field] of [['combined','same'],['same-values-right','exact'],['W+4.0077','window']]){
 const row=stats.find(v=>v.group==='all/'+condition)
 assert.equal(+(row?.rounds||0),same.filter(x=>x[field]>0).length)
 assert.equal(+(row?.intervals||0),same.reduce((s,m)=>s+m[field],0))
}
console.log('checked',n,clock(active),'ms')
