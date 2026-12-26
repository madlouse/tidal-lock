import * as THREE from 'three'
import { $, action, stat, show, hide } from './ui.js'
import { createLevel } from './level.js'
import { createActors } from './actors.js'
import { step, createGame, EYE } from './sim.js'
import { inventory, fmt, profile } from './profile.js'
import { controls } from './controls.js'
import { makeHud } from './hud.js'
import './hud.css'

export function run(net,finish){
  const index=net?.index??0
  let state=net?.game??createGame(1,Math.floor(Math.random()*4294967296))
  const renderer=new THREE.WebGLRenderer({antialias:profile.quality!=='low',powerPreference:'high-performance'})
  renderer.shadowMap.enabled=profile.quality!=='low'
  renderer.shadowMap.type=THREE.PCFShadowMap
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(70,1,.025,480)
  scene.add(camera)
  const low=profile.quality==="low"
  const level=createLevel(scene,low)
  const actors=createActors(scene,camera,{low})
  const field=$('field')
  const canvas=renderer.domElement
  canvas.id='world'
  field.append(canvas)
  const hud=makeHud(index,!!net)
  let frozen=false,ended=false,frame,lastEvent=0,previous,ads=0,lastSent=0
  const input=controls(canvas,state.players[index],pause,backpack)
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    const cap=profile.quality==='low'?640:1600
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,cap/Math.max(innerWidth,innerHeight)))
    renderer.setSize(innerWidth,innerHeight)
  }
  resize()
  window.addEventListener('resize',resize)
  function freeze(){
    frozen=true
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
  function draw(dt){
    const player=state.players[index]
    const events=state.events.filter(ev=>ev.id>lastEvent)
    if(events.length)lastEvent=events.at(-1).id
    ads+=(Number(player.ads)-ads)*(1-Math.exp(-dt*19))
    camera.position.set(player.x,EYE,player.z)
    camera.rotation.set(input.view.pitch,-input.view.yaw,0,'YXZ')
    camera.fov=70-24*ads
    camera.updateProjectionMatrix()
    level.update(state.time,new Set(state.opened),index)
    actors.update(dt,state,index,ads,events)
    hud(state,events,input.view.yaw,ads)
    renderer.render(scene,camera)
  }
  function tick(now){
    if(ended)return
    const dt=Math.max(0,Math.min(.35,(now-previous)/1000))
    previous=now
    if(net){
      const connection=net.connection
      state=connection.state||state
      if(connection.lost && state.players[index].status==='alive')return end('lost')
      if(now-lastSent>=30){
        connection.send(input.sample((now-lastSent)/1000))
        lastSent=now
      }
    }else if(!frozen && dt)step(state,[input.sample(dt)],dt)
    if(!frozen||net)draw(dt)
    if(state.players[index].status!=='alive')return end()
    frame=requestAnimationFrame(tick)
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    if(!ended)end('lost')
  },{once:true})
  draw(0)
  previous=lastSent=performance.now()
  frame=requestAnimationFrame(tick)
  return {dispose(){
    ended=true
    cancelAnimationFrame(frame)
    net?.connection.close()
    window.removeEventListener('resize',resize)
    input.dispose()
    actors.dispose()
    level.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
