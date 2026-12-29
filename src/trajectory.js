// An approaching shot only counts as a near miss if its actual segment
// passes the listener before it hits something. Exclude self and real hits.
export function missedBy(e,p,lift=0) {
  if(e.who===p.id || e.target===p.id || !Number.isFinite(e.fromX))return Infinity
  const ax=p.x-e.fromX,az=p.z-e.fromZ,dx=e.x-e.fromX,dz=e.z-e.fromZ
  const t=(ax*dx+az*dz)/(dx*dx+dz*dz)
  if(!(t>0 && t<1))return Infinity
  const start=e.fromY??1.55
  return Math.hypot(ax-t*dx,az-t*dz,start+(e.y-start)*t-(1.30+lift))
}
