import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { overlaps, supportGap } from '../scripts/mesh-contact.mjs'

function part(x,y,z,w,h,d,angle=0){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d))
  mesh.rotation.y=angle
  mesh.position.set(x,y,z)
  mesh.updateMatrixWorld()
  return mesh
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' vs '+expected)

test('a sole crossing two supports rests on the higher one, including across grid boundaries',()=>{
  const left=part(-.1,.08,0,.2,.16,.32)
  const right=part(.1,.115,0,.2,.23,.32)
  const hidden=part(0,.13,0,.4,.26,.4)
  hidden.visible=false
  const gap=supportGap([left,right,hidden])
  close(gap(part(-.125,.34,0,.1,.08,.18)),.14)
  close(gap(part(-.056,.34,0,.12,.08,.18)),.07)
  close(gap(part(0,.34,0,.12,.08,.18,Math.PI/4)),.07)
  close(gap(part(0,.34,.5,.12,.08,.18)),.30)
  close(supportGap([])(part(0,.34,0,.12,.08,.18)),.30)
})

test('measure an inclined plate at its high edge and distinguish a gap from a crossing',()=>{
  const plate=part(0,.10,0,.3,.02,.2)
  plate.rotation.z=Math.PI/6
  plate.updateMatrixWorld()
  const gap=supportGap([plate])
  const top=.10+.15*.5+.01*Math.cos(Math.PI/6)
  const above=part(.02,top+.081,.05,.36,.16,.18)
  const through=part(.02,top+.079,.05,.36,.16,.18)
  close(gap(above),.001)
  close(gap(through),-.001)
  for(const [a,expected] of [[above,false],[through,true]]){
    assert.equal(overlaps(plate,a),expected)
    assert.equal(overlaps(a,plate),expected)
  }
})
