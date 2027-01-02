import {chromium} from 'playwright'
import {assert,fs,join,digest,wait,status} from './fixtures.mjs'
import {resolve}from'node:path'
import {pathToFileURL}from'node:url'
const [root,out]=process.argv.slice(2)
fs.mkdirSync(out,{recursive:false})
const source=resolve(root,'Tidal-Lock.html')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
const page=await browser.newPage({viewport:{width:1280,height:720}})
const row={at:status(),browser:browser.version(),html:digest(fs.readFileSync(source)),urls:[],errors:[],workers:0,ends:0,raids:[],passed:false}
try{
 page.on('request',r=>{if(/^https?:/.test(r.url()))row.urls.push(r.url())})
 page.on('worker',w=>{row.workers++;w.on('close',()=>row.ends++)})
 page.on('pageerror',e=>row.errors.push(e.message))
 await page.addInitScript(()=>{
    const send=Worker.prototype.postMessage
    const recorded=new WeakSet()
    window.roles=[]
    Worker.prototype.postMessage=function(data,...args){
      if(!recorded.has(this)){
        recorded.add(this)
        roles.push(Object.keys(data).sort())
      }
      return send.call(this,data,...args)
    }
    const get=WebGL2RenderingContext.prototype.getParameter
    WebGL2RenderingContext.prototype.getParameter=function(key){
      if(key===0x9246)return 'SwiftShader (worker-path control)'
      return get.call(this,key)
    }
 })
 await page.context().setOffline(true)
 await page.goto(pathToFileURL(source).href)
 const get=id=>page.locator('#'+id),click=id=>get(id).click()
 await page.locator('#sound[aria-pressed=true]').waitFor()
 for(let i=1;i<=3;i++){
   const start=Date.now()
   await click('go')
   await get('hp').waitFor({timeout:23000})
   const data=await page.evaluate(()=>({focused:document.hasFocus()&&!document.hidden,worlds:document.querySelectorAll('#world').length,thread:world.dataset.thread,health:hp.textContent}))
   row.raids.push({ms:Date.now()-start,...data})
   if(i===1)await page.screenshot({path:join(out,'active.jpg'),quality:90})
   assert(data.focused&&data.worlds===1&&data.thread==='worker'&&data.health==='100')
   await page.keyboard.press('Escape')
   await click('abandon');await click('confirmLeave');await click('back')
   assert.equal(await get('world').count(),0)
 }
 await wait(350)
 assert.equal(row.workers,row.ends)
 row.roles=await page.evaluate(()=>window.roles)
 assert.equal(row.roles.length,row.workers)
 row.renderers=row.roles.filter(names=>names.includes('canvas')&&names.includes('frame')).length
 row.audio=row.roles.filter(names=>names.join(',')==='rate,tasks').length
 assert.equal(row.renderers,3)
 assert.equal(row.audio,1)
 assert.equal(row.workers,row.audio+row.renderers)
 assert.deepEqual(row.urls,[]);assert.deepEqual(row.errors,[])
 row.passed=true
 console.log('PASS offline Worker',row.raids.map(v=>v.ms),row.ends)
}finally{
 await browser.close()
 fs.writeFileSync(join(out,'log.json'),JSON.stringify(row,null,2))
}
