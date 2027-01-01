// Compare approaches to the same two cases. --pace holds the approach
// fixed, then follows the rail or a live compass. No firing or room hooks.
import assert from 'node:assert/strict'
import { createGame,step,visible } from '../src/sim.js'
import { returnGuide } from '../src/manifest.js'
import { EXITS } from '../src/map.js'
import { breakReadout } from '../src/dispatch.js'

const details=process.argv.includes('--details')
const verify=process.argv.includes('--verify')
// The second series is disjoint from the original issue's 100 seeds.
const extra=process.argv.includes('--extra')
const pace=process.argv.includes('--pace')
const count=100
const clock=t=>t?.toFixed(2)??''
function raid(seed,difficulty,hz,side,route){
  const game=createGame(1,seed,{difficulty,patrol:true}),p=game.players[0]
  const home=returnGuide(route!=='old'),opening=breakReadout()
  const spans=[]
  let pickup,entry,ready,aid,completed,hitDuring=false
  const guard=game.bots.find(b=>b.role==='raider' && b.x*side>36)
  const spawn=guard?.x
  let sight,hit,contact,shot
  const play=(seconds,input,stop=()=>false)=>{
    for(let i=0;i<Math.ceil(seconds*hz) && p.status==='alive' && !stop();i++){
      const seq=game._seq,meds=p.meds
      step(game,[typeof input==='function'?input():input],1/hz)
      const locked=game.bots.some(b=>b.hp && b.target===0)
      if(sight==null && locked)sight=game.time
      if(pace){
        const last=spans.at(-1)
        if(locked && !last?.live)spans.push({start:game.time,live:true})
        if(!locked && last?.live){last.live=false;last.end=game.time}
        if(p.inExit)entry??=game.time
        if(aid && !completed){
          // A last-tick hit can coincide with the +50 HP and disappear
          // in a comparison of the two health bars.
          if(game._seq>seq && game.events.some(e=>e.id>seq && e.type==='shot' && e.target===p.id && e.damage>0))hitDuring=true
          if(meds>p.meds)completed=game.time
        }
        if(!pickup){
          home(game,p,true)
          opening(game.time,locked,false)
        }
      }
      if(p.hp<100)hit??=game.time
      if(guard?.target===0 && contact==null){
        assert.ok(visible(guard,p),seed+' blocked sight line')
        contact=game.time
      }
      if(guard && shot==null && game._seq>seq && game.events.some(e=>
        e.id>seq && e.type==='shot' && e.who===guard.id)){
        shot=game.time
        assert.ok(visible(guard,p) && shot>contact+.5,seed+' shot without warning or sight')
      }
    }
  }
  function walk(axis,goal,tolerance=.85){
    const delta=goal-p[axis],sign=Math.sign(delta)
    const arrived=()=>(goal-p[axis])*sign<.065
    // A glancing collision can slide the runner into the end of the
    // wall. Steer back to the original lane using only our own position.
    const other=axis==='x'?'z':'x',line=p[other]
    play(Math.abs(delta)/8+1.7,()=>{
      const offset=line-p[other]
      const correct=Math.abs(offset)>tolerance?Math.sign(offset):0
      return axis==='x'?{sprint:true,right:sign,forward:-correct}:
        {sprint:true,right:correct,forward:-sign}
    },arrived)
    assert.ok(arrived() || p.status!=='alive',seed+' blocked at '+axis+' '+goal)
  }
  play(68/60,{search:true})
  assert.equal(p.bag.length,1)
  const first=p.value
  const east=side===1
  const inside=route==='inside'
  walk('z',35.7)
  // At the western stacks the walkable centreline is between 36.86
  // and 38.14 m from mid-port after allowing for the player's radius.
  walk('x',side*(inside?37.5:45.9))
  if(inside){
    // Pass the near container on the inside of the rail, then cut
    // across behind the short wall instead of running the open length.
    walk('z',10,.35)
    if(east){
      walk('x',35)
      walk('z',-1.5)
    }
    walk('x',side*43)
    walk('z',east?-5.45:8.55)
  }else{
    walk('z',east?-5.45:8.55)
    walk('x',side*43)
  }
  play(70/60,{search:true})
  assert.ok(p.bag.length===2 || p.status!=='alive',seed+' missed the case')
  pickup=p.bag.length===2?game.time:null
  const loaded=p.value,health=p.hp
  if(route==='rail' || route==='inside'){
    walk('x',side*45.9)
    walk('z',-35.6)
    walk('x',0)
  }else{
    // Follow the live compass, including replanning, all the way to the
    // centre. Like the rail, use at most one kit. No future sight checks.
    const goal=EXITS[0]
    play(18,()=>{
      const guide=home(game,p,true)
      const point=guide?.point??goal
      if(route!=='old' && !p.inExit)assert.ok(guide?.shore,seed+' lost return line')
      const quiet=opening(game.time,spans.at(-1)?.live,guide?.shore)
      if(!quiet)ready=null
      else ready??=game.time
      // A timing probe, not a record of HUD impressions. This runner
      // uses just lock history and HP, regardless of footsteps or radio.
      const heal=route==='early' && !aid && ready!=null && game.time-ready>=.25-1e-8 && p.hp<=75
      if(heal)aid=game.time
      return {heal,sprint:true,forward:1,yaw:Math.atan2(point.x-p.x,p.z-point.z)}
    },()=>Math.hypot(goal.x-p.x,goal.z-p.z)<.27)
    assert.ok(p.status!=='alive' || p.inExit,seed+' blocked heading '+route)
  }
  if(!aid)play(1/hz,{heal:true})
  play(4,{})
  assert.ok(['dead','escaped'].includes(p.status))
  assert.equal(p.rounds,0)
  const row={seed,difficulty,hz,bank:east?'east':'west',route,
    result:p.status,first,items:p.bag.length,hp:p.hp,seconds:clock(game.time),
    sight:clock(sight),hit:clock(hit),banked:p.status==='escaped'?p.value:0,
    shoreX:spawn??'',shoreSight:clock(contact),shoreShot:clock(shot)}
  if(!pace)return row
  // A two-second gap must follow a real lock ending on the return leg.
  // Don't count the quiet spawn, death, or time spent holding the ring.
  const end=entry??game.time
  const sustained=s=>(s.end??game.time)-s.start>=.4-1e-8
  const gap=spans.findIndex((s,i)=>pickup && s.end>=pickup && sustained(s) &&
    Math.min(end,spans[i+1]?.start??end)-s.end>=2-1e-8)
  const clear=gap<0?null:spans[gap].end
  const again=gap<0?null:spans.slice(gap+1).find(sustained)?.start
  const clearHeal=completed && completed<end && !hitDuring &&
    !spans.some(s=>s.start<=completed && (s.end??game.time)>aid)
  return {...row,pickup:clock(pickup),loaded,health,entry:clock(entry),
    clear:clock(clear),nextSight:gap<0?'':clock(spans[gap+1]?.start),again:clock(again),
    aid:clock(aid),completed:clock(completed),hitDuring:+hitDuring,clearHeal:Number(!!clearHeal)}
}

const seedAt=n=>extra?Math.imul(0x9e3779b1,n)>>>0:23281*n
let header=false
function print(row){
  if(!header)console.log(Object.keys(row).join(','))
  header=true
  console.log(Object.values(row).join(','))
}

function compareReturns(hz,side){
  const routes=['rail','old','cover','early']
  const runs=routes.map(()=>[])
  const pickup=r=>[r.pickup,r.first,r.loaded,r.health,...[r.sight,r.hit].map(t=>+t<=+r.pickup?t:'')]
  for(let n=1;n<=count;n++){
    const rows=routes.map(route=>raid(seedAt(n),'lockdown',hz,side,route))
    rows.forEach((r,i)=>{
      assert.deepEqual(pickup(r),pickup(rows[0]))
      if(details)print(r)
      runs[i].push(r)
    })
  }
  const win=r=>r.result==='escaped'
  const summaries=runs.map((rows,i)=>{
    const base=rows[0].route==='early'?runs[routes.indexOf('cover')]:runs[0]
    const tally=match=>rows.filter(match).length
    const stats={route:routes[i],wins:tally(win),gap:tally(r=>r.clear),again:tally(r=>r.again),
      better:tally((r,n)=>win(r) && !win(base[n])),worse:tally((r,n)=>!win(r) && win(base[n])),
      early:tally(r=>r.aid),completed:tally(r=>r.completed),clearHeal:tally(r=>r.clearHeal),hit:tally(r=>r.hitDuring)}
    if(!details)console.log(hz,side===1?'east':'west',stats)
    return stats
  })
  if(verify){
    const [rail,old,cover,early]=summaries
    assert.ok(cover.again>Math.max(rail.again,old.again),'Lost the second contact after a usable break')
    assert.ok(cover.gap>Math.max(rail.gap,old.gap),'No additional time out of sight')
    assert.ok(cover.wins>old.wins && cover.wins<count,'Check for a trap or a guaranteed way out')
    assert.ok(early.clearHeal>0,'No dressing completed out of sight before the ring')
  }
}

for(const hz of [60,30]){
  if(pace){
    for(const side of [1,-1])compareReturns(hz,side)
    continue
  }
  for(const difficulty of ['standard','lockdown'])compareApproaches(hz,difficulty)
}

function compareApproaches(hz,difficulty){
  let total=0,saved=0,lost=0
  for(const side of [1,-1]){
    let wins=0,alternate=0,contact=0,exposed=0,better=0,worse=0
    for(let n=1;n<=count;n++){
      const seed=seedAt(n)
      const a=raid(seed,difficulty,hz,side,'rail'),b=raid(seed,difficulty,hz,side,'inside')
      assert.equal(a.first,b.first)
      if(details)for(const row of [a,b])print(row)
      const direct=a.result==='escaped',detour=b.result==='escaped'
      wins+=Number(direct)
      alternate+=Number(detour)
      contact+=Number(a.shoreSight!=='' && a.shoreShot!=='')
      exposed+=Number(a.hit!=='' && Number(a.hit)<20)
      if(!direct && detour)better++
      if(direct && !detour)worse++
    }
    total+=wins
    saved+=better
    lost+=worse
    if(!details)console.log(hz,difficulty,side===1?'east':'west',{wins,alternate,better,worse,contact,exposed})
    if(verify){
      assert.ok(wins>0 && alternate>0)
      assert.ok(contact>0 && exposed>0,'No contested crossing on side '+side)
    }
  }
  if(verify && difficulty==='lockdown'){
    assert.ok(total<2*count*.9,'Uncontested rail runs '+total+'/'+(count*2))
    assert.ok(saved>lost,'The alternate approach should save more runs than it costs')
  }
  if(!details)console.log({hz,difficulty,total,saved,lost})
}
