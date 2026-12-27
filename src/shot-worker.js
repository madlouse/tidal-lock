import {synthesize} from './shot-sound.js'

// Return each report (near and far together) as soon as it's ready.
// The audio graph, scheduling and user preferences stay on the page.
self.onmessage=({data:{rate,tasks}})=>{
  for(const [key,input] of tasks){
    const bank=synthesize(rate,key,input)
    self.postMessage(bank,bank.map(([,samples])=>samples.buffer))
  }
}
