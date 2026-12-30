import {p,b,goto,$,k,wait,save,log} from '../../common.mjs'
import assert from 'node:assert/strict'
const results=[]
try{
 await goto()
 await p.evaluate(()=>window.qaContexts=[])
 for(const [i,quality] of ['auto','auto','high','high','low','low','auto','auto'].entries()){
  await $('settings').click();await $(quality).check();await $('done').click()
  const start=Date.now();await $('go').click()
  await $('ammo').waitFor({timeout:38000})
  await p.waitForFunction(()=>document.getElementById('world')?.framing?.clip)
  const entry=Date.now()-start
  await p.evaluate(()=>{
   const canvas=document.getElementById('world'),gl=canvas.getContext('webgl2')
   if(!gl||gl.isContextLost())throw Error('WebGL2 was not live')
   const row={gl,canvas,lost:0,start:performance.now(),dims:[canvas.width,canvas.height],quality:canvas.dataset.quality}
   canvas.addEventListener('webglcontextlost',()=>row.lost++)
   qaContexts.push(row)
  })
  await k.press('v');await wait(245);await k.press('x');await wait(330)
  await k.press('2');await wait(470);await k.press('3');await wait(510)
  await k.press('Space');await wait(200)
  await k.press('Escape');await $('abandon').click()
  await $('confirmLeave').click();await $('back').waitFor()
  await $('back').click();await $('go').waitFor()
  await wait(185)
  const row=await p.evaluate(()=>{
   const {gl,canvas,lost,start,dims,quality}=qaContexts.at(-1)
   const data={actual:quality,dims,spent_ms:Math.round(performance.now()-start),events:lost,contextLost:gl.isContextLost(),connected:canvas.isConnected,canvases:document.querySelectorAll('#world').length}
   qaContexts.length=0
   return data
  })
  const item={i,quality,entry,...row}
  log('exit',item);results.push(item);save('exits',results)
  assert.ok(row.contextLost&&!row.connected&&!row.canvases)
 }
 assert.deepEqual(await p.pageErrors(),[])
}finally{await b.close()}
