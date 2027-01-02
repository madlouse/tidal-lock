// Public markup and Resource Timing only, from the start button up to first visible scene metadata.
export function entryObserver(){
 if(location.origin!=='https://tidal-lock.vercel.app'||location.pathname!=='/'||window.top!==window)return
 const now=()=>performance.now(), stamp=x=>Math.round(x*1000)/1000
 const noSecrets=u=>{try{const url=new URL(u);return url.origin===location.origin&&url.protocol==='https:'?url.pathname:''}catch{return ''}}
 const rounds=window.qaEntry=[]
 const el=id=>document.getElementById(id)
 const slow=[]
 if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(seq=>{
  for(const a of seq.getEntries())slow.push({t:a.startTime,d:a.duration})
 }).observe({type:'longtask'})
 document.addEventListener('click',e=>{
  if(!e.target.closest('#go'))return
  const start=now(),r={attempt:rounds.length+1,offset:stamp(start),trusted:e.isTrusted,stages:[],hpMounted:null,shown:null,first:null,second:null,heading:'',focus:document.hasFocus(),visible:!document.hidden}
  rounds.push(r)
  const elapsed=()=>stamp(now()-start)
  let prev=''
  const note=(s,n)=>{
   if(!s||s===prev)return
   prev=s
   r.stages.push([elapsed(),s,n])
  }
  const view=()=>{
   if(el('hp'))r.hpMounted??=elapsed()
   if(el('hp')&&!el('field').hidden)r.shown??=elapsed()
  }
  const obs=new MutationObserver(records=>{
   for(const w of records)if(w.target.id==='deployTask')for(const item of w.addedNodes)note(item.textContent,'added')
   note(el('deployTask')?.textContent,'status')
   view()
   if(r.shown!==null)obs.disconnect()
  })
  obs.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']})
  function tick(){
   view()
   const w=el('world')
   if(w?.framing&&r.shown!==null){
    if(r.first==null){r.first=elapsed();r.heading=el('distance')?.textContent||''}
    else {
     r.second=elapsed()
     obs.disconnect()
     r.completeFocus=document.hasFocus()&&!document.hidden
     const a=performance.getEntriesByType('resource').filter(x=>x.responseEnd>=start&&x.startTime<start+r.first&&noSecrets(x.name))
     r.resources=a.map(x=>({path:noSecrets(x.name),kind:x.initiatorType,start:stamp(x.startTime-start),fetch:stamp(x.fetchStart-start),request:stamp(x.requestStart-start),receive:stamp(x.responseStart-start),finish:stamp(x.responseEnd-start),transfer:x.transferSize,encoded:x.encodedBodySize,decoded:x.decodedBodySize,protocol:x.nextHopProtocol,status:x.responseStatus}))
     r.long=slow.filter(x=>x.t+x.d>=start&&x.t<start+r.first).map(x=>[stamp(x.t-start),stamp(x.d)])
     return
    }
   }
   if(elapsed()<50000)requestAnimationFrame(tick)
   else obs.disconnect()
  }
  requestAnimationFrame(tick)
 },true)
}
