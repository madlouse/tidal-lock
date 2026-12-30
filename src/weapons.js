// Shared gameplay and pose data. Distances are in game metres and times are
// simulated seconds. The client sends a selection, never a damage or ammo value.
export const WEAPONS = {
  ar: {
    id:'ar', name:'AR-30', label:'突击步枪', style:'中距点射',
    model:'Carbine', muzzle:.552, butt:.259, mag:30, reserve:90, reload:1.6,
    interval:.1, fov:46, raise:.19, kick:.005, bloom:.19,
    hip:.00045, aimed:.00018, movement:.013, drift:.021,
  },
  smg: {
    id:'smg', name:'SM-36', label:'冲锋枪', style:'近身连射',
    model:'Compact', muzzle:.344, butt:.284, mag:36, reserve:108, reload:1.32,
    interval:1/15, fov:54, raise:.14, kick:.0042, bloom:.15,
    hip:.004, aimed:.0015, movement:.006, drift:.028,
  },
  sr: {
    id:'sr', name:'SR-5', label:'狙击枪', style:'4 倍镜 · 单发',
    model:'Precision', muzzle:.79, butt:.292, mag:5, reserve:20, reload:2.35,
    interval:1.12, fov:Math.atan(Math.tan(35*Math.PI/180)/4)*360/Math.PI,
    raise:.31, kick:.033, bloom:.6,
    hip:.048, aimed:0, movement:.029, drift:.03,
  },
}
export const SLOTS=Object.keys(WEAPONS)
export const SWAP=.38
// A continuously held scope can recover its precision by the first
// legal follow-up. The preceding cocking stroke is still out of view.
export const SCOPE_RETURN=WEAPONS.sr.raise
export const WEAPON_BY_ROLE={sentry:'ar',signal:'ar',raider:'smg',marksman:'sr'}
export const ROLE_LABEL={sentry:'巡卫',signal:'通信兵',raider:'突击手',marksman:'狙击手'}
export const validWeapon=id=>typeof id==='string' && Object.hasOwn(WEAPONS,id)
export const weapon=id=>validWeapon(id)?WEAPONS[id]:WEAPONS.ar

export function damageAt(id,head,distance) {
  if(id==='sr')return head?150:88
  if(id==='smg'){
    const fade=Math.min(1,Math.max(0,(distance-12)/24))
    return Math.round((head?51:27)*(1-.6*fade))
  }
  return head?68:34
}

// The view looks down the same recovering axis that supplies the next shot.
// Pointer angles are kept separate so moving the mouse can counter the rise.
export function sightline(p) {
  return {
    yaw:p.yaw+(p.kickX||0),
    pitch:Math.max(-1.5,Math.min(1.5,p.pitch+(p.kickY||0))),
  }
}

export function spread(p) {
  const w=weapon(p.weapon)
  const aim=p.ads?(p.steady??1):0
  return w.hip+(w.aimed-w.hip)*aim+
    (p.moving?w.movement*(1-aim*.45):0)+(p.bloom||0)**2*w.drift*(1-.63*aim)
}

const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function reloadProgress(p) {
  const remaining=p.reload||p.stowed
  return remaining?Math.max(0,1-remaining/weapon(p.weapon).reload):0
}

// Both rigs keep the outgoing hand pose until the old receiver is lowered.
// An interrupt has to blend out the bolt, the shoulder and the wrist together.
// No easing term changes the weapon's cooldown, reload or switch timer.
export const drawAmount=p=>p.swap?ease(1-Math.abs(2*p.swap/SWAP-1)):0
function boltWeight(p) {
  const reload=p.reload||p.stowed
  return (1-drawAmount(p))*(reload?1-ease((WEAPONS.sr.reload-reload)/.24):1)
}
export function boltStroke(p) {
  if(p.weapon!=='sr' || !p.cycle)return 0
  const t=WEAPONS.sr.interval-p.cycle
  return (ease((t-.14)/.2)-ease((t-.53)/.23))*boltWeight(p)
}
export function boltReach(p) {
  if(p.weapon!=='sr' || !p.cycle)return 0
  const t=WEAPONS.sr.interval-p.cycle
  return (ease((t-.045)/.135)-ease((t-.735)/.155))*boltWeight(p)
}

// Do not offer a clear magnified reticle while the server still considers
// the rifle to be at hip accuracy. Lowering has a short independent tail.
export function aimAmount(p,previous,dt) {
  if(p.search)return 0
  if(!p.ads || p.swap){
    // The long sight narrows across a short part of the shoulder motion.
    // Give it a real pull-back on release or bolt lift. The scope overlay
    // and precision still end on the very first frame without p.ads.
    if(p.weapon==='sr' && !p.swap && !p.reload && !p.heal && !p.sprint)
      return Math.max(0,previous-3.5*dt)
    if(p.weapon!=='sr' && !p.swap && !p.heal && !p.sprint){
      if(previous<=0 || !dt)return previous
      // Invert the same smoothstep used for raising. An interrupted lift
      // starts from its current phase, with no fresh delay or overshoot.
      const phase=.5-Math.sin(Math.asin(1-2*previous)/3)
      return ease(phase-dt/(p.weapon==='smg'?.14:.16))
    }
    const amount=previous*Math.exp(-dt*19)
    return amount<.0005?0:amount
  }
  const t=p.steady??1
  const align=t*t*(3-2*t)
  const raised=p.weapon==='sr' && t<1 ? .855*align : align
  return p.weapon==='sr' && t<1?Math.min(.855,Math.max(previous,raised)):Math.max(previous,raised)
}
