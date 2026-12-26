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
        if(last>1.11 && remaining<.91 && player.reload>.32)remaining=.91
        if(last<=1.11 && lead>.24 && remaining<.38)remaining=.001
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

// Match just the ammunition readout to the magazine still on screen.
// A new action, any other inventory change or a stalled worker takes
// precedence. No simulation, input or network clock depends on this.
export function magazineReadout(){
  let previous
  return (p,now,cycling)=>{
    const {mag,reserve}=p
    if(p.reload)previous={mag,reserve,until:now+p.reload+.45}
    else if(previous){
      const loaded=Math.min(30-previous.mag,previous.reserve)
      if(cycling && now<=previous.until && p.hp>0 && !p.heal && !p.ads && !p.sprint &&
        !p.search && !p.inExit && mag===previous.mag+loaded && reserve===previous.reserve-loaded)
        return {mag:previous.mag,reserve:previous.reserve,seating:true}
      previous=null
    }
    return {mag,reserve,seating:false}
  }
}
