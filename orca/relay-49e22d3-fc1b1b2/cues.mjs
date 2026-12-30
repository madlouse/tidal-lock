import {createGame,step,visible} from './integrated/src/sim.js'
import {contactReadout,sniperReadout} from './integrated/src/dispatch.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
function newRun(seed,patrol,hz){
 const g=createGame(1,seed,{difficulty:'standard',patrol,weapon:'ar'}),p=g.players[0]
 const signal=g.bots.find(b=>b.role==='signal'),read=sniperReadout()
 let prior=0,active=null,sent=null,attempts=0,tick=0,first=null
 function play(input={}){
  if(p.status!=='alive')return
  tick++
  step(g,[input],1/hz)
  const threats=g.bots.filter(b=>b.hp&&b.target===0)
  const {alarm}=read(p,g.bots,p.yaw,g.time,g.events)
  const order=g.events.find(e=>e.id>prior&&e.target===0&&e.type==='relay')
  const view=contactReadout(threats,{alarm,sent:!!order})
  if(alarm)assert.equal(alarm.text,view.primary)
  const text=[view.primary,view.secondary].some(s=>s.includes('通信兵呼援'))
  if(order){
   assert.ok(!sent && active && !text)
   assert.ok([view.primary,view.secondary].some(s=>s.includes('增援已出发')))
   assert.equal(tick-active.start,hz*1.6)
   assert.equal(active.ticks,hz*1.6)
   sent={...active,orderAt:tick};prior=order.id
  }
  if(signal.callProgress!=null){
   assert.ok(text);assert.equal(signal.callProgress,view.call)
   if(!active){
    attempts++;first??=tick
    active={start:tick,ticks:0,both:0}
   }
   active.ticks++
   if(alarm)active.both++
  }else{assert.equal(text,false);active=null}
  return {text,alarm:!!alarm}
 }
 return {g,p,signal,play,get state(){return {first,active,sent,attempts,tick}}}
}
let turns=[]
for(const patrol of [false,true])for(const hz of [30,60])for(const turn of [0,1,-1]){
 const {seed}=patrol?{seed:1909042}:{seed:42}
 const r=newRun(seed,patrol,hz)
 let steer=false,seen=0
 for(let n=0;n<10*hz;n++){
  let dir=steer?turn:0
  const {text}=r.play(n<68*hz/60?{search:true}:{forward:dir||1,right:dir,sprint:true})
  seen=text?seen+1:0
  if(seen>=.3*hz)steer=true
  if(r.state.first && r.state.tick-r.state.first>=1.6*hz)break
 }
 turns.push({patrol,hz,seed,turn,first:r.state.first,deadline:r.state.tick,alive:r.p.status==='alive',called:!!r.state.sent,sight:visible(r.signal,r.p)})
 assert.ok(steer&&r.p.status==='alive'&&r.state.first)
 const cover=turn===(patrol?-1:1)
 assert.equal(!!r.state.sent,!cover)
 if(cover)assert.ok(!visible(r.signal,r.p)&&!r.state.active)
}
console.log('turns matched',turns.length)
fs.writeFileSync('log/turns.json',JSON.stringify(turns,null,1))
const csv=fs.readFileSync('integrated/docs/media/qa/33-cues.csv','utf8').trim().split('\n').slice(1)
const records=[]
for(const row of csv){
 const [seed,difficulty,tactic,status,time,hp,kills,rounds,source,sent,attempts,ticks,...rest]=row.split(',')
 const r=newRun(+seed,true,60),{p,g,play}=r
 for(let n=0;n<68;n++)play({search:true})
 while(p.status==='alive'&&p.z>-33.5&&g.time<16){
  const lane=p.z>24?0:p.z>-19?2.4:-1.4
  const right=tactic==='flank' && Math.abs(p.x-lane)>.07?Math.sign(lane-p.x):0
  play({yaw:0,right,forward:1,sprint:p.z>-22.5})
 }
 play({heal:true})
 while(p.status==='alive'&&g.time<180)play()
 const stats=r.state
 const rec={seed:+seed,tactic,category:rest.at(-1),result:p.status,time:+g.time.toFixed(2),hp:p.hp,attempts:stats.attempts,sent:!!stats.sent,overlap:stats.sent?.both||0,ticks:stats.sent?.ticks||0}
 rec.match=p.status===status&&rec.time===+time&&p.hp===+hp&&rec.sent===!!+sent&&(!rec.sent||rec.ticks===+ticks)
 records.push(rec)
}
fs.writeFileSync('log/cues-runs.json',JSON.stringify(records,null,1))
for(const category of new Set(records.map(r=>r.category))){
 const set=records.filter(r=>r.category===category),sum=f=>set.filter(f).length
 console.log(category,{n:set.length,matched:sum(r=>r.match),sent:sum(r=>r.sent),overlap:sum(r=>r.overlap>0),with96:sum(r=>r.ticks===96),escaped:sum(r=>r.result==='escaped')})
}
console.log('mismatches',records.filter(r=>!r.match).slice(0,2))
assert.equal(records.length,224);assert.ok(records.every(r=>r.match))
