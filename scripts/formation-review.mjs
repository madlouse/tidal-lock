// Re-run the exact fixed-clock contact filmed by tests/formation.html.
// The output is a self-contained review page. It is never part of the game bundle.
import {readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {createGame,step} from '../src/sim.js'
import {BLOCKS,CACHES} from '../src/map.js'

const seed=23281, fps=30, first=270, last=629
const game=createGame(2,seed), frames=[]
const ids=[2,4,7], fired=new Map()
let previousEvent=0
for(let n=0;n<=last;n++){
  if(n)step(game,[],1/fps)
  const events=game.events.filter(e=>e.id>previousEvent)
  for(const e of events){
    previousEvent=e.id
    if(e.type==='shot' && ids.includes(e.who))fired.set(e.who,n)
  }
  if(n<first)continue
  const p=game.players[0]
  const guards=ids.map(id=>{
    const b=game.bots.find(b=>b.id===id)
    return {x:+b.x.toFixed(3),z:+b.z.toFixed(3),yaw:+b.yaw.toFixed(4),
      linked:p.hp>0 && b._assignment===0,seen:p.hp>0 && b.target===0,move:p.hp>0 && b.moving,lock:+b.lock.toFixed(4),
      reload:b.reload>0,rounds:b._rounds,fire:n-(fired.get(id)??-99),distance:+Math.hypot(p.x-b.x,p.z-b.z).toFixed(1)}
  })
  frames.push({time:+game.time.toFixed(2),hp:p.hp,guards,radio:events.some(e=>e.type==='radio' && e.target===0)})
}
const at=n=>frames[n-first]
assert.equal(frames.length,360)
assert.equal(frames.findIndex(f=>f.radio)+first,301)
assert.ok(at(301).guards.every(b=>b.linked))
assert.deepEqual([301,308,390].map(n=>at(n).guards.filter(b=>b.seen).length),[1,2,3])
assert.ok(at(510).guards[1].x < -4 && at(510).guards[2].x>4)
assert.deepEqual([270,451,454,488,489,510,568,587,629].map(n=>at(n).hp),[100,92,86,86,49,28,4,0,0])
assert.ok(at(451).guards[2].lock>0 && at(488).guards[2].lock>.98)
assert.equal(at(489).guards[2].fire,0)
assert.ok(at(568).guards[0].reload)
assert.deepEqual(at(568).guards.map(b=>b.rounds),[0,1,4])
assert.equal(at(587).guards[2].fire,0)
assert.deepEqual(at(587).guards.map(b=>b.rounds),[0,1,3])
assert.equal(at(last).time,19.57)
const data={seed,fps,first,last,frames,blocks:BLOCKS.filter(b=>b.z+b.d/2>=5),caches:CACHES.filter(b=>b.z>=5),
  player:{x:game.players[0].x,z:game.players[0].z}}
const file=path=>readFile(new URL(path,import.meta.url))
const [template,film,poster]=await Promise.all([file('./formation-player.html'),
  file('../docs/media/shift-formation.mp4'),file('../docs/media/shift-formation.jpg')])
process.stdout.write(template.toString()
  .replace('/*TRACE*/null',()=>JSON.stringify(data))
  .replace('FILM_SOURCE',()=> 'data:video/mp4;base64,'+film.toString('base64'))
  .replace('POSTER_SOURCE',()=> 'data:image/jpeg;base64,'+poster.toString('base64')))
