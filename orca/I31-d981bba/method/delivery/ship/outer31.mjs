import {p,b,k,$,goto,wait,shot,save,log,args} from '../../common31.mjs'
import assert from 'node:assert/strict'
const [bank='west',level='scout',long='short']=args,sign=bank==='east'?1:-1
const inside=long==="inside"
const record={bank,level,long,steps:[],inputs:[]}
const key=async (letter,down)=>{record.inputs.push({letter,down,at:Date.now()});await k[down?'down':'up'](letter)}
const hold=async (x,duration)=>{await key(x,true);try{await wait(duration)}finally{await key(x,false)}}
const snap=async label=>{
 const item=await p.evaluate(label=>{
  const get=id=>document.getElementById(id)?.innerText
  const [x,z]=window.qaPos()
  return {label,x,z,time:get('time'),hp:get('hp'),bag:get('bagCount'),value:get('value'),hint:get('hint'),contact:get('contact'),message:get('message'),modal:get('modalTitle')}
 },label)
 record.steps.push(item);log('sample',item);save('route',record)
 return item
}
const go=async (axis,target,heal=false)=>{
 const i=axis==='x'?0:1
 const from=(await p.evaluate(()=>qaPos()))[i],sgn=Math.sign(target-from)
 if(Math.abs(target-from)<.18)return
 const code=i===0?(sgn===1?'d':'a'):(sgn===1?'s':'w')
 if(heal)await k.press('q')
 await key('Shift',true);await key(code,true)
 try{
  await p.waitForFunction(({i,sgn,target})=>document.getElementById('back')||+document.getElementById('hp')?.textContent===0||(qaPos()[i]-target)*sgn>=-.06,{i,sgn,target},{timeout:5000+Math.abs(from-target)*220})
 }finally{await key(code,false);await key('Shift',false)}
 await wait(70)
 const pos=await snap(axis+' '+target)
 if(pos.hp==='0'||await $('back').isVisible())throw Error('defeated')
 assert.ok(Math.abs(pos[axis]-target)<1.1,'movement outside expected range')
}
const loot=async label=>{
 const x=await snap(label)
 await shot(label+'-approach')
 assert.ok(/搜索物资箱/.test(x.hint),x.hint)
 await hold('e',1190)
 const y=await snap(label+'-open')
 assert.equal(+y.bag,+x.bag+1)
 await shot(label+'-open')
}
const inventory=()=>p.locator('.packList .entry').evaluateAll(rows=>rows.map(e=>[e.querySelector('span').innerText,Number(e.querySelector('.credits').textContent.replace(/,/g,''))]))
async function organize(){
 await k.press('Tab');await $('arrange').waitFor({timeout:4000})
 const before=await inventory()
 const original=await p.locator('.packStats').innerText()
 await shot('before')
 await $('arrange').click()
 const entries=p.locator('.packList .entry')
 await entries.first().click();await entries.last().press('Enter')
 const after=await inventory(),expected=before.slice()
 ;[expected[0],expected[expected.length-1]]=[before.at(-1),before[0]]
 assert.deepEqual(after,expected)
 await shot('swap');await $('resume').click()
 await k.press('Tab');await $('arrange').waitFor()
 assert.deepEqual(await inventory(),expected)
 await $('byValue').click()
 const sorted=await inventory()
 assert.deepEqual(sorted,expected.slice().sort((a,b)=>b[1]-a[1]))
 assert.equal(await p.locator('.packStats').innerText(),original)
 await shot('sorted');record.layout={before,after,sorted,original}
 await $('resume').click()
}
try{
 await p.addInitScript(()=>{
  // Distance reference from the published view projection. Do not change the camera or the game.
  window.qaPos=()=>{
   const v=document.getElementById('world')?.framing?.clip
   if(!v)return [null,null]
   return [0,8].map(j=>Math.round(-100*[0,1,3].reduce((sum,i)=>sum+v[12+i]*v[i+j]/(v[i]**2+v[i+4]**2+v[i+8]**2),0))/100)
  }
 })
 await goto()
 await $('deployPlan').click()
 for(const id of ['first',level,'ar'])await p.locator('#kitForm input[value="'+id+'"]').check()
 assert.ok(await $('patrol').isChecked())
 await $('ready').click()
 await $('go').click();await $('hp').waitFor({timeout:42000})
 await p.waitForFunction(()=>typeof qaPos()[0]==='number')
 const start=await snap('start')
 assert.ok(Math.abs(start.x)<.13&&Math.abs(start.z-32)<.13)
 await p.evaluate(()=>{
  const epoch=performance.now(),events=window.changes=[]
  let previous
  const monitor=()=>{
    const read=id=>document.getElementById(id)?.innerText
    const values=[read('hp'),read('ammo'),read('bagCount'),read('contact'),read('message')]
    const state=JSON.stringify(values)
    if(previous!==state)events.push([+(performance.now()-epoch).toFixed(1),...qaPos(),...values])
    previous=state
    if(!document.getElementById('back'))requestAnimationFrame(monitor)
  }
  monitor()
 })
 await hold('e',315);await wait(130);assert.equal(await $('bagCount').textContent(),'0')
 await hold('e',1160);assert.equal(await $('bagCount').textContent(),'1')
 await go('z',35.7)
 await go('x',sign*(inside?37.5:45.9))
 await shot('perimeter')
 if(inside){
  await go('z',10)
  if(bank==='east'){
   await go('x',35)
   await go('z',-1.5)
  }
  await go('x',sign*43)
  await go('z',bank==='east'?-5.45:8.55)
 }else{
  await go('z',bank==='east'?-5.45:8.55)
  await go('x',sign*43)
 }
 await loot('new-'+bank)
 await organize()
 await go('x',sign*45.9)
 await go('z',-35.6)
 if(long==='extra'){
   await go('x',1.35);await go('z',-31.65);await loot('far')
   await go('z',-35.6)
 }else await go('x',0)
 if(!await $('back').isVisible())await k.press('q')
 await $('back').waitFor({timeout:17000})
 record.report=await $('modal').innerText()
 await shot('finish')
 assert.ok(record.report.includes('命中 0 / 0 发'))
 record.won=record.report.includes('撤离成功')
 record.events=await p.evaluate(()=>window.changes);await $('back').click();await p.reload();await $('balance').waitFor()
 record.balance=Number((await $('balance').innerText()).replace(/,/g,''))
 const last=record.steps.at(-1)
 assert.equal(record.balance,record.won?Number(last.value.replace(/,/g,'')):0)
 await $('history').click();await p.locator('.receipt summary').first().click()
 await shot('ledger')
 assert.deepEqual(await p.pageErrors(),[])
 save('route',record);log('finished',record.won,record.balance)
}catch(e){
 record.error=e.message;await snap('interrupted').catch(()=>{});await shot('interrupted').catch(()=>{})
 if(e.message==='defeated'||record.steps.at(-1)?.hp==='0'||await $('back').isVisible()){
  await $('back').waitFor({timeout:7000})
  record.report=await $('modal').innerText()
  record.won=record.report.includes('撤离成功')
  await shot('loss')
  record.events=await p.evaluate(()=>window.changes);await $('back').click();await p.reload();await $('balance').waitFor()
  record.balance=Number((await $('balance').innerText()).replace(/,/g,''))
  assert.ok(!record.won&&record.balance===0&&record.report.includes('命中 0 / 0 发'))
  assert.deepEqual(await p.pageErrors(),[])
 }
 save('route',record);log('interrupted',String(e));process.exitCode=1
}finally{record.events??=await p.evaluate(()=>window.changes).catch(()=>[]);save('route',record);await b.close()}
