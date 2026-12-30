// From the repository root. Verify the working copy, or refresh only named
// index entries. Never rebuild the historical acceptance snapshot.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const manifest='artwork/rig/SHA256SUMS'
const required=path=>/^(?:api|public|scripts|server|src|tests)\//.test(path)
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).split('\0').filter(Boolean)
function pathCheck(path){
  if(!path || path===manifest || path.startsWith('docs/media/acceptance/') ||
    /[\\\r\n\t:]/.test(path) || path.split('/').some(p=>!p || p==='.' || p==='..' || p==='.git'))
    throw Error('Invalid checksum path: '+path)
}
function read(path){
  if(realpathSync(path)!==resolve(path) || !statSync(path).isFile())throw Error('Expected regular file: '+path)
  return readFileSync(path)
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')

function main([option,...paths]){
  if(option!==undefined && (option!=='--update'||!paths.length))
    throw Error('Usage: node scripts/checksums.mjs [--update path ...]')
  const original=read(manifest).toString()
  const eol=original.includes('\r\n')?'\r\n':'\n'
  const entries=new Map()
  for(const line of original.replace(/\r?\n$/,'').split(/\r?\n/)){
    const match=/^([0-9a-f]{64})  (.+)$/.exec(line)
    if(!match)throw Error('Invalid checksum line: '+line)
    const [,hash,path]=match
    pathCheck(path)
    if(entries.has(path))throw Error('Duplicate checksum: '+path)
    entries.set(path,hash)
  }

  // A source archive without Git can still check all listed bytes.
  const tracked=new Set()
  const repo=existsSync('.git')
  if(option && !repo)throw Error('Updates require the Git repository root')
  if(repo){
    for(const path of git('ls-files','-z'))tracked.add(path)
  }
  if(!option){
    const errors=[]
    for(const [path,hash] of entries){
      try{
        if(repo&&!tracked.has(path))errors.push('Not tracked: '+path)
        else if(digest(read(path))!==hash)errors.push('Changed: '+path)
      }catch(err){errors.push(err.message)}
    }
    for(const path of tracked)if(required(path)&&!entries.has(path))errors.push('Unlisted: '+path)
    if(errors.length)throw Error(errors.join('\n'))
    console.log('Verified',entries.size,'files'+(repo?'':' (list only)'))
    return
  }

  const deleted=new Set(git('diff','--cached','--no-renames','--name-only','--diff-filter=D','-z'))
  for(const path of new Set(paths)){
    pathCheck(path)
    if(!entries.has(path)&&!required(path)&&!path.startsWith('artwork/'))
      throw Error('Outside source manifest: '+path)
    if(entries.has(path)&&deleted.has(path)){
      if(existsSync(path))throw Error('Still present in working copy: '+path)
      entries.delete(path)
      continue
    }
    if(!tracked.has(path))throw Error('Stage the file first: '+path)
    const bytes=read(path)
    // Compare the exact blob, including binary data and line endings.
    const oid=execFileSync('git',['hash-object','--stdin'],{input:bytes,encoding:'utf8'}).trim()
    if(oid!==execFileSync('git',['rev-parse','--verify',':'+path],{encoding:'utf8'}).trim())
      throw Error('Working copy differs from index: '+path)
    entries.set(path,digest(bytes))
  }
  const next=[...entries.keys()].sort().map(path=>entries.get(path)+'  '+path+eol).join('')
  if(next!==original)writeFileSync(manifest,next)
  console.log(next===original?'Unchanged':'Review and stage '+manifest)
}

try{main(process.argv.slice(2))}catch(err){
  console.error(err.message)
  process.exitCode=1
}
