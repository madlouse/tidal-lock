// Each message means a distinct piece of work has finished. A worker
// failure can start the same tasks again on the page, never rewind progress.
export const stages=['decode','port','actors','frame','present']

export function milestones(report) {
  let position=0
  return stage=>{
    const next=stages.indexOf(stage)+1
    if(next<=position)return false
    position=next
    report(stage,position)
    return true
  }
}

// Only solo preparations have a local deadline. Call advance on completed
// work, never an animation tick. Online readiness belongs to the room.
export function watchEntry(slow,expired){
  const controller=new AbortController()
  let open=true,notice,deadline
  function clear(){
    clearTimeout(notice)
    clearTimeout(deadline)
  }
  function finish(){
    if(!open)return false
    open=false
    clear()
    return true
  }
  function cancel(){
    if(!finish())return false
    controller.abort()
    return true
  }
  function advance(){
    if(!open)return
    clear()
    notice=setTimeout(slow,8000)
    deadline=setTimeout(()=>{if(cancel())expired()},25000)
  }
  advance()
  return {signal:controller.signal,advance,cancel,finish}
}

// modulepreload fetches without evaluating. A late renderer must not run a
// second Three.js initializer after the player has already retried.
const downloads=new Map(),unavailable=new Set(),mapped=new Set()
function preload(url){
  if(!downloads.has(url))downloads.set(url,new Promise((resolve,reject)=>{
    const link=document.createElement('link')
    link.rel='modulepreload'
    link.href=url
    link.crossOrigin=''
    const clear=()=>{link.onload=link.onerror=null}
    link.onload=()=>{clear();downloads.set(url,true);resolve()}
    link.onerror=()=>{clear();reject(Error('Could not load '+url))}
    document.head.appendChild(link)
  }))
  return downloads.get(url)
}

// A new entry alone can still be held up by the exact same pending import.
// Rewrite only the paths leading to stalled files, leaving siblings shared.
export function retryScopes({primary,retry,graph},missing){
  const blocked=new Set(missing),scopes={}
  let before
  do{
    before=blocked.size
    for(const [source,deps] of Object.entries(graph)){
      for(const dep of deps)if(blocked.has(dep)){
        blocked.add(source)
        const scope=source===primary?retry:source+'?retry'
        const imports=scopes[scope]??={}
        imports[dep]=dep+'?retry'
      }
    }
  }while(before!==blocked.size)
  return scopes
}
function recover(plan){
  const scopes=retryScopes(plan,unavailable)
  for(const scope of Object.keys(scopes)){
    if(mapped.has(scope))delete scopes[scope]
    else mapped.add(scope)
  }
  if(!Object.keys(scopes).length)return
  const map=document.createElement('script')
  map.type='importmap'
  map.textContent=JSON.stringify({scopes})
  document.head.appendChild(map)
}

// The dev server and the self-contained edition do not have split bundles.
// Keep one alternate module URL for recovery, not a fresh URL every raid.
export function entryModule(primary,alternate,name){
  const data=name&&typeof document!=='undefined'&&document.getElementById('entryPlans')
  const plan=data&&document.createElement('link').relList.supports?.('modulepreload')&&JSON.parse(data.textContent)[name]
  const files=plan?Object.keys(plan.graph):[]
  let load=primary,ready
  return async signal=>{
    if(ready)return ready
    signal?.throwIfAborted()
    const current=files.some(file=>unavailable.has(file))?alternate:load
    let stop
    const switchURL=()=>{
      if(current===primary)for(const file of files)if(downloads.get(file)!==true)unavailable.add(file)
      load=current===primary?alternate:primary
      stop?.(signal?.reason)
    }
    signal?.addEventListener('abort',switchURL,{once:true})
    try{
      if(plan && current===primary){
        const cancelled=new Promise((_,reject)=>{stop=reject})
        await Promise.race([Promise.all(files.map(preload)),cancelled])
        signal?.throwIfAborted()
      }else if(plan)recover(plan)
      const result=await current()
      if(signal?.aborted)return result
      return ready??=result
    }catch(error){
      if(!signal?.aborted)switchURL()
      throw error
    }finally{
      signal?.removeEventListener('abort',switchURL)
    }
  }
}

// Repeated early cancellations on a cold connection can discard six
// transfers per click. Only pace a prompt solo retry with no prior progress.
// Start real work immediately and never share a pending transfer across raids.
export function modelBatch(){
  let retryUntil=0
  return async (keys,signal,load)=>{
    signal?.throwIfAborted()
    if(!signal || keys.length<2)return Promise.all(keys.map(load))
    const start=performance.now()
    const paced=start<retryUntil
    retryUntil=0
    let received=false,release,timer
    const request=async key=>{
      const value=await load(key)
      received=true
      return value
    }
    const cancelled=()=>{
      const now=performance.now()
      if(!received && now-start<1000)retryUntil=now+3000
      release?.()
    }
    signal.addEventListener('abort',cancelled,{once:true})
    try{
      const first=request(keys[0])
      if(paced){
        // A slow first model must not block all the other files.
        const limit=new Promise(resolve=>{release=resolve;timer=setTimeout(resolve,700)})
        await Promise.race([first,limit])
        signal.throwIfAborted()
      }
      return await Promise.all([first,...keys.slice(1).map(request)])
    }finally{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancelled)
    }
  }
}
