import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'

test('offline launcher serves the selected edition at the printed loopback address',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tidal-offline-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const launcher=join(dir,'serve-offline.mjs')
  await copyFile(new URL('../scripts/serve-offline.mjs',import.meta.url),launcher)
  await writeFile(join(dir,'Tidal-Lock.html'),'单人行动')
  await writeFile(join(dir,'Tidal-Lock-test.html'),'本机实战测试')
  for(const [args,label] of [[['0'],'单人行动'],[['--test','0'],'本机实战测试']]){
    const child=spawn(process.execPath,[launcher,...args],{stdio:['ignore','pipe','inherit']})
    const result=once(child,'exit')
    try{
      const lines=createInterface({input:child.stdout})
      const {value}=await lines[Symbol.asyncIterator]().next()
      const url=value?.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
      assert.ok(url)
      const loaded=await fetch(url)
      assert.equal(loaded.status,200)
      assert.equal(await loaded.text(),label)
      const head=await fetch(url,{method:'HEAD'})
      assert.equal(Number(head.headers.get('content-length')),Buffer.byteLength(label))
      assert.equal(await head.text(),'')
    }finally{
      child.kill()
      await result
    }
  }
})

test('the player pack opens on the handbook and supports seeking in a local clip',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tidal-reader-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const launcher=join(dir,'start-review.mjs')
  await copyFile(new URL('../scripts/start-review.mjs',import.meta.url),launcher)
  for(const [name,content] of Object.entries({
    'index.html':'行动手册','Tidal-Lock-devices.html':'实战读数','Tidal-Lock-lite.html':'逐帧复盘','使用说明.txt':'长按 E 搜索',
    'Tidal-Lock-touch.mp4':'touch','Tidal-Lock-performance.html':'开火回执',
    'Tidal-Lock-live.mp4':'live','Tidal-Lock-crew.mp4':'0123456789','Tidal-Lock-radio.wav':'abc'
  }))await writeFile(join(dir,name),content)
  const child=spawn(process.execPath,[launcher,'0'],{stdio:['ignore','pipe','inherit']})
  const result=once(child,'exit')
  try{
    const {value}=await createInterface({input:child.stdout})[Symbol.asyncIterator]().next()
    const url=value?.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    assert.ok(url)
    assert.equal(await (await fetch(url)).text(),'行动手册')
    assert.equal(await (await fetch(url+'Tidal-Lock-lite.html#pressure/127')).text(),'逐帧复盘')
    const guide=await fetch(url+'使用说明.txt')
    assert.equal(guide.headers.get('content-type'),'text/plain; charset=utf-8')
    assert.equal(await guide.text(),'长按 E 搜索')
    assert.equal(await (await fetch(url+'Tidal-Lock-devices.html')).text(),'实战读数')
    const clip=await fetch(url+'Tidal-Lock-live.mp4',{headers:{Range:'bytes=1-'}})
    assert.equal(clip.status,206)
    assert.equal(clip.headers.get('content-type'),'video/mp4')
    assert.equal(await clip.text(),'ive')
    assert.equal(await (await fetch(url+'Tidal-Lock-performance.html')).text(),'开火回执')
    const touch=await fetch(url+'Tidal-Lock-touch.mp4',{headers:{Range:'bytes=-3'}})
    assert.equal(touch.status,206)
    assert.equal(touch.headers.get('content-type'),'video/mp4')
    assert.equal(touch.headers.get('content-range'),'bytes 2-4/5')
    assert.equal(await touch.text(),'uch')
    const media=url+'Tidal-Lock-crew.mp4'
    const details=await fetch(media,{method:'HEAD'})
    assert.equal(details.headers.get('content-type'),'video/mp4')
    assert.equal(details.headers.get('accept-ranges'),'bytes')
    assert.equal(details.headers.get('content-length'),'10')
    assert.equal(await details.text(),'')
    for(const [range,expected,part] of [
      ['0-1','0-1/10','01'],['7-','7-9/10','789'],['-4','6-9/10','6789'],
      ['8-99','8-9/10','89'],['10-','*/10',''],['5-4','*/10','']
    ]){
      const response=await fetch(media,{headers:{Range:'bytes='+range}})
      assert.equal(response.status,part?206:416)
      assert.equal(response.headers.get('content-range'),'bytes '+expected)
      assert.equal(await response.text(),part)
    }
    const audio=await fetch(url+'Tidal-Lock-radio.wav')
    assert.equal(audio.headers.get('content-type'),'audio/wav')
    assert.equal(await audio.text(),'abc')
    const missing=await fetch(url+'Tidal-Lock-harbor.mp4')
    assert.equal(missing.status,404)
    await missing.text()
  }finally{
    child.kill()
    await result
  }
})
