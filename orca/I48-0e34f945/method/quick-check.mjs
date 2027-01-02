import {fixture,assert,fs,wait} from './fixtures.mjs'
const [build,out,delay,engine,...keys]=process.argv.slice(2)
for(const key of keys){
 const f=await fixture({build,output:out,tag:[key,engine,process.env.QA_REPEAT].filter(Boolean).join('-'),engine,headless:engine==='webkit',manage:(k,n)=>k===key&&n===1?{delay:+delay}:null})
 const {p,at,t,snap,log,click,counts,done}=f
 try{
  log.click=t()
  await click('go')
  for(let i=0;i<300&&!counts.has(key);i++)await wait(12)
  assert(counts.has(key))
  await wait(240)
  const first=await snap('before')
  await p.keyboard.press('Escape')
  await at('modal').waitFor({state:'hidden',timeout:980})
  log.click=t()
  await click('go')
  await at('hp').waitFor({timeout:12500})
  const after=await snap('restart')
  const target=log.events.filter(e=>e.key===key)
  const result={key,engine,time:after.ms,count:target.length,oldPending:!target[0].at,warnings:log.warnings.length}
  console.log(JSON.stringify(result))
  assert(target.length>=2&&!target[0].at)
  assert.equal(after.worlds,1)
  assert.deepEqual(log.errors,[])
  await done()
 }catch(err){await done(err);console.log('FAIL',key,err.message.slice(0,120));process.exitCode=1}
}
