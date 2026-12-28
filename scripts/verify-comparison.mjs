// Test both the offline reader and the same page served by start-review.mjs.
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {chromium,firefox,webkit,expect} from '@playwright/test'
import config from '../playwright.config.js'

const [html,one,two]=process.argv.slice(2)
assert.ok(two,'Usage: node scripts/verify-comparison.mjs <html> <first probe.json> <second probe.json>')
const records=await Promise.all([one,two].map(async f=>JSON.parse(await readFile(f,'utf8'))))
const data=await readFile(resolve(html)),out=process.env.EVIDENCE_DIR
if(out)await mkdir(out,{recursive:true})
const server=createServer((req,res)=>{
  if(req.url!=='/'){res.writeHead(404).end();return}
  res.writeHead(200,{'content-type':'text/html;charset=utf-8','content-length':data.length})
  res.end(data)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const name=config.use.browserName
let browser
try{
  browser=await ({chromium,webkit,firefox})[name].launch({...config.use.launchOptions,headless:!process.env.HEADED})
  const p=await browser.newPage({viewport:{width:1380,height:930}})
  const origin='http://127.0.0.1:'+server.address().port+'/'
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(![origin,'data:,'].includes(r.url()))errors.push('unexpected request')})
  p.setDefaultTimeout(35000)
  const $=id=>p.locator('#'+id)
  const file=async (...blobs)=>p.setInputFiles('#files',blobs)
  await p.goto(origin)
  const n=await $('pickA').locator('option').count()
  const upload=(index,key)=>({name:key+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(records[index]))})
  const fit=async(width,height,label="")=>{
    await p.setViewportSize({width,height})
    const dims=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,...Array.from(
      document.querySelectorAll('.slot,dd,th,td,.columns>section,.panel,.actions,#bridge,#bridge .lead,#response>div,#triggers,details[open]'))
      .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.tagName+':'+n.textContent.slice(0,24))])
    console.log('size',...dims)
    if(out)await p.screenshot({fullPage:true,path:join(out,name+'-'+label+width+'.png')})
    assert.deepEqual(dims,[width,width])
  }
  if(!n){
    await expect($('slots')).toBeHidden()
    await expect($('charts')).toBeHidden()
    await expect($('source')).toContainText('导出 JSON')
    await expect($('bridge')).toBeVisible()
    await expect($('bridge').locator('a')).toHaveAttribute('href','https://tidal-lock.vercel.app/check.html')
    for(const width of [320,390,568,844,1180])await fit(width,820,'qr-')
    await file(upload(0,'书桌'))
    await expect($('slots')).toBeVisible()
    await expect($('flags')).toContainText('只有一份')
    await expect($('bridge')).toBeHidden()
    await $('pairing').click()
    await expect($('bridge')).toBeVisible()
    await expect($('pairing')).toHaveAttribute('aria-expanded','true')
    await $('restore').click()
    await expect($('slots')).toBeHidden()
    await expect($('key')).toHaveText('')
  }
  if(n>=2){
    await fit(1380,930)
    await $('pickB').selectOption({index:n-1})
    await expect($('pickB')).toHaveValue(String(n-1))
  }
  await file(upload(0,'<i>客厅'),upload(1,'书房'))
  await expect($('status')).toContainText('导入 2 份')
  await expect($('pickA')).toHaveValue(String(n))
  await expect($('pickB')).toHaveValue(String(n+1))
  for(const [i,input] of records.entries()){
    const box=$('slot'+'AB'[i])
    const {summary}=input
    const d=box.locator('dd')
    assert.equal(await d.nth(0).textContent(),String(summary.sceneHz))
    assert.equal(await d.nth(1).textContent(),String(summary.uiHz))
    assert.equal(await d.nth(2).textContent(),summary.p95+'ms')
    await expect(box.locator('.pair')).toContainText('首次更新 '+input.gaps[0][1]+' ms')
    assert.ok((await box.locator('.pair').textContent()).includes(summary.median.fire+' ms'))
  }
  const shots=records.map(r=>r.inputs.filter(e=>e.kind==='fire'))
  await expect(p.locator('#compare tr')).toHaveCount(shots.flat().some(s=>s.drawn!=null)?6:5)
  const buttons=$('triggers').locator('button')
  assert.equal(await buttons.count(),Math.max(...shots.map(r=>r.length)))
  const format=n=>n==null?'—':n+' ms'
  for(let j=0;j<await buttons.count();j++){
    await buttons.nth(j).click()
    await expect(buttons.nth(j)).toHaveAttribute('aria-pressed','true')
    for(const [i,list] of shots.entries()){
      const cell=$('response').locator('>div').nth(i)
      const s=list[j]
      if(s){
        const values=[format(s.hud),format(s.receipt)]
        if(shots.some(a=>a[j]?.drawn!=null))values.push(format(s.drawn))
        assert.deepEqual(await cell.locator('strong').allTextContents(),values)
      }
      else await expect(cell).toHaveText(/无对应/)
    }
  }
  await $('cursor').fill('8100')
  await expect($('cursorText')).toHaveText('8.10 s')
  await $('chart').click({position:{x:156,y:85}})
  await expect($('cursorText')).not.toHaveText('8.10 s')
  await p.locator('summary').click()
  for(const [width,height] of [[1180,820],[844,390],[768,1024],[681,760],[601,901],[390,844],[320,568]])
    await fit(width,height)
  await file({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')})
  await expect($('status')).toContainText('无法读取')
  await file({...upload(0,'short'),buffer:Buffer.from(JSON.stringify({...records[0],resized:true}))})
  await expect($('status')).toContainText('窗口不变')
  await file({...upload(0,'fake'),buffer:Buffer.from(JSON.stringify({...records[0],gaps:[[10,270]]}))})
  await expect($('status')).toContainText('格式')
  const invalid=structuredClone(records[0])
  const round=invalid.inputs.find(e=>e.kind==='fire'&&e.receipt!=null)
  round.drawn=round.receipt-1
  await file({...upload(0,'backwards'),buffer:Buffer.from(JSON.stringify(invalid))})
  await expect($('status')).toContainText('格式')
  await file({...upload(0,'mixed'),buffer:Buffer.from(JSON.stringify({...records[0],base:'0'.repeat(64)}))})
  await expect($('flags')).toContainText('入口文件不同')
  // Synthetic resolution changes exercise the reader on software-only CI.
  // Real device timing and weapon events still come from the two exports.
  const varying={...records[0],requested:'auto',quality:'high',thread:'page',software:false,compat:false,
    resolution:[1280,720],buffer:[1024,576],dpr:2,scales:[[0,1600,900],[5500,1280,720],[10800,1024,576]]}
  const variable=(obj,key)=>({...upload(0,key),buffer:Buffer.from(JSON.stringify(obj))})
  await file(variable(varying,'changed'))
  await expect($('flags')).toContainText('自动调整')
  await expect($('slotB').locator('.detail')).toContainText('调整 2 次')
  for(const [t,dims] of [['1100','1600×900'],['5500','1280×720'],['11100','1024×576']]){
    await $('cursor').fill(t)
    await expect($('instant').locator('>div').nth(1)).toContainText(dims)
  }
  await fit(320,568,'variable')
  await fit(844,390,'variable')
  for(const patch of [{buffer:[1023,576]},{quality:'low'},{scales:[[0,1600,900],[1,1280,720],[-1,1024,576]]}]){
    await file(variable({...varying,...patch},'invalid-scale'))
    await expect($('status')).toContainText('格式')
  }
  // Manual timelines retain interrupted segments, even on an unarmed
  // walk. Initial frames and returns from pause stay out of the peak.
  const walk={...records[0],range:false,auto:false,activeMs:2844,ticks:148,
    gaps:[[920,920],[945,25],[966,21],[1754.4,788.4],[1780,25.6],[2150.3,370.3],[2410.8,260.5],[2620,209.2],[2670,50]],
    inputs:[],breaks:[[3,966]]}
  delete walk.complete
  delete walk.scales
  await file(variable(walk,'empty-lane'),variable(walk,'other-lane'))
  await expect($('flags')).toContainText('扣除暂停')
  await expect($('shots')).toBeHidden()
  const peaks=$('peaks').locator('button')
  await expect(peaks).toHaveCount(2)
  for(const btn of await peaks.all())await expect(btn).toContainText('370.3 ms')
  await $('cursor').fill('1100')
  await peaks.nth(1).click()
  await expect($('cursor')).toHaveValue('2150.3')
  await expect($('instant')).toContainText('370.3 ms')
  await expect(peaks.nth(1)).toHaveAttribute('aria-pressed','true')
  await $('cursor').press('ArrowLeft')
  assert.ok(+await $('cursor').inputValue()<2150)
  await expect(peaks.nth(1)).toHaveAttribute('aria-pressed','false')
  await fit(320,568,'walk')
  const match={...walk,inputs:Array.from({length:37},(_,i)=>({
    held:'ar',kind:'fire',at:500+i*60,hud:6,receipt:40,drawn:47
  }))}
  await file(variable(match,'match'),upload(1,'range'))
  await expect($('flags')).toContainText('固定试射与手动实战')
  await expect(buttons).toHaveCount(37)
  await buttons.last().click()
  await expect($('response')).toContainText('无对应输入')
  await peaks.first().click()
  await expect($('cursor')).toHaveValue('2150.3')
  const chartTop=await $('chart').evaluate(node=>node.getBoundingClientRect().top)
  assert.ok(chartTop>=0)
  await fit(844,390,'raid')
  await fit(352,735,'raid')
  for(const breaks of [[[2,951],[1,950]],[[2,2000]],[[0,-1]],[[3,966],[3,977]],[{}]]){
    await file(variable({...walk,breaks},'bad-segment'))
    await expect($('status')).toContainText('格式')
  }
  await file(variable({...walk,resized:true},'orientation'))
  await expect($('status')).toContainText('窗口不变')
  await $('restore').click()
  assert.equal(await $('pickA').locator('option').count(),n)
  assert.equal(await $('status').textContent(),'')
  assert.deepEqual(errors,[])
  console.log('PASS',name,n,'bundled, two imported, raw intervals, version, invalid data and reset')
}finally{
  await browser?.close()
  server.close()
}
