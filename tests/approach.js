// One rehearsal for both the WebGL footage and the numerical contact check.
export function approach(actor,n,fps) {
  const dt=1/fps,t=n*dt
  actor.moving=t>2.58 && t<4.9
  if(t>2.58)actor.intent='left'
  if(t>3.35)actor.target=0
  if(actor.moving) {
    const side=t<3.6
    actor.heading=side?Math.PI:Math.PI*.5
    if(side)actor.z+=dt*(t<3.35?4.5:3.1)
    else actor.x+=dt*3.1
  }
  actor.pitch=-.027
  if(t>5.67)actor.hp=0
}
