import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { takes } from './scenarios.js'
import { createGame, step } from '../src/sim.js'

// A temporary fixture must never inherit a caller's working tree or index.
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')))

function tool(name,args,cwd){
  const path=fileURLToPath(new URL('../scripts/'+name+'.mjs',import.meta.url))
  const result=spawnSync(process.execPath,[path,...args],{cwd,env,encoding:'utf8'})
  if(result.error)throw result.error
  return result
}

test('source checksums update only the named files and leave a failed batch intact',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'tidal-sums-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  if(spawnSync('git',['--version'],{env}).error?.code==='ENOENT')return t.skip('Git is required for index updates')
  const git=(...args)=>execFileSync('git',args,{cwd,env,encoding:'utf8'})
  git('init','-q')
  git('config','core.hooksPath','unused-hooks')
  git('config','core.autocrlf','false')
  for(const path of ['artwork/rig','src','docs/media/acceptance'])mkdirSync(join(cwd,path),{recursive:true})
  const list='artwork/rig/SHA256SUMS',archive='docs/media/acceptance/SHA256SUMS'
  const write=(path,data)=>writeFileSync(join(cwd,path),data)
  const read=path=>readFileSync(join(cwd,path),'utf8')
  const check=(...args)=>tool('checksums',args,cwd)
  const update=(...args)=>check('--update',...args)
  const a='src/a.js',b='src/b file.bin'
  write(a,'')
  write(b,Buffer.from([255,0,1,10]))
  write(archive,'historical')
  write(list,'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  '+a+'\n')
  git('add','.')
  assert.match(check().stderr,/Unlisted: src\/b file/)
  assert.equal(update(b).status,0)
  assert.equal(check().status,0)
  git('add',list)
  git('-c','user.name=test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture')
  const original=read(list)
  assert.equal(update(b).status,0)
  assert.equal(read(list),original)
  write(a,'changed')
  git('add',a)
  write(b,'unstaged')
  assert.match(update(a,b).stderr,/differs from index/)
  assert.match(update('../src/a.js').stderr,/Invalid checksum path/)
  assert.match(update(archive).stderr,/Invalid checksum path/)
  assert.match(check().stderr,/Changed: src\/a/)
  assert.equal(read(list),original)
  assert.equal(update(a).status,0)
  assert.equal(read(list).split('\n')[1],original.split('\n')[1])
  assert.equal(git('diff','--cached','--name-only').trim(),a)
  assert.match(check().stderr,/Changed: src\/b file/)
  git('restore',b)
  git('rm','-q','--cached',b)
  assert.match(check().stderr,/Not tracked: src\/b file/)
  assert.match(update(b).stderr,/Still present/)
  rmSync(join(cwd,b))
  assert.equal(update(b).status,0)
  assert.ok(!read(list).includes(b))
  assert.equal(check().status,0)
  assert.equal(read(archive),'historical')
  git('mv',a,'src/new.js')
  assert.equal(update(a,'src/new.js').status,0)
  assert.ok(read(list).includes('src/new.js')&&!read(list).includes(a))
  assert.equal(check().status,0)
  write(list,original+original)
  assert.match(check().stderr,/Duplicate checksum/)
})

test('frame selection follows the 30 fps capture clock and current simulation events',()=>{
  const find=(...args)=>tool('find-frames',args)
  const list=find().stdout
  for(const name in takes)assert.ok(list.includes('\n'+name+' '))
  // Compare the first simulation tick of each event with the capture clock.
  // Changing a patrol can move a target, remove a kill or end a run early.
  for(const [name,kind,occurrence] of [['lag','shot',2],['boarding','kill',1],['pressure','kill',2],['salvage','end',1]]){
    const take=takes[name],game=createGame(1,take.seed,take)
    const count=Math.round(take.seconds*30)
    const seen=new Set()
    let receipt
    for(let tick=0;tick<=2*(count-1)&&!receipt;tick++){
      if(tick)step(game,[take.input(tick/60)])
      for(const e of game.events){
        if(kind==='kill'?e.type!=='shot'||!e.kill:e.type!==kind)continue
        seen.add(e.id)
        if(seen.size===occurrence){receipt={tick,event:e};break}
      }
    }
    if(kind==='shot')assert.ok(receipt,'expected the scripted burst')
    const result=find(name,kind,String(occurrence))
    if(!receipt){
      assert.equal(result.status,1)
      assert.match(result.stderr,/No match:/)
      assert.equal(result.stdout,'')
      continue
    }
    const frame=Math.ceil(receipt.tick/2),e=receipt.event
    const samples=[frame-1,frame,frame+1].filter(i=>i>=0&&i<count)
    assert.equal(result.status,0,result.stderr)
    assert.ok(result.stderr.includes('frame='+frame+' id='+e.id+' who='+e.who+' '+e.type))
    if(e.target!=null)assert.ok(result.stderr.trim().split(' ').includes('target='+e.target))
    if(kind==='kill')assert.match(result.stderr,/ kill\s*$/)
    assert.equal(result.stdout.trim(),'take='+name+'&fps=30&width=960&samples='+samples.join(','))
  }
  assert.match(find('lookout').stdout,/who=0 shot sr\b/)
  for(const args of [['missing'],['lookout','kill','0'],['cargo','invalid'],['boarding','']]){
    const result=find(...args)
    assert.equal(result.status,1)
    assert.equal(result.stdout,'')
  }
})

test('design lookup pairs existing gear with motion and reads this checkout from any directory',()=>{
  const get=(...args)=>{
    const result=tool('find-decisions',args,tmpdir())
    assert.equal(result.status,0,result.stderr)
    return result.stdout
  }
  for(const q of ['增加一种新的守卫角色，复用现有装备和动作系统',
    'add a guard role using existing gear and animations']){
    const text=get(q)
    assert.match(text,/角色与装备 · 命中.*动作与接触 · 命中/s)
    assert.match(text,/tests\/actors\.test\.js/)
    assert.doesNotMatch(text,/\]\(\.\.\//)
    assert.match(text,new RegExp('单人默认.* '+createGame(1).bots.length+' 名守卫 · 双人 '+createGame(2).bots.length+' 名守卫'))
  }
  for(const q of ['PBR 锁扣闪白','去塑料感','HDR environment lighting']){
    const note=get(q)
    assert.match(note,/场景与材质 · 命中/)
    assert.match(note,/固定机位开盖/)
    assert.match(note,/tests\/finish\.test\.js/)
  }
  const cross=get('守卫呼援和狙击提示同时出现')
  assert.match(cross,/\n预警与声音 · 命中/)
  assert.match(cross,/tests\/dispatch\.test\.js/)
  assert.equal(cross.match(/ · 命中 /g).length,2)
  const repeat=get('守卫守卫守卫，互相挡枪，队友怎么让位')
  assert.deepEqual([...repeat.matchAll(/^(.+) · 命中 /gm)].map(m=>m[1]),['守卫与协同','角色与装备'])
  // English "ai" must not match the middle of "plain".
  assert.match(get('plain text'),/没有匹配/)
  assert.match(get('玩法主线'),/\(docs\/13-decisions\.md#关卡与遭遇\)/)
  assert.doesNotMatch(get(),/ · 命中 /)
})

test('a script brief retrieves one design tradeoff, its case and a counterexample',()=>{
  const get=(...args)=>{
    const result=tool('find-decisions',args,tmpdir())
    assert.equal(result.status,0,result.stderr)
    return result.stdout
  }
  const brief=get('写外环回程剧本')
  assert.deepEqual([...brief.matchAll(/^(.+) · 命中 /gm)].map(m=>m[1]),['基本设计与剧本','紧张与释放'])
  assert.equal(brief.match(/^第 \d+ 条/gm).length,1)
  for(const text of [brief,get('--idea','18'),get('第１８条紧张与释放')]){
    assert.match(text,/第 18 条 · 紧张与释放 · 转用/)
    assert.match(text,/docs\/media\/qa\/shore-returns\.csv/)
    assert.match(text,/1583108/)
  }
  assert.match(get('连击计量条'),/第 3 条 · 连击计量条 · 舍弃/)
  assert.match(get('第 17 条'),/隐藏捷径 · 暂缓/)
  assert.match(get('J18 回港核账'),/第 13 条 · 就差一点 · 已用/)
  assert.doesNotMatch(get('工单 #18 J18 规划第 2 条路线'),/^第 \d+ 条/m)
  assert.doesNotMatch(get('释放资源'),/紧张与释放 · 命中/)
  const missing=tool('find-decisions',['--idea','21'],tmpdir())
  assert.equal(missing.status,1)
  assert.match(missing.stderr,/--idea/)
})

test('published decision notes link to real local evidence and remain discoverable',()=>{
  const guide=new URL('../docs/13-decisions.md',import.meta.url)
  const body=readFileSync(guide,'utf8')
  const index=tool('find-decisions',[],tmpdir()).stdout
  const ideas=[...body.matchAll(/^\| (\d+) \| [^|]+ \| (已用|转用|暂缓|舍弃) \| .+\]\(#([^)]+)\) \|/gm)]
  assert.deepEqual(ideas.map(m=>Number(m[1])),Array.from({length:20},(_,n)=>n+1))
  for(const [,,,card] of ideas)assert.ok(index.includes(card),card)
  for(const [,title] of body.matchAll(/^## (.+)\r?\n\r?\n检索词/gm))
    assert.ok(index.includes(title),title)
  for(const [,link] of body.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)){
    if(link.startsWith('https://'))continue
    assert.ok(existsSync(new URL(link,guide)),link)
  }
})
