import {p,b,m,k,goto,wait,shot,save,log,$,dir} from './common31.mjs'
import {probe} from './probe.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
try{
 await p.addInitScript(probe);await goto()
 const rows=['run,quiet_sec,alert_after_sprint_ms,hp,ammo,frame_count,scene_hz,p95_ms,max_ms,hidden,shot_receipt_ms']
 for(let i=1;i<=6;i++){
  await $('go').click();await $('ammo').waitFor()
  await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2000)
  await k.down('e');await wait(1200);await k.up('e');await wait(1800)
  const quiet=await p.evaluate(()=>[performance.now()-readings.start,document.querySelector('#hp').textContent,document.querySelector('#bagCount').textContent,document.querySelector('#contact').innerText])
  if(i===1)await shot('quiet')
  assert.equal(quiet[1],'100');assert.equal(quiet[2],'1')
  assert.ok(!await $('contact').isVisible())
  if(i%2===0){await k.press('v');await wait(320);await k.press('x');await wait(230)}
  await k.down('Shift');await k.down('w')
  await p.waitForFunction(()=>document.querySelector('#liveContact')?.offsetWidth>0,null,{timeout:6600})
  await k.up('w');await k.up('Shift')
  const alert=await p.evaluate(()=>[performance.now()-readings.start-readings.inputs.find(v=>v.key==='KeyW').at,document.querySelector('#hp').textContent])
  if(i<=2)await shot('contact'+i)
  await m.down({button:'right'});await wait(330);await k.down('Space');await wait(470);await k.up('Space');await m.up({button:'right'})
  await wait(2200)
  const run=await p.evaluate(()=>({...readings}))
  save('run'+i,run)
  const gaps=run.gaps.map(a=>a[1]).sort((a,b)=>a-b)
  rows.push([i,(quiet[0]/1000).toFixed(2),alert[0].toFixed(1),alert[1],run.events.at(-1)[5],gaps.length,(gaps.length*1000/run.gaps.at(-1)[0]).toFixed(2),gaps[Math.floor(gaps.length*.95)],gaps.at(-1),run.hidden,run.inputs.find(a=>a.key==='Space')?.receipt].join(','))
  fs.writeFileSync(dir+'/summary.csv',rows.join('\n')+'\n')
  if(!await $('back').isVisible()){await k.press('Escape'); await $('abandon').click();await $('confirmLeave').click()}
  await $('back').click()
 }
}finally{await b.close()}
