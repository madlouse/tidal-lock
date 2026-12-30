import rigUrl from './kit/rig.glb?url'
import fieldUrl from './kit/field.glb?url'
import farUrl from './kit/far.glb?url'

import armsUrl from './kit/arms.glb?url'
import armsFieldUrl from './kit/armsField.glb?url'
import armsFarUrl from './kit/armsFar.glb?url'

// Only encoded bytes survive a match. A retry must also recover when a proxy
// returns a truncated file with HTTP 200. Each renderer decodes its own meshes.
const files=new Map()
async function read(url) {
  if(!files.has(url)){
    files.set(url,fetch(url).then(async response=>{
      if(!response.ok)throw new Error('Equipment failed to load ('+response.status+')')
      const buffer=await response.arrayBuffer()
      const view=new DataView(buffer)
      if(buffer.byteLength<12 || view.getUint32(0,true)!==0x46546c67 ||
        view.getUint32(4,true)!==2 || view.getUint32(8,true)!==buffer.byteLength)
        throw new Error('Incomplete equipment download')
      return buffer
    }))
  }
  const request=files.get(url)
  try {
    return await request
  } catch(error) {
    if(files.get(url)===request)files.delete(url)
    throw error
  }
}

export function forgetModels(){files.clear()}
export function encodedModels(low) {
  return Promise.all([low?null:read(rigUrl),read(fieldUrl),read(farUrl),
    low?null:read(armsUrl),read(armsFieldUrl),read(armsFarUrl)])
}

export async function loadModels(low) {
  const {decodeModels}=await import('./kit/tiers.js')
  try{return await decodeModels(await encodedModels(low))}
  catch(error){forgetModels();throw error}
}

export async function loadStudio(){
  const {readKit}=await import('./kit/read.js')
  const {signalKit}=await import('./kit/signal.js')
  try{
    const [base,addon]=await Promise.all([rigUrl,armsUrl].map(async url=>readKit(await read(url))))
    return signalKit(Object.assign(base,addon))
  } catch(error){
    forgetModels()
    throw error
  }
}
