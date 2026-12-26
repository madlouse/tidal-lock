// Re-run the exact fixed-clock contact filmed by tests/formation.html.
// The output is a self-contained review page. It is never part of the game bundle.
import {readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {createGame,step} from '../src/sim.js'
import {BLOCKS,CACHES} from '../src/map.js'

const seed=23281, fps=30, first=270, last=599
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
      linked:b._assignment===0,seen:b.target===0,move:b.moving,
      reload:b.reload>0,rounds:b._rounds,fire:n-(fired.get(id)??-99),distance:+Math.hypot(p.x-b.x,p.z-b.z).toFixed(1)}
  })
  frames.push({hp:p.hp,guards,radio:events.some(e=>e.type==='radio' && e.target===0)})
}
const at=n=>frames[n-first]
assert.equal(frames.length,330)
assert.equal(frames.findIndex(f=>f.radio)+first,301)
assert.ok(at(301).guards.every(b=>b.linked))
assert.deepEqual([301,308,437].map(n=>at(n).guards.filter(b=>b.seen).length),[1,2,3])
assert.ok(at(510).guards[1].x < -4 && at(510).guards[2].x>4)
assert.deepEqual([at(270).hp,at(451).hp,at(510).hp,at(599).hp],[100,93,77,43])
assert.ok(at(572).guards[0].reload)
assert.deepEqual(at(572).guards.map(b=>b.rounds),[0,4,6])
assert.equal(at(592).guards[2].fire,0)
const data={seed,fps,first,last,frames,blocks:BLOCKS.filter(b=>b.z+b.d/2>=5),caches:CACHES.filter(b=>b.z>=5),
  player:{x:game.players[0].x,z:game.players[0].z}}
const file=path=>readFile(new URL(path,import.meta.url))
const [template,film,poster]=await Promise.all([file('./formation-player.html'),
  file('../docs/media/formation.mp4'),file('../docs/media/formation.jpg')])
process.stdout.write(template.toString()
  .replace('/*TRACE*/null',()=>JSON.stringify(data))
  .replace('FILM_SOURCE',()=> 'data:video/mp4;base64,'+film.toString('base64'))
  .replace('POSTER_SOURCE',()=> 'data:image/jpeg;base64,'+poster.toString('base64')))
