import {chromium,webkit} from 'playwright'
import {assert,digest,fs,join,status} from './fixtures.mjs'
const [url,dist,folder,browser='chrome']=process.argv.slice(2)
assert(url.startsWith('http://127.0.0.1:')||url==='https://tidal-lock.vercel.app/')
fs.mkdirSync(folder)
const b=browser==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
const p=await b.newPage({viewport:{width:1280,height:720}})
const $=id=>p.locator('#'+id)
const log={start:status(),engine:browser,version:b.version(),errors:[]}
try{
 p.on('pageerror',e=>log.errors.push(e.message.slice(0,140)))
 const reply=await p.goto(url+'check.html',{waitUntil:'domcontentloaded',timeout:60000})
 assert.equal(reply.status(),200)
 log.sha=digest(await reply.body());assert.equal(log.sha,digest(fs.readFileSync(join(dist,'check.html'))))
 await $('testQuality').selectOption('auto');await $('testAuto').click()
 await $('world').waitFor({timeout:40000})
 await p.screenshot({path:join(folder,'intro.jpg'),quality:90})
 await $('saveSample').waitFor({timeout:50000})
 const download=p.waitForEvent('download');await $('saveSample').click()
 const f=join(folder,'sample.json');await (await download).saveAs(f)
 const r=JSON.parse(fs.readFileSync(f))
 assert.equal(r.base,digest(fs.readFileSync(join(dist,'index.html'))))
 log.active=r.activeMs;log.shots=r.inputs.filter(i=>i.kind==='fire').length
 assert(r.complete&&r.auto&&r.range&&r.activeMs>18000&&log.shots===6)
 await p.screenshot({path:join(folder,'result.jpg'),quality:90})
 assert.deepEqual(log.errors,[])
 log.passed=true
 console.log('PASS',browser,log.active,log.shots,log.sha)
}catch(e){log.failure=e.message.slice(0,220);console.log('FAIL',log.failure);process.exitCode=1}
finally{await b.close();log.finish=status();fs.writeFileSync(join(folder,'log.json'),JSON.stringify(log,null,2))}
