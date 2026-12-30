import { signalKit } from './signal.js'
import { readKit } from './read.js'

export async function decodeModels(buffers) {
  const [near,medium,far,arms,light,distant]=await Promise.all(buffers.map(bytes=>bytes && readKit(bytes)))
  if(near)signalKit(Object.assign(near,arms))
  signalKit(Object.assign(medium,light),'field')
  signalKit(Object.assign(far,distant),'far')
  return {near:near||medium,medium,far}
}
