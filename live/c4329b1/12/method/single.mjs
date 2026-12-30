import {b,p,goto,m,k,wait,save,log,$,dir} from './common.mjs'
import {probe} from './probe.mjs'
import fs from 'node:fs'
import zlib from 'node:zlib'
const c=await b.newBrowserCDPSession()
const trace=process.argv[4]==='trace'
async function collect(){
  const end=new Promise(res=>c.once('Tracing.tracingComplete',res))
  await c.send('Tracing.end');const {stream}=await end
  let s=''
  while(true){const data=await c.send('IO.read',{handle:stream});s+=data.data;if(data.eof)break}
  await c.send('IO.close',{handle:stream})
  const rows=JSON.parse(s).traceEvents
  const freq={}
  for(let r of rows)freq[r.name]=(freq[r.name]||0)+1
  save('types',Object.fromEntries(Object.entries(freq).filter(([n])=>/present|swap|pipeline|drawframe|submitcompositorframe|beginframe/i.test(n))))
  fs.writeFileSync(dir+'/trace.json.gz',zlib.gzipSync(s))
}
try{
 await p.addInitScript(probe);await goto();await $('go').click();await $('hp').waitFor({timeout:60000});await m.move(880,490)
 if(trace)await c.send('Tracing.start',{categories:'benchmark,viz,cc,blink.user_timing',transferMode:'ReturnAsStream'})
 await wait(1150)
 await m.click(880,490,{delay:35});await wait(750)
 await m.down({button:'right'});await wait(550);await m.click(880,490,{delay:195});await wait(550);await m.up({button:'right'})
 await k.press('v');await wait(740);await k.press('x');await wait(710)
 await k.press('2');await wait(510);await k.down('d');await m.down();await wait(300);await m.up();await k.up('d')
 await k.press('3');await wait(500);await m.down({button:'right'});await wait(730);await m.click(880,490,{delay:60});await wait(1350);await m.up({button:'right'})
 let data=await p.evaluate(()=>readings)
 save('run',data)
 log(data.inputs.filter(x=>x.key==='mouse0'),data.gaps.filter(x=>x[1]>50),data.events.at(-1))
 if(trace)await collect()
}finally{await b.close()}
