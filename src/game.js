import { $, action, stat, show, hide } from './ui.js'
import { startDisplay, submitter } from './display.js'
import { step, createGame } from './sim.js'
import { inventory, fmt, profile } from './profile.js'
import { controls } from './controls.js'
import { silence } from './audio.js'
import { makeHud } from './hud.js'
import './hud.css'

export async function run(net,finish){
  const index=net?.index??0
  let state=net?.game??createGame(1,Math.floor(Math.random()*4294967296))
  let frozen=false,ended=false,frame,lastEvent=0,previous,ads=0
  const display=await startDisplay(profile.quality,state,index,()=>end('lost'))
  const {canvas}=display
  const submit=submitter(display,index)
  const field=$('field')
  canvas.id='world'
  field.append(canvas)
  const hud=makeHud(index,!!net)
  const input=controls(canvas,state.players[index],pause,backpack)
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
    if(ended)return
    freeze()
    show(net?'在线行动 · 计时中':'行动暂停',
      '<p>'+(net?'其他玩家仍在行动。':'已暂停计时。')+'搜集至少 1 件物资，在绿色撤离圈内停留 3 秒。</p>'+
      '<p>WASD 移动　Shift 冲刺　左键开火　右键瞄准<br>长按 E 搜索　R 换弹　Q 治疗　Tab 背包</p>'+
      action('resume','继续行动')+action('abandon','放弃行动',true),resume)
    $('resume').onclick=resume
    $('abandon').onclick=()=>{
      show('确认放弃行动？','<p>本局背包内的物资将全部丢失。</p>'+action('resume','继续行动')+action('confirmLeave','确认放弃',true),pause)
      $('resume').onclick=resume
      $('confirmLeave').onclick=()=>end('abandoned')
    }
  }
  function backpack(){
    if(ended)return
    freeze()
    const p=state.players[index]
    show('行动背包','<div class="stats">'+stat('容量',p.bag.length+' / 6')+stat('价值',fmt(p.value))+stat('击倒',p.kills)+'</div>'+
      (p.bag.length?inventory(p.bag):'<p>这里还是空的。长按搜索物资箱或倒下的守卫。</p>')+
      '<p>'+(net?'在线行动仍在计时。':'行动已暂停。')+'成功撤离后物资才会进入仓库。</p>'+action('resume','继续行动'),resume)
    $('resume').onclick=resume
  }
  function end(reason){
    if(ended)return
    ended=true
    if(reason)state.players[index].status=reason
    if($('modal').open)hide()
    finish(state,index,!!net)
  }
  let lastDraw=0
  function draw(now){
    const elapsed=Math.max(0,Math.min(.35,(now-lastDraw)/1000))
    lastDraw=now
    const player=state.players[index]
    const events=state.events.filter(ev=>ev.id>lastEvent)
    if(events.length)lastEvent=events.at(-1).id
    ads+=(Number(player.ads)-ads)*(1-Math.exp(-elapsed*19))
    // Snap a sub-pixel FOV tail so a resting view stays still.
    if(Math.abs(Number(player.ads)-ads)<.0005)ads=Number(player.ads)
    submit(state,input.view,ads,events,now)
    hud(state,events,input.view.yaw,canvas.dataset.weapon==='sighted',display.footfalls(),display.reloadPhase())
  }
  // Do not wait for animation frames to sample input or keep a room alive.
  const background=canvas.dataset.thread==='worker'
  function simulate(){
    if(ended)return
    const now=performance.now()
    const dt=Math.max(0,Math.min(.35,(now-previous)/1000))
    previous=now
    if(net) {
      const connection=net.connection
      state=connection.state||state
      if(connection.lost && state.players[index].status==='alive')return end('lost')
      connection.send(input.sample(dt))
    } else if(!frozen && dt)step(state,[input.sample(dt)],dt)
    if(state.players[index].status!=='alive')return end()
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
    display.dispose()
  }}
}
