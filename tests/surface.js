import { loadFinish, portFinish } from '../src/finish.js'

// A missing optional pack is fine in play, but would silently compare two
// fallback renders in an art review. Require the intended path in fixtures.
export async function checkedFinish(renderer,light){
  if(light)return null
  const finish=portFinish(await loadFinish(),renderer.getContext())
  if(!finish)throw Error('Missing surface pack')
  return finish
}
