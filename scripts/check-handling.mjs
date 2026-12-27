// Dispersion chart for the designer and the player. Every plotted dot comes
// from a shot event produced in the local game, never a second RNG or a
// duplicate spread equation. No change to indices, health or ammunition.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createGame, step, EYE } from '../src/sim.js'
import { setUpRange } from '../src/range.js'
import { WEAPONS, damageAt } from '../src/weapons.js'

const distances=[8,17,38], radius=.18
function group(w,ads,moving,burst){
  const game=createGame(1,17,{weapon:w.id})
  const [p]=game.players
  setUpRange(game,{})
  const shots=[]
  for(let frame=-36;frame<1800 && p.rounds<w.mag;frame++){
    // Ready the stance for .6 s. At 60 Hz, three automatic shots take
    // 18 held samples on the rifle or 12 on the SMG. Rest until frame 39.
    const held=frame%39<Math.round(180*w.interval)
    const fire=frame>=0 && (w.id==='sr'?frame%78===0:!burst || held)
    const right=moving?(Math.floor((frame+36)/30)%2?1:-1):0
    step(game,[{ads,fire,right}],1/60)
    if(p.rounds===shots.length)continue
    assert.ok(p.rounds===shots.length+1 && p.moving===moving && p.ads===ads)
    const event=game.events.at(-1)
    assert.ok(event.type==='shot' && event.who===0 && event.weapon===w.id)
    // Undo translation and extrapolate each event to a plane at 1 m.
    // The player never rotates or applies compensation in this exercise.
    const z=p.z-event.z
    assert.ok(z>0 && event.fromX===p.x && event.fromZ===p.z)
    shots.push([frame,(event.x-p.x)/z,(event.y-EYE)/z])
  }
  assert.equal(shots.length,w.mag)
  assert.equal(p.mag,0)
  if(burst)for(let j=0;j<shots.length;j++)
    assert.equal(shots[j][0],Math.floor(j/3)*39+j%3*Math.round(60*w.interval))
  const errors=shots.map(([,x,y])=>Math.hypot(x,y)).sort((a,b)=>a-b)
  return {ads,moving,burst,shots,r90:errors[Math.ceil(.9*w.mag)-1],
    inside:distances.map(d=>errors.filter(r=>r*d<=radius).length)}
}

const guns=Object.values(WEAPONS).map(w=>{
  const groups=[]
  for(const ads of [true,false])for(const moving of [false,true])
    for(const burst of w.id==='sr'?[false]:[false,true])groups.push(group(w,ads,moving,burst))
  return {id:w.id,name:w.name,label:w.label,style:w.style,mag:w.mag,groups,
    damage:distances.map(d=>damageAt(w.id,false,d))}
})

const data={guns,distances,radius}
if(process.argv.includes('--json'))console.log(JSON.stringify(data))
else if(process.argv.includes('--html')){
  const template=await readFile(new URL('handling.html',import.meta.url),'utf8')
  assert.ok(template.includes('/*RESULTS*/'))
  console.log(template.replace('/*RESULTS*/',()=>JSON.stringify(data)))
}else{
  for(const g of guns)for(const r of g.groups){
    console.log(g.name,r.ads?'举镜':'腰射',r.moving?'横移':'站定',
      g.id==='sr'?'单发':r.burst?'点射':'连射',
      r.inside.map((n,i)=>distances[i]+'m '+n+'/'+g.mag).join('  '))
  }
}
