import { icon, action, show, stat } from './ui.js'
import { inventory, fmt, clock, labels } from './profile.js'
import { weapon, ROLE_LABEL } from './weapons.js'
import { LEVELS } from './challenge.js'

function missedExit(player){
  const left=player.extractLeft
  if(!Number.isFinite(left) || (player.status!=='dead' && player.status!=='timeout'))return ''
  // Don't round a loss into a successful extraction. A room snapshot
  // may also round a tiny positive remainder down to zero.
  if(left<.1)return player.status==='dead'?'守圈最后一刻中弹':'撤离还差不到 0.1 秒'
  return '撤离还差约 '+left.toFixed(1)+' 秒'
}

function afterAction(game,player){
  const stats=LEVELS[game.difficulty].label+' · 命中 '+player.hits+' / '+player.rounds+' 发 · 头部 '+player.headshots+' 发'
  const by=player.defeatedBy
  let review=''
  if(by){
    const hint={
      raider:'留意侧面脚步，切换冲锋枪应对近身。',
      marksman:'发现镜面反光就横移，借箱角遮断视线。',
      sentry:'趁两轮点射之间转移，提防侧翼增援。',
      signal:'黄盔通信兵呼援时，用掩体切断视线。增援出发后立刻转移。',
      player:'离开主路，尝试借集装箱绕到侧翼。',
    }
    let advice=hint[by.role]
    if(by.interruptedHeal)advice=player.extractLeft!=null?
      '包扎中断。进圈前可边走边包扎，但会减速。':'包扎还没完成。治疗时可以移动，尽量靠近掩体。'
    review='<div class="loss">击倒者　'+(ROLE_LABEL[by.role]||'对手')+' · '+weapon(by.weapon).name+
      ' · '+by.distance+' m<small>'+advice+'</small></div>'
  }
  return '<div class="report">'+stats+review+'</div>'
}

// Keep primary actions visible even when a long inventory scrolls.
// The same debrief can be shown in a deterministic capture. Storage and
// navigation belong to the real session and are never triggered by a replay.
export function results(title,content,retry,home,kind='range'){
  const adjust=kind==='range'?action('adjust','调整配置',true):''
  const actions=action('again',retry)+adjust+action('back','返回大厅',true)
  show(title,'<div class="breakdown">'+content+'</div><div class="planActions finalActions" data-finish="'+kind+'">'+actions+'</div>',home)
}

export function debrief(game,index,online,saved,home){
  const p=game.players[index],win=p.status==='escaped'
  const state=win?'clear':p.status==='dead'?'down':'return'
  const title=labels[p.status]||'行动结束'
  const stats='<div class="stats">'+stat('行动用时',clock(game.time))+stat('击倒',p.kills)+
    stat(win?'带出价值':'损失价值',fmt(p.value))+'</div>'
  const gap=missedExit(p)
  let stock=win?'物资已存入本机仓库。':'本次未能带出物资，仓库资产不变。'
  if(saved==null)stock='本段回放不写入仓库和战绩。'
  else if(!saved)stock='无法写入本机，刷新后会丢失记录。'
  else if(gap)stock='仓库资产不变。'
  if(gap)stock=gap+'，'+stock
  const items=p.bag.length?inventory(p.bag):''
  results(title,stats+'<p class="manifest">'+icon(win?'Warehouse':'Backpack')+stock+'</p>'+
    afterAction(game,p)+items,online?'再次组局':'再来一局',home,state)
}
