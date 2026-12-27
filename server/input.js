// The room samples at 30 Hz. During a delayed wake-up it may run several
// ticks together. Apply a message only to its own step and the ones after
// it. The timestamps come from the server's monotonic clock.
export const tickCount=elapsed=>Math.floor(elapsed*.03)

export function roomInput(){
  const queue=[]
  let epoch,held,until=0

  function receive(at,input,trigger){
    const tick=epoch==null?1:tickCount(at-epoch)+1
    let frame=queue.at(-1)
    if(!frame || frame.tick!==tick){
      // Coalesce repeated messages within a step and bound the backlog.
      if(queue.length>=30)queue.shift()
      frame={tick,taps:{},pressed:{}}
      queue.push(frame)
    }
    frame.held=input
    frame.at=at
    for(const key of ['fire','reload','heal','weapon']){
      const value=key==='fire'?input.fire || trigger===true:input[key]
      if(value){
        frame.taps[key]=value
        frame.pressed[key]=at
      }
    }
  }
  function begin(now){
    epoch=now
    // Before readiness, unrelated fresh input cannot renew an old tap.
    const first=queue[0]
    if(!first)return
    for(const key of Object.keys(first.taps)){
      if(now-first.pressed[key]>600)delete first.taps[key]
    }
  }
  function take(tick,player){
    const current=queue[0]
    const next=current?.tick===tick
    if(next){
      queue.shift()
      held=current.held
      // Expire at the same simulated instant whether the server wakes
      // once per tick or is catching up several steps in a single call.
      until=tickCount(current.at-epoch+600)
    }
    if(tick>until || !held)return {yaw:player.yaw,pitch:player.pitch}
    return next?{...held,...current.taps}:held
  }
  return {begin,receive,take}
}
