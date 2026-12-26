import * as T from 'three'
import { $, show, hide, icon } from '../ui.js'
import { graphics, frameGate } from '../quality.js'
import { profile } from '../profile.js'
import { loadStudio } from '../models.js'
import { studio } from './studio.js'
import './inspect.css'

const names=['回收员','港区守卫','AR-30']
const details=[
  '橙色臂带　/　折叠双目镜　/　琥珀风镜',
  '红色臂带　/　盔前摄像头　/　冷色风镜',
  '自动步枪　/　30 发弹匣　/　反射式瞄具',
]

export async function inspect() {
  const modal=$('modal')
  let canceled=false,renderer,stage,frame,observer,gate
  const clean=()=>{
    canceled=true
    observer?.disconnect()
    cancelAnimationFrame(frame)
    gate?.dispose()
    stage?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss()
    // The shared dialog survives close. Release controls, listeners and canvas.
    $('sheet').replaceChildren()
    modal.classList.remove('armory')
  }
  const close=()=>{clean();hide()}
  show('装备检视','<p>正在准备装备…</p>',close)
  try {
    const parts=await loadStudio()
    if(canceled){
      for(const piece of Object.values(parts))piece.dispose()
      return
    }
    const {context,canvas,low,software}=graphics(profile.quality)
    gate=frameGate(context,software)
    renderer=new T.WebGLRenderer({canvas,context})
    stage=studio(renderer,parts,low)
    modal.classList.add('armory')
    show('装备检视',`
      <div id="studio"></div>
      <div class="selection" role="group" aria-label="选择装备">
        ${names.map((name,i)=>'<button data-model="'+i+'">'+name+'</button>').join('')}
      </div>
      <div class="caption"><strong id="unitLabel"></strong><span id="gearNote"></span></div>
      <div class="inspect-bar">
        <span>${icon('RotateCw')} 拖动旋转</span>
        <button id="zoomOut" aria-label="缩小">−</button>
        <button id="zoomIn" aria-label="放大">+</button>
        <button id="resetView">复位</button>
        <button id="raise" aria-pressed="false">举枪</button>
        <button id="swap">换弹</button>
      </div>`,close)
    const host=$('studio'),raise=$('raise')
    canvas.tabIndex=0
    canvas.setAttribute('aria-label','装备模型，方向键旋转，加减键缩放')
    host.append(canvas)
    let aspect=1,last=0,drag,clock=0
    let dirty=true,animate=0
    function refresh(duration=0){
      dirty=true
      animate=Math.max(animate,duration)
      if(!frame && !canceled)frame=requestAnimationFrame(tick)
    }
    const resize=()=>{
      const w=host.clientWidth,h=host.clientHeight
      aspect=w/h
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,(low?920:1750)/Math.max(w,h)))
      renderer.setSize(w,h)
      refresh()
    }
    resize()
    observer=new ResizeObserver(resize)
    observer.observe(host)
    const select=i=>{
      for(const b of modal.querySelectorAll('[data-model]'))b.setAttribute('aria-pressed',Number(b.dataset.model)===i)
      $('unitLabel').textContent=names[i]
      $('gearNote').textContent=details[i]
      raise.hidden=i===2
      raise.setAttribute('aria-pressed',false)
      stage.select(i)
      animate=0
      refresh()
    }
    for(const b of modal.querySelectorAll('[data-model]'))b.onclick=()=>select(Number(b.dataset.model))
    $('zoomOut').onclick=()=>{stage.magnify(.76);refresh()}
    $('zoomIn').onclick=()=>{stage.magnify(1/.76);refresh()}
    $('resetView').onclick=()=>{stage.reset();refresh(.55);raise.setAttribute('aria-pressed',false)}
    raise.onclick=()=>{
      const aiming=raise.getAttribute('aria-pressed')!=='true'
      stage.aim(aiming)
      refresh(.8)
      raise.setAttribute('aria-pressed',aiming)
    }
    $('swap').onclick=()=>{stage.reload();refresh(1.85)}
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    }
    canvas.onpointermove=e=>{
      if(e.pointerId!==drag?.id)return
      stage.rotate((e.clientX-drag.x)*.008,(e.clientY-drag.y)*.006)
      refresh()
      drag.x=e.clientX
      drag.y=e.clientY
    }
    canvas.onlostpointercapture=()=>{drag=null}
    canvas.onwheel=e=>{e.preventDefault();stage.magnify(e.deltaY<0?1.09:1/1.09);refresh()}
    canvas.onkeydown=e=>{
      if(e.key==='+' || e.key==='=')stage.magnify(1.15)
      else if(e.key==='-')stage.magnify(1/1.15)
      else if(e.key.startsWith('Arrow')) {
        stage.rotate(e.key==='ArrowRight'?.1:e.key==='ArrowLeft'?-.1:0,
          e.key==='ArrowDown'?.1:e.key==='ArrowUp'?-.1:0)
      } else return
      refresh()
      e.preventDefault()
    }
    select(0)
    function tick(now){
      if(canceled)return
      frame=0
      if(gate.ready()){
        const dt=last?Math.max(0,Math.min(.21,(now-last)*.001)):0
        last=now
        clock+=dt
        stage.draw(clock,dt,aspect)
        gate.submitted()
        dirty=false
        animate=Math.max(0,animate-dt)
      }
      // On software adapters a still inspection is a still image. Redraw on
      // every new interaction, and through the end of an action or resize.
      if(!software || dirty || animate>0)frame=requestAnimationFrame(tick)
    }
  } catch(error) {
    if(canceled)return
    clean()
    show('无法显示装备','<p>请检查网络和 WebGL 2 支持，然后重试。</p>')
  }
}
