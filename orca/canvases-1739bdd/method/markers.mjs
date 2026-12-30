// Replay the same public input performances as tests/combat.html using the scene graph.
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const [source,target]=process.argv.slice(2)
const mod=name=>import(path.resolve(source,name))
const T=await mod('node_modules/three/build/three.module.js')
const {createActors}=await mod('src/actors.js')
const {loadTiers}=await mod('scripts/mesh-contact.mjs')
const {takes}=await mod('tests/scenarios.js')
const {createGame,step}=await mod('src/sim.js')
const {combatCamera}=await mod('src/camera.js')
const {aimAmount}=await mod('src/weapons.js')
const sets={pressure:[27,28,29,30,31,32,37,42,49,50,51,52,63,70],boarding:[40,41,42,43,44,45,46,47,48],lookout:[31,32,33,34,35,83,84,85]}
const rows=[]
for(const [name,frames] of Object.entries(sets))for(const low of [false,true]){
 const kit=await loadTiers()
 const eye=new T.PerspectiveCamera(70,16/9,.025,480),compose=combatCamera(eye)
 const scene=new T.Scene()
 scene.add(eye)
 const actors=createActors(scene,eye,{low,kits:{near:low?kit.medium:kit.near,medium:kit.medium,far:kit.far}})
 const take=takes[name],game=createGame(1,take.seed,take),player=game.players[0]
 let tick=0,last=0,ads=0,fallAt
 for(let n=0;n<=frames.at(-1);n++){
  const t=n/30,dt=n?1/30:0
  while(tick<n*2)step(game,[take.input(++tick/60)])
  const events=game.events.filter(e=>e.id>last)
  if(events.length)last=events.at(-1).id
  const {third,side}=take.input(t)
  ads=aimAmount(player,ads,dt)
  if(player.status==='dead'){fallAt??=t;ads=0}
  const fr=compose(game,0,{third,side,yaw:player.yaw,pitch:player.pitch,fall:fallAt==null?0:Math.min(1,(t-fallAt)/.78)},ads,dt)
  const shots=events.filter(e=>e.type==='shot')
  actors.update(dt,game,0,ads,shots,player,fr)
  if(!frames.includes(n))continue
  scene.updateMatrixWorld(true)
  const visible=[]
  scene.traverseVisible(o=>{
   if(!o.isSprite)return
   const projected=o.getWorldPosition(new T.Vector3()).project(eye)
   const label=o.name||'scope'
   visible.push({label,opacity:o.material.opacity,color:o.material.color.toArray(),matrix:o.matrixWorld.toArray(),projected:projected.toArray(),inView:projected.toArray().every(v=>Math.abs(v)<=1),verts:Array.from(o.geometry.attributes.position.data.array),index:Array.from(o.geometry.index.array)})
  })
  const count=tag=>visible.filter(x=>x.label===tag&&x.opacity>0&&x.inView).length
  rows.push({name,n,low,shots:shots.length,flash:count('Muzzle flash'),drift:count('Drift'),glint:count('scope'),hash:createHash('sha256').update(JSON.stringify(visible)).digest('hex')})
 }
 actors.dispose()
}
for(const key of ['flash','drift','glint']){
 const picked=rows.filter(r=>r[key]>0)
 assert(picked.length)
 console.log(key,picked.length,Array.from(new Set(picked.map(r=>r.name+'#'+r.n))).slice(0,10).join(','))
}
fs.writeFileSync(target,JSON.stringify(rows,null,2)+'\n')
