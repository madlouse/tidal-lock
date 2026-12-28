import { action, stat } from './ui.js'
import { fmt, inventory } from './profile.js'

export function backpackContents(p,online){
  const manifest=p.bag.length?inventory(p.bag):'<p>长按搜索物资箱或倒下的守卫，将物资放进背包。</p>'
  return '<div class="stats packStats">'+stat('容量',p.bag.length+' / 6')+stat('价值',fmt(p.value))+stat('击倒',p.kills)+'</div>'+
    '<div class="packList" role="region" aria-label="随身物资" tabindex="0">'+manifest+'</div>'+
    '<p class="packRule">'+(online?'在线行动仍在计时。':'行动已暂停。')+'成功撤离后物资才会进入仓库。</p>'+
    action('resume','继续行动')
}
