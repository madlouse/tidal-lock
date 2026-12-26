import {profile} from './profile.js'

let ctx,mix
export function unlock(){
  if(!profile.volume)return silence()
  if(!window.AudioContext)return
  try{
    if(!ctx){
      ctx=new AudioContext()
      mix=audioMixer(ctx)
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
  } catch {}
}

export function silence(){mix?.stop()}
export function sound(type,pan,proximity){mix?.sound(type,pan,proximity)}

// Reuse the audio device and noise buffer between raids. Sources include
// delayed actions such as the two clicks following a magazine change.
export function audioMixer(ctx){
  const voices=new Set()
  const noise=ctx.createBuffer(1,ctx.sampleRate*.4,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function stop(){
    for(const voice of voices){
      voice.disconnect()
      voice.stop()
    }
    voices.clear()
  }
  function play(tone,volume,length,delay=0,grit=false,pan=0){
    if(!profile.volume)return
    const t=ctx.currentTime+delay, gain=ctx.createGain()
    let src
    if(grit){
      src=ctx.createBufferSource()
      src.buffer=noise
      const filter=ctx.createBiquadFilter()
      filter.frequency.value=tone
      src.connect(filter).connect(gain)
    }else{
      src=ctx.createOscillator()
      src.frequency.setValueAtTime(tone,t)
      src.frequency.exponentialRampToValueAtTime(tone*.32,t+length)
      src.connect(gain)
    }
    gain.gain.setValueAtTime(volume,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+length)
    if (pan && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=Math.max(-1,Math.min(1,pan))
      gain.connect(stereo).connect(ctx.destination)
    } else gain.connect(ctx.destination)
    src.onended=()=>voices.delete(src)
    voices.add(src)
    src.start(t)
    src.stop(t+length)
  }
  function sound(type,pan=0,proximity=1){
    switch(type){
      case 'shot': play(4200,.42,.14,0,true);play(175,.33,.25);play(900,.25,.38,.016,true);break
      case 'distant':play(1100,.17*proximity,.27,0,true,pan);play(130,.08*proximity,.15,0,false,pan);break
      case 'hit':play(160,.25,.35);play(520,.45,.35,0,true);break
      case 'reload':play(3200,.24,.11,0,true);play(5500,.2,.21,.93,true);play(1600,.25,.09,1.38,true);break
      case 'loot':play(1700,.065,.2);play(4400,.18,.2,.05,true);break
      case 'radio':play(1600,.09,.13,0,true);play(840,.048,.11,.055);play(2600,.056,.15,.2,true);break
      case 'step':play(310,.16*proximity,.15,0,true,pan);play(135,.045*proximity,.11,.035,false,pan);break
      case 'heal':play(750,.28,.38,0,true);break
      default:play(2400,.13,.08,0,true)
    }
  }
  return {sound,stop}
}
