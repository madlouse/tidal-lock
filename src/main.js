import { landscape } from './orientation.js'
import { $, touchControls, touchGuide, icon, show, hide, decorate, action, stat, toast, chart } from './ui.js'
import { profile as p, save, record, worth, fmt, inventory, historyEntry, syncLedger } from './profile.js'
import { sound, unlock } from './audio.js'
import { connect } from './network.js'
import { roomLink,readInvite,WAIT_MS } from './invite.js'
import { entryModule,milestones,stages,watchEntry } from './loading.js'
import { SLOTS,weapon } from './weapons.js'
import { results,debrief } from './results.js'
import { LEVELS } from './challenge.js'
import { silhouette } from './sights.js'
// Keep the HUD in the main stylesheet. Dynamically preloaded stylesheets
// can otherwise hold both the initial import and its retry open.
import './hud.css'

let online=false, busy=false, active
const solo=$('solo'),multi=$('multi'),go=$('go')
const direction=touchControls()?landscape(screen,document):null
if(direction){
  const portrait=matchMedia('(orientation:portrait)')
  const guide=()=>{$('rotateTip').hidden=!portrait.matches}
  guide()
  portrait.addEventListener('change',guide)
  addEventListener('pagehide',direction.leave)
}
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
window.addEventListener('storage',event=>{if(syncLedger(event))update()})
function store(feedback){
  const saved=save()
  const warning=$('storageNote')
  if(warning && $('modal').open)warning.hidden=saved
  else if(!saved)toast((feedback?feedback+' · ':'')+'浏览器存储不可用，设置仅在当前页面有效')
  else if(feedback)toast(feedback)
}
$('deployPlan').onclick=()=>configure(p)
function configure(preset,done=hide){
  const option=(name,value,checked,label,info='')=>
    '<label><input type="radio" name="'+name+'" value="'+value+'" '+(checked?'checked':'')+'>'+label+info+'</label>'
  const gun=SLOTS.map(id=>{
    const w=weapon(id)
    return option('primary',id,id===preset.weapon,silhouette(id)+'<b>'+w.name+'</b>','<small>'+w.label+'</small>')
  }).join('')
  const levels=online?'<span class="muted">双人房 · 标准 · 8 名守卫</span>':
    Object.entries(LEVELS).map(([id,l])=>option('level',id,id===preset.difficulty,l.label)).join('')
  const patrol=online?'':'<label class="patrolOption"><input type="checkbox" id="patrol" '+(preset.patrol?'checked':'')+'>巡逻遭遇</label>'
  const camera=option('perspective','first',!preset.third,'第一人称')+option('perspective','third',preset.third,'第三人称 · 越肩')
  show('出战配置','<form id="kitForm"><h3>起始武器'+patrol+'</h3><div class="choose guns">'+gun+'</div>'+
    '<p id="weaponHint"></p><div class="line"><strong>视角</strong><div class="choose">'+camera+'</div></div>'+
    '<div class="line"><strong>难度</strong><div class="choose">'+levels+'</div></div>'+
    '<p id="challengeHint"></p><div class="planActions">'+
    (online?'':'<button class="secondary" type="button" id="tryGun">试射 30 秒</button>'+
      '<button class="secondary" type="button" id="tryCover">避狙练习</button>')+
    action('ready','保存配置')+'</div></form>',done)
  const form=$('kitForm')
  const touch=touchControls()
  const showHints=()=>{
    const w=weapon(form.elements.primary.value)
    const level=LEVELS[online?'standard':form.elements.level.value]
    $('weaponHint').textContent=w.mag+' 发 · '+w.style+'。'+(touch?'轻触弹量区换枪。':'按 1 / 2 / 3 换枪。')
    const deployment=online?'双岸增援更快':form.elements.patrol.checked?'6 人巡逻哨随机出动':'6 人固定哨位'
    $('challengeHint').textContent=deployment+' · '+level.hint+'。'+(touch?'右上角切视角或换肩。':'V 切视角，X 换肩。')
  }
  showHints()
  form.onchange=showHints
  if(!online){
    const practice=cover=>launch(null,{
      difficulty:form.elements.level.value,weapon:form.elements.primary.value,
      third:form.elements.perspective.value==='third',cover
    })
    $('tryGun').onclick=()=>practice(false)
    $('tryCover').onclick=()=>practice(true)
  }
  form.onsubmit=e=>{
    e.preventDefault()
    p.weapon=form.elements.primary.value
    if(!online){
      p.difficulty=form.elements.level.value
      p.patrol=form.elements.patrol.checked
    }
    p.third=form.elements.perspective.value==='third'
    update()
    store()
    done()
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
  show('物资仓库','<div class="stats">'+stat('带出物资',fmt(count))+stat('仓库总价值','<span class="credits">'+fmt(worth())+'</span>')+'</div>'+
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
    (p.history.length?'<section class="logbook"><p>最近 30 次行动'+(p.history.some(m=>m.bag)?' · 展开查看物资与命中':'')+'</p>'+p.history.map(historyEntry).join('')+'</section>':'<p>还没有行动记录。完成第一局后，在这里查看带出价值和战斗表现。</p>'))
}
$('help').onclick=()=>{
  const keyboard='<div class="grid">'+[['WASD','移动'],['Shift','冲刺'],['方向键','转向'],['F','锁定鼠标'],['鼠标左键','开火'],['鼠标右键','瞄准'],['空格','开火'],['R','换弹'],['1 / 2 / 3','换枪'],['滚轮','轮换武器'],['V','切视角'],['X','换肩'],['长按 E','搜索'],['Q','治疗'],['G','紫箱导航'],['Tab','背包'],['Esc','菜单']].map(([key,name])=>'<span><kbd>'+key+'</kbd>'+name+'</span>').join('')+'</div>'+
    '<p>按 F 锁定鼠标。直接点左键会开火并尝试锁定。也可按住右键拖动瞄准。越肩时按 X 换肩。</p>'
  const touch=touchControls()
  const other=touch?['键盘与鼠标',keyboard]:['触屏操作',touchGuide()]
  show('操作指南',(touch?touchGuide():keyboard)+
    '<details class="moreControls"><summary>'+other[0]+'</summary>'+other[1]+'</details>'+
    '<p>长按搜索橙箱或守卫背包。点地图或按 G 导航紫箱，开箱会引来增援。搜完守卫背包会报警，空闲守卫赶往出口。双人局可回收阵亡对手携带的物资。满包时打开背包选一件换出，下一次搜索只换更贵的。带上物资，在绿圈内坚持 3 秒。阵亡或超时会失去背包物品。</p>'+
    action('understood','明白了'))
}
document.addEventListener('click',e=>{if(e.target.id==='understood')hide()})
$('settings').onclick=()=>{
  const host=document.documentElement
  const check=host.hasAttribute('data-hosted') && !host.hasAttribute('data-local-test')
    ?'<div class="displayTests"><a href="/check.html" id="testLink">本机试射 · 18 秒'+icon('ChevronRight')+'</a>'+
      '<a href="/compare.html" id="qualityLink">同帧画质对照'+icon('ChevronRight')+'</a></div>':''
  const options=[['auto','自动'],['high','精细'],['low','节能']]
  const quality=options.map(([id,title])=>
    '<label><input type="radio" name="quality" id="'+id+'" value="'+id+'" aria-label="'+title+'画质" '+
    (p.quality===id?'checked':'')+'>'+title+'</label>').join('')
  show('行动设置','<label class="line">音效<input id="enableSound" type="checkbox" '+(p.volume?'checked':'')+'></label>'+
    '<label class="line">灵敏度 <output id="pct">'+p.sensitivity+'%</output><input id="sens" type="range" min="30" max="200" value="100"></label>'+
    '<div class="line"><span>画质</span><div class="quality" role="radiogroup" aria-label="画质">'+quality+'</div></div>'+
    '<p>精细档可增强近景细节，硬件加速下最高 <span>2560&nbsp;×&nbsp;1440</span>。转向或开镜不流畅时，可试试节能档。</p>'+check+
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
  '<p>可选委托 · 东西两翼的紫封箱各有一件价值 6,800 的引航密件。点地图或按 G 切换目标。虚线绕过掩体，箭头指向下一处转弯。开箱会报警，守卫将赶往箱位。抢到密件后务必撤离。</p>'+
  '<h3>02　突破封锁</h3><p>红色臂带的守卫会呼援。巡卫点射，白盔突击手绕侧接近，披肩狙击手守远线。黄盔通信兵能再调一名守卫。呼援时躲进掩体或击倒他，增援出发后就转移位置。看见反光就横移、打断或退到集装箱后。狙击枪每次按下发射一发。</p>'+
  '<p>联机时，另一名橙色臂带的回收员也在抢夺物资。前 5 秒双方不能互相伤害。对手阵亡后，蓝色标记代表遗留物资，重新长按可逐件回收，最贵的优先。</p>'+
  '<h3>03　安全撤离</h3><p>携带至少一件物品，在对岸绿色撤离圈内连续停留 3 秒。离开会重置计时。</p>'+action('understood','明白了'))

function room(){
  const id=pendingInvite
  const intro=id
    ?'<p>好友邀请你进入双人房。确认装备后加入，双方就绪即开局。</p>'+
      '<button id="inviteKit" class="secondary">'+$('loadoutText').textContent+'　更改</button>'
    :'<p>两人从港口两端出发，争夺同一批物资。满员后自动开始，打开菜单仍会计时。</p>'+action('create','创建房间')
  show(id?'收到对战邀请':'在线对战',intro+
    '<form id="join"><input autocomplete="off" type="text" aria-label="房间码" id="roomCode" placeholder="6 位房间码或粘贴邀请" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>'+
    action('enter','加入房间',!id)+'</form>',()=>{pendingInvite='';hide()})
  const input=$('roomCode')
  if(id){
    input.value=id
    $('inviteKit').onclick=()=>configure(p,()=>{
      pendingInvite=input.validity.valid?input.value:''
      room()
    })
  }else $('create').onclick=()=>dial()
  input.oninput=()=>input.setCustomValidity('')
  input.onpaste=e=>{
    if(!e.clipboardData)return
    const text=e.clipboardData.getData('text').trim()
    if(/^\d{1,5}$/.test(text))return
    e.preventDefault()
    input.value=/^\d{6}$/.test(text)?text:readInvite(text,location.origin)
    input.setCustomValidity(input.value?'':'请粘贴本站邀请链接或 6 位房间码')
    if(!input.value)input.reportValidity()
  }
  $('join').onsubmit=e=>{e.preventDefault();pendingInvite='';dial(input.value)}
}

function offerCopy(button,text,label){
  const fallback=$('copyText')
  button.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(text)
      if(!button.isConnected)return
      fallback.hidden=true
      button.textContent='已复制'+label
    }catch{
      if(!button.isConnected)return
      fallback.hidden=false
      fallback.value=text
      fallback.setAttribute('aria-label',label)
      fallback.focus()
      fallback.select()
      button.textContent='请手动复制'
    }
  }
}

function dial(code){
  direction?.enter()
  show('连接中','<p id="dialStatus" role="status">正在连接封锁港服务器…</p>',cancel)
  let cancelled=false,countdown
  const connection=connect(code,{
    retry(n,total){
      if(!cancelled)$('dialStatus').textContent='正在查找房间 '+code+' · 重试 '+n+' / '+total
    },
    waiting(id){
      if(cancelled)return
      show('等待对手','<div class="line"><span>把邀请发给一位好友</span><b id="waitLeft" role="timer"></b></div>'+
        '<div class="code" id="code">'+id+'</div>'+
        '<div class="inviteActions">'+action('copyLink','复制邀请链接')+action('copy','复制房间码',true)+'</div>'+
        '<input type="text" readonly hidden id="copyText">'+action('cancel','取消等待',true),cancel)
      const deadline=Date.now()+WAIT_MS,output=$('waitLeft')
      function remaining(){
        output.textContent='剩余 '+Math.max(0,Math.ceil((deadline-Date.now())/1000))+' 秒'
      }
      remaining()
      countdown=setInterval(remaining,1000)
      offerCopy($('copyLink'),roomLink(location.origin,id),'链接')
      offerCopy($('copy'),id,'房间码')
      $('cancel').onclick=cancel
    },
    start(game,index){
      clearInterval(countdown)
      if(!cancelled)launch({game,index,connection})
    },
    failure(reason){
      clearInterval(countdown)
      if(cancelled)return
      direction?.leave()
      show('连接失败','<p>'+reason+'</p>'+(code?action('rejoin','重试 '+code):'')+action('retry','返回房间',!!code))
      if(code)$('rejoin').onclick=()=>dial(code)
      $('retry').onclick=room
    }
  },p.weapon)
  function cancel(){direction?.leave();cancelled=true;clearInterval(countdown);connection.close();hide()}
}
function home(){
  direction?.leave()
  resetField()
}
// An immediate replay is still the same fullscreen session. Starting
// an async exit here would also release the next run's orientation lock.
function resetField(){
  hide()
  $('home').hidden=false
  $('field').hidden=true
  $('field').replaceChildren()
  active=null
  busy=false
  update()
}
function drillReport(game,player){
  const {plan,stats,elapsed,cover}=game.range
  const weapons=SLOTS.filter(id=>stats[id].rounds).map(id=>{
    const {rounds,hits,kills}=stats[id]
    return '<div class="entry"><b>'+weapon(id).name+'</b><span>'+hits+' / '+rounds+' 命中</span><span>'+kills+' 击倒</span></div>'
  }).join('')
  const ratio=player.rounds?Math.round(player.hits/player.rounds*100)+'%':'—'
  const cleared=player.status==='cleared'
  const title=cover && cleared?(cover.broken?'避狙达成':'正面击倒'):cleared?'试射达成':player.status==='lost'?'试射中断':'试射结束'
  const hints=cover?(cleared && cover.broken?'成功切断枪线并完成反击。封锁行动中，先用长镜检查主路两侧。':
    '看到反光后先向右移动，用矮墙切断枪线，再从左侧探出反击。'):cleared?'换把枪，比较同一组目标的用时和命中率。':
    '试试先瞄准中路，再用短枪追踪左侧移动目标，最后用长镜找右侧远靶。'
  results(title,'<div class="stats">'+stat('击倒',player.kills+' / '+game.bots.length)+stat('命中率',ratio)+
    stat('首发起计',elapsed.toFixed(2)+' 秒')+'</div><section>'+weapons+'</section><p>'+hints+'试射不计入战绩与仓库。</p>',
    '再试一次',home)
  $('again').onclick=()=>{resetField();launch(null,plan)}
  $('adjust').onclick=()=>{home();configure(plan)}
  $('back').onclick=home
}
function complete(game,index,net){
  const player=game.players[index]
  if(!active)return
  active.dispose()
  active=null
  if(game.range)return drillReport(game,player)
  record(p,player,net,game.time,game.difficulty)
  const saved=save()
  update()
  debrief(game,index,!!net,saved,home)
  $('back').onclick=home
  $('again').onclick=()=>{
    if(net)home() // Online play goes back to the room picker.
    else resetField()
    go.click()
  }
}
const loadGame=entryModule(()=>import('./game.js'),()=>import('./game.js?retry'),'game')
async function launch(net=null,trial=null){
  if(busy)return
  busy=true
  if(!net)direction?.enter()
  const tasks={decode:'解析装备模型与天光',port:'搭建封锁港',actors:'配置角色与光照',frame:'绘制进场画面',present:'等待画面就绪'}
  const total=stages.length+1
  const mouse=!touchControls()
  const hint=trial?.cover?'反光表示正在瞄准你。右移躲到矮墙后，再向左探出反击。模拟远哨不会开火。':
    trial?'第一枪开始计时，30 秒内击倒三个目标。':
    net?'对岸有一名对手，外环增派两名突击手。前 5 秒双方无法互相伤害。':
    p.difficulty==='lockdown'?'远处的橙色反光是狙击预警，及时退回掩体。':
    (mouse?'靠近橙箱，按住 E 搜索。':'靠近橙箱，长按搜索键。')+
    (p.patrol?'留意箱堆两侧的巡逻哨，带物资到对岸绿圈。':'带物资到对岸绿圈。')
  const tip=mouse?'入场后按 F 锁定鼠标。'+hint:hint
  function retry(){
    if(!watch.cancel())return
    resetField()
    launch(null,trial)
  }
  function leave(){if(watch.cancel())home()}
  function failed(reason){
    home()
    show('无法进入行动','<p>'+reason+'</p>'+
      (net?action('understood','明白了'):'<div class="deployActions">'+
        action('understood','返回大厅',true)+action('tryAgain','重新进入')+'</div>'))
    if(!net)$('tryAgain').onclick=()=>{hide();launch(null,trial)}
  }
  const watch=net?null:watchEntry(()=>{
    document.querySelector('.deployTip').textContent='准备时间较长，可以继续等待或重试。'
    $('retryDeploy').hidden=false
  },()=>failed('准备超时，行动尚未开始。请检查网络后重试。'))
  show('部署中','<div class="line"><p id="deployTask" role="status"></p>'+
    '<span id="deployCount"></span></div>'+
    '<div class="deployTrack" aria-hidden="true">'+'<i></i>'.repeat(total)+'</div>'+
    '<p class="deployTip" aria-live="polite">'+tip+'</p>'+
    (net?'':'<div class="deployActions">'+action('cancelDeploy','返回大厅',true)+
      action('retryDeploy','重试')+'</div>'),net?null:leave)
  if(watch){
    $('cancelDeploy').onclick=leave
    $('retryDeploy').onclick=retry
  }
  const parts=document.querySelectorAll('.deployTrack i')
  const update=(text,n)=>{
    if(watch){
      if(watch.signal.aborted)return
      watch.advance()
      $('retryDeploy').hidden=true
      document.querySelector('.deployTip').textContent=tip
    }
    $('deployTask').textContent=text
    $('deployCount').textContent=n+' / '+total
    parts.forEach((part,i)=>part.className=i+1<n?'complete':i+1===n?'working':'')
  }
  update(net?'装载港区与装备':'加载行动程序',1)
  const progress=milestones((stage,position)=>{
    net?.connection.preparing(stage)
    update(tasks[stage],position+1)
  })
  try{
    const {run}=await loadGame(watch?.signal)
    // Module imports cannot be aborted. A late resolution must not touch a
    // newer launch, even when it is still displaying the same dialog.
    if(watch?.signal.aborted)return
    if(watch)update('检查图形环境',1)
    const entry=watch?{
      signal:watch.signal,
      download:left=>update('下载装备模型 · 还剩 '+left+' 项',1),
      render:()=>update('加载场景程序',1)
    }:undefined
    active=await run(net,complete,trial,progress,entry)
    watch?.finish()
    hide()
    $('field').hidden=false
    $('home').hidden=true
  } catch(e){
    if(watch?.signal.aborted)return
    watch?.cancel()
    net?.connection.close()
    console.error(e)
    failed('请确认网络正常并启用 WebGL 2 硬件加速，然后重试。')
  }
}
go.onclick=()=>{
  unlock()
  if(online){loadGame().catch(()=>{});room()}
  else launch()
}

let pendingInvite=''
function openInvite(){
  const html=document.documentElement
  if(!html.hasAttribute('data-hosted') || html.hasAttribute('data-local-test'))return
  const id=readInvite(location.hash,location.origin)
  if(!id)return
  // Redeem only on the join button. Never replace live play or a modal
  // when the OS opens a second link in an already running tab.
  history.replaceState(history.state,'',location.pathname+location.search)
  if(busy || $('modal').open)return
  pendingInvite=id
  mode(true)
  room()
}
window.addEventListener('hashchange',openInvite)
openInvite()
