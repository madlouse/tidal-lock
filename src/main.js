import { $, icon, show, hide, decorate, action, stat, toast, chart } from './ui.js'
import { profile as p, save, record, worth, fmt, inventory, clock, labels } from './profile.js'
import { sound, unlock } from './audio.js'
import { connect } from './network.js'

let online=false, busy=false, active
const solo=$('solo'),multi=$('multi'),go=$('go')
decorate()
chart()
function mode(next){
  online=next
  solo.setAttribute('aria-pressed',String(!next))
  multi.setAttribute('aria-pressed',String(next))
  go.querySelector('span').textContent=next?'进入房间':'开始行动'
}
function update(){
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
solo.onclick=()=>mode(false)
multi.onclick=()=>mode(true)
$('hall').onclick=()=>{hide();go.focus()}
document.addEventListener('click',e=>{if(e.target.closest('button')){unlock();sound('select')}},true)
$('sound').onclick=()=>{
  p.volume=!p.volume
  unlock()
  if(p.volume)sound('loot')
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
    if(!busy && !$('modal').open){opener.focus();await inspect()}
  } catch {
    toast('装备加载失败，请重试')
  } finally {opener.disabled=false}
}
$('history').onclick=()=>{
  show('行动战绩','<div class="stats">'+stat('行动次数',p.matches)+stat('撤离率',p.matches?Math.round(100*p.wins/p.matches)+'%':'—')+stat('累计击倒',p.kills)+'</div>'+
    (p.matches?'<section><p>最近 30 次行动</p>'+p.history.map(m=>'<div class="entry"><span class="'+(m.status==='escaped'?'ok':'')+'">'+(labels[m.status]||'行动结束')+'<small>'+new Date(m.date).toLocaleDateString('zh-CN')+' · '+(m.online?'在线':'单人')+'</small></span><span>'+clock(m.time)+'<small>'+fmt(m.kills)+' 击倒</small></span><b>+ '+fmt(m.value)+'</b></div>').join('')+'</section>':'<p>还没有行动记录。完成第一局后，在这里查看带出价值和战斗表现。</p>'))
}
$('help').onclick=()=>show('操作指南',
  '<div class="grid">'+[['WASD','移动'],['Shift','冲刺'],['鼠标左键','开火'],['鼠标右键','瞄准'],['长按 E','搜索'],['R','换弹'],['Q','治疗'],['Tab','背包'],['方向键','转向'],['Esc','菜单']].map(([key,name])=>'<span><kbd>'+key+'</kbd>'+name+'</span>').join('')+'</div>'+
  '<p>点击画面锁定鼠标，或按住并拖动转向。手机建议横屏，左侧摇杆移动，推到底冲刺，右侧滑动瞄准。</p><p>找到橙色物资箱并长按搜索，也可搜索倒下的守卫。带上至少一件物品，在绿色撤离圈内坚持 3 秒。阵亡或超时将失去背包内物品。</p>'+action('understood','明白了'))
document.addEventListener('click',e=>{if(e.target.id==='understood')hide()})
$('settings').onclick=()=>{
  const options=[['auto','自动'],['high','精细'],['low','节能']]
  const quality=options.map(([id,title])=>
    '<label><input type="radio" name="quality" id="'+id+'" value="'+id+'" aria-label="'+title+'画质" '+
    (p.quality===id?'checked':'')+'>'+title+'</label>').join('')
  show('行动设置','<label class="line">音效<input id="enableSound" type="checkbox" '+(p.volume?'checked':'')+'></label>'+
    '<label class="line">灵敏度 <output id="pct">'+p.sensitivity+'%</output><input id="sens" type="range" min="30" max="200" value="100"></label>'+
    '<div class="line"><span>画质</span><div class="quality" role="radiogroup" aria-label="画质">'+quality+'</div></div>'+
    '<p>自动按设备选择画质。精细保留近景细节和动态投影，节能降低渲染分辨率，改用简化投影。</p>'+
    '<p id="storageNote" role="status" hidden>浏览器存储不可用，设置仅在当前页面有效。</p>'+action('done','完成'))
  $('sens').value=p.sensitivity
  $('sens').oninput=()=>{p.sensitivity=Number($('sens').value);$('pct').value=p.sensitivity+'%';store()}
  $('enableSound').onchange=()=>{p.volume=$('enableSound').checked;update();store();unlock()}
  for(const [id] of options)$(id).onchange=()=>{p.quality=id;store()}
  $('done').onclick=hide
}
$('brief').onclick=()=>show('封锁港 · 行动简报',
  '<div class="stats">'+stat('限时','03:00')+stat('物资箱','10')+stat('巡逻守卫','06')+'</div>'+
  '<h3>01　搜索物资 · 断潮行动</h3><p>涨潮前的最后一艘引航艇将在三分钟后离港。先搜橙色物资箱，带回有价值的货物。背包能装 6 件。</p>'+
  '<h3>02　突破封锁</h3><p>枪声会引来搜索。红色臂带的守卫会呼援并从两翼包抄。利用集装箱切断视线，趁他们搜索旧位置时换一条路。</p>'+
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
  })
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
function complete(game,index,net){
  const player=game.players[index]
  if(!active)return
  active.dispose()
  active=null
  const win=player.status==='escaped'
  record(p,player,net,game.time)
  const saved=save()
  update()
  show(labels[player.status]||'行动结束','<div class="stats">'+stat('行动用时',clock(game.time))+stat('击倒',player.kills)+stat(win?'带出价值':'损失价值',fmt(player.value))+'</div>'+
    '<p>'+(win?'物资已存入本机仓库。':'本次未能带出物资，仓库资产不变。')+(saved?'':'无法写入本机，刷新后会丢失记录。')+'</p>'+
    inventory(player.bag)+action('again',net?'再次组局':'再来一局')+action('back','返回大厅',true),home)
  $('back').onclick=home
  $('again').onclick=()=>{home();go.click()}
}
async function launch(net=null){
  if(busy)return
  busy=true
  show('部署中','<p>正在装载港区与装备…</p>',null)
  try{
    const {run}=await import('./game.js')
    active=await run(net,complete)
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
