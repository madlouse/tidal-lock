import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Ray, Vector3 } from 'three'
import { BLOCKS } from '../src/map.js'
import { SUN } from '../src/level.js'
import { portShade } from '../src/kit/shadow.js'

test('first person sees the south quay shadow ease into open daylight',()=>{
  assert.equal(portShade(0,1.55,32),1)
  assert.equal(portShade(0,1.55,22),0)
  assert.equal(portShade(-3,1.55,22),1)
  assert.equal(portShade(2.8,1.55,32),0)
  const boundary=portShade(0,1.55,26)
  assert.ok(boundary>.4 && boundary<.7)
  assert.equal(portShade(0,16,0),0)
})

test('shadow volume agrees with a ray toward the sun on both banks',()=>{
  const boxes=BLOCKS.map(({x,z,w,d,h})=>new Box3().setFromCenterAndSize(
    new Vector3(x,h/2,z),new Vector3(w,h,d)))
  const ray=new Ray(new Vector3(),SUN.clone().normalize())
  let lit=0,shaded=0
  for(let z=-40;z<40;z+=1.17)for(let x=-40;x<40;x+=1.21){
    ray.origin.set(x,1.45,z)
    if(boxes.some(box=>box.containsPoint(ray.origin)))continue
    const amount=portShade(x,1.45,z)
    assert.ok(amount>=0 && amount<=1)
    if(boxes.some(box=>ray.intersectsBox(box))){
      assert.ok(amount>=.5)
      shaded++
    }else{
      assert.ok(amount<=.5)
      lit++
    }
  }
  assert.ok(shaded>250 && lit>250)
})
