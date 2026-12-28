import {profile} from './profile.js'
import {weapon} from './weapons.js'
import {kitSounds,synthesize} from './shot-sound.js'

let ctx,mix,assets,opening,confirmation
function prepare(){
  if(!profile.volume || !mix || !assets || ctx.state==='closed')return
  // The sea may be unavailable on a browser without an MP3 decoder.
  mix.field(assets).catch(()=>{})
  mix.prepare(opening)?.catch(()=>{})
}
export function unlock(){
  if(!profile.volume)return silence()
  if(!window.AudioContext)return
  try{
    // Resume an OS interruption on a gesture. A closed device requires
    // a fresh graph and its own sample rate, but no replay of old cues.
    if(!ctx || ctx.state==='closed'){
      const opened=new AudioContext()
      try{mix=audioMixer(opened)}catch{
        opened.close().catch(()=>{})
        return
      }
      ctx=opened
      opened.onstatechange=()=>{
        if(ctx!==opened)return
        if(ctx.state==='running' && confirmation){
          const {type,at}=confirmation
          confirmation=null
          if(performance.now()-at<=160)sound(type)
        }
        if(ctx.state==='interrupted'||ctx.state==='suspended')silence()
      }
      prepare()
    }
    if(ctx.state!=='closed')recoverAudio()
  }catch{}
}

export function recoverAudio(){
  if(!profile.volume || !ctx)return
  if(ctx.state==='closed')return unlock()
  if(ctx.state==='suspended'||ctx.state==='interrupted'){
    try{ctx.resume().catch(()=>{})}catch{}
  }
}
export function silence(){
  confirmation=null
  if(ctx?.state!=='closed')mix?.stop()
}
export function equipAudio(bank,first){
  assets=bank
  opening=first
  prepare()
}
export function sound(type,pan,gain,id,delay=0){
  // Do not queue old gunfire and voice replies on a stopped clock.
  if(ctx?.state==='running'){
    confirmation=null
    mix.sound(type,pan,gain,id,ctx.currentTime+delay)
  }else if(profile.volume && ctx?.state==='suspended' && (type==='select'||type==='unmute')){
    // First tap sometimes precedes the context's first running event.
    confirmation={type,at:performance.now()}
  }
}

// Reuse the audio device and noise buffer between raids. Sources include
// delayed actions such as the two clicks following a magazine change.
export function audioMixer(ctx,output=ctx.destination){
  const voices=new Set(),actions=new Set(),samplesByKey=new Map()
  let samplesIn,water,bed
  async function field(assets){
    samplesIn=assets
    water=await assets.surf(ctx)
  }
  let warming
  const report=key=>key==='brass'||key==='peel'?null:samplesIn?.report(key)
  function store(bank){
    for(const [key,pcm] of bank){
      if(samplesByKey.has(key))continue
      const clip=ctx.createBuffer(1,pcm.length,ctx.sampleRate)
      clip.getChannelData(0).set(pcm)
      samplesByKey.set(key,clip)
    }
  }
  function sample(key,far=false){
    const name=far?key+'-far':key
    if(!samplesByKey.has(name))store(synthesize(ctx.sampleRate,key,report(key)))
    return samplesByKey.get(name)
  }
  async function warm(first){
    // Prioritize the opening shot and first footstep. If an action beats
    // the worker, store() keeps the clip already built by that action.
    const order=[first,'brass','boot0','cloth',...kitSounds]
    const missing=[...new Set(order)].filter(key=>!samplesByKey.has(key))
    if(!missing.length)return
    // Do not schedule or play anything. The first actual shot, step,
    // radio call and action still own their original clocks and variation.
    for(let id=0;id<4;id++)for(const reply of [false,true]){
      const key=(reply?'reply':'radio')+id
      if(samplesByKey.has(key))continue
      const line=samplesIn.intercept(ctx,id,reply)
      if(line)samplesByKey.set(key,line)
    }
    try{
      await samplesIn.bake(ctx.sampleRate,missing.map(key=>[key,report(key)]),store)
    }catch{
      // Inline workers can be blocked. Yield between clips and reuse
      // anything already requested if play resumes during preparation.
      for(const key of missing){
        if(!profile.volume)break
        if(samplesByKey.has(key))continue
        await new Promise(resolve=>setTimeout(resolve,0))
        if(profile.volume)sample(key)
      }
    }
  }
  function prepare(first){
    if(!profile.volume || !samplesIn)return
    return warming??=warm(weapon(first??profile.weapon).id).finally(()=>{warming=null})
  }
  const bus=ctx.createWaveShaper()
  bus.curve=Float32Array.from({length:65537},(_,i)=>.93*Math.tanh((i/32768-1)*1.36))
  bus.connect(output)
  // Give consonants a narrow pocket in the player's gun report. Keep
  // the low pressure thump, nearby feet, glints and hit cues independent.
  const reports=ctx.createBiquadFilter()
  reports.type='peaking'
  reports.frequency.value=2120
  reports.Q.value=.52
  reports.gain.value=0
  const headroom=ctx.createGain()
  reports.connect(headroom).connect(bus)
  let soles=0,tracks=0,serial=0,now=0,lastPlayerShot=-10,lastKill=-10,clearAir=-10
  const noise=ctx.createBuffer(1,ctx.sampleRate*.4,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function stop(onlyActions=false){
    for(const voice of onlyActions?actions:voices){
      if(onlyActions && now>ctx.currentTime)voice.stop(Math.min(now,voice.endAt))
      else {voice.disconnect();voice.stop()}
    }
    // All sources, including scheduled ones, end with their owner.
    if(!onlyActions){
      if(bed){
        bed.source.disconnect()
        bed.source.stop()
        bed=null
      }
      reports.gain.cancelScheduledValues(ctx.currentTime)
      reports.gain.value=0
      headroom.gain.cancelScheduledValues(ctx.currentTime)
      headroom.gain.value=1
      voices.clear()
      lastPlayerShot=lastKill=clearAir=-10
    }
    actions.clear()
  }
  function start(src,gain,t,length,pan,action=false,target=bus){
    if (pan && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=Math.max(-1,Math.min(1,pan))
      gain.connect(stereo).connect(target)
    } else gain.connect(target)
    src.onended=()=>{voices.delete(src);actions.delete(src)}
    voices.add(src)
    if(action)actions.add(src)
    src.endAt=t+length
    src.start(t)
    src.stop(t+length)
  }
  function play(tone,volume,length,delay=0,grit=false,pan=0,action=false){
    if(!profile.volume)return
    const t=now+delay, gain=ctx.createGain()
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
    start(src,gain,t,length,pan,action)
  }
  function tide(pan,proximity){
    if(!water)return
    if(!bed){
      const source=ctx.createBufferSource(),low=ctx.createBiquadFilter()
      const stereo=ctx.createStereoPanner?.(),gain=ctx.createGain()
      source.buffer=water
      source.loop=true
      source.loopStart=1
      source.loopEnd=23
      low.Q.value=-5
      gain.gain.value=0
      source.connect(low).connect(gain)
      if(stereo)gain.connect(stereo).connect(bus)
      else gain.connect(bus)
      source.start(now,1+now%22)
      bed={source,gain,stereo,low}
    }
    const {low,stereo,gain}=bed
    stereo?.pan.setTargetAtTime(pan,now,.13)
    low.frequency.setTargetAtTime(1300+proximity*6200,now,.21)
    gain.gain.setTargetAtTime(.079+.282*proximity,now,.21)
  }
  function impulse(id,far,pan,proximity,bounce=false){
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    src.buffer=sample(id,far)
    // Echoes share the filtered far impulse and skip its late portion.
    // They never advance the pitch/variation index for the next shot.
    const rate=bounce?.9+proximity*.07:1+Math.sin(++serial*2.396)*.039
    const t=now+(bounce?24*(1-proximity)/343:0)
    const duration=bounce?.19:src.buffer.duration/rate
    src.playbackRate.value=rate
    gain.gain.value=proximity
    if(bounce){
      gain.gain.setValueAtTime(.36*proximity*(id==='sr'?1.35:1),t)
      gain.gain.setTargetAtTime(.00001,t+.056,.022)
    }
    // Keep the leading edge of an opponent's burst at close range.
    // The mono recording is filtered before panning, including on phones.
    const near=far && !bounce ? Math.max(0,(proximity-.73)/.27) : 0
    if(near>0 && ctx.sampleRate>=16000){
      const air=ctx.createBiquadFilter()
      air.type='highshelf'
      air.frequency.value=1650
      air.gain.value=8.4*near
      src.connect(air).connect(gain)
      gain.gain.value=proximity*(1+.27*near)
    }else src.connect(gain)
    start(src,gain,t,duration,pan,false,far && !bounce?bus:reports)
  }
  function detail(key,level,delay,rate,pan,action=true){
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    src.buffer=sample(key)
    src.playbackRate.value=rate
    src.connect(gain)
    gain.gain.value=level
    start(src,gain,now+delay,src.buffer.duration/rate,pan,action)
  }
  function sound(type,pan=0,proximity=1,id='ar',at=ctx.currentTime){
    if(!profile.volume)return
    now=at
    const w=weapon(id),long=w.id==='sr',short=w.id==='smg'
    switch(type){
      case 'tide':tide(pan,proximity);break
      case 'shot':
        lastPlayerShot=now
        impulse(w.id,false,0,1)
        // The spent case remains in the world even if the hand changes
        // weapons. Leave irregular space between its two small reflections.
        if(!short || serial%3===1)
          detail('brass',long?.073:.039,(long?.79:.48)+.032*Math.sin(serial*2.93),
            (long?.83:1.07)+.12*Math.sin(serial*1.75),.61,false)
        if(long){
          detail('seat',.34,.175,1.28,.21)
          detail('weave',.061,.196,1.74,.25)
          detail('latch',.14,.342,1.18,.51)
          detail('strap',.071,.457,1.35,.19)
          detail('slide',.273,.506,1.19,.22)
        }else play(short?3380:2180,.18,.072,short?.032:.055,true,.17)
        break
      case 'bounce':impulse(w.id,true,pan,proximity,true);break
      case 'boot':{
        const rate=.88+.13*proximity+.038*Math.sin(now*39)
        detail('boot'+(soles++%4),.151*proximity,0,rate,pan,false)
        detail(soles%2?'cloth':'strap',.021*proximity,.023,rate*1.25,-pan,false)
        break
      }
      case 'distant':impulse(w.id,true,pan,proximity);break
      case 'whiz':
        play(3900,.15,.138,0,true,pan)
        play(1490,.038,.09,.012,false,-pan)
        break
      case 'lock':play(2180,.17,.118,0,true,pan);play(2100,.052,.042,.032,false,pan);play(4210,.15,.132,.115,true,pan);break
      case 'confirm':play(2470,.15,.087,.022,true);break
      case 'helmet':play(1760,.064,.101,.027);play(5700,.15,.088,.026,true);break
      case 'down':
        lastKill=now
        // Leave the initial pressure transient alone. Place the mechanical
        // double snap at its trailing edge, before the radio squelch.
        play(835,.18,.114,.048)
        play(3320,.26,.134,.044,true)
        play(1420,.125,.093,.133)
        detail('brass',.081,.107,1.28,-.15,false)
        break
      case 'steel':
        play(4410,.21*proximity,.14,.042,true,pan)
        detail('brass',.12*proximity,.044,1.31,pan,false)
        break
      case 'dust':play(1260,.21*proximity,.18,.04,true,pan);break
      case 'hit':play(160,.25,.35);play(520,.45,.35,0,true);break
      case 'draw':
        detail('weave',.085*proximity,0,short?1.19:long?.8:.96,pan,false)
        break
      case 'release':
        detail('latch',.21*proximity,0,short?1.16:long?.74:.94,pan,false)
        detail('strap',.058*proximity,.029,short?1.13:long?.88:.95,pan,false)
        break
      case 'seat':
        detail('seat',.219*proximity,0,short?1.12:long?.69:1,pan,false)
        break
      case 'rustle':
        detail('cloth',.093*proximity,0,short?1.21:long?.97:1.05,pan,false)
        break
      case 'land':
        detail('boot3',.211*proximity,0,short?.76:long?.599:.66,pan,false)
        detail(short?'latch':'seat',.116*proximity,.012,long?.8:.98,pan,false)
        break
      case 'fall':
        stop(true)
        detail('cloth',.11,.11,.74,.22)
        play(106,.22,.23,.704)
        play(364,.175,.31,.697,true)
        detail('seat',.245,.742,.86,-.18)
        break
      case 'switch':
        stop(true)
        detail('cloth',.066,0,1.14,-.1)
        detail('latch',.162,.22,long?.81:1.15,.14)
        break
      case 'reload': {
        stop(true)
        const speed=w.reload/1.6,key=short?1.25:long?.73:1
        // Set the peak of the clip on each hand or magazine contact.
        // The slower rifle has more travel with a heavier final catch.
        detail('latch',.167,0,key,.05)
        detail('cloth',.052,.079*speed,1.31/speed,-.08)
        detail('drawBox',.213,.406*speed-.052/key,key*1.12,-.18)
        detail('strap',.056,.553*speed,1.15/speed,-.26)
        detail('weave',.065,.846*speed,1.09*key,-.14)
        detail('seat',.274,1.106*speed-.058/key,key,.09)
        detail('cloth',.034,1.099*speed,1.29/speed,.12)
        // A short magazine catches twice. The carbine has a lower,
        // separate grip contact before the hand comes back up.
        if(short)detail('latch',.136,1.126*speed,1.47,.11)
        else if(!long)detail('strap',.116,1.137*speed,.86,-.08)
        const close=long?'slide':short?'latch':'charge'
        if(short){
          detail('charge',.148,1.329*speed-.201/1.64,1.64,.19)
          detail(close,.201,1.384*speed-.031,1.46,.23)
        }else detail(close,.248,1.384*speed-.201/(1.25*key),1.25*key,.23)
        break
      }
      case 'unlock':
        // Start with the clasps. No confirmation tone if interrupted.
        // This belongs to the case and survives a weapon change.
        detail('latch',.184,0,1.16,-.25,false)
        detail('latch',.151,.028,.97,.22,false)
        detail('strap',.091,.091,.71,.08,false)
        break
      case 'cache':
        detail('seat',.097,0,.72,0,false)
        play(1700,.039,.18,.012)
        play(4400,.076,.14,.052,true)
        break
      case 'unmute':play(1700,.065,.2);play(4400,.18,.2,.05,true);break
      case 'loot':
        detail('latch',.147,0,1.24,-.12,false)
        detail('strap',.068,.042,.95,.09,false)
        break
      case 'seal':
        // Two identical short pulses over the shared channel. No bearing
        // and no positional information about the other player.
        for(const t of [.09,.253]){
          const at=now+t,src=ctx.createOscillator(),gain=ctx.createGain()
          src.connect(gain)
          src.frequency.value=1370
          gain.gain.setValueAtTime(.0001,at)
          gain.gain.linearRampToValueAtTime(.067,at+.006)
          gain.gain.setValueAtTime(.052,at+.048)
          gain.gain.exponentialRampToValueAtTime(.0001,at+.082)
          start(src,gain,at,.084,0,false)
          play(3150,.039,.083,t-.017,true)
        }
        break
      case 'radio':
      case 'reply':{
        // A call and its reply are different simulation events. Leave
        // space for both even when two snapshots arrive very close.
        const reply=type==='reply',key=type+id
        const line=samplesByKey.get(key) || samplesIn?.intercept(ctx,id,reply)
        const wait=Math.max(0,clearAir-now,lastKill+.26-now,lastPlayerShot+.137-now)
        play(2300,.112,.094,wait,true)
        if(!reply)play(1090,.049,.088,wait+.019)
        if(line){
          samplesByKey.set(key,line)
          const src=ctx.createBufferSource(),gain=ctx.createGain()
          src.buffer=line
          gain.gain.value=.459
          src.connect(gain)
          const at=wait+.062,end=at+line.duration
          for(const [param,base,underVoice] of [[reports.gain,0,-9.3],[headroom.gain,1,.82]]){
            param.setValueAtTime(base,now+wait)
            param.linearRampToValueAtTime(underVoice,now+at)
            param.setValueAtTime(underVoice,now+end-.025)
            param.linearRampToValueAtTime(base,now+end+.082)
          }
          start(src,gain,now+at,line.duration,reply?.14:-.11)
          play(3600,.069,.089,end-.022,true)
          play(1050,.101,.058,end+.009,true)
          clearAir=now+end+.094
        }else play(2600,.08,.15,wait+.16,true)
        break
      }
      case 'step':
        detail('boot'+(tracks++%4),.218*proximity,0,.86+.079*Math.sin(now*9),pan,false)
        play(377,.044*proximity,.123,.014,true,pan)
        break
      case 'heal':
        // The support hand brings up the roll. Its seal only starts to
        // open as the thumb catches it. A fall can cancel all four cues.
        stop(true)
        detail('cloth',.097,0,.96,-.18)
        detail('strap',.068,.349,1.31,-.26)
        detail('peel',.148,.795,1,-.154)
        detail('weave',.084,1.327,.97,-.12)
        break
      default:play(2400,.13,.08,0,true)
    }
  }
  return {sound,stop,field,prepare}
}
