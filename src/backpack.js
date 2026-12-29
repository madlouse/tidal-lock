import { action, stat } from './ui.js'
import { fmt, inventory, escapeHTML } from './profile.js'
import { CAPACITY, exchangeSlot, packOffer } from './cargo.js'

function choices(items,selected){
  return '<section class="offers">'+items.map((item,i)=>{
    const rarity=['rare','legendary','epic'].includes(item.rarity)?item.rarity:''
    return '<button type="button" class="entry" data-offer="'+i+'" aria-pressed="'+(i===selected)+'">'+
      '<span class="'+rarity+'">'+escapeHTML(item.name)+'</span><b class="credits">'+fmt(item.value)+
      '</b><small>'+(i===selected?'取消':'换出')+'</small></button>'
  }).join('')+'</section>'
}

export function backpackContents(p,online,offer=null){
  const full=p.bag.length===CAPACITY
  const manifest=full?choices(p.bag,exchangeSlot(p,offer)):p.bag.length?inventory(p.bag):
    '<p>长按搜索物资箱或背包，将物资放进背包。</p>'
  const rule=full?'点选换出，只留较贵的一件。另一件丢弃。':'成功撤离后物资才会进入仓库。'
  return '<div class="stats packStats">'+stat('容量',p.bag.length+' / '+CAPACITY)+stat('价值',fmt(p.value))+stat('击倒',p.kills)+'</div>'+
    '<div class="packList" role="region" aria-label="随身物资" tabindex="0">'+manifest+'</div>'+
    '<p class="packRule">'+(online?'在线仍在计时。':'行动已暂停。')+rule+'</p>'+
    action('resume','继续行动')
}

export function bindCargo(root,player,choose){
  const buttons=root.querySelectorAll('[data-offer]')
  for(const button of buttons)button.onclick=()=>{
    const enabled=button.getAttribute('aria-pressed')!=='true'
    for(const other of buttons){
      const selected=enabled && other===button
      other.setAttribute('aria-pressed',String(selected))
      other.querySelector('small').textContent=selected?'取消':'换出'
    }
    choose(enabled?packOffer(player,Number(button.dataset.offer)):null)
  }
}
