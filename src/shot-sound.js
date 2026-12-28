// Original, non-musical pressure and reflection envelopes. Precompute the
// short impulse trains once per mixer. No fetched audio and no timer per echo.
function sampleAt(report,t){
  const u=t*24000,k=Math.floor(u)
  return k<report.length-1?report[k]+(report[k+1]-report[k])*(u-k):0
}

// Both the worker and the synchronous fallback generate the same mono
// samples at the device rate. Keep live Web Audio nodes on the page.
export const kitSounds=[
  'ar','smg','sr','brass','latch','seat','cloth','strap','slide','weave','drawBox','charge',
  'boot0','boot1','boot2','boot3','peel',
]

export function synthesize(rate,key,report){
  if(key==='peel')return [[key,peel(rate)]]
  if(key==='ar'||key==='smg'||key==='sr')return impulse(rate,key,report)
  return [[key,key.startsWith('boot')?step(rate,report):action(rate,key,report)]]
}

// A rough cloth seal lifts from the paper backing. A succession of small,
// irregular releases, accelerating with the pull, ends at the thumb stop.
// This is a single prepared effect, with no per-fibre Web Audio timers.
function peel(rate){
  const data=new Float32Array(Math.ceil(.405*rate))
  let seed=30835
  function unit(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  let low=0,high=0,body=0,burst=0,next=.006
  const alpha=hz=>1-Math.exp(-Math.PI*2*hz/rate)
  const a=alpha(820),b=alpha(6870),c=alpha(355)
  const damp=Math.exp(-1/(rate*.0023))
  for(let i=0;i<data.length;i++){
    const t=i/rate,n=unit()*2-1
    if(t>=next && t<.344){
      burst=.5+unit()*.84
      next=t+(.003+.014*unit())*(1-t*1.57)
    }
    burst*=damp
    low+=a*(n-low)
    high+=b*(n-high)
    body+=c*(n-body)
    const tension=Math.min(1,t*34)*Math.max(0,Math.min(1,(.365-t)*19))
    const pull=(.6+.34*Math.sin(21*t+.8))*(.125+burst)*tension
    const stop=Math.exp(-(((t-.348)/.012)**2))
    data[i]=Math.tanh((high-low)*pull+(.31*tension+.88*stop)*body)
  }
  return data
}

function impulse(sampleRate,id,report) {
  const long=id==='sr', short=id==='smg'
  const length=long?2.21:short?.49:.84
  const data=new Float32Array(Math.ceil(length*sampleRate))
  const far=new Float32Array(data.length)
  let state=long?423:short?165:393
  let lo=0,remote=0,box=0,body=0,high=0,phase=0,peak=0,farPeak=0
  const base=long?73:short?128:96
  const bodyTime=long?.096:short?.035:.064
  const airTime=long?.15:short?.039:.078
  const rollOff=1-Math.exp(-2*Math.PI*850/sampleRate)
  const thump=1-Math.exp(-2*Math.PI*(long?138:short?355:214)/sampleRate)
  const treble=1-Math.exp(-2*Math.PI*(short?4400:3100)/sampleRate)
  const echoes=(long?[[.052,.35],[.129,.21],[.197,.13],[.337,.066],[.493,.032]]:
    short?[[.033,.21],[.085,.13],[.137,.04]]:[[.042,.29],[.096,.17],[.163,.065],[.275,.034]])
    .map(([t,g])=>[Math.floor(t*sampleRate),g])
  const direct=new Float32Array(data.length)
  for(let i=0;i<data.length;i++){
    const t=i/sampleRate
    state=(Math.imul(state,1664525)+1013904223)>>>0
    const noise=state/2147483648-1
    high+=(noise-high)*treble
    box+=(noise-box)*rollOff
    body+=(noise-body)*thump
    phase+=2*Math.PI*(base*.67+base*Math.exp(-t*46))/sampleRate
    const crack=(noise-high*.8)*Math.exp(-t/(short?.0048:.0087))
    const snap=(high-box)*Math.exp(-t/(short?.012:.023))
    const low=.73*Math.sin(phase)+body*4
    const pressure=low*Math.exp(-t/bodyTime)*(1-Math.exp(-t*940))
    const tail=(box*2.95+body*1.71)*Math.exp(-t/airTime)
    const tone=crack*1.68+snap*(short?1.57:1.19)+pressure*(long?1.18:.88)+tail
    direct[i]=Math.tanh(tone*1.02)*Math.min(1,t*17000)
    let v=direct[i]
    for(let k=0;k<echoes.length;k++){
      const pair=echoes[k]
      if(i<pair[0])break
      v+=pair[1]*direct[i-pair[0]]
    }
    if(report){
      // The transient from the yard sits above the pressure envelope.
      // Its own open-air return is never fed back into the echo taps.
      const f=sampleAt(report,t)
      v=v*(long?.61:short?.75:.71)+Math.tanh(f*(long?2.2:short?3.1:3.8))*(long?.74:.63)
    }
    // Both distances start with exactly this pressure wave. Run their
    // filters side by side so we calculate each transient only once.
    lo+=(v-lo)*.39
    remote+=(v-remote)*.13
    const nearValue=v*.8+lo*.2,farValue=.12*v+remote*.88
    const fade=Math.min(1,(length-t)*40)
    data[i]=nearValue*fade
    far[i]=farValue*fade
    peak=Math.max(peak,Math.abs(nearValue))
    farPeak=Math.max(farPeak,Math.abs(farValue))
  }
  const gain=(long?.69:short?.46:.57)/peak,farGain=.27/farPeak
  for(let i=0;i<data.length;i++){
    data[i]*=gain
    far[i]*=farGain
  }
  return [[id,data],[id+'-far',far]]
}

// Layered latch, seating and webbing sounds. Excite several damped modes
// with slightly separated impacts so they read as a mechanism, not a note.
function action(rate,kind,report){
  const fabric=kind==='cloth' || kind==='strap' || kind==='weave'
  const heavy=kind==='seat' || kind==='drawBox' || kind==='slide',small=kind==='brass'
  const duration=report?report.length/24000:fabric?.31:.19
  const data=new Float32Array(Math.ceil(rate*duration))
  const hits=small?[[0,1],[.076,.6],[.122,.29]]:heavy?[[0,1],[.018,.4],[.04,.71],[.073,.22]]:
    [[0,.62],[.006,.24],[.028,1],[.046,.35]]
  const modes=small?[1739,3921,5997,10136]:heavy?[346,623,1377,3058]:[874,1874,3350,5922]
  let low=0,body=0,air=0
  for(let i=0;i<data.length;i++){
    const n=Math.random()*2-1,t=i/rate
    low+=(n-low)*.14
    body+=(n-body)*.04
    air+=(n-air)*.56
    if(fabric){
      if(report){
        data[i]=sampleAt(report,t)
        continue
      }
      // Two short slips separated by the moment the hand takes weight.
      // Soft cloth has very little energy in the latch's treble band.
      const pressure=Math.exp(-((t-.078)**2)/.0026)+.77*Math.exp(-((t-.206)**2)/.0014)
      const grain=.68+.19*Math.cos(t*(110+47*t))+.16*Math.sin(t*79+Math.cos(t*96))
      data[i]=(.51*low+1.15*body+.08*air)*pressure*grain*Math.min(1,t*65)
      continue
    }
    let s=0
    for(let h=0;h<hits.length;h++){
      const x=t-hits[h][0],gain=hits[h][1]
      if(x<0)break
      let resonance=0
      for(let j=0;j<modes.length;j++){
        resonance+=Math.sin(x*2*Math.PI*modes[j])*Math.exp(-x*((small?54:62)+12*j))
      }
      const clack=(.38*n+air+.74*low)*Math.exp(-x*198)
      const damped=(body*3.7+low)*Math.exp(-x*(heavy?46:79))
      s+=gain*(small?.34*resonance+.49*clack:
        (heavy?.164:.23)*resonance+clack*.83+damped*(heavy?.95:.35))
    }
    data[i]=report ? .82*sampleAt(report,t)+.215*Math.tanh(s) : Math.tanh(s)
  }
  // Small early returns from the stack at the player's side. Bake
  // them into the action itself so a cancelled reload cuts the whole
  // movement, including reflections, on exactly the same sample.
  if(report){
    const a=Math.round(.0161*rate),middle=Math.round(.0342*rate),c=Math.round(.0553*rate)
    const level=fabric ? .076:.164
    let wall=0
    for(let i=a;i<data.length;i++){
      const early=data[i-a]+(i>middle ? .68*data[i-middle]:0)-(i>c ? .45*data[i-c]:0)
      wall+=.37*(early-wall)
      const fade=Math.min(1,(data.length-i)/(rate*(fabric ? .051:.01)))
      data[i]=(data[i]+level*wall)*fade
    }
  }
  return data
}

// On concrete, a heel strikes before the rest of the sole and grit slides
// away at toe-off. Only a small, nearly centred contact belongs to the player.
function step(rate,foot){
  const data=new Float32Array(Math.ceil(rate*.31))
  let low=0,body=0,air=0,state=11651
  const pole=f=>1-Math.exp(-2*Math.PI*f/rate)
  const l=pole(99),m=pole(495),h=pole(3280)
  for(let i=0;i<data.length;i++){
    const t=i/rate
    state=(Math.imul(state,1664525)+1013904223)>>>0
    const n=state/2147483648-1
    low+=l*(n-low)
    body+=m*(n-body)
    air+=h*(n-air)
    const heel=Math.min(1,t*790)*Math.exp(-t*39)
    const sole=Math.max(0,t-.048)
    const weight=Math.min(1,sole*170)*Math.exp(-sole*38)
    const grit=Math.exp(-(((t-.112)/.037)**2))*(.61+.28*Math.sin(t*290))
    const thud=Math.sin(2*Math.PI*(77*t+.59*(1-Math.exp(-t*120))))
    const tread=(.53*thud+low*5.5+body*.99+air*.14)*heel
    const slap=(body*1.42+low*2.35+air*.27)*weight
    const contact=Math.tanh(tread+slap+(.18*body+.067*air)*grit)
    const shoe=foot ? .34*contact+.79*sampleAt(foot,t) : contact
    // Finish before the next heel can strike, even at the lowest rate.
    data[i]=shoe*Math.min(1,t*560,(.31-t)*25)
  }
  return data
}
