import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {setTimeout as wait}from'node:timers/promises'
import {writeFileSync}from'node:fs'
import assert from'node:assert/strict'
const [path]=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
const outcomes=[]
const gateMs=35000
try{
 for(const retry of [false,true]){
  const page=await browser.newPage(),timeline=[]
  const t0=Date.now(),ms=()=>Date.now()-t0
  let release,received
  const stall=new Promise(r=>release=r),pending=new Promise(r=>received=r)
  const server=createServer(async(req,res)=>{
   if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<title>Worker cancellation timing</title>');return}
   if(!req.url.startsWith('/w.js')){res.writeHead(204).end();return}
   const row={url:req.url,t:ms()};timeline.push(row)
   res.on('close',()=>{if(!res.writableFinished)row.abort=ms()})
   if(timeline.length===1){received();await stall}
   row.at=ms()
   if(res.destroyed)return
   res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'}).end('self.postMessage(1)')
  })
  try{
   await new Promise(r=>server.listen(0,'127.0.0.1',r))
   await page.goto('http://127.0.0.1:'+server.address().port+'/')
   await page.evaluate(()=>{window.w=new Worker('/w.js')})
   await pending
   const timer=setTimeout(release,gateMs)
   await wait(260)
   await page.evaluate(()=>w.terminate())
   await wait(60)
   const start=ms()
   const proof=await page.evaluate(retry=>new Promise((resolve,reject)=>{
    const b=new Worker('/w.js'+(retry?'?retry':''))
    b.onmessage=e=>{b.terminate();resolve(e.data)}
    b.onerror=()=>reject(Error('worker script failed'))
   }),retry)
   const delta=ms()-start
   clearTimeout(timer)
   assert.equal(proof,1)
   const item={retry,ms:delta,firstPending:!timeline[0].at,timeline}
   console.log(JSON.stringify(item))
   outcomes.push(item)
  }finally{
   release()
   await page.close()
   server.closeAllConnections();server.close()
  }
 }
 writeFileSync(path,JSON.stringify({version:browser.version(),gateMs,outcomes},null,2)+'\n',{flag:'wx'})
}finally{await browser.close()}
