// Attach to this QA page only. No request bodies, cookies or headers are recorded.
export async function capture(f){
 const {log,t,p}=f
 const active=new Map()
 log.net=[];log.stages=[]
 const session=await p.context().newCDPSession(p)
 session.on('Network.requestWillBeSent',r=>{
   const u=new URL(r.request.url)
   if(!['127.0.0.1','tidal-lock.vercel.app'].includes(u.hostname))return
   const e={path:u.pathname,start:t(),ts:r.timestamp}
   log.net.push(e);active.set(r.requestId,e)
 })
 session.on('Network.responseReceived',r=>{
   const e=active.get(r.requestId);if(!e)return
   const {fromDiskCache:cache,protocol,status,timing,connectionReused:reuse}=r.response
   Object.assign(e,{cache,protocol,status,headers:t(),reuse})
   if(timing)for(const k of ['connectStart','connectEnd','sendStart','receiveHeadersEnd','proxyEnd'])e[k]=Math.round(timing[k])
 })
 session.on('Network.loadingFailed',r=>{const e=active.get(r.requestId);if(e)Object.assign(e,{cancelled:r.canceled,failure:r.errorText,drop:t()})})
 session.on('Network.loadingFinished',r=>{const e=active.get(r.requestId);if(e)Object.assign(e,{end:t(),size:r.encodedDataLength})})
 await session.send('Network.enable')
 await p.evaluate(()=>{
   const list=window.flowAudit=[],now=()=>Math.round(performance.now())
   const previous=performance.now()
   let current=''
   function sample(){
     const label=document.getElementById('deployTask')
     const name=label?.innerText|| (document.getElementById('hp')?'in game':document.querySelector('#modal[open] h2')?.innerText||'home')
     if(name!==current){
       list.push([now(),name])
       current=name
     }
   }
   new MutationObserver(sample).observe(document.querySelector('#modal'),{childList:true,subtree:true,characterData:true})
   sample()
 })
 const base=t()-await p.evaluate(()=>Math.round(performance.now()))
 return async()=>{
  log.stages=(await p.evaluate(()=>window.flowAudit)).map(([n,s])=>[n+base,s])
  const e=log.net.filter(x=>x.start>=log.click-10)
  console.log('stages',JSON.stringify(log.stages.filter(x=>x[0]>=log.click-20)))
  console.log('slow',JSON.stringify(e.filter(x=>x.end-x.start>=500).map(({path,start,end,headers,sendStart,receiveHeadersEnd})=>[path,start-log.click,end-start,headers-start,sendStart,receiveHeadersEnd])))
 }
}
