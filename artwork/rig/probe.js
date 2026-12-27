// Authoring entry point served by Vite so Three is shared with the level.
import { WebGLRenderer } from 'three'
import { loadWeather } from '../../src/weather.js'
import { createStudioProbe } from '../../src/kit/studio.js'

export async function capture() {
  const sky=await loadWeather()
  if(!sky)throw Error('Missing sky texture')
  const renderer=new WebGLRenderer({antialias:true})
  const probe=createStudioProbe(renderer,false,sky)
  return {renderer,probe}
}
