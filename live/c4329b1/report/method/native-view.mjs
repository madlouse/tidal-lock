import {b,p,goto,wait,m,k,log,save,shot,$} from './common-relay.mjs'
import assert from 'node:assert/strict'
const records=[]
async function snap(stage,delay=350) {
 await wait(delay)
 const row=await p.evaluate(stage=>{
  const w=document.querySelector('#world')
  return {stage,time:performance.now(),focus:document.hasFocus(),visible:document.visibilityState,locked:document.pointerLockElement?.id??null,enabled:typeof w?.requestPointerLock==='function',turn:w?.framing?.turn??0,side:w?.framing?.side,offhand:w?.framing?.offhand,camera:w?.dataset.camera,weapon:w?.dataset.weapon,rounds:document.querySelector('#ammo')?.innerText,notice:document.body.innerText.split('\n').filter(l=>/锁定|拖动|方向键|重试/.test(l)),events:window.pointerEvidence.slice()}
 },stage)
 records.push(row);save('data',records)
 log('view',stage,row.focus,row.locked,row.turn,row.camera,row.weapon,row.rounds,row.notice)
 await shot(stage)
 return row
}
try{
 await goto()
 const session=await p.context().newCDPSession(p)
 await session.send('Emulation.setFocusEmulationEnabled',{enabled:false})
 await p.evaluate(()=>{
  window.pointerEvidence=[]
  for(const name of ['pointerlockchange','pointerlockerror','visibilitychange','focus','blur'])document.addEventListener(name,()=>pointerEvidence.push([performance.now(),name,document.pointerLockElement?.id||null,document.visibilityState]))
 })
 await $('deployPlan').click()
 await p.locator('#kitForm input[value="first"]').check()
 await $('tryGun').click()
 await $('ammo').waitFor()
 // Opt in to the game's turn sequence number without collecting pointer paths.
 await p.evaluate(()=>{document.querySelector('#world').onTurn??=()=>{}})
 await m.move(945,490)
 let before=await snap('before')
 await k.press('f')
 let attempt=await snap('first-f',650)
 assert.equal(attempt.rounds,before.rounds)
 if(!attempt.locked){
  await k.press('f')
  attempt=await snap('second-f',670)
  assert.equal(attempt.rounds,before.rounds)
 }
 await k.press('v');await snap('right',550)
 await k.press('x');const left=await snap('left',550)
 await wait(3000)
 const after=await snap('after-toast')
 await k.down('ArrowRight');await wait(155);await k.up('ArrowRight')
 const turned=await snap('keyboard')
 await m.down({button:'right'});await wait(420);await m.move(820,486,{steps:12})
 const aimed=await snap('drag',390)
 await k.down('Space');await wait(115);await k.up('Space')
 const shotRow=await snap('shot',420);await m.up({button:'right'})
 await k.press('Escape');await wait(350)
 if(!await $('resume').isVisible())await k.press('Escape')
 await $('resume').waitFor({timeout:4000});await snap('paused')
 await $('resume').click()
 await snap('resume')
 assert(Number(shotRow.rounds)<Number(before.rounds))
 assert.equal(left.side,-1)
 assert(turned.turn>after.turn && aimed.turn>turned.turn)
 if(!attempt.locked)assert(after.notice.some(s=>s.includes('方向键')&&s.includes('右键')))
 assert.deepEqual((await p.pageErrors()).map(x=>x.message),[])
}finally{await b.close()}
