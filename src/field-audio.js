import watches from './watches.bin?url&inline'
import reports from './reports.bin?url&inline'
import lapping from './lap.mp3?url'
import KitWorker from './shot-worker.js?worker&inline'

// Keep one warm-up job per mixer. Only structured clones cross into the
// worker. The original recordings stay available to the fallback path.
function bake(rate,tasks,accept){
  return new Promise((resolve,reject)=>{
    const worker=new KitWorker()
    let remaining=tasks.length
    const finish=()=>{
      clearTimeout(timer)
      worker.terminate()
      if(!remaining)resolve()
      else reject(new Error('Audio preparation unavailable'))
    }
    // Never gate play on this watchdog. The mixer can synthesize a
    // missing sound on demand even while a worker is still processing.
    const timer=setTimeout(finish,15000)
    worker.onerror=e=>{e.preventDefault();finish()}
    worker.onmessageerror=finish
    worker.onmessage=({data})=>{
      try{accept(data)}catch{return finish()}
      if(!--remaining)finish()
    }
    try{worker.postMessage({rate,tasks})}catch{finish()}
  })
}

// Raid-only sounds. The two time-sensitive banks are already in the
// bundle. Never wait for a download, decoder or timer on a trigger pull.
const pcm=Float32Array.from({length:256},(_,i)=>
  Math.sign(i-128)*(256**(Math.abs(i-128)/127)-1)/255)
const unpack=source=>atob(source.slice(source.indexOf(',')+1))
const decode=(data,start,out)=>{
  for(let i=0;i<out.length;i++)out[i]=pcm[data.charCodeAt(start+i)]
  return out
}
let voice,crack,waves
const recorded=new Map()
// Start and duration in hundredths of a second.
const cuts={ar:[0,84],smg:[84,41],sr:[125,221],
  boot0:[346,36],boot1:[382,36],boot2:[418,36],boot3:[454,36],
  cloth:[490,39],strap:[529,22],weave:[551,36],latch:[587,19],
  drawBox:[606,30],seat:[636,22],charge:[658,35],slide:[693,41]}

export const fieldAudio={
  bake,
  report(id){
    if(!recorded.has(id)){
      crack??=unpack(reports)
      const [offset,length]=cuts[id]
      recorded.set(id,decode(crack,240*offset,new Float32Array(240*length)))
    }
    return recorded.get(id)
  },
  intercept(ctx,call,reply){
    if(!Number.isInteger(call) || call<0 || call>3)return
    voice??=unpack(watches)
    const idx=2*call+(reply?1:0)
    let start=8
    for(let i=0;i<idx;i++)start+=voice.charCodeAt(i)*120
    const line=ctx.createBuffer(1,voice.charCodeAt(idx)*120,12000)
    decode(voice,start,line.getChannelData(0))
    return line
  },
  async surf(ctx){
    // An AudioBuffer may be reused across contexts, including an
    // OfflineAudioContext. Neither context nor a live source is retained.
    if(!waves)waves=fetch(lapping).then(r=>{
      if(!r.ok)throw new Error('Waterfront audio unavailable')
      return r.arrayBuffer()
    }).then(data=>ctx.decodeAudioData(data))
    try{return await waves}catch(e){waves=null;throw e}
  }
}
