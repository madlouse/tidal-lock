// Create a shareable chaptered review directly from four full-resolution
// captures. Keep every frame, with the same audio time base as the game.
// Film, HTML and the small JSON report live outside the production bundle.
import {strict as assert} from 'node:assert'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {readTake} from './audit-combat.mjs'
import {broadcast} from './encode-video.mjs'
import {silhouette} from '../src/sights.js'
import {SLOTS,weapon} from '../src/weapons.js'

const [src,out]=process.argv.slice(2)
assert.ok(src && out,'Usage: node scripts/engagement-review.mjs <captures> <fresh-output-directory>')
const fps=30, names=['boarding','deck','pressure','lookout']
const vector=Object.fromEntries(SLOTS.map(k=>[k,silhouette(k)]))
const labels=Object.fromEntries(SLOTS.map(k=>[k,weapon(k).name]))
const chapters=[],frames=[],shots=[],inputs=[],streams=[]
let resolution,format
for(const name of names){
  const d=resolve(src,name),i=chapters.length
  const part=await readTake(d)
  const {width,height,dpr=1}=part.stats.capture
  const recorded=[width*dpr,height*dpr]
  format??=part.format
  assert.equal(part.format,format,'Use the same image format throughout the reel')
  resolution??=recorded
  assert.deepEqual(recorded,resolution,name+' resolution differs')
  const size=part.frames.length
  assert.equal(part.name,name)
  chapters.push({name,seed:part.seed,level:part.level,stats:part.stats,first:frames.length,length:size})
  shots.push(...part.shots.map(s=>({...s,n:s.n+frames.length})))
  frames.push(...part.frames)
  inputs.push('-framerate',String(fps),'-threads','1','-i',join(d,'%05d.'+format),'-i',join(d,'sound.wav'))
  // 44,100 samples/s is exactly 1,470 samples per recorded frame.
  streams.push('['+(i*2)+':v]setpts=PTS-STARTPTS,'+broadcast(format)+'[v'+i+']',
    '['+(i*2+1)+':a]aresample=44100,apad,atrim=end_sample='+size*1470+
    ',asetpts=PTS-STARTPTS,afade=t=in:d=0.005,afade=t=out:st='+(size/fps-.008)+':d=0.008[a'+i+']')
}
assert.equal(chapters[2].seed,chapters[3].seed,'two lockdown runs must share the same seed')
assert.ok(chapters[2].stats.both>=1 && frames[chapters[3].first-1].hp===0,'missing crossfire and defeat')
assert.ok(shots.some(s=>s.n>=chapters[3].first && s.target==='狙击手' && s.kill),'missing long shot')
assert.ok(frames.some(f=>f.pose==='左肩') && frames.some(f=>f.pose==='右肩'))
streams.push(names.map((_,i)=>'[v'+i+'][a'+i+']').join('')+'concat=n='+names.length+':v=1:a=1[raw][mix]',
  '[raw]settb=1/30,setpts=N[film]',
  '[mix]volume=-2dB[audio]')
await mkdir(out)
const dst=file=>resolve(out,file)
const film=dst('Tidal-Lock-combat.mp4')
function run(cmd,args){
  const p=spawnSync(cmd,args,{encoding:'utf8'})
  if(p.error)throw p.error
  assert.equal(p.status,0,p.stderr)
  return p.stdout
}
run('ffmpeg',['-nostdin','-loglevel','error',...inputs,'-filter_complex_threads','2',
  '-filter_complex',streams.join(';'),'-map','[film]','-map','[audio]',
  '-r','30','-fps_mode','cfr','-video_track_timescale','30000',
  '-c:v','libx264','-crf','15','-preset','medium','-threads','2','-g','15','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','160k','-movflags','+faststart',film])
const probe=JSON.parse(run('ffprobe',['-v','error','-of','json','-show_entries',
  'stream=codec_name,width,height,r_frame_rate,channels,sample_rate,duration,nb_frames,color_space,color_range,color_transfer,color_primaries',film]))
const [v,a]=probe.streams
assert.deepEqual([v.color_space,v.color_range,v.color_transfer,v.color_primaries],['bt709','tv','bt709','bt709'])
assert.deepEqual([v.codec_name,v.width,v.height,Number(v.nb_frames),v.r_frame_rate],
  ['h264',...resolution,frames.length,'30/1'])
assert.deepEqual([a.codec_name,a.channels,a.sample_rate],['aac',2,'44100'])
assert.ok(Math.abs(Number(v.duration)-frames.length/fps)<.001)
assert.ok(Math.abs(a.duration-v.duration)<.01,'audio duration mismatch')
const take={fps,chapters,frames,shots,vector,labels}
const image=await readFile(resolve(src,names[0],'00000.'+format))
const page=await readFile(new URL('engagement-player.html',import.meta.url),'utf8')
const video=await readFile(film)
const html=page.replace('/*CAPTURE*/null',()=>JSON.stringify(take).replaceAll('<','\\u003c'))
  .replace('FILM_SOURCE',()=>video.toString('base64'))
  .replace('POSTER_SOURCE',()=> 'data:image/'+(format==='png'?'png':'jpeg')+';base64,'+image.toString('base64'))
await writeFile(dst('Tidal-Lock-review.html'),html)
await writeFile(dst('review.json'),JSON.stringify({...take,probe},null,2))
console.log(JSON.stringify({chapters,frames:frames.length,shots:shots.length,probe,bytes:video.length},null,2))
