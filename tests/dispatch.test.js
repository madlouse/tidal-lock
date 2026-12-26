import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/sim.js'
import { dispatch, spatialCue } from '../src/dispatch.js'
import { EXITS } from '../src/map.js'

test('TL-07: the same contact gives directional audio and a muted text cue',()=>{
  const g=createGame(1),p=g.players[0],hud=dispatch()
  const left={x:-3,z:p.z},right={x:12,z:p.z}
  assert.equal(spatialCue(p,left,0,14).pan,-1)
  assert.equal(spatialCue(p,left,Math.PI,14).pan,1)
  assert.equal(spatialCue(p,{x:0,z:p.z+4},0,14).side,'身后')
  assert.equal(spatialCue(p,{x:0,z:p.z+14},0,14),null)
  const a=hud(g,0,0,[right,left])
  assert.equal(a.footHint,'左侧脚步')
  assert.equal(a.step.pan,-1)
  g.time=.05
  assert.equal(hud(g,0,0,[right]).step,null)
  g.time=.4
  assert.equal(hud(g,0,0,[right]).footHint,'右侧脚步')
  g.time=1
  assert.equal(hud(g,0,0,[]).footHint,'')
})

test('TL-06/07: departure prompts require loot, respect the assigned shore and reset on redeploy',()=>{
  const g=createGame(2),comms=dispatch(),p=g.players[1]
  const report=()=>comms(g,1,Math.PI,[]).line
  assert.equal(report(),'')
  Object.assign(p,{z:EXITS[1].z-15})
  assert.equal(report(),'')
  p.bag.push({value:380})
  p.z=EXITS[0].z+8
  assert.equal(report(),'')
  p.z=EXITS[1].z-15
  assert.match(report(),/三秒/)
  assert.equal(report(),'')
  g.left=29.9
  assert.match(report(),/半分钟/)
  assert.equal(report(),'')
  const fresh=createGame(),boot=dispatch()
  assert.match(boot(fresh,0,0,[]).line,/涨潮/)
  assert.equal(boot(fresh,0,0,[]).line,'')
})
