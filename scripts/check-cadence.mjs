// The renderer may miss the last stride while the simulation keeps running.
// Replay each phase of the same approach at a range of presentation rates.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {operator} from '../src/kit/pose.js'
import {readKit} from '../src/kit/read.js'
import {createGame,step} from '../src/sim.js'
import {tuck} from '../src/routing.js'

function approach(retreat){
  const game=createGame(1,1)
  const samples=[]
  for(let n=0;n<=560;n++){
    if(n)step(game,[{ads:n>=115 && n<192,fire:n===180 || n===189,
      reload:n===372,forward:retreat && n>=200 && n<260?-1:0}],1/60)
    const b=game.bots.find(b=>b.id===4)
    samples.push({actor:{...b},crowd:tuck(b,game)})
  }
  return samples
}

const hold=approach(false),back=approach(true)
const intervals=[1,2,4,6,10,12,15,18,21,24,30,35]
const sequences=[]
for(const skip of intervals)for(let start=0;start<skip;start++){
  const indices=[]
  for(let n=start;n<hold.length;n+=skip)indices.push(n)
  sequences.push({name:'interval '+skip+' offset '+start,indices})
}
// One frame can show the last stride, with the next arriving only after
// the guard has stopped at the very same position.
sequences.push({name:'late stop',indices:[0,30,40,50,92,93,105,140,152,153,177,212,
  214,229,253,283,298,322,337,361,373,397,409,411,421,456,498,504,525,540,558,559]})
for(let trial=1;trial<=128;trial++){
  let seed=trial
  const indices=[]
  for(let n=0;n<hold.length;){
    indices.push(n)
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    n+=intervals[seed%intervals.length]
  }
  sequences.push({name:'variable '+trial,indices})
}
const material=new T.MeshStandardMaterial()
for(const level of ['rig','field','far']){
  const data=await readFile(new URL('../src/kit/'+level+'.glb',import.meta.url))
  const parts=await readKit(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  let peak=0,count=0,where,fail=0
  for(const samples of [hold,back]){
    for(const {name,indices} of sequences){
      const unit=operator(parts,material,false)
      let last=0
      for(const n of indices){
        const {actor,crowd}=samples[n]
        unit.update(Math.min(.35,(n-last)/60),n/60,actor,crowd)
        last=n
        for(const {thigh,shin} of unit.limbs){
          const scale=Math.max(thigh.scale.y,shin.scale.y)
          assert.ok(Number.isFinite(scale))
          if(scale>peak){
            peak=scale
            where={retreat:samples===back,name,n,intent:actor.intent}
          }
          if(scale>1.03)fail++
        }
        count++
      }
    }
  }
  console.log(level,count,'poses, maximum leg ratio',peak.toFixed(6),'at',where,'failures',fail)
  assert.ok(peak<=1.03,'leg left behind when the guard stops')
}
material.dispose()
