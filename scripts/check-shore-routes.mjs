// Two ordinary two-case runs. The operator follows the same landmarks
// regardless of the seed, guards or outcomes. No aim, firing or room hooks.
import assert from 'node:assert/strict'
import { createGame,step,visible } from '../src/sim.js'

const details=process.argv.includes('--details')
const verify=process.argv.includes('--verify')
// The second series is disjoint from the original issue's 100 seeds.
const extra=process.argv.includes('--extra')
const count=100
function raid(seed,difficulty,hz,side,inside){
  const game=createGame(1,seed,{difficulty,patrol:true}),p=game.players[0]
  const guard=game.bots.find(b=>b.role==='raider' && b.x*side>36)
  const spawn=guard?.x
  let sight,hit,contact,shot
  const play=(seconds,input,stop=()=>false)=>{
    for(let i=0;i<Math.ceil(seconds*hz) && p.status==='alive' && !stop();i++){
      const seq=game._seq
      step(game,[typeof input==='function'?input():input],1/hz)
      if(sight==null && game.bots.some(b=>b.target===0))sight=game.time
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
  walk('x',side*45.9)
  walk('z',-35.6)
  walk('x',0)
  play(1/hz,{heal:true})
  play(4,{})
  assert.ok(['dead','escaped'].includes(p.status))
  assert.equal(p.rounds,0)
  return {seed,difficulty,hz,bank:east?'east':'west',route:inside?'inside':'rail',
    result:p.status,first,items:p.bag.length,hp:p.hp,seconds:game.time.toFixed(2),
    sight:sight?.toFixed(2)??'',hit:hit?.toFixed(2)??'',banked:p.status==='escaped'?p.value:0,
    shoreX:spawn??'',shoreSight:contact?.toFixed(2)??'',shoreShot:shot?.toFixed(2)??''}
}

for(const hz of [60,30])for(const difficulty of ['standard','lockdown']){
  let total=0,saved=0,lost=0
  for(const side of [1,-1]){
    let wins=0,alternate=0,contact=0,exposed=0,better=0,worse=0
    for(let n=1;n<=count;n++){
      const seed=extra?Math.imul(0x9e3779b1,n)>>>0:23281*n
      const run=inside=>raid(seed,difficulty,hz,side,inside)
      const a=run(false),b=run(true)
      assert.equal(a.first,b.first)
      if(details){
        if(n===1 && side===1 && difficulty==='standard' && hz===60)console.log(Object.keys(a).join(','))
        for(const row of [a,b])console.log(Object.values(row).join(','))
      }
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
