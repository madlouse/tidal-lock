import { $,icon } from './ui.js'
import { EXITS, EXIT_SECONDS, BOUNDS, STANDARD_POST } from './map.js'
import { routeGuide,returnGuide,sealAt,SEALS,SEAL_VALUE } from './manifest.js'
import { chart } from './radar.js'
import { fmt,clock,profile } from './profile.js'
import { CAPACITY } from './cargo.js'
import { dispatch, burstTiming, gearCues, spatialCue, sniperReadout, contactReadout, breakReadout, reflections } from './dispatch.js'
import { aidReadout, magazineReadout } from './presentation.js'
import { sound as playSound } from './audio.js'
import { weapon, SLOTS, SWAP, SCOPE_RETURN, ROLE_LABEL, reloadProgress } from './weapons.js'
import { LEVELS } from './challenge.js'
import { riseAt } from './footing.js'
import { scopeReading, scopeGlass, silhouette, missedBy, impactPosition, hitResponse } from './sights.js'
const set=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
const sealPrice=fmt(SEAL_VALUE)

// A seal is the only known drop. Compare the offered slot, never the
// display order. Even a search that keeps the old item breaks the seal.
function sealHint(me,seal,touch){
  const offered=me.exchange==null?null:me.bag[me.exchange]
  const action=me.releaseSearch?'松开再搜':me.search?'搜索中':touch?'长按搜索':'长按 E'
  if(!offered){
    const prompt=me.bag.length<CAPACITY?action+' · ':touch?'包满，点背包选换出\n':'包满，Tab 选换出\n'
    return prompt+seal.label+' '+sealPrice+' · 会报警'
  }
  const gain=SEAL_VALUE-offered.value
  const outcome=gain>0?'换出'+offered.name+'，净增 '+fmt(gain):'保留'+offered.name+'，货值不变'
  return outcome+'\n'+action+' · 会报警'
}

export function makeHud(index,online,sound=playSound){
  $('field').insertAdjacentHTML('beforeend',`
    <div class="hud${online?' duel':''}">
      <div id="eyeGuard" hidden></div>
      <canvas id="scope" aria-hidden="true" hidden></canvas>
      <div id="damage"></div><div id="lastHit" hidden></div>
      <div id="sightInfo"><div id="identify" hidden>${icon('Crosshair')}<span id="identifiedLabel"></span></div><div id="rangeValue" hidden></div></div>
      <div id="direction" hidden></div><div id="whiz" hidden></div>
      <aside><button type="button" id="routeBtn" title="点地图或按 G 切换紫箱与撤离点" aria-label="切换紫箱导航" aria-keyshortcuts="G" aria-pressed="false"><canvas id="radar" width="360" height="360" aria-label="白箭头代表自己，橙色菱形代表物资，紫色菱形代表密件，红色三角代表正在锁定你的守卫，绿圈是撤离点"></canvas><div class="maplabel"><span id="missionMode"></span><span id="routeKey">G 紫箱</span></div></button></aside>
      <div id="watch">${icon('Timer')}<b id="time"></b></div>
      <div id="heading"><span id="needle" aria-hidden="true"></span> <span id="distance"></span></div>
      <div id="message"><span id="actionNote"></span><span id="peerNotice" hidden></span></div><div id="contact" hidden><span id="liveContact"></span><span id="relayContact"></span><span id="pastContact"></span></div>
      <div class="topButtons">
        <button id="sideBtn" aria-label="切换肩位" hidden>${icon('ArrowLeftRight')}<kbd>X</kbd></button>
        <button id="cameraBtn" aria-label="切换视角">${icon('View')}<span id="cameraLabel"></span><kbd>V</kbd></button>
        <button id="bagBtn" aria-label="背包">${icon('Backpack')}<span><b id="bagCount">0</b>/6</span><strong id="value" class="credits">0</strong><kbd>Tab</kbd></button>
        <button id="pause" aria-label="行动菜单">${icon('Pause')}<kbd>Esc</kbd></button>
      </div>
      <div id="crosshair"><i></i></div><div id="hit" hidden></div><div id="hitText" hidden></div>
      <svg id="firstAid" hidden aria-hidden="true" viewBox="0 0 36 36">
        <circle r="15" cx="18" cy="18" fill="#04141a88" stroke="#ddf8ee52"/>
        <circle id="aidArc" r="15" cx="18" cy="18" transform="rotate(-90 18 18)"
          fill="none" stroke="currentColor" stroke-linecap="round" pathLength="100" stroke-dasharray="100"/>
        <path fill="currentColor" d="M16 11h4v5h5v4h-5v5h-4v-5h-5v-4h5z"/>
      </svg>
      <div id="task"><span id="hint"></span><div id="meter"></div></div>
      <div class="vitals"><div><b class="health">✚</b> <b id="hp"></b><span class="max" id="capacity">/ 100</span>
        <span id="aidHint" role="status" hidden></span>
        <span id="treatment" hidden>治疗中<span id="treatmentBar" role="progressbar" aria-label="治疗进度"></span></span>
        <div class="med">${icon('Cross')}<strong id="meds"></strong><kbd>Q</kbd></div></div>
         <div class="bar"><div id="wound"></div><div id="life"></div></div></div>
      <button id="weapon" title="切换武器" aria-label="切换武器">
        <span class="weaponTitle"><strong id="gunName"></strong><span id="gunMode"></span></span>
        <span class="counter"><span id="gunShape"></span><b id="ammo"></b><span class="stock">/ <span id="reserve"></span></span><kbd>R</kbd></span>
        <span class="rack">${SLOTS.map((k,i)=>'<span id="slot-'+k+'"><b>'+(i+1)+'</b>'+weapon(k).name+'</span>').join('')}</span>
      </button>
      <div class="keys" id="keyGuide"><b>WASD</b> 移动　 <b>Shift</b> 冲刺　 <b>右键</b> 瞄准　 <b>1 / 2 / 3</b> 换枪</div>
      <div class="touchKeys"><div id="pad"><div id="nub"></div></div>
        <button data-input="reload" aria-label="换弹">${icon('RotateCw')}</button>
        <button id="useAid" data-input="heal" aria-label="治疗">${icon('Cross')}</button>
        <button data-input="fire" aria-label="开火">${icon('Target')}</button>
        <button data-input="ads" id="aimBtn" aria-label="瞄准">${icon('Focus')}</button>
        <button data-input="search" aria-label="搜索">${icon('PackageOpen')}</button>
      </div>
    </div>`)
  const screen=$('world')?.dataset
  // On-page WebGL shares the same thread as the scope. Prepare the bounded
  // bitmap under the loading screen instead of on the first SR-5 zoom.
  const prepareGlass=screen?.thread==='page'
  const scope=scopeGlass($('scope'),prepareGlass),sampleGlass=scopeReading(index)
  const map=chart($('radar'),index),guideTo=routeGuide(),home=returnGuide(!online && profile.patrol)
  const lostContact=breakReadout()
  const routeButton=$('routeBtn')
  let targets,woundedFrom=0,previousHp=100,engaged=false,wallHintUntil=-1
  let impact,equipped,arrow=0,flash='white',amount='',miss=-1,passAngle=0
  let seaAt=-1,lastRound=-10,noteUntil=-1,injury=-1,impactAt=-1,missed=false,stamp=-1,radioUntil=-1,relayUntil=-1,lastSeal=-10
  // The other player can leave in the same snapshot as a hit or pickup.
  // Give that event its own lifetime, in either order. Neither motion nor
  // the transport rate should decide which of the two the player sees.
  let peerUntil=-1,warningText='',lastPin=null,sealMask=0,routeNote=false
  const message=$('message'),actionNote=$('actionNote'),peerNotice=$('peerNotice')
  const bruise=$('damage'),vitals=$('hp').closest('.vitals')
  let strength=0
  const comms=dispatch(),nearby=gearCues(),rounds=burstTiming(),snipers=sniperReadout()
  const magazine=magazineReadout(),aid=aidReadout()
  const aidButton=$('useAid'),aidHint=$('aidHint')
  const target=EXITS[index]
  const note=(msg,t,duration=2,color='white',pickup)=>{
    routeNote=false
    if(pickup){
      const amount=document.createElement('span')
      amount.className='credits'
      amount.textContent=fmt(pickup.kept?pickup.previous.value:pickup.item.value)
      const extra=pickup.meds?'　药包\u00a0+1':pickup.ammo?'　弹药\u00a0+'+pickup.ammo:''
      actionNote.replaceChildren(msg,amount,extra)
    }else set('actionNote',msg)
    message.style.color=color
    noteUntil=t+duration
  }
  return (game,events,yaw,sighted,footfalls=[],reloadPhase=false,frame,view={})=>{
    const me=game.players[index],t=game.time,w=weapon(me.weapon)
    const trial=game.range,lesson=trial?.cover
    if(t>=seaAt){
      // Pan towards the nearer water, blending the two sides at corners.
      const edge=x=>Math.sign(x)*Math.max(0,1-(BOUNDS-Math.abs(x))/19)**2
      const dx=edge(me.x),dz=edge(me.z)
      sound('tide',.29*(dx*Math.cos(yaw)+dz*Math.sin(yaw)),Math.max(Math.abs(dx),Math.abs(dz)))
      seaAt=t+.14
    }
    if(trial && !targets){
      $('field').classList.add('trial')
      targets=document.createElement('div')
      targets.id='targets'
      targets.innerHTML='<strong>'+(lesson?'避狙':'试射')+'　<span id="totalTargets"></span></strong>'+game.bots.map(b=>
        '<div id="trial-'+b.id+'"><span>'+ROLE_LABEL[b.role]+'</span><span id="trial-distance-'+b.id+'"></span><b id="trial-hp-'+b.id+'"></b></div>').join('')
      routeButton.hidden=true
      routeButton.parentElement.append(targets)
      $('heading').innerHTML='<span id="trialGoal"></span>'
    }
    const focusing=me.aiming || sighted || frame?.scoped
    $('field').classList.toggle('scoped',!!frame?.scoped)
    $('field').classList.toggle('throughGlass',frame?.throughGlass>.65)
    if(equipped!==me.weapon){
      equipped=me.weapon
      set('missionMode',online?'双人':LEVELS[game.difficulty].label)
      set('gunName',w.name)
      set('gunMode',w.id==='sr'?'单发 · 4×':w.label)
      $('gunShape').innerHTML=silhouette(w.id)
      for(const k of SLOTS)$('slot-'+k).classList.toggle('active',k===w.id)
    }
    scope(frame)
    $('rangeValue').hidden=!frame?.scoped
    const sight=focusing && frame?.identified!=null &&
      game.bots.find(b=>b.id===frame.identified && b.hp>0)
    const read=sampleGlass(t,frame,events,sight,w.id==='sr'?me.cycle-SCOPE_RETURN:0)
    const subject=read?.subject||sight
    if(read)set('rangeValue','4×  '+(read.distance>99?'—':Math.round(read.distance))+' M')
    const eyepiece=frame?.eyeGuard,shade=$('eyeGuard')
    shade.hidden=!eyepiece||frame.scoped||frame.shaded
    if(!shade.hidden){
      const {x,y,r,fade}=eyepiece
      const size=Math.min(r*innerHeight,Math.min(innerWidth,innerHeight)*.456)
      // The mask moves with the glass. It carries no marks, magnification,
      // identification or range information while precision is unavailable.
      shade.style.background='radial-gradient(circle '+size+'px at '+(x*100)+'% '+(y*100)+
        '%, transparent 58%, #07132228 79%, #080e1488 90%, #071019e0 99%, #04080bfa 108%)'
      shade.style.opacity=fade
    }
    $('identify').hidden=!subject
    if(subject)set('identifiedLabel',ROLE_LABEL[subject.role]+'  /  '+weapon(subject.weapon).name)
    $('sideBtn').hidden=!view.third
    $('cameraBtn').setAttribute('aria-pressed',String(!!view.third))
    set('cameraLabel',view.third?view.side===-1?'左肩':'右肩':'第一人称')
    $('weapon').classList.toggle('dry',me.mag<=Math.ceil(w.mag*.18))
    $('weapon').classList.toggle('drawing',!!me.swap)
    const bearing=guideTo(game,me,view.pin)
    const toExit=home(game,me,!bearing)
    const trail=bearing||toExit
    if(!trial && lastPin!==(bearing?.id??null)){
      const prior=lastPin
      lastPin=bearing?.id??null
      routeButton.setAttribute('aria-pressed',String(!!bearing))
      $('heading').classList.toggle('sealed',!!bearing)
      if(!bearing && prior!=null && game.opened.includes(prior))
        note(sealAt(prior).label+'已开 · '+(me.bag.length?'转向撤离点':'另搜物资'),t,2,'#e3c9ff')
      else if(t>noteUntil || routeNote || actionNote.textContent.startsWith('引航台')){
        note(bearing?'密件 '+sealPrice+' · 开箱报警':'导航 · 撤离点',t,2.2,bearing?'#e3c9ff':'#a3ffdf')
        routeNote=true
      }
      stamp=-1
    }
    const {step,boot,footHint,line}=comms(game,index,yaw,footfalls)
    nearby(game,index,me,yaw,sound)
    if(boot)sound('boot',boot.pan,boot.force)
    if(step)sound('step',step.pan,step.proximity)
    if(!trial && line && t>noteUntil && t>peerUntil && t>radioUntil)note(line,t,2,'#a3ffdf')
    const delays=rounds(events,t)
    for(const e of events){
      // A broken radio seal is public. Only its owner hears the clasp.
      // When both sides open one together, the channel chirps just once.
      const seal=e.type==='loot' && sealAt(e.caseId)
      if(e.type==='loot' && ((e.caseId==null && !e.rival)||seal)){
        if(e.t-lastSeal>.38){
          sealMask=0
          if(t-e.t<.5)sound('seal')
        }
        lastSeal=e.t
        sealMask|=seal?(seal.id===5?1:2):4
        const places=['','东箱','西箱','东西箱','背包','东箱及背包','西箱及背包','双箱及背包']
        warningText=places[sealMask]+'报警'+(sealMask===4?' · 留意出口':sealMask<4?' · 当心增援':'')
      }
      if(e.type==='shot'){
        const delay=delays?.get(e)||0
        if(e.who===index){
          lastRound=t
          missed=e.target===null
          sound('shot',0,1,e.weapon,delay)
          for(const side of reflections(e,yaw))
            sound('bounce',side.pan,1-side.distance/12,e.weapon,delay)
        }else {
          const source=Number.isFinite(e.fromX)?{x:e.fromX,z:e.fromZ}:
            e.who<2?game.players[e.who]:game.bots.find(b=>b.id===e.who)
          const cue=spatialCue(me,source,yaw,67)
          if(cue)sound('distant',cue.pan,.21+.79*cue.proximity,e.weapon,delay)
          const close=missedBy(e,me,riseAt(me,game))<1.6
          // Separate the two bearings. A round passing one shoulder
          // must never displace the cue for a hit from the other side.
          if(close){
            sound('whiz',cue?.pan||0,1,'ar',delay)
            miss=t
            passAngle=Math.atan2(source.x-me.x,me.z-source.z)
          }
          if(e.target===index)arrow=Math.atan2(source.x-me.x,me.z-source.z)
        }
        if(e.target===index){
          woundedFrom=t-injury<.24?Math.max(woundedFrom,previousHp):previousHp
          strength=Math.min(1,.55+.45*Math.max(e.damage||0,woundedFrom-me.hp)/35)
          injury=t
          sound('hit',0,1,'ar',delay)
        }
        if(e.who===index && e.hit!=='air' && e.hit!=='cloth'){
          const cue=spatialCue(me,e,yaw,36)
          if(cue)sound(e.hit==='steel'?'steel':'dust',cue.pan,cue.proximity,'ar',delay)
        }
        if(e.who===index && e.target!==null){
          impact=e
          impactAt=t
          flash=e.kill?'#ff6648':e.head?'#ffbd65':'white'
          amount=(e.head?'头部  ':'')+e.damage
          sound(e.kill?'down':e.head?'helmet':'confirm',0,1,'ar',delay)
          if(e.kill)note((e.head?'爆头 · ':'')+'击倒'+(trial?'目标':e.target<2?'玩家':'守卫')+'  × '+me.kills,t,1.8,'#ffbd65')
        }
      }else if(e.type==='glint' && e.target===index){
        const b=game.bots.find(b=>b.id===e.who)
        sound('lock',spatialCue(me,b,yaw,55)?.pan||0)
      }else if((e.type==='radio' || e.type==='reply') && e.target===index){
        if(e.type==='radio')radioUntil=t+3.6
        sound(e.type,0,1,e.call)
      }else if(e.type==='relay' && e.target===index){
        relayUntil=e.t+2.4
      }else if(e.who===index){
        if(e.type==='loot' && e.caseId!=null)sound('cache')
        else if(e.type!=='end')sound(e.type,0,1,e.weapon)
        else if(e.status==='dead')sound('fall')
        if(e.type==='loot'){
          const text=e.kept?'保留 '+e.previous.name:e.previous?'换入 '+e.item.name:e.rival?'回收 '+e.item.name:'+ '+e.item.name
          note(text+'　',t,2.2,seal?'#e3c9ff':e.rival?'#97e8ff':'#ffce80',e)
        }
      }else if(e.type==='alert' && e.target===index && t>noteUntil && t>radioUntil)note('被守卫发现',t,1,'#ff966d')
      else if(online && e.type==='end' && e.status!=='dead'){
        set('peerNotice',e.status==='escaped'?'对手已撤离':'对手已离开')
        peerUntil=t+2
      }
    }
    const dead=me.status==='dead',since=t-injury
    const arc=arrow-yaw
    vitals.classList.toggle('critical',me.hp<35)
    // The hot edge and the narrow arc share the last actual hit bearing,
    // independent of any passing shots. Leave the whole sight picture clear.
    const energy=dead?1-(view.fall||0)*.67:strength*Math.max(0,1-since*2.6)
    bruise.style.opacity=energy*(view.reduced ? .58 : 1)
    if(energy>0){
      const dx=Math.sin(arc)/innerWidth,dy=-Math.cos(arc)/innerHeight
      const edge=54/Math.max(Math.abs(dx),Math.abs(dy))
      const x=50+edge*dx,y=50+edge*dy
      bruise.style.setProperty('--bearing',x.toFixed(2)+'% '+y.toFixed(2)+'%')
    }
    $('direction').hidden=injury<0 || (!dead && since>=.53)
    $('direction').style.transform='translate(-50%,-50%) rotate('+arc+'rad)'
    if(dead){
      $('field').classList.add('fallen')
      vitals.classList.remove('rescue')
      set('hp',0)
      $('life').style.width=$('wound').style.width='0%'
      $('whiz').hidden=true
      // The final pose can persist after a fatal hit interrupts a
      // dressing. Never keep its timer running beside zero health.
      $('treatment').hidden=true
      $('capacity').hidden=false
      aidHint.hidden=true
      if(me.defeatedBy){
        const {role,weapon:id,distance}=me.defeatedBy
        set('lastHit',(ROLE_LABEL[role]||'对手')+'　/　'+weapon(id).name+'　·　'+distance+' m')
        $('lastHit').hidden=false
      }
      return
    }
    if(!trial && t-stamp>.045){
      map(game,me,yaw,trail)
      const finished=SEALS.every(s=>game.opened.includes(s.id))
      routeButton.disabled=finished
      const key=$('field').classList.contains('touch')?'点图':'G'
      set('routeKey',finished?'已开箱':key+(bearing?' 切换':' 紫箱'))
      stamp=t
    }
    const threats=game.bots.filter(b=>b.hp && b.target===index)
    // The pause sheet keeps the complete controls. Fade the opening hint
    // on the game clock so resuming, recording and low frame rates agree.
    engaged ||= me.rounds>0 || threats.length>0 || t>=6 || me.bag.length>0
    const guide=$('keyGuide')
    guide.hidden=engaged || focusing || !!me.swap || !!me.search || !!(view.third && me.near)
    if(!guide.hidden)guide.style.opacity=Math.min(1,(6-t)*2)
    const contact=$('contact')
    const {alarm,history,opacity}=snipers(me,game.bots,yaw,t,events)
    const mainLane=!trial && game.difficulty==='standard' && game.players.length===1 && Math.cos(yaw)>.9
    // A brief glint is enough to teach the location of this fixed wall.
    // The hint names cover only. It must never prolong the live lock.
    if(mainLane && alarm && threats.some(b=>b.lock && b.x===STANDARD_POST.x && b.z===STANDARD_POST.z))
      wallHintUntil=t+1
    const {primary,meter,secondary,call}=contactReadout(threats,{
      alarm,seal:t-lastSeal<3.2?warningText:'',sent:t<=relayUntil,radio:t<=radioUntil,
    })
    // The same muted row as an interrupted lock. The exit distance, live
    // alarms and any action in progress keep their own places and clocks.
    const touch=$('field').classList.contains('touch')
    const busy=focusing || primary || footHint || history || t-lastRound<=.58 || since<=.53 ||
      t-miss<=.35 || me.heal || me.reload || me.swap || me.search || me.near || me.cycle || !me.mag
    const opening=lostContact(t,threats.length>0,toExit?.shore,busy)
    let respite=opening?'已断视线':''
    if(opening && me.meds && me.hp<=75)respite+=touch?'\n点十字治疗会减速':'\nQ 治疗会减速'
    contact.classList.toggle('sniper',!!alarm)
    contact.classList.toggle('relay',call!=null)
    if(meter!=null)contact.style.setProperty('--lock',100*meter+'%')
    else contact.style.removeProperty('--lock')
    // Each line carries its own clock. An interrupted call leaves no trace.
    const extra=$('relayContact')
    if(secondary && call!=null)extra.style.setProperty('--call',100*call+'%')
    else extra.style.removeProperty('--call')
    contact.hidden=(!!trial && !lesson) || (!primary && !footHint && !history && !respite)
    set('liveContact',contact.hidden?'':[primary,footHint].filter(Boolean).join(innerWidth<=540?'\n':'  /  '))
    set('relayContact',contact.hidden?'':secondary)
    set('pastContact',history||respite)
    if(history || respite)$('pastContact').style.opacity=history?opacity:1
    $('whiz').hidden=t-miss>.35
    $('whiz').style.transform='translate(-50%,-50%) rotate('+(passAngle-yaw)+'rad)'
    $('crosshair').style.left=50+(frame?.x||0)*50+'%'
    $('crosshair').style.top=50-(frame?.y||0)*50+'%'
    const reply=hitResponse(t-impactAt,missed)
    const marker=reply && impactPosition(frame,impact,innerWidth,innerHeight)
    $('hit').hidden=!marker || !reply.pulse
    // The receipt stays on the world hit as the bolt moves the glass.
    // Only a visible point is labelled, even during a quick pan.
    $('hitText').hidden=!marker
    if(marker){
      for(const el of [$('hit'),$('hitText')]){
        el.style.left=50+marker.x*50+'%'
        el.style.top=50-marker.y*50+'%'
        el.style.color=flash
      }
      // On the right shoulder a far sightline usually opens up to the
      // right of the foreground impact. Keep damage on the outside.
      const left=frame.external && frame.side>0
      $('hitText').classList.toggle('before',marker.x>.56 || (left && marker.x>-.56))
      $('hit').style.opacity=reply.pulse
      $('hitText').style.opacity=reply.opacity
      $('hitText').style.translate='0 '+(view.reduced?0:-reply.lift)+'px'
      set('hitText',amount)
    }
    const treating=!!me.heal || me.healPose===1
    $('crosshair').hidden=treating || sighted || !!frame?.scoped || (frame?.eyeGuard?.fade||0)>.27 || !!me.swap
    $('crosshair').classList.toggle('blocked',!!frame?.nearCover)
    $('crosshair').style.setProperty('--gap',Math.min(37,4+(frame?.cone||0)*innerHeight*.5)+'px')
    const peerActive=online && t<=peerUntil
    const action=t<=noteUntil && !(focusing && actionNote.textContent.startsWith('引航台'))
    const waiting=online && t<5 && !peerActive && t>noteUntil
    if(waiting)set('actionNote',t?'玩家交火保护 · '+Math.ceil(5-t)+'s':'等待双方就绪')
    if(waiting && message.style.color!=='white')message.style.color='white'
    if(!peerActive && !peerNotice.hidden)peerNotice.textContent=''
    if(t>noteUntil && !waiting && actionNote.hasChildNodes())actionNote.replaceChildren()
    actionNote.hidden=!action && !waiting
    peerNotice.hidden=!peerActive
    message.hidden=actionNote.hidden && !peerActive
    const reading=magazine(me,t,reloadPhase)
    set('hp',me.hp);set('meds',me.meds);set('ammo',reading.mag);set('reserve',reading.reserve)
    // The extraction clock owns the central prompt. Treatment still
    // consumes a kit independently, so keep its own timer beside HP.
    // Only the server/simulation clock can finish treatment. The second
    // dressing starts on the tick after the first reaches a complete ring.
    $('firstAid').toggleAttribute('hidden',!treating)
    const percent=Math.round(100*(1-me.heal/2))
    if(treating)$('aidArc').setAttribute('stroke-dashoffset',100-percent)
    const dressing=me.inExit && treating
    const {reason,hint:why}=aid(me,t,view.aidPress)
    // Highlight a usable dressing, never prompt for an empty kit or
    // steal attention while the player is already treating a wound.
    const rescue=me.hp<=25 && !reason && !trial
    vitals.classList.toggle('rescue',rescue)
    aidButton.classList.toggle('rescue',rescue)
    if(rescue){
      // Use match time so pause, reduced motion and playback agree.
      const glow=view.reduced?.5:.5+.5*Math.cos(t*5.2)
      const amount=(.28+.52*glow).toFixed(2)
      vitals.style.setProperty('--glow',amount)
      aidButton.style.setProperty('--glow',amount)
    }
    if(aidButton.dataset.reason!==reason){
      aidButton.dataset.reason=reason
      aidButton.setAttribute('aria-description',reason||'恢复最多 50 点生命')
      vitals.classList.toggle('unavailable',!!reason && !treating)
    }
    // Borrow only the space normally used by /100. Keep loot, hit,
    // extraction and dressing indications legible on narrow displays.
    aidHint.hidden=!why
    set('aidHint',why)
    $('capacity').hidden=dressing || !!why
    $('treatment').hidden=!dressing
    if(dressing){
      $('treatmentBar').style.setProperty('--progress',percent+'%')
      $('treatmentBar').setAttribute('aria-valuenow',percent)
    }
    previousHp=me.hp
    const lifetime=me.hp<35 ? .31 : .51
    const tail=Math.min(1,Math.max(0,(lifetime-since)/.29))
    $('wound').style.width=me.hp+Math.max(0,woundedFrom-me.hp)*tail+'%'
    $('life').style.width=me.hp+'%'
    $('life').style.background=me.hp<35?'#ff6445':'var(--mint)'
    set('time',clock(Math.ceil(game.left)))
    $('watch').style.color=game.left<(trial?6:30)?'#ff7354':'white'
    set('bagCount',me.bag.length);set('value',fmt(me.value))
    if(trial){
      set('totalTargets',me.kills+' / '+game.bots.length)
      set('trialGoal',lesson?
        (trial.cleared!=null?(lesson.broken?'避狙达成':'正面击倒'):lesson.broken?'2/2　探出反击':'1/2　切断枪线'):
        trial.cleared!=null?'已完成　'+trial.elapsed.toFixed(2)+' 秒':
        trial.started==null?'首发计时 · 3 个模拟目标':'命中　'+me.hits+' / '+me.rounds)
      for(const b of game.bots){
        const id=b.id
        set('trial-distance-'+id,Math.round(Math.hypot(b.x-me.x,b.z-me.z))+' m')
        set('trial-hp-'+id,b.hp||'✓')
        $('trial-'+id).classList.toggle('cleared',!b.hp)
      }
    }else{
      const point=trail?.point||target
      const dx=point.x-me.x,dz=point.z-me.z
      $('needle').style.transform='rotate('+(Math.atan2(dx,-dz)-yaw)+'rad)'
      const via=toExit?.via
      const label=via?via+(innerWidth<350?' · ':' · 撤离 '):'撤离点 · '
      set('distance',bearing?sealAt(bearing.id).label+' · '+bearing.distance+' m':label+Math.round(Math.hypot(target.x-me.x,target.z-me.z))+' m')
    }
    const rival=me.near==='rival'
    const sealed=sealAt(me.seal)
    const prompt=me.near==='cache'?'物资箱':rival?'对手背包 · '+me.rivalItems+' 件':'守卫背包 · 会报警'
    let hint='',progress=0
    const pickup=me.near && !treating && !me.reload && !me.swap && !me.cycle && (!focusing || me.search)
    if(me.inExit && (me.bag.length || !pickup)){
      const left=Math.max(0,Math.ceil(EXIT_SECONDS-me.extract*EXIT_SECONDS))
      hint=me.bag.length?'撤离中 · 保持在圈内 '+left+'s':'空背包 · 请先搜索物资'
      if(me.near==='body' && me.bag.length){
        hint='撤离 '+left+'s · 守卫包会报警'
      }else if(rival && pickup && me.bag.length){
        const action=me.search?'回收中':me.releaseSearch?'松开再搜':me.bag.length>=CAPACITY && me.exchange==null?
          (touch?'背包选换出':'Tab 选换出'):(touch?'长按搜索':'长按 E')
        hint='撤离 '+left+'s · 对手背包 · '+action
      }
      progress=me.extract
    }else if(treating){hint='治疗中 · 可移动';progress=1-me.heal/2}
    else if(me.reload){hint='更换弹匣';progress=reloadProgress(me)}
    else if(me.swap){hint='切换至 '+weapon(me.next||me.weapon).name;progress=1-me.swap/SWAP}
    else if(me.cycle>0 && w.id==='sr'){hint='复进';progress=1-me.cycle/w.interval}
    else if(reading.seating && !me.search){hint='更换弹匣 · 已可射击';progress=1}
    else if(me.near && (me.search || (!focusing && t-lastRound>.58))){
      // The other player can claim this case later in the same tick.
      if(sealed)hint=game.opened.includes(me.seal)?'':sealHint(me,sealed,touch)
      else if(me.bag.length>=CAPACITY && me.exchange==null)hint=touch?'包满 · 点背包选换出':'包满 · Tab 选换出'
      else if(me.releaseSearch)hint=rival?'松开后再搜 · 剩 '+me.rivalItems+' 件':'松开后再搜 · 背包会报警'
      else if(me.exchange!=null){
        const risk=me.near==='body'?' · 会报警':rival?' · 对手包':''
        hint=(me.search?'比价中':touch?'长按搜索':'长按 E')+' · 换 '+me.bag[me.exchange].name+risk
      }
      else hint=me.search>0?'正在搜索'+prompt:(touch?'长按搜索键 · ':'长按 E 搜索')+prompt
      progress=me.search
    }else if(!me.mag)hint=!me.reserve?trial?'弹药耗尽 · 请换枪':'弹药耗尽 · 搜索补给':touch?'请换弹':'按 R 换弹'
    else if(lesson && !focusing && trial.cleared==null){
      hint=view.lockFallback?view.lockFallback+' · F 重试锁定':
        Math.cos(yaw)<.7?'转向中路 · 寻找矮墙':
        lesson.hidden?'已断视线 · 向左探出':
        lesson.broken?'瞄准反光 · 击倒远哨':'向右横移 · 躲到矮墙后'
    }else if(trial && !lesson && !focusing && trial.started==null)
      hint=document.pointerLockElement?.id==='world'?'左侧近靶将在开火后移动':
        view.lockFallback?view.lockFallback+' · F 重试锁定':
        touch?'轻触弹量区换枪':'按 F 锁定鼠标 · 右键瞄准'
    else if(mainLane && !focusing && me.z>=-9.45 && me.z<-4 && me.x>=2.65 && me.x<5)
      hint='向左绕出墙角 · 继续前进'
    else if(mainLane && !focusing && t<wallHintUntil && me.z>-4 && me.x>-3 && me.x<2)
      hint='右侧矮墙可挡住远哨'
    else if(!trial && !focusing && t-lastRound>.58 && !threats.length && t<7 && !me.bag.length)hint='搜索橙色物资箱，前往绿色撤离点'
    $('task').hidden=!hint
    $('task').classList.toggle('sealed',!!sealed)
    $('task').classList.toggle('collecting',!!(me.near && view.third && !me.inExit && !me.reload && !me.swap && !me.cycle && !treating))
    $('task').classList.toggle('acting',!!(treating || me.search || me.reload || me.swap || me.cycle || me.inExit))
    $('task').classList.toggle('compact',!!(me.swap || me.cycle || me.reload || reading.seating))
    $('task').classList.toggle('exit',me.inExit&&!!me.bag.length)
    $('meter').style.width=(progress*100)+'%'
    set('hint',hint)
  }
}
