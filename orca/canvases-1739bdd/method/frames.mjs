// Review deterministic rendered frames via the project's own /tests/combat.html harness.
import {chromium} from 'playwright'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const [tag,base,fix]=process.argv.slice(2)
const out='local/'+tag
assert(!fs.existsSync(out))
const locked=()=>assert(/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6})))
const digest=b=>createHash('sha256').update(b).digest('hex')
const trials=[
 ['pressure',[27,28,29,30,31,32,37,42,49,50,51,52,63,70]],
 ['boarding',[40,41,42,43,44,45,46,47,48]],
 ['lookout',[31,32,33,34,35,83,84,85]],
]
const wb=(s,obj)=>fs.writeFileSync(out+'/'+s+'.json',JSON.stringify(obj,null,2))
locked()
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-position=0,0','--window-size=1440,900']})
fs.mkdirSync(out,{recursive:true})
const list=[]
try{
 for(const [kind,location] of [['base',base],['fix',fix]]){
  const root=path.resolve(location)
  const {createServer}=await import(path.join(root,'node_modules/vite/dist/node/index.js'))
  const server=await createServer({root,configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
  try{
   await server.listen()
   for(const quality of ['fine','default','low'])for(const [take,frames]of trials){
    locked()
    const folder=kind+'-'+quality+'-'+take
    fs.mkdirSync(out+'/'+folder)
    const viewport={width:1280,height:720}
    const page=await browser.newPage({viewport,deviceScaleFactor:1})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',v=>{if(v.type()==='error')errors.push(v.text().slice(0,100))})
    let result
    await page.route('**/review-data/input.json',async route=>{
     result=JSON.parse(route.request().postData())
     await route.fulfill({status:200,body:'ok'})
    })
    const opts=new URLSearchParams({take,fps:'30',samples:frames.join(',')})
    if(quality!=='default')opts.set(quality,'1')
    await page.goto(server.resolvedUrls.local[0]+'tests/combat.html?'+opts,{waitUntil:'domcontentloaded'})
    for(const n of frames){
     await page.waitForFunction(n=>['frame'+n,'failed','done'].includes(document.querySelector('output').textContent),n,{timeout:60000})
     assert.equal(await page.locator('output').textContent(),'frame'+n)
     const canvas=await page.evaluate(()=>{
      const el=document.querySelector('#world')
      const gl=el.getContext('webgl2'),debug=gl.getExtension('WEBGL_debug_renderer_info')
      if(!document.hasFocus()||document.visibilityState!=='visible')throw Error('Inactive tab')
      return {w:el.width,h:el.height,renderer:gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),data:el.toDataURL('image/png').split(',')[1]}
     })
     assert(/Apple M4/.test(canvas.renderer))
     const screen=await page.screenshot({path:out+'/'+folder+'/'+n+'.png'})
     const png=Buffer.from(canvas.data,'base64')
     assert(png.length>18000&&screen.length>18000)
     if([29,42,43,51,33].includes(n))await page.screenshot({path:out+'/'+folder+'/'+n+'.jpg',quality:93})
     list.push({kind,take,quality,n,width:canvas.w,height:canvas.h,canvas:digest(png),screen:digest(screen),renderer:canvas.renderer})
     await page.keyboard.press('Enter')
    }
    await page.waitForFunction(()=>['done','failed'].includes(document.querySelector('output').textContent))
    assert.equal(await page.locator('output').textContent(),'done')
    assert(result&&result.capture?.renderer?.includes('Apple M4'))
    assert.deepEqual(errors,[])
    wb(folder+'/input',result)
    console.log('ok',folder,frames.length,result.capture.rendered)
    await page.close()
    wb('frames',list)
   }
  }finally{await server.close()}
 }
 const compare=[]
 for(const f of list.filter(v=>v.kind==='fix')){
  const a=list.find(v=>v.kind==='base'&&v.quality===f.quality&&v.take===f.take&&v.n===f.n)
  compare.push({take:f.take,quality:f.quality,n:f.n,canvas:f.canvas===a.canvas,screen:f.screen===a.screen})
 }
 wb('compare',compare)
 console.log('matches',compare.length,compare.filter(v=>v.canvas).length,compare.filter(v=>v.screen).length)
}finally{await browser.close()}
