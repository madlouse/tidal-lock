// Make the visual comparison independent of WebGL, a server and the game's
// bundle. Default navigation is for the player ZIP. --online keeps deep
// links usable when this one file is sent to another device on its own.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'

const dir=resolve(process.argv[2]||'dist-offline')
const online=process.argv.includes('--online')
const root=new URL('../public/',import.meta.url)
const page=await readFile(new URL('compare.html',root),'utf8')
const files=[41,155,179,180,181,182,183,184,185,186,187,188].flatMap(n=>[0,1].map(i=>'frames/'+n+'-'+i+'.webp'))
const frames={}
for(const name of files){
  const buffer=await readFile(new URL(name,root))
  assert.equal(buffer.toString('ascii',8,12),'WEBP',name)
  frames[name]='data:image/webp;base64,'+buffer.toString('base64')
}
const marker='const asset=path=>path'
assert.ok(page.includes(marker))
let self=page.replace(/<img src="(frames\/[0-9]+-[01]\.webp)"/g,(_,name)=>{
  assert.ok(frames[name],name)
  return '<img data-preview="'+name+'"'
})
for(const [link,name] of [['/','Tidal-Lock.html'],['/check.html','Tidal-Lock-test.html'],['/devices.html','Tidal-Lock-devices.html']]){
  const original='href="'+link+'"'
  assert.ok(self.includes(original))
  self=self.replaceAll(original,'href="'+(online?'https://tidal-lock.vercel.app'+link:name)+'"')
}
assert.ok(!self.includes('src="frames/'))
self=self.replace(marker,()=>[
  'const frames='+JSON.stringify(frames),
  'const asset=path=>frames[path]',
  "for(const img of document.querySelectorAll('[data-preview]'))img.src=asset(img.dataset.preview)"
].join('\n'))
await mkdir(dir,{recursive:true})
const out=join(dir,'Tidal-Lock-quality.html')
await writeFile(out,self)
console.log('Packed',files.length,'images in',out,online?'(hosted links)':'(player ZIP)')
