import {b,p,m,k,dir,log,shot,goto,save,wait,$} from './common-relay.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const states=[]
const mark=async (name)=>{
 const x=await p.evaluate(name=>{
  const info=id=>document.getElementById(id)?.innerText
  return {name,ms:+(performance.now()-qaSfx.start).toFixed(2),ammo:info('ammo'),targets:info('totalTargets'),clock:info('time'),tag:info('identify'),angle:document.getElementById('world')?.dataset.camera,gun:document.getElementById('world')?.dataset.held,summary:info('modalTitle')}
 },name)
 log('mark',x);states.push(x);save('sound',states);return x
}
try{
 await p.addInitScript(()=>{
  const original=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(dest,...args){
   const r=original.call(this,dest,...args)
   if(dest===this.context.destination&&this.context instanceof AudioContext&&!window.qaSfx){
    const capture=this.context.createMediaStreamDestination()
    original.call(this,capture)
    const recorder=new MediaRecorder(capture.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
    const chunks=[]
    recorder.ondataavailable=e=>chunks.push(e.data)
    window.qaSfx={recorder,chunks,hz:this.context.sampleRate}
   }
   return r
  }
 })
 await goto()
 await $('deployPlan').click()
 await p.locator('#kitForm input[value="smg"]').check()
 await $('tryGun').click();await $('ammo').waitFor()
 await wait(620)
 log('rate',await p.evaluate(()=>{qaSfx.start=performance.now();qaSfx.recorder.start(200);return qaSfx.hz}))
 await m.move(960,540)
 for(const [i,[gun,dx,name,hold]]of [['smg',-200,'突击手',125],['ar',250,'巡卫',168],['sr',106,'狙击手',50]].entries()){
  if(i){await k.press(i===1?'1':'3');await wait(720)}
  await m.move(960,540);await m.down({button:'right'});await wait(405)
  await m.move(960+dx,540,{steps:6});await wait(230)
  const aimed=await mark(gun+'-aim')
  await shot(gun+'-aim')
  assert.equal(aimed.gun,gun)
  assert.ok(aimed.tag?.includes(name),'not identified '+name)
  if(!i)assert.equal(aimed.clock,'00:30')
  await mark(gun+'-trigger')
  await k.down('Space');await wait(hold);await k.up('Space')
  await wait(74);await shot(gun+'-hit')
  await m.up({button:'right'});await wait(570)
  const x=await mark(gun+'-end')
  if(i!==2)assert.equal(x.targets,(i+1)+' / 3')
 }
 await $('again').waitFor({timeout:2600});await mark('results');await shot('results')
 assert.equal(await $('modalTitle').innerText(),'试射达成')
 await wait(525)
 await $('back').click();await $('balance').waitFor()
 assert.equal(await $('balance').innerText(),'0')
 assert.deepEqual(await p.pageErrors(),[])
}catch(e){log(String(e));await shot('error').catch(()=>{});process.exitCode=1}
finally{
 const bytes=await p.evaluate(async()=>{
  if(!window.qaSfx?.start)return
  const ended=new Promise(resolve=>qaSfx.recorder.onstop=resolve)
  qaSfx.recorder.stop();await ended
  const buf=await new Blob(qaSfx.chunks).arrayBuffer()
  return Array.from(new Uint8Array(buf))
 }).catch(()=>null)
 if(bytes){fs.writeFileSync(dir+'/trial.webm',Buffer.from(bytes));log('audio bytes',bytes.length)}
 await b.close()
}
