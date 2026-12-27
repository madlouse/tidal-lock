import { $, action, stat, show, hide, touchGuide, icon } from './ui.js'
import { startDisplay, submitter } from './display.js'
import { setUpRange } from './range.js'
import { step, createGame } from './sim.js'
import { inventory, fmt, profile, save, clock } from './profile.js'
import { controls } from './controls.js'
import { aimAmount } from './weapons.js'
import { silence, unlock, equipAudio } from './audio.js'
import { fieldAudio } from './field-audio.js'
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
  field.append(canvas)
  const hud=makeHud(index,!!net)
  const input=controls(canvas,state.players[index],pause,backpack,trial)
  // In a room the other player and the guards keep moving behind the
  // dialog. Show time and HP on the sheet, including the leave confirmation.
  function onlineBar(){
    if(!net)return ''
    return '<span class="roomStatus">'+icon('Timer')+'<b id="roomTime" aria-label="剩余时间"></b>'+
      '<span id="roomVitals">'+icon('Cross')+'<b id="roomHealth" aria-label="生命值"></b></span></span>'
  }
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
  function freeze(){
    frozen=true
    if(!net)silence()
    input.reset()
    if(document.pointerLockElement===canvas)document.exitPointerLock()
    if(net)net.connection.send(input.sample(0))
  }
  function resume(){
    hide()
    if(ended)return
    frozen=false
    previous=performance.now()
    input.lock()
  }
  function pause(){
    if(ended || fallAt!=null)return
    freeze()
    const goal=trial?'从第一枪开始计时，30 秒内击倒三个模拟目标。可在射击区移动，试射不计入战绩。':
      (net?'对局继续计时，仍会受伤。':'已暂停计时。')+'搜集至少 1 件物资，在绿色撤离圈内停留 3 秒。'
    const controlsHelp=field.classList.contains('touch')?touchGuide(trial):
      '<p>WASD 移动　Shift 冲刺　F 锁定鼠标<br>左键开火　右键瞄准　1 / 2 / 3 换枪<br>V 切换视角　X 换肩　R 换弹'+
      (trial?'':'　长按 E 搜索　Q 治疗　Tab 背包')+'</p>'
    show(trial?'试射暂停':net?'在线行动'+onlineBar():'行动暂停',
      '<p class="pauseGoal">'+goal+'</p>'+controlsHelp+
      '<label class="line pauseSound">游戏声音<input type="checkbox" id="raidSound" '+(profile.volume?'checked':'')+'></label>'+
      '<div class="pauseActions">'+action('resume',trial?'继续试射':'继续行动')+
      action('abandon',trial?'结束试射':'放弃行动',true)+'</div>',resume)
    if(net)syncStatus()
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
    show('行动背包'+onlineBar(),'<div class="stats">'+stat('容量',p.bag.length+' / 6')+stat('价值',fmt(p.value))+stat('击倒',p.kills)+'</div>'+
      (p.bag.length?inventory(p.bag):'<p>这里还是空的。长按搜索物资箱或倒下的守卫。</p>')+
      '<p>'+(net?'在线行动仍在计时。':'行动已暂停。')+'成功撤离后物资才会进入仓库。</p>'+action('resume','继续行动'),resume)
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
  let lastDraw=0,lastBehind=0
  function draw(now){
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
    if(fallAt!=null)view.fall=Math.min(1,Math.max(0,now-fallAt)/780)
    ads=fallAt==null?aimAmount(player,ads,elapsed):0
    if(!frozen || !software || now-lastBehind>=320){
      submit(state,view,ads,events,now)
      if(frozen)lastBehind=now
    }
    hud(state,events,view.yaw,canvas.dataset.weapon==='sighted',display.footfalls(),display.reloadPhase(),canvas.framing,view)
  }
  // Do not wait for animation frames to sample input or keep a room alive.
  const background=canvas.dataset.thread==='worker'
  function simulate(){
    if(ended)return
    const now=performance.now()
    const dt=Math.max(0,Math.min(.35,(now-previous)/1000))
    previous=now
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
      connection.send(input.sample(dt))
      if(frozen)syncStatus()
    } else if(!frozen && dt)step(state,[input.sample(dt)],dt)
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
  }
  function tick(now){
    if(ended)return
    if(!frozen||net)draw(now)
    frame=requestAnimationFrame(tick)
  }
  hud(state,[],input.view.yaw,false)
  previous=lastDraw=performance.now()
  const interval=setInterval(simulate,net?33:16)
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
