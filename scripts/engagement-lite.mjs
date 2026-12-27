// The light edition is a smaller encoding of the same finished frames.
// It retains the original frame numbers, captions and audio samples.
import {strict as assert} from 'node:assert'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {spawnSync} from 'node:child_process'

const [source,target]=process.argv.slice(2)
assert.ok(source && target,'Usage: node scripts/engagement-lite.mjs <review-directory> <new-directory>')
const origin=resolve(source)
const out=resolve(target)
const {probe:master,...take}=JSON.parse(await readFile(join(origin,'review.json'),'utf8'))
const [picture,track]=master.streams
assert.ok(picture.width>=960 && picture.width*9===picture.height*16)
assert.deepEqual([picture.r_frame_rate,Number(picture.nb_frames),picture.color_space,track.codec_name],
  ['30/1',take.frames.length,'bt709','aac'])
const input=join(origin,'Tidal-Lock-combat.mp4')
await mkdir(out)
const movie=join(out,'Tidal-Lock-lite.mp4')
function run(cmd,args){
  const p=spawnSync(cmd,args,{maxBuffer:2*1024*1024})
  if(p.error)throw p.error
  assert.equal(p.status,0,p.stderr.toString())
  return p.stdout
}
const ff=(...args)=>run('ffmpeg',['-nostdin','-loglevel','error','-threads','2','-filter_threads','1',...args])
ff('-i',input,'-map','0:v:0','-map','0:a:0',
  '-vf','scale=960:540:flags=lanczos+accurate_rnd:in_color_matrix=bt709:out_color_matrix=bt709,setsar=1',
  '-c:v','libx264','-preset','medium','-threads','2','-crf','18','-g','15','-bf','0',
  '-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-fps_mode','passthrough','-video_track_timescale','30000','-c:a','copy','-movflags','+faststart',movie)
const probe=JSON.parse(run('ffprobe',['-v','error','-of','json','-show_entries',
  'stream=codec_name,width,height,r_frame_rate,channels,sample_rate,duration,nb_frames,color_space,color_range,color_transfer,color_primaries',movie]))
const [v,a]=probe.streams
assert.deepEqual([v.width,v.height,v.r_frame_rate,v.nb_frames,v.color_space,v.color_range],
  [960,540,picture.r_frame_rate,picture.nb_frames,'bt709','tv'])
assert.deepEqual([v.color_primaries,v.color_transfer,v.codec_name],['bt709','bt709','h264'])
assert.deepEqual([a.codec_name,a.sample_rate,a.channels,a.nb_frames],[track.codec_name,track.sample_rate,track.channels,track.nb_frames])
assert.ok(Math.abs(v.duration-picture.duration)<.001 && Math.abs(a.duration-track.duration)<.002)
const times=file=>run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','packet=pts_time','-of','csv=p=0',file]).toString().trim().split('\n').sort()
assert.deepEqual(times(input),times(movie),'The presentation time of each frame must be preserved')
const audio=file=>ff('-i',file,'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-').toString().trim()
assert.equal(audio(input),audio(movie))
const poster=ff('-i',movie,'-frames:v','1','-pix_fmt','rgb24','-f','image2pipe','-c:v','png','-')
const page=await readFile(new URL('engagement-player.html',import.meta.url),'utf8')
const video=await readFile(movie)
const edition={...take,scaledFrom:[picture.width,picture.height]}
const html=page.replace('/*CAPTURE*/null',()=>JSON.stringify(edition).replaceAll('<','\\u003c'))
  .replace('逐枪复盘</title>','逐枪复盘 · 轻量版</title>')
  .replace('实际渲染画面','原画缩至 540p')
  .replace('FILM_SOURCE',()=>video.toString('base64'))
  .replace('POSTER_SOURCE',()=> 'data:image/png;base64,'+poster.toString('base64'))
await writeFile(join(out,'Tidal-Lock-lite.html'),html)
await writeFile(join(out,'review.json'),JSON.stringify({...edition,probe},null,2))
console.log('Preserved',v.nb_frames,'timestamps and AAC',audio(movie),'video bytes',video.length)
