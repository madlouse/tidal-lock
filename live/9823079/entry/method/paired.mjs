import {chromium} from 'playwright'
import {assert,digest,fs,join,wait,status} from './fixtures.mjs'
const [url,build,dir]=process.argv.slice(2)
assert(url.startsWith('http://127.0.0.1:')||url==='https://tidal-lock.vercel.app/')
const remote=url.startsWith('https')
const ms=()=>Math.round(performance.now()-t)
const t=performance.now()
fs.mkdirSync(dir)
const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
const log={start:status(),version:b.version(),errors:[],clients:[],remote}
const pages=[],index=digest(fs.readFileSync(join(build,'index.html')))
try{
 log.renderer=(await (await b.newBrowserCDPSession()).send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer
 assert(log.renderer.includes('Apple M4'))
 for(const who of ['host','guest']){
   const p=await b.newPage({viewport:{width:1280,height:720}})
   pages.push(p)
   const rec={who,stages:[],states:[]};log.clients.push(rec)
   p.on('pageerror',e=>log.errors.push(e.message.slice(0,132)))
   p.on('websocket',ws=>{
     ws.on('framesent',({payload})=>{
       const data=JSON.parse(String(payload))
       if(data.type==='loading')rec.stages.push([ms(),data.stage])
       if(data.type==='input')rec.input??=ms()
     })
     ws.on('framereceived',({payload})=>{
       const data=JSON.parse(String(payload))
       if(data.type==='start')rec.start=ms()
       if(data.type==='state')rec.states.push([ms(),data.game.time,data.game.left])
     })
   })
   if(who==='guest'&&!remote)await p.route(/\/field-[\w-]+\.glb$/,async route=>{
     if(route.request().resourceType()==='fetch'){log.hold=ms();await wait(9500);log.release=ms()}
     await route.continue()
   })
   const raw=await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
   rec.sha=digest(await raw.body());assert.equal(rec.sha,index)
   await p.locator('#sound[aria-pressed]').waitFor()
   for(const id of ['multi','go'])await p.locator('#'+id).click()
   await p.locator('#create').waitFor()
 }
 const [host,guest]=pages
 await host.locator('#create').click()
 await host.locator('#code').waitFor({timeout:24000})
 const code=await host.locator('#code').innerText()
 assert.match(code,/^[1-9]\d{5}$/)
 await guest.locator('#roomCode').fill(code)
 await guest.locator('#enter').click()
 if(!remote){
   await host.locator('#hp').waitFor({timeout:6000})
   await wait(Math.max(0,log.hold+8350-ms()))
   const blocked=log.clients[1]
   assert(!blocked.stages.length&&!blocked.input)
   assert.equal(await guest.locator('#cancelDeploy,#retryDeploy').count(),0)
   assert.equal(await guest.locator('#deployCount').innerText(),'1 / 6')
   assert(blocked.states.length>=10&&blocked.states.every(([,clock,left])=>clock===0&&left===180))
   await guest.screenshot({path:join(dir,'waiting.jpg'),quality:88})
 }
 for(const p of pages)await p.locator('#hp').waitFor({timeout:30000})
 await wait(750)
 for(const [i,p] of pages.entries()){
   const rec=log.clients[i]
   assert.deepEqual(rec.stages.map(x=>x[1]),['decode','port','actors','frame','present'])
   assert(rec.states.some(([,s,left])=>s>0&&left<180))
   assert(rec.states.some(([,s,left])=>s===0&&left===180))
   if(!remote)assert(!rec.states.some(([s,t,left])=>s<log.release&&(t!==0||left!==180)))
   await p.screenshot({path:join(dir,rec.who+'.jpg'),quality:90})
 }
 assert.deepEqual(log.errors,[])
 log.passed=true
 console.log('PASS pair',remote,log.release-log.hold,log.clients.map(x=>[x.stages.length,x.states.filter(s=>s[1]===0).length,x.states.at(-1)]))
}catch(e){log.failure=e.message.slice(0,200);console.log('FAIL',log.failure);process.exitCode=1}
finally{await b.close();log.finish=status();fs.writeFileSync(join(dir,'log.json'),JSON.stringify(log,null,2))}
