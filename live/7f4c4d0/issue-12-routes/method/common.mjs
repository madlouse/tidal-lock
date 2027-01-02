import {chromium} from 'playwright'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
export const [env='prod',tag='base',...args]=process.argv.slice(2), url=env==='prod'?'https://tidal-lock.vercel.app/':'http://127.0.0.1:4291/',dir=env+'/'+tag
if(env!=='prod'||fs.existsSync(dir))throw Error('Use a fresh production evidence directory')
fs.mkdirSync(dir,{recursive:true})
export const save=(name,data)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2)), log=(...a)=>{console.log(...a);fs.appendFileSync(dir+'/log.txt',new Date().toISOString()+' '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')+'\n')}
import {execFileSync}from'node:child_process'
export const headless=process.env.HEADED!=='1'
if(!headless&&!/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6})))throw Error('headed runs require a locked screen')
export const b=await chromium.launch({channel:'chrome',headless,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
export const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
p.setDefaultTimeout(25000)
export const $=s=>p.locator('#'+s),wait=t=>p.waitForTimeout(t),shot=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:93}),k=p.keyboard,m=p.mouse
p.on('pageerror',e=>log('ERROR',e.message));p.on('console',e=>{if(['warning','error'].includes(e.type()))log(e.type(),e.text().slice(0,400))});p.on('crash',()=>log('CRASH'))
p.on('response',async r=>{if(r.status()>=400)log(r.status(),r.url());if(/(\.js|\.css|\/|\.html)$/.test(r.url()))try{let raw=await r.body();log('asset',r.url(),r.status(),r.headers()['x-vercel-id'],createHash('sha256').update(raw).digest('hex'))}catch{}})
const c=await b.newBrowserCDPSession(),{gpu}=await c.send('SystemInfo.getInfo')
save('gpu',{headless,version:b.version(),devices:gpu.devices,status:gpu.featureStatus,renderer:gpu.auxAttributes.glRenderer})
log('Chrome',b.version(),gpu.auxAttributes.glRenderer,gpu.featureStatus.webgl)
export async function goto(path=''){
const res=await p.goto(url+path,{waitUntil:'domcontentloaded',timeout:90000})
const actual=createHash('sha256').update(await res.body()).digest('hex')
if(res.url()!==url+path||res.status()!==200||actual!==(path?process.env.CHECK_SHA:process.env.INDEX_SHA))throw Error('deployment changed')
await $(path?'testAuto':'go').waitFor({timeout:60000})
const a=await p.evaluate(()=>{let gl=document.createElement('canvas').getContext('webgl2');return [location.href,document.title,innerWidth,innerHeight,devicePixelRatio,document.visibilityState,gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),!!document.querySelector('vite-error-overlay')]})
log('page',a);if(!/Apple M4/.test(a[6]))throw Error('check renderer')
}
export async function fixed(list){
await goto('check.html')
for(let [i,quality] of list.entries()){
await $('testQuality').selectOption(quality);await $('testAuto').click();await $('saveSample').waitFor({timeout:60000})
const dl=p.waitForEvent('download');await $('saveSample').click();const name=dir+'/'+quality+'-'+i+'.json';await (await dl).saveAs(name)
let x=JSON.parse(fs.readFileSync(name));log(name,x.buffer,x.summary,x.inputs.filter(t=>t.kind==='fire'))
if(!i||i===list.length-1)await shot('result'+i)
}}
