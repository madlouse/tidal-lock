// Reuse live arm/leg solves to make the Blender timeline independently editable.
// Each named part is keyframed in character space. Translation along the track
// is left to the artist. No private or site-specific inputs are required.
import * as T from 'three'
import { writeFile } from 'node:fs/promises'
import { operator } from '../../src/kit/pose.js'

function perform(human){
  const unit=operator({},new T.MeshStandardMaterial(),human)
  const actor={id:human?0:2,x:0,z:0,hp:100,yaw:0,pitch:0}
  const frames=[]
  for(let frame=0;frame<=192;frame++) {
    const t=frame/24
    const engaged=t>=2 && t<6.5
    actor.target=engaged?0:null
    actor.ads=engaged
    actor.intent=engaged?'push':'patrol'
    actor.moving=t>=1 && t<3
    actor.reload=t>=4.5 && t<6.1?6.1-t:0
    if(actor.moving)actor.z-=(human?5:engaged?3.1:1.35)/24
    if(frame===88 || frame===92)unit.fire()
    unit.update(1/24,t,actor)
    unit.root.position.z=0
    unit.root.updateMatrixWorld()
    const sample={}
    unit.root.traverse(o=>{
      if(o.isMesh)sample[o.name]=o.matrixWorld.toArray()
    })
    frames.push(sample)
  }
  return frames
}
await writeFile(process.argv[2],JSON.stringify({operator:perform(true),guard:perform(false)}))
