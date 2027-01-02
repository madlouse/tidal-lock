import { modelBatch } from './loading.js'
import rigUrl from './kit/rig.glb?url'
import fieldUrl from './kit/field.glb?url'
import farUrl from './kit/far.glb?url'

import armsUrl from './kit/arms.glb?url'
import armsFieldUrl from './kit/armsField.glb?url'
import armsFarUrl from './kit/armsFar.glb?url'

// Only encoded bytes survive a match. A retry must also recover when a proxy
// returns a truncated file with HTTP 200. Each renderer decodes its own meshes.
const files=new Map()
const downloadBatch=modelBatch()
async function read(url,signal) {
  signal?.throwIfAborted()
  // A pending download belongs to one attempt. A new attempt must never
  // inherit an aborted promise or wait for the old one to settle.
  if(files.has(url))return files.get(url)
  const response=await fetch(url,{signal})
  if(!response.ok)throw new Error('Equipment failed to load ('+response.status+')')
  const buffer=await response.arrayBuffer()
  signal?.throwIfAborted()
  const view=new DataView(buffer)
  if(buffer.byteLength<12 || view.getUint32(0,true)!==0x46546c67 ||
    view.getUint32(4,true)!==2 || view.getUint32(8,true)!==buffer.byteLength)
    throw new Error('Incomplete equipment download')
  files.set(url,buffer)
  return buffer
}

export function forgetModels(){files.clear()}
export async function encodedModels(low,{signal,download}={}) {
  const urls=[low?null:rigUrl,fieldUrl,farUrl,low?null:armsUrl,armsFieldUrl,armsFarUrl]
  const buffers=urls.map(url=>url?files.get(url):null)
  // Start with the mid-distance mesh used by every quality preset.
  // Keep the decoder's slot order independent of the request order.
  const order=[fieldUrl,...urls.filter(url=>url && url!==fieldUrl)]
  const missing=order.filter(url=>!files.has(url))
  let pending=missing.length
  if(pending)download?.(pending)
  await downloadBatch(missing,signal,async url=>{
    buffers[urls.indexOf(url)]=await read(url,signal)
    if(--pending)download?.(pending)
  })
  return buffers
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
