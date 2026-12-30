import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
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
