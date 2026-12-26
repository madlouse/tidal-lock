import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// The GLB nodes are the moving pieces of the rig. Decode the meshopt transform
// once here. The source POSITION buffer may be quantized and shared between
// multiple attributes, so applying matrixWorld to it in place would lose data.
export async function readKit(bytes) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(bytes, '')
  scene.updateMatrixWorld(true)
  const parts = {}
  scene.traverse(node => {
    if (!node.isMesh) return
    const name = node.parent === scene ? node.name : node.parent.name
    const src = node.geometry
    if (parts[name] || !src.attributes.color || !src.attributes.uv || !src.index)
      throw new Error('Missing or invalid equipment group ' + name)
    const geo = new T.BufferGeometry()
    const {position, normal, color, uv} = src.attributes
    const vertices = new T.BufferAttribute(new Float32Array(position.count*3), 3)
    const normals = new T.BufferAttribute(new Int16Array(position.count*3), 3, true)
    const colors = new T.BufferAttribute(new Uint8Array(position.count*3), 3, true)
    const surface = new T.BufferAttribute(new Uint8Array(position.count*2), 2, true)
    const v = new T.Vector3(), transform = new T.Matrix3().getNormalMatrix(node.matrixWorld)
    for (let i=0; i<position.count; i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld)
      vertices.setXYZ(i,v.x,v.y,v.z)
      v.fromBufferAttribute(normal,i).applyNormalMatrix(transform)
      normals.setXYZ(i,v.x,v.y,v.z)
      colors.setXYZ(i,color.getX(i),color.getY(i),color.getZ(i))
      surface.setXY(i,uv.getX(i),uv.getY(i))
    }
    geo.name = name
    geo.setAttribute('position', vertices)
    geo.setAttribute('normal', normals)
    geo.setAttribute('color', colors)
    geo.setAttribute('uv', surface)
    geo.setIndex(src.index.clone())
    geo.computeBoundingSphere()
    parts[name] = geo
    node.material.dispose()
    src.dispose()
  })
  return parts
}
