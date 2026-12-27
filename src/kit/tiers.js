import { readKit } from './read.js'

export async function decodeModels(buffers) {
  const [near,medium,far,arms,light,distant]=await Promise.all(buffers.map(bytes=>bytes && readKit(bytes)))
  if(near)Object.assign(near,arms)
  Object.assign(medium,light)
  Object.assign(far,distant)
  return {near:near||medium,medium,far}
}
