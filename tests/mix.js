// Generate real browser PCM for QA or a fixed-timestep replay. Input is a
// sequence of the same cue arguments used by the HUD, in simulated seconds.
import { audioMixer } from '../src/audio.js'
import { fieldAudio } from '../src/field-audio.js'
import { profile } from '../src/profile.js'

export async function mix(track,seconds){
  const rate=44100
  const ctx=new OfflineAudioContext(2,Math.ceil(seconds*rate),rate)
  const m=audioMixer(ctx)
  await m.field(fieldAudio)
  profile.volume=true
  for(const [time,type,id,pan=0,gain=1] of track)m.sound(type,pan,gain,id,time)
  const b=await ctx.startRendering()
  const c=[b.getChannelData(0),b.getChannelData(1)]
  const window=(a=0,z=seconds)=>c.map(channel=>{
    const clip=channel.subarray(Math.round(a*rate),Math.round(z*rate))
    let sum=0,peak=0
    for(const s of clip){
      peak=Math.max(peak,Math.abs(s))
      sum+=s*s
    }
    return {rms:Math.sqrt(sum/clip.length),peak}
  })
  // PCM WAVE, two interleaved channels.
  const pcm=new ArrayBuffer(44+4*c[0].length),view=new DataView(pcm)
  const text=(pos,s)=>[...s].forEach((v,i)=>view.setUint8(pos+i,v.charCodeAt(0)))
  const i16=(offset,num)=>view.setInt16(offset,num,true)
  const i32=(offset,num)=>view.setInt32(offset,num,true)
  text(0,'RIFF');i32(4,pcm.byteLength-8);text(8,'WAVEfmt ');i32(16,16)
  i16(20,1);i16(22,2);i32(24,rate);i32(28,rate*4);i16(32,4);i16(34,16)
  text(36,'data');i32(40,pcm.byteLength-44)
  for(let i=0;i<c[0].length;i++)for(let j=0;j<2;j++)i16(44+i*4+2*j,Math.round(32767*c[j][i]))
  return {window,pcm,excerpt:(a,z)=>c.map(channel=>channel.subarray(Math.round(a*rate),Math.round(z*rate)))}
}
