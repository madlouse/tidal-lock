import { $, touchControls, touchGuide, icon, show, hide, decorate, action, stat, toast, chart } from './ui.js'
import { profile as p, save, record, worth, fmt, inventory, clock, labels } from './profile.js'
import { sound, unlock } from './audio.js'
import { connect } from './network.js'
import { milestones,stages } from './loading.js'
import { SLOTS,weapon,ROLE_LABEL } from './weapons.js'
import { LEVELS } from './challenge.js'
import { silhouette } from './sights.js'

let online=false, busy=false, active
const solo=$('solo'),multi=$('multi'),go=$('go')
decorate()
chart()
function mode(next){
  online=next
  $('rangeTag').hidden=next
  planLabel()
  solo.setAttribute('aria-pressed',String(!next))
  multi.setAttribute('aria-pressed',String(next))
  go.querySelector('span').textContent=next?'进入房间':'开始行动'
}
function planLabel(){
  $('loadoutText').textContent=[weapon(p.weapon).name,p.third?'越肩':'第一人称',LEVELS[online?'standard':p.difficulty].label].join('  /  ')
}
function update(){
  planLabel()
  $('balance').textContent=fmt(worth())
  $('sound').innerHTML=icon(p.volume?'Volume2':'VolumeX')
  $('sound').setAttribute('aria-pressed',String(p.volume))
}
update()
function store(feedback){
  const saved=save()
  const warning=$('storageNote')
  if(warning && $('modal').open)warning.hidden=saved
  else if(!saved)toast((feedback?feedback+' · ':'')+'浏览器存储不可用，设置仅在当前页面有效')
  else if(feedback)toast(feedback)
}
$('deployPlan').onclick=()=>configure(p)
function configure(preset){
  const option=(name,value,checked,label,info='')=>
    '<label><input type="radio" name="'+name+'" value="'+value+'" '+(checked?'checked':'')+'>'+label+info+'</label>'
  const gun=SLOTS.map(id=>{
    const w=weapon(id)
    return option('primary',id,id===preset.weapon,silhouette(id)+'<b>'+w.name+'</b>','<small>'+w.label+'</small>')
  }).join('')
  const levels=online?'<span class="muted">双人房固定标准难度</span>':
    Object.entries(LEVELS).map(([id,l])=>option('level',id,id===preset.difficulty,l.label)).join('')
  const camera=option('perspective','first',!preset.third,'第一人称')+option('perspective','third',preset.third,'第三人称 · 越肩')
  show('出战配置','<form id="kitForm"><h3>起始武器</h3><div class="choose guns">'+gun+'</div>'+
    '<p id="weaponHint"></p><div class="line"><strong>视角</strong><div class="choose">'+camera+'</div></div>'+
    '<div class="line"><strong>难度</strong><div class="choose">'+levels+'</div></div>'+
    '<p id="challengeHint"></p><div class="planActions">'+
    (online?'':'<button class="secondary" type="button" id="tryGun">试射 30 秒</button>')+
    action('ready','保存配置')+'</div></form>')
  const form=$('kitForm')
  const touch=touchControls()
  const showHints=()=>{
    const w=weapon(form.elements.primary.value)
    const level=LEVELS[online?'standard':form.elements.level.value]
    $('weaponHint').textContent=w.mag+' 发 · '+w.style+'。'+(touch?'轻触弹量区换枪。':'按 1 / 2 / 3 换枪。')
    $('challengeHint').textContent=level.hint+'。'+(touch?'右上角切视角或换肩。':'V 切视角，X 换肩。')
  }
  showHints()
  form.onchange=showHints
  if(!online)$('tryGun').onclick=()=>launch(null,{
    difficulty:form.elements.level.value,weapon:form.elements.primary.value,third:form.elements.perspective.value==='third'
  })
  form.onsubmit=e=>{
    e.preventDefault()
    p.weapon=form.elements.primary.value
    if(!online)p.difficulty=form.elements.level.value
    p.third=form.elements.perspective.value==='third'
    update()
    store()
    hide()
  }
}
solo.onclick=()=>mode(false)
multi.onclick=()=>mode(true)
$('hall').onclick=()=>{hide();go.focus()}
document.addEventListener('click',e=>{if(e.target.closest('button')){unlock();sound('select')}},true)
$('sound').onclick=()=>{
  p.volume=!p.volume
  unlock()
  if(p.volume)sound('unmute')
  update()
  store(p.volume?'声音已开启':'已静音')
}
$('stash').onclick=$('assets').onclick=()=>{
  const count=p.stock.reduce((a,v)=>a+v.count,0)
  show('物资仓库','<div class="stats">'+stat('带出物资',fmt(count))+stat('仓库总价值','⬡ '+fmt(worth()))+'</div>'+
    (count?inventory([...p.stock].sort((a,b)=>b.value-a.value)):'<p>仓库暂时为空。在封锁港搜索物资，成功撤离后即可带回仓库。</p>')+
    '<p>仅保存在此浏览器中。</p>')
}
$('inspect').onclick=async()=>{
  const opener=$('inspect')
  if(opener.disabled)return
  opener.disabled=true
  try {
    const {inspect}=await import('./kit/inspect.js')
    opener.disabled=false
    if(!busy && !$('modal').open){
      opener.focus()
      await inspect(id=>configure({...p,weapon:id}))
    }
  } catch {
    toast('装备加载失败，请重试')
  } finally {opener.disabled=false}
}
$('history').onclick=()=>{
  show('行动战绩','<div class="stats">'+stat('行动次数',p.matches)+stat('撤离率',p.matches?Math.round(100*p.wins/p.matches)+'%':'—')+stat('累计击倒',p.kills)+'</div>'+
    (p.matches?'<section><p>最近 30 次行动</p>'+p.history.map(m=>'<div class="entry"><span class="'+(m.status==='escaped'?'ok':'')+'">'+(labels[m.status]||'行动结束')+'<small>'+new Date(m.date).toLocaleDateString('zh-CN')+' · '+(m.online?'在线':'单人')+'</small></span><span>'+clock(m.time)+'<small>'+fmt(m.kills)+' 击倒</small></span><b>+ '+fmt(m.value)+'</b></div>').join('')+'</section>':'<p>还没有行动记录。完成第一局后，在这里查看带出价值和战斗表现。</p>'))
}
$('help').onclick=()=>{
  const keyboard='<div class="grid">'+[['WASD','移动'],['Shift','冲刺'],['方向键','转向'],['F','锁定鼠标'],['鼠标左键','开火'],['鼠标右键','瞄准'],['空格','开火'],['R','换弹'],['1 / 2 / 3','换枪'],['滚轮','轮换武器'],['V','切视角'],['X','换肩'],['长按 E','搜索'],['Q','治疗'],['Tab','背包'],['Esc','菜单']].map(([key,name])=>'<span><kbd>'+key+'</kbd>'+name+'</span>').join('')+'</div>'+
    '<p>按 F 锁定鼠标。直接点左键会开火并尝试锁定。也可按住右键拖动瞄准。越肩时按 X 换肩。</p>'
  const touch=touchControls()
  const other=touch?['键盘与鼠标',keyboard]:['触屏操作',touchGuide()]
  show('操作指南',(touch?touchGuide():keyboard)+
    '<details class="moreControls"><summary>'+other[0]+'</summary>'+other[1]+'</details>'+
    '<p>长按搜索橙箱或守卫背包。搜完背包会报警，空闲守卫赶往出口。带上物资，在绿圈内坚持 3 秒。阵亡或超时会失去背包物品。</p>'+
    action('understood','明白了'))
}
document.addEventListener('click',e=>{if(e.target.id==='understood')hide()})
$('settings').onclick=()=>{
  const host=document.documentElement
  const check=host.hasAttribute('data-hosted') && !host.hasAttribute('data-local-test')
    ?'<a href="/check.html" id="testLink">本机实战测试 · 18 秒 '+icon('ChevronRight')+'</a>':''
  const options=[['auto','自动'],['high','精细'],['low','节能']]
  const quality=options.map(([id,title])=>
    '<label><input type="radio" name="quality" id="'+id+'" value="'+id+'" aria-label="'+title+'画质" '+
    (p.quality===id?'checked':'')+'>'+title+'</label>').join('')
  show('行动设置','<label class="line">音效<input id="enableSound" type="checkbox" '+(p.volume?'checked':'')+'></label>'+
    '<label class="line">灵敏度 <output id="pct">'+p.sensitivity+'%</output><input id="sens" type="range" min="30" max="200" value="100"></label>'+
    '<div class="line"><span>画质</span><div class="quality" role="radiogroup" aria-label="画质">'+quality+'</div></div>'+
    '<p>精细增强近景细节，硬件加速下最高支持 2560 × 1440。若转向或开镜不流畅，请用自动或节能。</p>'+check+
    '<p id="storageNote" role="status" hidden>浏览器存储不可用，设置仅在当前页面有效。</p>'+action('done','完成'))
  $('sens').value=p.sensitivity
  $('sens').oninput=()=>{p.sensitivity=Number($('sens').value);$('pct').value=p.sensitivity+'%';store()}
  $('enableSound').onchange=()=>{p.volume=$('enableSound').checked;update();store();unlock()}
  for(const [id] of options)$(id).onchange=()=>{p.quality=id;store()}
  $('done').onclick=hide
}
$('brief').onclick=()=>show('封锁港 · 行动简报',
  '<div class="stats">'+stat('限时','03:00')+stat('物资箱','10')+stat('巡逻守卫','06')+'</div>'+
  '<h3>01　搜索物资 · 断潮行动</h3><p>涨潮前的最后一艘引航艇将在三分钟后离港。先搜橙色物资箱，带回有价值的货物。背包能装 6 件。守卫背包比岸边的起始箱更容易出稀有物资。搜完背包会报警，引来守卫补防出口。</p>'+
  '<h3>02　突破封锁</h3><p>红色臂带的守卫会呼援。巡卫点射，白盔突击手绕侧接近，披肩狙击手守远线。看见反光就横移、打断或退到集装箱后。狙击枪每次按下发射一发。</p>'+
  '<p>联机时，另一名橙色臂带的回收员也在抢夺物资。前 5 秒双方不能互相伤害。</p>'+
  '<h3>03　安全撤离</h3><p>携带至少一件物品，在对岸绿色撤离圈内连续停留 3 秒。离开会重置计时。</p>'+action('understood','明白了'))

function room(){
  show('在线对战','<p>两名玩家从港口两端出发，争夺同一批物资。房间满员后自动开始，行动中打开菜单仍会计时。</p>'+
    action('create','创建房间')+'<form id="join"><input autocomplete="off" type="text" aria-label="房间码" id="roomCode" placeholder="输入 6 位房间码" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>'+action('enter','加入房间',true)+'</form>')
  $('create').onclick=()=>dial()
  $('join').onsubmit=e=>{e.preventDefault();dial($('roomCode').value)}
}
function dial(code){
  show('连接中','<p>正在连接封锁港服务器…</p>',cancel)
  let cancelled=false
  const connection=connect(code,{
    waiting(id){
      show('等待对手','<p>将房间码发给好友。满两人自动出发，房间最多等候 90 秒。</p><div class="code" id="code">'+id+'</div>'+action('copy','复制房间码')+action('cancel','取消等待',true),cancel)
      $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(id);$('copy').textContent='已复制'}catch{$('copy').textContent='请选中上方房间码复制'}}
      $('cancel').onclick=cancel
    },
    start: (game,index)=>{if(!cancelled)launch({game,index,connection})},
    failure(reason){
      if(cancelled)return
      show('连接失败','<p>'+reason+'</p>'+action('retry','返回房间'))
      $('retry').onclick=room
    }
  },p.weapon)
  function cancel(){cancelled=true;connection.close();hide()}
}
function home(){
  hide()
  $('home').hidden=false
  $('field').hidden=true
  $('field').replaceChildren()
  active=null
  busy=false
  update()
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
      player:'离开主路，尝试借集装箱绕到侧翼。',
    }
    review='<div class="loss">击倒者　'+(ROLE_LABEL[by.role]||'对手')+' · '+weapon(by.weapon).name+
      ' · '+by.distance+' m<small>'+hint[by.role]+'</small></div>'
  }
  return '<div class="report">'+stats+review+'</div>'
}
// Keep the next action and the way out visible even when a full bag
// needs to scroll on a phone held in landscape.
function results(title,content,retry,adjust=false){
  const actions=action('again',retry)+(adjust?action('adjust','调整配置',true):'')+action('back','返回大厅',true)
  show(title,'<div class="breakdown">'+content+'</div><div class="planActions finalActions">'+actions+'</div>',home)
}
function drillReport(game,player){
  const {plan,stats,elapsed}=game.range
  const weapons=SLOTS.filter(id=>stats[id].rounds).map(id=>{
    const {rounds,hits,kills}=stats[id]
    return '<div class="entry"><b>'+weapon(id).name+'</b><span>'+hits+' / '+rounds+' 命中</span><span>'+kills+' 击倒</span></div>'
  }).join('')
  const ratio=player.rounds?Math.round(player.hits/player.rounds*100)+'%':'—'
  const title=player.status==='cleared'?'试射达成':player.status==='lost'?'试射中断':'试射结束'
  const hints=player.status==='cleared'?'换把枪，比较同一组目标的用时和命中率。':
    '试试先瞄准中路，再用短枪追踪左侧移动目标，最后用长镜找右侧远靶。'
  results(title,'<div class="stats">'+stat('击倒',player.kills+' / 3')+stat('命中率',ratio)+
    stat('首发起计',elapsed.toFixed(2)+' 秒')+'</div><section>'+weapons+'</section><p>'+hints+'试射不计入战绩与仓库。</p>',
    '再试一次',true)
  $('again').onclick=()=>{home();launch(null,plan)}
  $('adjust').onclick=()=>{home();configure(plan)}
  $('back').onclick=home
}
function complete(game,index,net){
  const player=game.players[index]
  if(!active)return
  active.dispose()
  active=null
  if(game.range)return drillReport(game,player)
  const win=player.status==='escaped'
  record(p,player,net,game.time)
  const saved=save()
  update()
  results(labels[player.status]||'行动结束','<div class="stats">'+stat('行动用时',clock(game.time))+stat('击倒',player.kills)+stat(win?'带出价值':'损失价值',fmt(player.value))+'</div>'+
    '<p>'+(win?'物资已存入本机仓库。':'本次未能带出物资，仓库资产不变。')+(saved?'':'无法写入本机，刷新后会丢失记录。')+'</p>'+
    afterAction(game,player)+inventory(player.bag),net?'再次组局':'再来一局')
  $('back').onclick=home
  $('again').onclick=()=>{home();go.click()}
}
async function launch(net=null,trial=null){
  if(busy)return
  busy=true
  const tasks={decode:'解析装备模型与天光',port:'搭建封锁港',actors:'配置角色与光照',frame:'绘制进场画面',present:'等待画面就绪'}
  const total=stages.length+1
  const mouse=!touchControls()
  const hint=trial?'第一枪开始计时，30 秒内击倒三个目标。':
    net?'对手从对岸出发。前 5 秒双方无法互相伤害。':
    p.difficulty==='lockdown'?'远处的橙色反光是狙击预警，及时退回掩体。':
    (mouse?'靠近橙箱，按住 E 搜索。':'靠近橙箱，长按搜索键。')+'带物资到对岸绿圈。'
  const tip=mouse?'入场后按 F 锁定鼠标。'+hint:hint
  show('部署中','<div class="line"><p id="deployTask" role="status"></p>'+
    '<span id="deployCount"></span></div>'+
    '<div class="deployTrack" aria-hidden="true">'+'<i></i>'.repeat(total)+'</div>'+
    '<p class="deployTip">'+tip+'</p>',null)
  const parts=document.querySelectorAll('.deployTrack i')
  const update=(text,n)=>{
    $('deployTask').textContent=text
    $('deployCount').textContent=n+' / '+total
    parts.forEach((part,i)=>part.className=i+1<n?'complete':i+1===n?'working':'')
  }
  update('装载港区与装备',1)
  const progress=milestones((stage,position)=>{
    net?.connection.preparing(stage)
    update(tasks[stage],position+1)
  })
  try{
    const {run}=await import('./game.js')
    active=await run(net,complete,trial,progress)
    hide()
    $('field').hidden=false
    $('home').hidden=true
  } catch(e){
    net?.connection.close()
    home()
    console.error(e)
    show('无法进入行动','<p>请确认网络正常并启用 WebGL 2 硬件加速，然后重试。</p>'+action('understood','明白了'))
  }
}
go.onclick=()=>{
  unlock()
  if(online){import('./game.js').catch(()=>{});room()}
  else launch()
}
