import {chromium}from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [source,output]=process.argv.slice(2)
assert(fs.existsSync(source)&&!fs.existsSync(output))
fs.mkdirSync(output)
const browser=await chromium.launch({channel:'chrome',headless:true})
const results=[]
try{
 for(const [width,height]of [[1366,900],[390,844],[640,360],[320,568],[1024,768]]){
  const errors=[]
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  p.on('request',r=>{if(r.url().startsWith('http'))errors.push('outbound')})
  p.on('pageerror',err=>errors.push(err.message))
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(resolve(source)).href)
  const check=async()=>{
   const a=await p.evaluate(()=>({
    w:innerWidth,scroll:document.documentElement.scrollWidth,
    extra:Array.from(document.querySelectorAll('select,input,button')).filter(q=>q.getBoundingClientRect().width>0&&!q.closest('details')).filter(q=>q.getBoundingClientRect().right>innerWidth+.1).map(q=>q.id),
    svg:document.querySelectorAll('#chart svg').length,n:document.querySelectorAll('#chart rect').length,
    faulty:/NaN|undefined|Infinity/i.test(document.body.innerText+document.getElementById('chart').innerHTML),
    caption:document.getElementById('caption').innerText,
    id:document.getElementById('run').value
   }))
   assert.equal(a.svg,1)
   assert(a.n>4)
   assert(!a.faulty&&a.scroll===a.w&&!a.extra.length&&a.caption.includes('进场'),JSON.stringify(a))
   return a
  }
  const photo=async(name,fullPage=false)=>await p.screenshot({path:output+'/'+width+'-'+name+'.png',fullPage})
  const first=await check()
  await photo('first',true)
  const total=await p.locator('#run option').count()
  const truth=await p.evaluate(()=>{
   const raw=JSON.parse(document.getElementById('raw').textContent)
   return {n:raw.runs.length,slow:raw.gaps.length,misses:raw.runs.filter(x=>x.miss).map(x=>x.id),full:raw.runs.filter(x=>x.full).length}
  })
  assert.equal(total,truth.n)
  assert.equal(await p.locator('#rows tr').count(),truth.slow)
  assert.equal(3*truth.full,2*total)
  assert.equal(await p.locator('#prev').isDisabled(),true)
  await p.locator('#next').click()
  assert.notEqual((await check()).id,first.id)
  await p.locator('#prev').click()
  assert.equal((await check()).id,first.id)
  let stateTests=0,jumps=0
  for(const mode of ['third','first'])for(const method of ['marks','full']){
   await p.locator('#mode').selectOption(mode)
   await p.locator('#method').selectOption(method)
   const n=await p.locator('#run option').count()
   assert.equal(n,method==='full'?total/3:total/6)
   await p.locator('#run').selectOption({index:n-1})
   assert.equal(await p.locator('#next').isDisabled(),true)
   const nSpots=await p.locator('#spot option').count()
   assert(nSpots>=(method==='full'?6:4))
   for(let i=0;i<nSpots;i++){
    await p.locator('#spot').selectOption({index:i})
    const state=await check()
    if(i===(method==='marks'?2:4)){
     assert(state.caption.includes('第一次开火')&&state.caption.includes('回执'))
     if(mode==='third'&&method==='marks')await photo('shot',true)
    }
    stateTests++
   }
  }
  await p.locator('#mode').selectOption('all')
  await p.locator('#method').selectOption('all')
  for(const id of truth.misses){
   await p.locator('#run').selectOption(id)
   assert((await p.locator('#stats').innerText()).includes('未达标'))
   await check()
  }
  assert.equal(await p.locator('#jump button').count(),truth.misses.length)
  for(const id of truth.misses){
   await p.locator('#jump button[value="'+id+'"]').click()
   assert.equal((await check()).id,id)
   if(id==='B16')await photo('B16',true)
  }
  await p.locator('#list summary').click()
  if(truth.slow){
   for(const el of await p.locator('#rows tr').all()){
    const [id,source,from,to,len]=await el.locator('td').allTextContents()
    await el.locator('button').click()
    const state=await check()
    assert.equal(state.id,id)
    assert(state.caption.includes(source+'区间')&&state.caption.includes(to),JSON.stringify({id,source,to,caption:state.caption}))
    if(jumps++===0)await photo('details',true)
    if(width!==1366&&jumps>3)break
   }
  }
  if(width===1366){
   const exhaustive=await p.evaluate(()=>{
    let total=0,broken=[]
    const el=id=>document.getElementById(id)
    for(let i=0;i<el('run').options.length;i++){
     el('run').selectedIndex=i
     el('run').dispatchEvent(new Event('change'))
     for(let j=0;j<el('spot').options.length;j++){
      el('spot').selectedIndex=j;el('spot').dispatchEvent(new Event('change'));total++
      if(!el('description').textContent.includes(el('run').value)||!el('chart').querySelector('rect')||/NaN|Infinity|undefined/.test(el('chart').innerHTML+el('caption').textContent))broken.push([i,j])
     }
    }
    return {total,broken}
   })
   assert.deepEqual(exhaustive.broken,[])
   stateTests+=exhaustive.total
   assert.equal(jumps,truth.slow)
  }
  for(const id of ['B16','D07','D33']){
    await p.evaluate(id=>{location.hash=id},id)
    await p.waitForFunction(id=>document.getElementById('run').value===id,id,{timeout:2000})
    assert.equal((await check()).id,id)
  }
  assert.deepEqual(errors,[])
  results.push({width,height,total,stateTests,jumps,offline:true,errors})
  console.log('PASS',width,height,total,stateTests,jumps)
  await p.close()
 }
 fs.writeFileSync(output+'/results.json',JSON.stringify({chrome:browser.version(),results},null,2)+'\n')
}finally{await browser.close()}
