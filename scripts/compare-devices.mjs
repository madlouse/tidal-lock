// Package local trial exports for the optional field notebook. Never copy
// arbitrary JSON, device identifiers, settings or account data to the page.
import assert from 'node:assert/strict'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const [out,...sources]=process.argv.slice(2)
assert.ok(out?.endsWith('.html'),'Usage: node scripts/compare-devices.mjs <output.html> [verify-devices-output ...]')
const page=await readFile(new URL('./device-comparison.html',import.meta.url),'utf8')
const devices={desktop:'桌面',phone:'横屏手机',tablet:'横屏平板',small:'窄屏手机'}
const browsers={chromium:'Chromium',webkit:'WebKit',firefox:'Firefox'}
const samples=[]
const keys=new Set()
let base
for(const root of sources){
  for(const file of (await readdir(root)).sort()){
    const match=/^(chromium|webkit|firefox)-(desktop|phone|tablet|small)\.json$/.exec(file)
    if(!match)continue
    assert.ok(!keys.has(file),'Duplicate '+file)
    keys.add(file)
    const r=JSON.parse(await readFile(join(root,file),'utf8'))
    const [,engine,device]=match
    base??=r.base
    assert.ok(/^[a-f0-9]{64}$/.test(base) && base===r.base,'Mixed entry revisions')
    assert.ok(r.auto && r.complete && r.range && !r.resized && !r.resumed && !r.interrupted && r.activeMs>=18000,file)
    const shape=['base','auto','complete','range','activeMs','ticks','requested','quality','thread','software','compat','entryMs','dpr']
    const data=Object.fromEntries(shape.map(k=>[k,r[k]]))
    for(const key of ['buffer','resolution'])data[key]=r[key].slice(0,2)
    if(r.scales)data.scales=r.scales.map(([at,width,height])=>[at,width,height])
    data.gaps=r.gaps.map(([t,gap])=>[t,gap])
    data.inputs=r.inputs.map(({at,kind,hud,receipt,drawn,held})=>({at,kind,hud,receipt,drawn,held}))
    assert.ok(data.inputs.some(v=>v.kind==='fire' && v.receipt!=null))
    samples.push({title:browsers[engine]+' · '+devices[device],data})
    console.log(file,r.base.slice(0,12),r.summary.sceneHz,r.summary.p95)
  }
}
if(sources.length)assert.ok(samples.length,'No complete browser test exports')
const marker='<script id="builtin" type="application/json">[]</script>'
assert.ok(page.includes(marker))
const encoded=JSON.stringify(samples).replaceAll('<','\\u003c')
await writeFile(out,page.replace(marker,()=>marker.replace('[]',()=>encoded)),{flag:'wx'})
console.log('Built',out,'with',samples.length,'readings')
