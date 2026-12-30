import {p,b,m,k,goto,wait,shot,save,log,$,fixed,args,dir} from './common-relay.mjs'
import {probe} from './probe.mjs'
import {execFileSync} from 'node:child_process'
const right={button:'right'},hold=async(key,ms)=>{await k.down(key);await wait(ms);await k.up(key)}
const aim=()=>m.down(right),release=()=>m.up(right),key=s=>k.press(s)
const result=async()=>await $('back').isVisible()
async function launch(mode='standard',view='first',weapon='ar',trial=false){
  await $('deployPlan').click()
  for(const id of [mode,weapon,view])await p.locator('#kitForm input[value="'+id+'"]').check()
  if(!trial)await $('ready').click()
  await m.move(900,490)
  const start=Date.now()
  await $(trial?'tryGun':'go').click()
  await $('ammo').waitFor({timeout:55000})
  await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2000)
  await m.move(900,490)
  return Date.now()-start
}
async function finish(id,entry,meta){
  await $('back').waitFor({timeout:45000})
  let run=await p.evaluate(()=>({...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize}))
  run.entry=entry;run.meta=meta
  save(id,run)
  let arr=run.gaps.map(r=>r[1]).sort((a,b)=>a-b),ms=run.gaps.at(-1)?.[0]||0
  log(id,meta,entry,ms,Math.round(arr.length*10000/ms)/10,arr[Math.ceil(arr.length*.95)-1],arr.at(-1),run.report.slice(0,95),run.inputs.filter(x=>x.receipt).map(x=>x.receipt))
  await $('back').click()
  return ms
}
const therm=()=>log('therm',execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}))
async function lane(shoot){
  await hold('e',1130)
  if(shoot){
    for(const n of [1,2]){
      if(n===2){await aim();await m.move(865,490,{steps:4});await wait(270)}
      await k.down('Space')
      try{await p.waitForFunction(n=>document.querySelector('#message').textContent.includes('× '+n)||document.querySelector('#message').textContent.includes('×'+n),n,{timeout:1400})}catch{}
      await k.up('Space')
      if(n===2){await m.move(900,490,{steps:4});await release()}
    }
  }
  await k.down('Shift');await k.down('w')
  let dist=async d=>p.waitForFunction(d=>{let v=document.getElementById('distance');return !v||Number(v.textContent.match(/(\d+) m/)?.[1])<=d||document.getElementById('back')},d,{timeout:15000})
  try{await dist(13)}catch{}
  await k.up('Shift')
  try{await dist(2)}catch{}
  await k.up('w')
  if(!await result())await key('q')
}
async function soak(seconds){
  therm()
  let sum=0,i=0
  const modes=['standard','lockdown','scout']
  while(sum<seconds*1000){
    let mode=modes[Math.floor(i/2)%3],style=i%2?'rush':'clear',id='raid'+String(i+1).padStart(2,'0')
    let t=await launch(mode)
    await lane(style==='clear')
    sum+=await finish(id,t,{mode,style})
    if(++i%8===0)therm()
  }
  therm();log('total',sum,i)
  await fixed(['auto','auto','auto'])
}
try{
await p.addInitScript(probe);await goto();await wait(300)
if(args[0]==='visual')await (await import('./visuals.mjs')).visual({launch,finish,hold,p,k,m,key,aim,release,wait,shot,log,save,$,result,right,lane})
else await soak(Number(args[0]||600))
}catch(e){log('FAIL',String(e),e.stack,await p.locator('body').innerText());await shot('failure');process.exitCode=1}finally{await b.close()}
