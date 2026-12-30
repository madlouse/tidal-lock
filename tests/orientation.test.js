import test from 'node:test'
import assert from 'node:assert/strict'
import { landscape } from '../src/orientation.js'

function fixture(){
  const calls=[]
  const doc={fullscreenEnabled:true,addEventListener(){},
    documentElement:{async requestFullscreen(){calls.push('full');doc.fullscreenElement=this}},
    async exitFullscreen(){calls.push('exit')}}
  const orientation={async lock(d){calls.push(d)},unlock(){calls.push('unlock')}}
  return {doc,orientation,calls}
}
test('landscape is requested once on touch, releasing only owned fullscreen',async()=>{
  const {orientation,doc,calls}=fixture()
  const game=landscape({orientation},doc)
  await Promise.all([game.enter(),game.enter()])
  game.leave()
  assert.deepEqual(calls,['full','landscape','unlock','exit'])
  doc.fullscreenElement=doc.documentElement
  await game.enter()
  game.leave()
  assert.deepEqual(calls.slice(4),['landscape','unlock'])
})
test('missing, denied and late orientation APIs cannot trap the player',async()=>{
  const {orientation,doc,calls}=fixture()
  await landscape({},doc).enter()
  assert.deepEqual(calls,[])
  orientation.lock=async()=>{throw Error('denied')}
  const game=landscape({orientation},doc)
  await game.enter()
  game.leave()
  assert.deepEqual(calls,['full','exit'])
  doc.fullscreenElement=null
  const later=game.enter()
  game.leave()
  await later
  assert.deepEqual(calls.slice(2),['full','exit'])
})
