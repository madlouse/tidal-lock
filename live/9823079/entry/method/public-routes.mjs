import {assets,wait,assert,fs,join,digest} from './fixtures.mjs'
// Intercept only this page's selected asset. The CDN, other tabs and room service are untouched.
// The supplied policy may delay, fail or release this page's request. All other bytes come from production.
export async function routeOne(f,output,key,policy,intercept=true){
 const {p,log,t,url,counts}=f
 assert(f.log.live&&url==='https://tidal-lock.vercel.app/')
 const manifest=JSON.parse(fs.readFileSync(join(output,'manifest.json')))
 const match=s=>s.startsWith(url)&&assets[key].test(new URL(s).pathname)
 const rows=new Map()
 log.mode=intercept?'page interception':'natural'
 const events=log.events
 p.on('request',req=>{
   const u=req.url()
   if(!u.startsWith(url))return
   const x=new URL(u),k=Object.keys(assets).find(k=>assets[k].test(x.pathname))
   if(!k)return
   const n=(counts.get(k)||0)+1
   counts.set(k,n)
   const e={key:k,n,path:x.pathname,t:t(),retry:Boolean(x.search)}
   events.push(e);rows.set(req,e)
 })
 p.on('requestfailed',req=>{
   const e=rows.get(req)
   if(e){e.aborted=t();e.failure=req.failure()?.errorText}
 })
 p.on('response',async res=>{
   const e=rows.get(res.request())
   if(!e)return
   e.status=res.status();e.at=t()
   if(e.status!==200||e.synthetic)return
   try{
    const body=await res.body()
    e.bytes=body.byteLength
    e.sha=digest(body)
    e.completed=t()
    e.matched=manifest[e.path.slice(1)]?.[1]===e.sha
    if(!e.matched)log.errors.push('asset differs '+e.path)
   }catch{e.cancelledBody=true}
 })
 if(!intercept)return
 await p.route(u=>match(u.href),async r=>{
  const req=r.request(),e=rows.get(req)
  if(!e){log.errors.push('untracked route');await r.continue();return}
  const act=policy(key,e.n)||{}
  if(!act.delay&&!act.data&&!act.offline){await r.continue();return}
  if(act.delay){
    e.delay=act.delay
    await wait(act.delay)
    e.released=t()
  }
  if(p.isClosed())return
  if(act.offline)await r.abort('internetdisconnected')
  else if(act.data){e.synthetic=true;await r.fulfill({status:act.status||200,body:act.data})}
  else await r.continue().catch(()=>{e.cancelled=true})
 })
}
