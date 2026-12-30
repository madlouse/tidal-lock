// Six slots travel with the authority. A swap is an offer against one
// revision of a particular bag, never a command to discard on menu close.
export const CAPACITY=6

export function exchangeSlot(player,offer){
  const {slot,version}=offer||{}
  return player.bag.length===CAPACITY && Number.isInteger(slot) &&
    slot>=0 && slot<CAPACITY && version===(player.cargoVersion||0)?slot:null
}

export function packOffer(player,slot){
  return {slot,version:player.cargoVersion||0}
}

export function receiveItem(player,item){
  const slot=player.exchange
  const full=player.bag.length===CAPACITY
  if(full && slot==null)throw Error('A full pack requires an exchange')
  const old=full?player.bag[slot]:null
  const kept=!!old && old.value>=item.value
  if(!full)player.bag.push(item)
  else if(!kept)player.bag[slot]=item
  if(!kept)player.value+=item.value-(old?.value||0)
  player.cargoVersion=(player.cargoVersion||0)+1
  player.exchange=null
  return old?{previous:old,kept}:{}
}

// Keep the victim's loss statement immutable. A fallen rival exposes only
// the original cargo, in descending value order. No reroll, ammo or seal.
export function leaveCargo(player){
  if(player.status!=='dead' || !player.bag.length)return
  player._salvage=[...player.bag].sort((a,b)=>b.value-a.value)
  player.unclaimed=player._salvage.length
}

export function recoverItem(owner){
  const item=owner._salvage.shift()
  owner.unclaimed=owner._salvage.length
  return item
}

// Keep presentation order local to one raid. The room can replace the entire
// snapshot, so address items by server slot, never object identity or name.
export function packLayout(){
  let slots=[]
  function order(bag){
    slots=slots.filter(slot=>slot<bag.length)
    for(let i=0;i<bag.length;i++)if(!slots.includes(i))slots.push(i)
    return slots.slice()
  }
  function swap(a,b){
    const first=slots.indexOf(a),second=slots.indexOf(b)
    if(first<0 || second<0 || first===second)return false
    slots[first]=b
    slots[second]=a
    return true
  }
  function byValue(bag){
    order(bag)
    slots.sort((a,b)=>bag[b].value-bag[a].value)
  }
  return {order,swap,byValue}
}
