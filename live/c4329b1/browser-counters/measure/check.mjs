import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
assert(/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6})))
const b=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
try{
 const p=await b.newPage({viewport:{width:1920,height:1080}})
 await p.goto('http://127.0.0.1:4292/check.html')
 await p.locator('#testAuto').waitFor()
 const api=await b.newBrowserCDPSession()
 const info=async()=> (await api.send('SystemInfo.getProcessInfo')).processInfo.filter(a=>/^(browser|gpu|renderer)$/i.test(a.type))
 const roles=await info()
 console.log(roles.map(a=>a.type))
 assert(roles.every(a=>a.id>1))
 const csv=execFileSync('./sample',['190',...roles.map(a=>String(a.id))],{encoding:'utf8'})
 const end=await info()
 fs.writeFileSync('../log/smoke.csv',csv)
 const lines=csv.trim().split('\n'),row=lines.at(-1).split(','),first=lines[1].split(',')
 const deltas=roles.map((r,i)=>[r.type,row[11+10*i],+(row[12+10*i]-first[12+10*i]).toFixed(2),+(((end.find(s=>s.id===r.id)?.cpuTime??0)-r.cpuTime)*1000).toFixed(2)])
 console.log('role valid native-ms cdp-ms',deltas)
 assert(deltas.every(x=>x[1]==='1'))
}finally{await b.close()}
