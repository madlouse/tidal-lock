import { readKit } from './read.js'

export async function decodeModels(buffers) {
  const [near,medium,far]=await Promise.all(buffers.map(bytes=>bytes && readKit(bytes)))
  return {near:near||medium,medium,far}
}
