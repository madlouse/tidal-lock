// A slow renderer can miss an entire reload even while authoritative input,
// inventory and the clock keep advancing. Keep one actual sample of the
// withdrawn magazine until presented. Never replay it over a newer shot.
export function presentation(index) {
  let pending=[],saved=0,shown=false
  const out=remaining=>remaining>=.64 && remaining<=1.01
  return {
    observe(player,events) {
      for(const e of events) {
        if(e.type==='shot')pending.push(e)
        if(e.who===index && ['shot','reload','heal','end'].includes(e.type)){
          shown=false
          saved=0
        }
      }
      if(pending.length>32)pending=pending.slice(-32)
      if(!player.reload)shown=false
      if(!shown && out(player.reload) && Math.abs(player.reload-.84)<Math.abs(saved-.84))
        saved=player.reload
    },
    consume(state) {
      const player=state.players[index]
      let players=state.players
      if(out(player.reload))shown=true
      if(!shown && saved && !player.heal && player.hp>0){
        players=players.slice()
        players[index]={...player,reload:saved}
        shown=true
      }
      const shots=pending
      pending=[]
      saved=0
      return {players,shots}
    }
  }
}
