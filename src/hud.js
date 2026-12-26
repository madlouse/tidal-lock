import { $,icon } from './ui.js'
import { BLOCKS, EXITS, EXIT_RADIUS, CACHES } from './map.js'
import { fmt,clock } from './profile.js'
import { dispatch, spatialCue } from './dispatch.js'
import { magazineReadout } from './presentation.js'
import { sound } from './audio.js'
const set=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
export function makeHud(index,online){
  $('field').insertAdjacentHTML('beforeend',`
    <div class="hud">
      <div id="damage"></div>
      <aside><canvas id="radar" width="320" height="320"></canvas><div class="maplabel">封锁港 <span> / ${online?'双人':'单人'}</span></div></aside>
      <div id="watch">${icon('Timer')}<b id="time"></b></div>
      <div id="heading"><span id="needle">↑</span> <span id="distance"></span></div>
      <div id="message"></div><div id="contact" hidden></div>
      <div class="topButtons">
        <button id="bagBtn" aria-label="背包">${icon('Backpack')}<span><b id="bagCount">0</b>/6</span><strong id="value">0</strong><kbd>Tab</kbd></button>
        <button id="pause" aria-label="行动菜单">${icon('Pause')}<kbd>Esc</kbd></button>
      </div>
      <div id="crosshair"></div><div id="hit"></div>
      <div id="task"><span id="hint"></span><div id="meter"></div></div>
      <div class="vitals"><div><b class="health">✚</b> <b id="hp"></b><span>/ 100</span><div class="med">${icon('Cross')}<strong id="meds"></strong><kbd>Q</kbd></div></div>
         <div class="bar"><div id="life"></div></div></div>
      <div id="weapon"><div class="weaponTitle">AR-30　 /　自动</div><b id="ammo"></b> / <span id="reserve"></span> <kbd>R</kbd></div>
      <div class="keys">WASD 移动　 Shift 冲刺　 右键瞄准　 左键开火</div>
      <div class="touchKeys"><div id="pad"><div id="nub"></div></div>
        <button data-input="reload" aria-label="换弹">${icon('RotateCw')}</button>
        <button data-input="heal" aria-label="治疗">${icon('Cross')}</button>
        <button data-input="fire" aria-label="开火">${icon('Target')}</button>
        <button data-input="ads" id="aimBtn" aria-label="瞄准">${icon('Focus')}</button>
        <button data-input="search" aria-label="搜索">${icon('PackageOpen')}</button>
      </div>
    </div>`)
  const radar=$('radar').getContext('2d',{willReadFrequently:true})
  let noteUntil=-1,injury=-1,hitUntil=-1,stamp=-1,radioUntil=-1
  const comms=dispatch()
  const magazine=magazineReadout()
  const target=EXITS[index]
  const note=(msg,t,duration=2,color='white')=>{
    set('message',msg)
    $('message').style.color=color
    noteUntil=t+duration
  }
  function map(game,p,yaw){
    const c=radar
    c.setTransform(3.42,0,0,3.42,160,160)
    c.fillStyle='#08171ce0';c.fillRect(-50,-50,100,100)
    c.fillStyle='#193138';c.fillRect(-42,-42,84,84)
    c.fillStyle='#96c3cf33'
    for(let i=-42;i<=42;i+=14){c.fillRect(i,-42,.3,84);c.fillRect(-42,i,84,.3)}
    c.fillStyle='#657d83'
    for(const b of BLOCKS)c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
    c.fillStyle='#ffab45'
    CACHES.forEach(({x,z},i)=>{if(!game.opened.includes(i))c.fillRect(x-1.4,z-1.4,2.8,2.8)})
    c.fillStyle='#70ffcb'
    c.beginPath();c.arc(target.x,target.z,EXIT_RADIUS,0,Math.PI*2);c.fill()
    c.fillStyle='#ff6543'
    for(const b of game.bots)if(b.target===index&&b.hp)c.fillRect(b.x-1.4,b.z-1.4,2.8,2.8)
    c.translate(p.x,p.z);c.rotate(yaw)
    c.fillStyle='#c6fcff55';c.beginPath();c.moveTo(0,0);c.arc(0,0,16,-2.27,-.87);c.fill()
    c.fillStyle='white'
    c.beginPath();c.moveTo(0,-4);c.lineTo(2.8,3);c.lineTo(0,2);c.lineTo(-2.8,3);c.fill()
  }
  return (game,events,yaw,sighted,footfalls=[],reloadPhase=false)=>{
    const me=game.players[index],t=game.time
    const {step,footHint,line}=comms(game,index,yaw,footfalls)
    if(step)sound('step',step.pan,step.proximity)
    if(line && t>noteUntil && t>radioUntil)note(line,t,2,'#a3ffdf')
    for(const e of events){
      if(e.type==='shot'){
        if(e.who===index)sound('shot')
        else {
          const source=e.who<2?game.players[e.who]:game.bots.find(b=>b.id===e.who)
          const cue=spatialCue(me,source,yaw,67)
          if(cue)sound('distant',cue.pan,.21+.79*cue.proximity)
        }
        if(e.target===index){injury=t;sound('hit')}
        if(e.who===index && e.target!==null){
          hitUntil=t+.18
          $('hit').style.color=e.kill?'#ff613f':'white'
          if(e.kill)note((e.head?'爆头 · ':'')+'击倒'+(e.target<2?'玩家':'守卫')+'  × '+me.kills,t,1.8,'#ffbd65')
        }
      }else if(e.type==='radio' && e.target===index){
        radioUntil=t+3.6
        sound('radio')
      }else if(e.who===index){
        sound(e.type)
        if(e.type==='loot')note('+ '+e.item.name+'　⬡ '+fmt(e.item.value)+(e.meds?'　药包 +1':e.ammo?'　弹药 +'+e.ammo:''),t,2.2,'#ffce80')
      }else if(e.type==='alert' && e.target===index && t>noteUntil && t>radioUntil)note('被守卫发现',t,1,'#ff966d')
      else if(e.type==='end' && e.status!=='dead')note(e.status==='escaped'?'对手已撤离':'对手已离开',t)
    }
    if(t-stamp>.045){map(game,me,yaw);stamp=t}
    const threats=game.bots.filter(b=>b.hp && b.target===index)
    const contact=$('contact')
    const warning=t<=radioUntil?'守卫呼援 · 警戒侧翼':
      threats.length>1?'多名守卫锁定':threats.length?'守卫锁定':''
    // Never cover a hit, item value, healing timer or extraction progress.
    // Footstep direction is available even when the user has muted sound.
    contact.hidden=!warning && !footHint
    if(!contact.hidden)set('contact',[warning,footHint].filter(Boolean).join('  /  '))
    $('damage').style.opacity=Math.max(0,1-(t-injury)*2.6)
    $('hit').hidden=t>hitUntil
    $('crosshair').hidden=sighted
    $('message').hidden=t>noteUntil
    const reading=magazine(me,t,reloadPhase)
    set('hp',me.hp);set('meds',me.meds);set('ammo',reading.mag);set('reserve',reading.reserve)
    $('life').style.width=me.hp+'%'
    $('life').style.background=me.hp<35?'#ff6445':'var(--mint)'
    set('time',clock(Math.ceil(game.left)))
    $('watch').style.color=game.left<30?'#ff7354':'white'
    set('bagCount',me.bag.length);set('value','⬡ '+fmt(me.value))
    const dx=target.x-me.x,dz=target.z-me.z
    $('needle').style.transform='rotate('+(Math.atan2(dx,-dz)-yaw)+'rad)'
    set('distance','撤离点 · '+Math.round(Math.hypot(dx,dz))+' m')
    const touch=$('field').classList.contains('touch')
    const prompt=me.near==='cache'?'物资箱':'守卫背包'
    let hint='',progress=0
    if(me.inExit){
      hint=me.bag.length?'撤离中 · 保持在圈内 '+Math.ceil(3-me.extract*3)+'s':'空背包 · 请先搜索物资'
      progress=me.extract
    }else if(me.heal){hint='治疗中';progress=1-me.heal/2}
    else if(me.reload){hint='更换弹匣';progress=1-me.reload/1.6}
    else if(reading.seating){hint='更换弹匣 · 已可射击';progress=1}
    else if(me.near){
      hint=me.bag.length>=6?'背包已满':me.search>0?'正在搜索'+prompt:(touch?'长按搜索键 · ':'长按 E 搜索')+prompt
      progress=me.search
    }else if(!me.mag)hint=!me.reserve?'弹药耗尽 · 搜索补给':touch?'请换弹':'按 R 换弹'
    else if(t<7&&!me.bag.length)hint='搜索橙色物资箱，前往绿色撤离点'
    $('task').hidden=!hint
    $('task').classList.toggle('exit',me.inExit&&!!me.bag.length)
    $('meter').style.width=(progress*100)+'%'
    set('hint',hint)
    if(online && t<5 && t>noteUntil){
      set('message',t?'玩家交火保护 · '+Math.ceil(5-t)+'s':'等待双方就绪')
      $('message').hidden=false
    }
  }
}
