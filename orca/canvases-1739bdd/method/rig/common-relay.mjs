import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
export const [env='prod',tag='base',...args]=process.argv.slice(2), url=env==='prod'?'https://tidal-lock.vercel.app/':'http://127.0.0.1:4291/',dir=env+'/'+tag
assert(!fs.existsSync(dir))
fs.mkdirSync(dir,{recursive:true})
export const save=(name,data)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2)), log=(...a)=>{console.log(...a);fs.appendFileSync(dir+'/log.txt',new Date().toISOString()+' '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')+'\n')}
const environment=[]
function idle(){
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const thermal=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 environment.push({at:new Date().toISOString(),lock,thermal})
 save('status',environment)
 assert(lock&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(thermal))
}
idle()
export const b=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
export const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
p.setDefaultTimeout(25000)
export const $=s=>p.locator('#'+s),wait=t=>p.waitForTimeout(t),shot=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:93}),k=p.keyboard,m=p.mouse
p.on('pageerror',e=>log('ERROR',e.message));p.on('console',e=>{if(['warning','error'].includes(e.type()))log(e.type(),e.text().slice(0,400))});p.on('crash',()=>log('CRASH'))
p.on('response',async r=>{if(r.status()>=400)log(r.status(),r.url());if(/(\.js|\.css|\/|\.html)$/.test(r.url()))try{let raw=await r.body();log('asset',r.url(),r.status(),r.headers()['x-vercel-id'],createHash('sha256').update(raw).digest('hex'))}catch{}})
const c=await b.newBrowserCDPSession(),{gpu}=await c.send('SystemInfo.getInfo')
save('gpu',{version:b.version(),devices:gpu.devices,status:gpu.featureStatus,renderer:gpu.auxAttributes.glRenderer})
log('Chrome',b.version(),gpu.auxAttributes.glRenderer,gpu.featureStatus.webgl)
export async function goto(path=''){
await p.goto(url+path,{waitUntil:'domcontentloaded',timeout:50000})
await $(path?'testAuto':'go').waitFor()
const a=await p.evaluate(()=>{let gl=document.createElement('canvas').getContext('webgl2');return [location.href,document.title,innerWidth,innerHeight,devicePixelRatio,document.visibilityState,gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),!!document.querySelector('vite-error-overlay')]})
log('page',a);if(!/Apple M4/.test(a[6]))throw Error('check renderer')
}
export async function fixed(list){
await goto('check.html')
assert(!env.startsWith('prod')&&fs.readFileSync(dir+'/log.txt','utf8').includes('asset http://127.0.0.1:4291/check.html 200 ')&&fs.readFileSync(dir+'/log.txt','utf8').includes(process.env.BUILD_ID))
for(let [i,quality] of list.entries()){
idle()
assert(await p.evaluate(()=>document.visibilityState==='visible'&&document.hasFocus()))
await $('testQuality').selectOption(quality);await $('testAuto').click();await $('saveSample').waitFor({timeout:60000})
const dl=p.waitForEvent('download');await $('saveSample').click();const name=dir+'/'+quality+'-'+i+'.json';await (await dl).saveAs(name)
let x=JSON.parse(fs.readFileSync(name));log(name,x.buffer,x.summary,x.inputs.filter(t=>t.kind==='fire'))
assert(x.complete&&x.requested===quality)
assert(await p.evaluate(()=>document.visibilityState==='visible'&&document.hasFocus()))
if(!i||i===list.length-1)await shot('result'+i)
}}
