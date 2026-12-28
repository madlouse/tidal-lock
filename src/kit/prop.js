import * as T from 'three'

// Bake a single draw per rigid part and reuse the gloves' lit material.
export function shape(build) {
  const positions=[],normals=[],colors=[],uv=[],indices=[],paint=new T.Color()
  const v=new T.Vector3()
  function add(source,tint,x,y,z,tilt=0,finish=0) {
    const base=positions.length/3
    paint.setHex(tint)
    source.rotateZ(tilt).translate(x,y,z)
    const {position,normal}=source.attributes
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i)
      positions.push(v.x,v.y,v.z)
      uv.push((finish+.5)/16,.5)
      v.fromBufferAttribute(normal,i)
      normals.push(v.x,v.y,v.z)
      colors.push(paint.r,paint.g,paint.b)
    }
    for(const i of source.index.array)indices.push(i+base)
    source.dispose()
  }
  const box=(x,y,z,w,h,d,c,tilt=0,finish=0)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,tilt,finish)
  build(box,add)
  const g=new T.BufferGeometry()
  for(const [name,list] of Object.entries({position:positions,normal:normals,color:colors,uv}))
    g.setAttribute(name,new T.Float32BufferAttribute(list,name==='uv'?2:3))
  return g.setIndex(indices)
}
