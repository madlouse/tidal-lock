import { weapon } from './weapons.js'

// Keep only recent scene receipts in this match. Hardware reports the
// draw submission, a worker reports back after its fence. Neither clock
// measures the physical screen or the HUD animation loop.
export function sceneCadence(){
  const ticks=[]
  return {
    frame(ms){
      ticks.push(ms)
      // Bound even a high-refresh desktop session without shifting
      // thousands of values on each draw.
      if(ticks.length>3072)ticks.splice(0,512)
    },
    clear(){ticks.length=0},
    recent(){
      const end=ticks.length-1
      if(end<1)return null
      let start=end-1,longest=0
      // End on the newest receipt. Keep whole intervals, including
      // the one that spans the five-second boundary after a stall.
      while(start>0 && ticks[end]-ticks[start]<5000)start--
      const elapsed=ticks[end]-ticks[start]
      if(elapsed<1000)return null
      for(let i=start+1;i<=end;i++)longest=Math.max(longest,ticks[i]-ticks[i-1])
      return {seconds:elapsed*.001,rate:(end-start)*1000/elapsed,longest}
    }
  }
}

// The room and the input clock keep advancing while a frame is in flight.
// During a reload, sample the moving parts at the estimated presentation
// time. A device stall must never replay an old withdrawal over a full mag.
export function presentation(index) {
  let pending=[],last=Infinity
  return {
    observe(player,events) {
      for(const event of events)if(event.type==='shot')pending.push(event)
      if(pending.length>32)pending=pending.slice(-32)
      if(!player.reload || events.some(e=>e.type==='reload' && e.who===index))last=Infinity
    },
    consume(state,elapsed=0) {
      const player=state.players[index]
      let players=state.players
      const shots=pending
      pending=[]
      if(player.reload>0 && !player.heal && player.hp>0) {
        // Limit prediction to one slow frame. Do not rewind the animation
        // if a quick frame follows a long one. Fast devices need no lead.
        const lead=elapsed>.08?Math.min(.66,elapsed*1.25):0
        let remaining=Math.min(last,Math.max(.001,player.reload-lead))
        // Preserve one legible withdrawal pose on very slow adapters.
        // Once we have shown it, never return to it after insertion.
        const scale=weapon(player.weapon).reload/1.6
        if(last>1.11*scale && remaining<.91*scale)remaining=.91*scale
        if(last<=1.11*scale && lead>.24 && remaining<.38*scale)remaining=.001
        last=remaining
        if(remaining!==player.reload) {
          players=players.slice()
          players[index]={...player,reload:remaining}
        }
      }
      return {players,shots}
    }
  }
}

// Rejections are local feedback, never a prediction of healing. A held
// control can become usable after a hit or reload without another press.
export function aidReadout(){
  let press=0,last='',until=0
  return (p,time,seq=0)=>{
    const reason=p.heal || p.healPose===1 ? '治疗中' :
      !p.meds?'无药包':p.hp>=100?'已满血':p.swap?'换枪中':p.reload?'换弹中':''
    if(last!==reason)until=0
    if(seq!==press && seq && reason && reason!=='治疗中')until=time+1.25
    press=seq
    last=reason
    return {reason,hint:time<until?reason:''}
  }
}

// One draw may still be in flight even when the simulation has finished
// reloading. Only a finished draw can prove the magazine is back in place.
export function reloadPhase(visible,submitted=0,id='ar'){
  // Only the pull stroke in kit/pose.js can displace the magazine.
  // Anticipate it for an unfinished frame. On receipt, use the actual
  // position, including the last few millimetres of insertion.
  const r=1-submitted/weapon(id).reload
  if(r>.245 && r<.715)return 'pending'
  if(visible==='magazine-out'||visible==='magazine-moving')return 'magazine-out'
  return visible==='loading'||submitted>.02?'loading':false
}

// Match just the ammunition readout to the magazine still on screen.
// A new action, any other inventory change or a stalled worker takes
// precedence. No simulation, input or network clock depends on this.
export function magazineReadout(){
  let previous
  return (p,now,phase)=>{
    const {mag,reserve}=p
    if(previous && (p.weapon!==previous.id || p.swap))previous=null
    if(p.reload)previous={id:p.weapon,mag,reserve,finish:now+p.reload,pending:phase==='pending'}
    else if(previous){
      const loaded=Math.min(weapon(p.weapon).mag-previous.mag,previous.reserve)
      // A submitted withdrawal and the following insertion are two
      // different draws. Start the insertion watchdog exactly once when
      // the first one arrives late. Repeated HUD ticks cannot extend it.
      if(phase==='pending')previous.pending=true
      if(phase==='magazine-out' && previous.pending && now<=previous.finish+1.6)
        previous.withdrawnAt??=now
      let until=previous.finish+.45
      if(phase==='pending')until=previous.finish+1.6
      if(phase==='magazine-out')until=(previous.withdrawnAt??previous.finish)+1.6
      if(phase && now<=until && p.hp>0 && !p.heal && !p.ads && !p.sprint &&
        !p.search && !p.inExit && mag===previous.mag+loaded && reserve===previous.reserve-loaded)
        return {mag:previous.mag,reserve:previous.reserve,seating:true}
      previous=null
    }
    return {mag,reserve,seating:false}
  }
}
