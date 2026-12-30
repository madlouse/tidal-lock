import { action, stat } from './ui.js'
import { fmt, inventory, escapeHTML } from './profile.js'
import { CAPACITY, exchangeSlot, packOffer, packLayout } from './cargo.js'

function contents(p,order,offer,editing=false,first=null){
  const full=p.bag.length===CAPACITY
  if(!p.bag.length)return '<p>长按搜索物资箱或背包，将物资放进背包。</p>'
  if(!full && !editing)return inventory(order.map(slot=>p.bag[slot]))
  const selected=editing?first:exchangeSlot(p,offer)
  return '<section class="offers">'+order.map(slot=>{
    const item=p.bag[slot]
    const rarity=['rare','legendary','epic'].includes(item.rarity)?item.rarity:''
    const label=slot===selected?'取消':editing?(first==null?'选取':'互换'):'换出'
    return '<button type="button" class="entry" '+(editing?'data-move':'data-offer')+'="'+slot+'" aria-pressed="'+(slot===selected)+'">'+
      '<span class="'+rarity+'">'+escapeHTML(item.name)+'</span><b class="credits">'+fmt(item.value)+
      '</b><small>'+label+'</small></button>'
  }).join('')+'</section>'
}

export function backpackContents(p,online,offer=null,layout=packLayout()){
  const full=p.bag.length===CAPACITY
  const rule=full?'点选换出，只留较贵的一件。另一件丢弃。':'成功撤离后物资才会进入仓库。'
  const resume=action('resume','继续行动')
  const bar=p.bag.length>1?'<div class="packActions">'+
    '<button type="button" id="arrange" aria-pressed="false">整理</button>'+
    '<button type="button" id="byValue" aria-label="按价值从高到低排序">价值 ↓</button>'+resume+'</div>':resume
  return '<div class="stats packStats">'+stat('容量',p.bag.length+' / '+CAPACITY)+stat('价值',fmt(p.value))+stat('击倒',p.kills)+'</div>'+
    '<div class="packList" role="region" aria-label="随身物资" tabindex="0">'+contents(p,layout.order(p.bag),offer)+'</div>'+
    '<p class="packRule">'+(online?'在线仍在计时。':'行动已暂停。')+'<span role="status">'+rule+'</span></p>'+bar
}

export function bindCargo(root,player,choose,layout=packLayout(),offer=null){
  const arrange=root.querySelector('#arrange')
  if(!arrange)return
  const list=root.querySelector('.packList')
  const status=root.querySelector('.packRule span'),rule=status.textContent
  let editing=false,first=null
  function refresh(message,focus){
    status.textContent=message
    list.innerHTML=contents(player,layout.order(player.bag),offer,editing,first)
    if(focus!=null)list.querySelector('[data-move="'+focus+'"]')?.focus()
  }
  arrange.onclick=()=>{
    first=null
    editing=!editing
    arrange.setAttribute('aria-pressed',String(editing))
    arrange.textContent=editing?'完成':'整理'
    refresh(editing?'依次点选两件物资互换位置。':rule)
  }
  root.querySelector('#byValue').onclick=()=>{
    first=null
    layout.byValue(player.bag)
    refresh(editing?'已按价值排序，可点两件互换。':'已按价值排序。'+(player.bag.length===CAPACITY?'仍可点选换出。':''))
    list.scrollTop=0
  }
  list.onclick=event=>{
    const button=event.target.closest('button.entry')
    if(!button)return
    if(editing){
      const slot=Number(button.dataset.move)
      if(first==null){
        first=slot
        refresh('再选一件互换，点原物资取消。',slot)
      }else{
        const swapped=layout.swap(first,slot)
        first=null
        refresh(swapped?'已互换，可继续整理。':'已取消选择。',slot)
      }
      return
    }
    const enabled=button.getAttribute('aria-pressed')!=='true'
    for(const other of list.querySelectorAll('[data-offer]')){
      const selected=enabled && other===button
      other.setAttribute('aria-pressed',String(selected))
      other.querySelector('small').textContent=selected?'取消':'换出'
    }
    offer=enabled?packOffer(player,Number(button.dataset.offer)):null
    choose(offer)
    status.textContent=rule
  }
}
