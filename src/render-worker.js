import { createView } from './render.js'

const progress=loading=>self.postMessage({loading})
let view,closed=false
self.onmessage=async({data})=>{
  if(data.close){
    closed=true
    view?.dispose()
    self.postMessage({closed:true})
    self.close()
    return
  }
  try {
    if(data.canvas){
      const context=data.canvas.getContext('webgl2',{antialias:false})
      if(!context)throw new Error('No worker WebGL 2 context')
      data.canvas.addEventListener('webglcontextlost',()=>{
        if(!closed)self.postMessage({error:'WebGL context lost'})
      },{once:true})
      const bank=data.weather.bank
      view=await createView(data.canvas,context,data,progress)
      if(bank!==data.weather.bank)self.postMessage({bank:data.weather.bank})
      progress('frame')
    }
    const rendered=view.draw(data.frame)
    if(data.canvas)progress('present')
    // Acknowledge only a finished frame so a slow device has at most one
    // outstanding snapshot. The client always sends its newest pose next.
    while(!closed && !view.ready(rendered))await new Promise(resolve=>setTimeout(resolve,5))
    if(!closed)self.postMessage(rendered)
  } catch(error) {
    self.postMessage({error:error.message})
  }
}
