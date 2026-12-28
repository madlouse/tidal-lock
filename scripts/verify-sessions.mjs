// Follow the same fixed 18 s drill in one tab. No new browser, reload,
// forced garbage collection, permissions or game hooks between rounds.
// Window and touch are emulated. This cannot measure mobile thermals.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit, firefox, expect } from '@playwright/test'
import config from '../playwright.config.js'

const [preset='desktop',times='34',quality='auto']=process.argv.slice(2)
const windows={desktop:[1280,720,1],phone:[844,390,2],tablet:[1180,820,2]}
const engine=config.use.browserName,n=Number(times),touch=preset!=='desktop'
assert.ok(Object.hasOwn(windows,preset) && (!touch||engine!=='firefox'))
assert.ok(Number.isInteger(n) && n>=1 && n<=120)
assert.ok(['low','auto','high'].includes(quality))
const [width,height,dpr]=windows[preset],root=new URL('/',config.use.baseURL)
const out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const rows=[],errors=[]
const record=async(name,data)=>{
  if(out)await writeFile(join(out,name+'.json'),JSON.stringify(data)+'\n')
}
const browser=await ({chromium,webkit,firefox})[engine].launch({
  ...config.use.launchOptions,headless:!process.env.HEADED
})
const info={engine,version:browser.version(),preset,width,height,dpr,quality,origin:root.origin}
console.log('Emulated window',JSON.stringify(info))
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,
  hasTouch:touch,...(touch?{isMobile:true}:{})})
page.setDefaultTimeout(60000)
const $=id=>page.locator('#'+id)
const press=id=>touch?$(id).tap():$(id).click()
const shot=async name=>{
  if(out)await page.screenshot({path:join(out,name+'.jpg'),quality:94,scale:'css'})
}
page.on('pageerror',e=>errors.push(e.message))
page.on('websocket',()=>errors.push('Unexpected socket in a local drill'))
page.on('request',r=>{
  const url=new URL(r.url())
  if(/^https?:$/.test(url.protocol) && (r.method()!=='GET'||url.origin!==root.origin))
    errors.push(r.method()+' '+url.origin+url.pathname)
})
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
try{
  const home=await page.goto(root.href,{waitUntil:'domcontentloaded'})
  assert.equal(home.status(),200)
  const sha=createHash('sha256').update(await home.body()).digest('hex')
  await $('settings').waitFor()
  const profile=()=>page.evaluate(()=>localStorage.getItem('tidal-lock-1'))
  const before=await profile()
  await press('settings')
  await press('testLink')
  await $('testAuto').waitFor()
  assert.equal(page.url(),new URL('check.html',root).href)
  await $('testQuality').selectOption(quality)
  for(let i=1;i<=n;i++){
    const name='trial-'+String(i).padStart(3,'0')
    await press('testAuto')
    await $('probeTick').waitFor({timeout:90000})
    await expect($('world')).toHaveCount(1)
    await expect($('testQuality')).toHaveValue(quality)
    await $('testResult').waitFor()
    await expect($('testAuto')).toBeVisible()
    await expect($('saveSample')).toBeVisible()
    if(i===1 || i===n)await shot(name)
    const [download]=await Promise.all([page.waitForEvent('download'),press('saveSample')])
    const data=JSON.parse(await readFile(await download.path(),'utf8'))
    await download.delete()
    await record(name,data)
    const {base,sampleId,requested,resolution,thread,software,compat,buffer,activeMs,entryMs,inputs,summary}=data
    assert.equal(base,sha)
    assert.equal(sampleId,i)
    assert.equal(requested,quality)
    assert.deepEqual(resolution,[width,height])
    assert.equal(data.dpr,dpr)
    assert.ok(data.complete && data.auto && data.range && !data.interrupted && !data.resized)
    assert.ok(activeMs>=18000 && entryMs>=0 && summary.sceneHz>0 && summary.p95>0)
    const fire=inputs.filter(x=>x.kind==='fire')
    const ack=fire.filter(x=>x.receipt!=null),done=fire.filter(x=>x.drawn!=null)
    assert.deepEqual(fire.map(e=>e.held),['ar','ar','smg','smg','sr','sr'])
    assert.ok(fire.every(e=>Number.isFinite(e.hud) && e.hud>=0 && e.hud<=e.receipt))
    const [first,firstMs]=data.gaps[0]
    assert.ok(fire[0].at-first>=1209 && activeMs-first>=18299)
    await expect($('sampleSize')).toContainText('首次更新 '+firstMs+' ms')
    assert.ok(ack.length && done.length)
    assert.ok(done.every(e=>e.drawn>=e.receipt && e.receipt>=0))
    assert.deepEqual(errors,[])
    assert.equal(await profile(),before)
    const row={sampleId,thread,software,compat,buffer,activeMs,entryMs,sceneHz:summary.sceneHz,p95:summary.p95,
      firstMs,firstFireMs:fire[0].receipt,shots:fire.length,receipts:ack.length,confirmed:done.length,fireMs:summary.median.fire,drawMs:summary.drawn}
    if(data.scales){
      assert.deepEqual(data.scales.at(-1).slice(1),buffer)
      row.scales=data.scales
    }
    console.log(JSON.stringify(row))
    rows.push(row)
  }
  await press('testReturn')
  await press('abandon')
  await press('back')
  await $('home').waitFor()
  await expect($('world')).toHaveCount(0)
  await expect($('field')).toBeHidden()
  assert.equal(await profile(),before)
  assert.deepEqual(errors,[])
  await record('series',{...info,base:sha,rows})
  const total=k=>rows.reduce((a,b)=>a+b[k],0)
  const count=Math.min(5,Math.floor(n/2)||1)
  const middle=list=>{
    const values=list.toSorted((a,b)=>a-b)
    return (values[count>>1]+values[(count-1)>>1])*.5
  }
  const trend=Object.fromEntries(['entryMs','sceneHz','p95','fireMs','drawMs'].map(key=>[key,
    [rows.slice(0,count),rows.slice(-count)].map(slice=>middle(slice.map(r=>r[key]))) ]))
  console.log('Active seconds',total('activeMs')/1000,'first / last',count,JSON.stringify(trend))
  console.log('Shots / receipts / confirmed',total('shots'),total('receipts'),total('confirmed'))
  assert.equal(total('shots'),6*n)
  assert.equal(total('confirmed'),total('shots'))
  assert.equal(total('receipts'),total('shots'))
} catch(e){
  await shot('failure').catch(()=>{})
  throw e
} finally{
  await browser.close()
}
