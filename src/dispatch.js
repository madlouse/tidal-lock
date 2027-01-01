import { EXITS } from './map.js'
import { COVER } from './routing.js'
import { reloadProgress } from './weapons.js'

// Derived only from the current listener, contacts and audible events.
// Ranges below are game metres. An audio cue conveys a side, never coordinates.
export function spatialCue(me,source,yaw,range) {
  if(!source)return null
  const x=source.x-me.x,z=source.z-me.z,distance=Math.hypot(x,z)
  if(!distance || distance>=range)return null
  const pan=(x*Math.cos(yaw)+z*Math.sin(yaw))/distance
  const front=x*Math.sin(yaw)-z*Math.cos(yaw)
  return {pan,proximity:1-distance/range,side:Math.abs(pan)>.52?
    (pan<0?'左侧':'右侧'):front>0?'前方':'身后'}
}

// A second marksman may start at the same time, from another side.
// Lead with the most advanced lock and keep the meter on that same clock.
// Do not reveal anyone focusing on the other player or searching behind cover.
function liveWarning(active,side) {
  if(!active.length)return
  const [first,second]=active
  const front=side(first),other=second && side(second)
  let label=(front||'')+'狙击'
  if(second)label=front && other && front!==other?front+'、'+other+'狙击':
    (front===other && front?front:'')+'两名狙击手'
  return {text:label+' · 找掩体',progress:first.lock}
}

// threats contains only living guards targeting this observer. Priority decides
// which clock leads, never whether another actionable countdown exists.
export function contactReadout(threats,{alarm,seal,sent,radio}){
  const call=threats.find(b=>b.callProgress!=null)?.callProgress??null
  const relay=call!=null?'通信兵呼援 · 进掩体打断':sent?'增援已出发 · 转移位置':''
  const urgent=alarm?.text || seal
  const fallback=radio?'守卫呼援 · 警戒侧翼':
    threats.length>1?'多名守卫锁定':threats.length?'守卫锁定':''
  return {
    primary:urgent || relay || fallback,
    meter:alarm?.progress??(seal?null:call),
    secondary:urgent?relay:'',
    call,
  }
}

// A momentary break at a corner isn't a chance to act. Observe the union
// of live contacts, never squad memory or the patrol behind cover. Once
// spent, the cue needs a new sustained contact. No guaranteed safe timer.
export function breakReadout(){
  let start,clear
  return (t,locked,active,busy=false)=>{
    if(locked){
      if(clear!=null || start==null)start=t
      clear=null
      return false
    }
    if(start==null)return false
    clear??=t
    // A warning fading during the first second doesn't spend the cue.
    // Once a live warning displaces it, never flash it a second time.
    const due=t-clear>=1-1e-8
    if(clear-start<.4-1e-8 || t-clear>=2.4 || !active || (due && busy)){
      start=null
      return false
    }
    return due
  }
}

// Per HUD, on the game clock. Remember a compass sector only when its
// shooter loses lock. Turning past a sector is not a lost lock, and an
// unseen shooter must never update the last known direction.
export function sniperReadout() {
  let previous=new Map()
  const ended=new Map()
  return (me,bots,yaw,t,events=[])=>{
    const active=bots.filter(b=>b.hp && b.target===me.id && b.lock>0).sort((a,b)=>b.lock-a.lock)
    const current=new Map(active.map(b=>[b.id,spatialCue(me,b,yaw,55)?.side]))
    const sides=new Set(current.values())
    for(const [id,side] of previous){
      if(!side || current.has(id))continue
      // Hits and misses both consume the lock. A room snapshot can still
      // show the bolt cycling after the shot event has left the queue.
      if(events.some(e=>e.type==='shot' && e.who===id) ||
         bots.some(b=>b.id===id && b.cycle>0))continue
      ended.set(id,{side,until:t+.4})
    }
    previous=current
    const past=new Set()
    let remaining=0
    for(const [id,{side,until}] of ended){
      if(current.has(id) || sides.has(side) || t+1e-8>=until)ended.delete(id)
      else{
        past.add(side)
        remaining=Math.max(remaining,until-t)
      }
    }
    return {
      alarm:liveWarning(active,b=>current.get(b.id)),
      history:past.size?'瞄准中断 · '+[...past].join('、'):'',
      opacity:Math.min(1,remaining/.1)
    }
  }
}

// A single early reflection from the closest exposed surface on each
// side. Keep the longer, diffuse tail in the impulse. Angles follow the
// listener while distances are fixed to the actual shot origin.
export function reflections(e,yaw){
  const x=e.fromX,z=e.fromZ
  if(!Number.isFinite(x) || !Number.isFinite(z))return []
  const sides=[]
  for(const box of COVER){
    const dx=Math.max(box.x0,Math.min(box.x1,x))-x
    const dz=Math.max(box.z0,Math.min(box.z1,z))-z
    const d=Math.hypot(dx,dz)
    if(d<.1 || d>=12)continue
    const pan=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/d
    const side=pan<0?0:1
    if(!sides[side] || sides[side].distance>d)sides[side]={distance:d,pan}
  }
  return sides.filter(Boolean)
}

// A room update or a delayed frame can deliver several discharges.
// Use independent clocks for each shooter. Start the first sound now,
// preserve spacing within a burst, and limit the catch-up to 110 ms.
export function burstTiming(){
  const last=new Map()
  return (events,t)=>{
    let groups,delays
    for(const e of events){
      if(e.type!=='shot' || !Number.isFinite(e.t))continue
      groups??=new Map()
      const group=groups.get(e.who)
      if(group)group.push(e)
      else groups.set(e.who,[e])
    }
    if(groups)for(const [who,list] of groups){
      const end=list.length-1,start=list[0].t,span=list[end].t-start
      const before=last.get(who)
      // If a slow frame is followed by a fast one, the new attack
      // must not coincide with the last sound already scheduled.
      const gap=before?Math.min(.044,Math.max(0,start-before.tick)):0
      const lead=before?Math.min(.11,Math.max(0,before.at+gap-t)):0
      const scale=span>0?Math.min(1,(.11-lead)/span):0
      let delay
      for(const e of list){
        delay=lead+(e.t-start)*scale
        if(delay>1e-6){
          delays??=new Map()
          delays.set(e,delay)
        }
      }
      last.set(who,{tick:list[end].t,at:t+delay})
    }
    return delays
  }
}

// Crossings of the visible magazine and collapse animation. Unlike the
// listener's reload these are not scheduled ahead. A cancellation, death
// or unchanged network snapshot cannot deliver a late seating sound.
export function gearCues() {
  const previous=new Map()
  return (game,index,listener,yaw,sound)=>{
    const now=game.time
    for(const unit of [...game.players,...game.bots]){
      if(unit.id===index)continue
      const old=previous.get(unit.id)
      const t=unit.reload&&unit.hp>0?reloadProgress(unit):0
      const action=unit.weapon
      const collapsed=!unit.hp && unit.fellAt!=null?now-unit.fellAt:-1
      previous.set(unit.id,{phase:t,action,collapsed})
      if(!old || !t && collapsed<0)continue
      const cue=spatialCue(listener,unit,yaw,14)
      if(!cue)continue
      const {pan,proximity}=cue
      // Fabric moves while the shoulders drop. The low impact has
      // almost no lead-in. Start it at pack contact, before the clasp.
      // Skip stale phases instead of stacking sounds after a stall.
      if(collapsed>=.704 && collapsed<.854 && old.collapsed<.704){
        sound('land',pan,proximity,action)
      }else if(collapsed>=.381 && collapsed<.531 && old.collapsed<.381){
        sound('rustle',pan,proximity,action)
      }
      if(t<=old.phase || old.action!==action)continue
      // Do not replay a cluster of old actions after the app resumes.
      for(const [at,name] of [[.691,'seat'],[.252,'release'],[.041,'draw']]){
        if(old.phase<at && t>=at && t-at<.125){
          sound(name,pan,proximity,action)
          break
        }
      }
    }
  }
}

export function dispatch() {
  let x,z,travel=0,foot=1
  let nextStep=0,lastStep=-1,stepSide='',opening=true,approach=true,late=true
  return (game,index,yaw,footfalls)=>{
    const p=game.players[index],t=game.time
    let step=null,line='',boot=null
    // Actual displacement instead of a timer. Standing against a wall,
    // a duplicate snapshot or a camera pan cannot produce a footstep.
    const distance=x==null?0:Math.hypot(p.x-x,p.z-z)
    x=p.x
    z=p.z
    if(!p.moving || p.status!=='alive' || distance>3)travel=0
    else{
      travel+=distance/(p.sprint?1.45:p.ads?.76:1.07)
      if(travel>=1){
        travel%=1
        foot=-foot
        boot={pan:foot*.115,force:p.sprint?1:p.ads?.44:.72}
      }
    }
    if(t>=nextStep) {
      for(const foot of footfalls) {
        const cue=spatialCue(p,foot,yaw,14)
        if(cue && (!step || cue.proximity>step.proximity))step=cue
      }
      if(step){
        nextStep=t+.112
        lastStep=t
        stepSide=step.side
      }
    }
    const nearExit=Math.hypot(p.x-EXITS[index].x,p.z-EXITS[index].z)
    if(opening) {
      opening=false
      if(game.players.length===1 && t<1)line='引航台 · 涨潮前带货到对岸'
    }
    if(approach && p.bag.length && nearExit<18) {
      approach=false
      if(!p.inExit)line='引航台 · 进绿圈，守住三秒'
    }
    if(late && game.left<=30) {
      late=false
      if(!p.inExit)line=p.bag.length?'引航台 · 最后半分钟':'引航台 · 先装一件货'
    }
    return {step,boot,footHint:t-lastStep<.58?stepSide+'脚步':'',line}
  }
}
