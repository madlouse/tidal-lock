import { $, action, show, hide, touchGuide, roomStatus } from './ui.js'
import { startDisplay, submitter } from './display.js'
import { setUpRange } from './range.js'
import { step, createGame } from './sim.js'
import { profile, save, clock } from './profile.js'
import { backpackContents, bindCargo } from './backpack.js'
import { exchangeSlot, packLayout } from './cargo.js'
import { controls } from './controls.js'
import { aimAmount } from './weapons.js'
import { silence, unlock, equipAudio } from './audio.js'
import { fieldAudio } from './field-audio.js'
import { sceneCadence } from './presentation.js'
import { makeHud } from './hud.js'
import './hud.css'

export async function run(net,finish,trial,progress){
  const index=net?.index??0
  let state=net?.game??createGame(1,Math.floor(Math.random()*4294967296),trial||profile)
  if(trial)setUpRange(state,trial)
  let frozen=false,ended=false,frame,lastEvent=0,previous,ads=0,fallAt
  // Prepare sound in parallel. Never delay movement for audio or a codec.
  equipAudio(fieldAudio,state.players[index].weapon)
  const display=await startDisplay(profile.quality,state,index,()=>end('lost'),{
    third:trial?.third??profile.third,side:profile.side,
  },progress)
  const {canvas}=display
  const submit=submitter(display,index,!!net)
  const field=$('field')
  canvas.id='world'
  canvas.dataset.requested=profile.quality
  field.append(canvas)
  const hud=makeHud(index,!!net)
  const cadence=sceneCadence()
  let trackFrame=false
  // Sample both edges locally. A release only settles the unpolled tail
  // of a hold. Rooms keep their fixed cadence and server-side authority.
  const trigger=net?null:(at,released)=>{
    if(!frozen && !ended && fallAt==null && !document.hidden)simulate(at,released)
  }
  const input=controls(canvas,state.players[index],pause,backpack,trial,trigger,()=>state.opened)
  // In a room the other player and the guards keep moving behind the
  // dialog. Show time and HP on the sheet, including the leave confirmation.
  const onlineBar=()=>net?roomStatus():''
  function syncStatus(){
    const hp=$('roomHealth')
    if(!hp)return
    const me=state.players[index],time=$('roomTime')
    const remaining=clock(Math.ceil(state.left))
    if(remaining!==time.textContent)time.textContent=remaining
    if(hp.textContent!==String(me.hp)){
      hp.textContent=me.hp
      $('roomVitals').classList.toggle('critical',me.hp<35)
    }
  }
  // Send the intent with each held input until a search is settled.
  // The authority advances the bag revision even if the original item wins.
  const layout=packLayout()
  let offer=null
  function sample(dt){
    const next=input.sample(dt)
    if(exchangeSlot(state.players[index],offer)==null)offer=null
    if(offer)next.offer=offer
    return next
  }
  function freeze(){
    trackFrame=false
    settling=true
    frozen=true
    if(!net)silence()
    input.reset()
    if(document.pointerLockElement===canvas)document.exitPointerLock()
    if(net)net.connection.send(sample(0))
  }
  function resume(){
    hide()
    if(ended)return
    cadence.clear()
    frozen=false
    previous=performance.now()
    input.lock()
  }
  function pause(){
    if(ended || fallAt!=null)return
    freeze()
    const goal=trial?.cover?'向右移动，用矮墙挡住远哨反光。向左探出后击倒远哨。模拟目标不会开火，首发起计 30 秒。':
      trial?'从第一枪开始计时，30 秒内击倒三个模拟目标。可在射击区移动，试射不计入战绩。':
      (net?'对局继续计时，仍会受伤。':'已暂停计时。')+'携货在绿圈内停留 3 秒。点地图或按 G 找紫箱，开箱会报警。'
    const controlsHelp=field.classList.contains('touch')?touchGuide(trial):
      '<p>WASD 移动　Shift 冲刺　F 锁定鼠标<br>左键开火　右键瞄准　1 / 2 / 3 换枪<br>V 切换视角　X 换肩　R 换弹'+
      (trial?'':'　长按 E 搜索　Q 治疗　Tab 背包')+'</p>'
    show(trial?'试射暂停':net?'在线行动'+onlineBar():'行动暂停',
      '<p class="pauseGoal">'+goal+'</p>'+controlsHelp+
      '<div class="line pauseSound"><div class="viewStats"><small id="raidQuality"></small><small id="scenePace"></small></div><label>游戏声音<input type="checkbox" id="raidSound" '+(profile.volume?'checked':'')+'></label></div>'+
      '<div class="pauseActions">'+action('resume',trial?'继续试射':'继续行动')+
      action('abandon',trial?'结束试射':'放弃行动',true)+'</div>',resume)
    if(net)syncStatus()
    const {software:cpu,compat,quality}=canvas.dataset
    const mode=cpu==='true'?'软件绘制':compat==='true'?'兼容绘制':'WebGL 2'
    const detail=(profile.quality==='auto'?'自动 · ':'')+(quality==='low'?'节能':'精细')
    $('raidQuality').textContent=detail+' / '+mode+'　'+canvas.width+' × '+canvas.height
    const stats=cadence.recent()
    const pace=$('scenePace')
    if(stats){
      const span=stats.seconds.toFixed(1).replace(/\.0$/,'')
      pace.innerHTML='<span>近 '+span+' 秒 · 场景 '+stats.rate.toFixed(1)+' 次/秒</span> '+
        '<span>最长间隔 '+Math.round(stats.longest)+' ms</span>'
    }else pace.textContent='场景更新样本不足'
    $('raidSound').onchange=e=>{
      profile.volume=e.target.checked
      if(profile.volume){unlock();equipAudio(fieldAudio,state.players[index].weapon)}
      else silence()
      save()
    }
    $('resume').onclick=resume
    $('abandon').onclick=()=>{
      if(trial)return end('abandoned')
      show((net?'确认放弃？':'确认放弃行动？')+onlineBar(),'<p>本局背包内的物资将全部丢失。</p>'+action('resume','继续行动')+action('confirmLeave','确认放弃',true),pause)
      $('resume').onclick=resume
      if(net)syncStatus()
      $('confirmLeave').onclick=()=>end('abandoned')
    }
  }
  function backpack(){
    if(ended || fallAt!=null || trial)return
    freeze()
    const p=state.players[index]
    show('行动背包'+onlineBar(),backpackContents(p,!!net,offer,layout),resume)
    bindCargo($('sheet'),p,value=>{offer=value},layout,offer)
    if(net)syncStatus()
    $('resume').onclick=resume
  }
  function end(reason){
    if(ended)return
    ended=true
    const latest=net?.connection.state
    if(latest && latest.players[index].status!=='alive')state=latest
    else if(reason && fallAt==null)state.players[index].status=reason
    if($('modal').open)hide()
    finish(state,index,!!net)
  }
  // Avoid repainting a covered 3D scene at full rate on a CPU. Never
  // throttle input, room messages, health, warning sounds or the countdown.
  const software=canvas.dataset.software==='true'||canvas.dataset.compat==='true'
  let lastDraw=0,lastBehind=0,waiting=false,settling=false
  function draw(now,cue=false){
    // A new room snapshot may arrive between input polls. Consume it
    // immediately. Only simulate() can enter the terminal state.
    const latest=net?.connection.state
    if(fallAt==null && latest?.players[index].status==='alive')state=latest
    const elapsed=Math.max(0,Math.min(.35,(now-lastDraw)/1000))
    lastDraw=now
    const player=state.players[index]
    const events=state.events.filter(ev=>ev.id>lastEvent)
    if(events.length)lastEvent=events.at(-1).id
    input.equip(player.weapon)
    const view=input.view
    if(view.pin!=null && state.opened.includes(view.pin))view.pin=null
    if(fallAt!=null)view.fall=Math.min(1,Math.max(0,now-fallAt)/780)
    ads=fallAt==null?aimAmount(player,ads,elapsed):0
    if(!frozen || !software || now-lastBehind>=320){
      const playing=!frozen && fallAt==null && !document.hidden
      waiting=!submit(state,view,ads,events,now,cue,playing && !settling)
      if(!waiting){
        if(playing)settling=false
        if(background)trackFrame=playing
        else if(playing)cadence.frame(performance.now())
      }
      if(frozen)lastBehind=now
    }
    hud(state,events,view.yaw,canvas.dataset.weapon==='sighted',display.footfalls(),display.reloadPhase(),canvas.framing,view)
  }
  // Do not wait for animation frames to sample input or keep a room alive.
  const background=canvas.dataset.thread==='worker'
  // While the worker was occupied we may have sampled a newer pose.
  // Present only that one. Leave input, room messages and the simulation
  // on their own clock, even when a renderer can finish in a single tick.
  if(background)display.onPresent=()=>{
    const now=performance.now()
    if(trackFrame && !frozen && !ended && !document.hidden)cadence.frame(now)
    trackFrame=false
    if(waiting && !ended && !frozen && !document.hidden)draw(now)
  }
  function simulate(at,released=false){
    if(ended)return
    const now=performance.now()
    // Both events can be waiting in the same task. Count the hold up to
    // each timestamp, without charging a queued release for delivery lag.
    // A stale press still gets its edge. Never rewind a completed tick.
    const edge=at!=null
    const until=at>previous?Math.min(at,now):released?previous:now
    if(until<=previous)return
    const dt=Math.min(.35,(until-previous)/1000)
    previous=until
    if(fallAt!=null){
      // The authority has already settled the round. Only the final pose,
      // impact sound and the direction of the last shot are still playing.
      if(document.hidden || now-fallAt>=880)return end()
      if(background)draw(now)
      return
    }
    if(net) {
      const connection=net.connection
      state=connection.state||state
      if(connection.lost && state.players[index].status==='alive')return end('lost')
      connection.send(sample(dt))
      if(frozen)syncStatus()
    } else if(!frozen && dt)step(state,[sample(dt)],dt)
    const status=state.players[index].status
    if(status!=='alive'){
      if(status!=='dead' || frozen || document.hidden)return end()
      fallAt=now
      input.dispose()
      input.view.third=!!canvas.framing?.external
      draw(now)
      return
    }
    if(background && (!frozen||net))draw(now)
    // On a hardware adapter leave the draw on requestAnimationFrame.
    // Give the HUD and the sound the same immediate cue as the worker.
    else if(edge)draw(now,true)
  }
  function tick(now){
    if(ended)return
    if(!frozen||net)draw(Math.max(now,lastDraw))
    frame=requestAnimationFrame(tick)
  }
  hud(state,[],input.view.yaw,false)
  previous=lastDraw=performance.now()
  const interval=setInterval(()=>simulate(),net?33:16)
  if(!background)frame=requestAnimationFrame(tick)
  return {dispose(){
    ended=true
    clearInterval(interval)
    cancelAnimationFrame(frame)
    net?.connection.close()
    input.dispose()
    silence()
    field.classList.remove('fallen','scoped','throughGlass','trial')
    display.dispose()
  }}
}
