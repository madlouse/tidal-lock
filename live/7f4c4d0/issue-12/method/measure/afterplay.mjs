// Production timing check in the same tab, after the last ordinary round.
import {p,dir,$,save,shot,log,url} from './raid/common.mjs'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export async function afterplay(hardware,index){
 const focused=()=>p.evaluate(()=>!document.hidden&&document.hasFocus())
 assert(hardware())
 const doc=await p.goto(url+'check.html',{waitUntil:'domcontentloaded',timeout:90000})
 assert.equal(doc.status(),200)
 assert.equal(createHash('sha256').update(await doc.body()).digest('hex'),process.env.CHECK_SHA)
 await $('testAuto').waitFor()
 await p.evaluate(()=>{
   window.health=[]
   for(const kind of ['blur','visibilitychange','resize'])addEventListener(kind,()=>health.push([kind,performance.now()]))
 })
 for(let i=1;i<=3;i++){
  assert(hardware()&&await focused())
  await $('testQuality').selectOption('auto')
  await $('testAuto').click()
  await $('saveSample').waitFor({timeout:60000})
  const dl=p.waitForEvent('download')
  await $('saveSample').click()
  const file=dir+'/afterplay-'+i+'.json'
  await (await dl).saveAs(file)
  const d=JSON.parse(fs.readFileSync(file))
  assert.equal(d.base,index)
  assert(d.requested==='auto'&&d.complete&&d.range&&d.auto&&!d.software&&!d.compat&&!d.interrupted&&!d.resized&&!d.resumed&&await focused())
  const fire=d.inputs.filter(v=>v.kind==='fire')
  assert.equal(fire.length,6)
  assert(fire.every(v=>v.drawn>=v.receipt&&v.receipt>0))
  log('afterplay',i,d.summary.p95,Math.max(...d.gaps.map(g=>g[1])),Math.max(...fire.map(v=>v.drawn)))
  if(i!==2)await shot('afterplay-'+i)
 }
 const events=await p.evaluate(()=>health)
 save('afterplay-health',events)
 assert.deepEqual(events,[])
 assert.deepEqual((await p.pageErrors()).map(e=>e.message),[])
}
