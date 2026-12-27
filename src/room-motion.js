import { patrolClear, radius } from './routing.js'
import { traceAim } from './sim.js'
import { sightline } from './weapons.js'

// Room packets arrive roughly every 50 ms. Keep the last few milliseconds
// of the stride for the next frame on a fast display. Never step beyond a
// position received from the server, or buffer discrete events or inputs.
const duration=52
const active=p=>p.hp>0 && (!p.status || p.status==='alive')

function aligned(latest,shown,index,view){
  const me=latest.players[index]
  const {yaw,pitch}=sightline({yaw:view.yaw,pitch:view.pitch,kickX:me.kickX,kickY:me.kickY})
  const a=traceAim(latest,me,yaw,pitch)
  const b=traceAim(shown,shown.players[index],yaw,pitch)
  // Don't ease past an exposed head, a case, or the end of a wall.
  return a.target===b.target && a.head===b.head && a.hit===b.hit &&
    a.caseId===b.caseId && a.lid===b.lid && a.latch===b.latch &&
    a.nx===b.nx && a.ny===b.ny && a.nz===b.nz &&
    Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.55
}

export function roomMotion(index){
  let latest,source,at,start,arrival
  function sample(state,view,now,seconds){
    const me=state.players[index]
    function settle(){
      // Once the current pose is shown, never rewind to its predecessor.
      source=null
      latest=state
      return state
    }
    const dt=seconds*1000
    // One short stride after a long silence may be the first state of
    // a catch-up burst. Don't carry old movement into the next packet.
    if(state!==latest){
      const lag=latest ? now-arrival-(state.time-latest.time)*1000 : 0
      arrival=now
      if(lag>100 || state.time===latest?.time)return settle()
    }
    if(!active(me) || view.reduced || !(dt>0 && dt<50) || !latest)return settle()
    if(state.time!==latest.time){
      const gap=state.time-latest.time
      if(gap<=0 || gap>.101)return settle()
      source=latest
      latest=state
      at=now
      start=duration-dt
    }
    if(!source)return state
    const left=start-(now-at)
    if(!(left>0 && left<=start))return settle()
    const aiming=me.ads || me.aiming
    let changed=false,blocked=false
    function along(next,prev){
      if(!active(next) || !prev || !active(prev) || next.id!==prev.id)return next
      const dx=prev.x-next.x,dz=prev.z-next.z
      const length=Math.hypot(dx,dz)
      if(!length || length>1)return next
      // Bound the initial error, then reduce it continuously even when
      // a delayed packet covers more ground than a regular movement step.
      const limit=aiming?.05:next.id<2?(next.sprint?.32:.2):.12
      const t=left*Math.min(1/duration,limit/(start*length))
      const x=next.x+dx*t,z=next.z+dz*t
      if(!patrolClear(x,z))blocked=true
      changed=true
      return {...next,x,z}
    }
    const players=state.players.map((p,i)=>along(p,source.players[i]))
    const bots=state.bots.map((p,i)=>along(p,source.bots[i]))
    if(!changed || blocked)return settle()
    const all=[...players,...bots].filter(active)
    for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
      const a=all[i],b=all[j]
      // The room quantizes both coordinates to four decimal places.
      if((a.x-b.x)**2+(a.z-b.z)**2<(radius*2-.0002)**2)return settle()
    }
    const shown={...state,players,bots}
    if(!aligned(state,shown,index,view))return settle()
    return shown
  }
  return (state,view,now,seconds)=>{
    const shown=sample(state,view,now,seconds)
    const me=shown.players[index]
    // Turn the local rig with its own camera, not an old network echo.
    if(!active(me) || (me.yaw===view.yaw && me.pitch===view.pitch))return shown
    const players=shown.players.slice()
    players[index]={...me,yaw:view.yaw,pitch:view.pitch}
    return {...shown,players}
  }
}
