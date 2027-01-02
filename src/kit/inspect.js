import * as T from 'three'
import { $, show, hide, icon } from '../ui.js'
import { chooseGraphics, frameGate, sceneScale } from '../quality.js'
import { profile } from '../profile.js'
import { loadStudio } from '../models.js'
import { loadFinish, portFinish } from '../finish.js'
import { studioLight } from './studio-light.js'
import { studio } from './studio.js'
import { models, order } from './catalog.js'
import './inspect.css'

export async function inspect(onConfigure) {
  const modal=$('modal')
  const abort=new AbortController()
  let canceled=false,renderer,stage,frame,observer,gate,polish
  const clean=()=>{
    canceled=true
    abort.abort()
    observer?.disconnect()
    clearTimeout(polish)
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
    const [parts,light]=await Promise.all([loadStudio(),studioLight()])
    const release=()=>{
      light.painter?.dispose()
      light.sky?.close()
      light.probe?.dispose()
      for(const piece of Object.values(parts))piece.dispose()
    }
    if(canceled)return release()
    const {context,canvas,low,software:cpu,compat}=await chooseGraphics(profile.quality)
    if(canceled){
      context.getExtension('WEBGL_lose_context')?.loseContext()
      return release()
    }
    const software=cpu||compat
    const fine=!software && !low && profile.quality==='high'
    const limit=fine?context.getParameter(context.MAX_RENDERBUFFER_SIZE):undefined
    gate=frameGate(context,software)
    renderer=new T.WebGLRenderer({canvas,context})
    if(!software && !low){
      const pack=await loadFinish(abort.signal)
      if(canceled)return release()
      light.finish=portFinish(pack,context)
    }
    if(software && light.probe){
      try{
        const {prepareStudio}=await import('../software/studio.js')
        if(canceled)return release()
        light.painter=prepareStudio(parts,light.probe)
      }catch{ /* Use the original WebGL scene if the adapter cannot start WASM. */ }
      if(canceled)return release()
    }
    stage=studio(renderer,parts,low,profile.weapon,light)
    modal.classList.add('armory')
    show('装备检视',`
      <div id="studio"></div>
      <div class="selection" role="group" aria-label="选择装备">
        ${order.map(i=>'<button data-model="'+i+'">'+models[i].name+'</button>').join('')}
      </div>
      <div class="caption"><strong id="unitLabel"></strong><span id="gearNote"></span></div>
      <div class="inspect-bar">
        <span>${icon('RotateCw')} 拖动旋转</span>
        <button id="zoomOut" aria-label="缩小">−</button>
        <button id="zoomIn" aria-label="放大">+</button>
        <button id="resetView">复位</button>
        <button id="raise" aria-pressed="false">举枪</button>
        <button id="swap">换弹</button>
        <button id="fitGun" hidden>去配装</button>
      </div>`,close)
    const host=$('studio'),raise=$('raise'),fitGun=$('fitGun')
    canvas.tabIndex=0
    canvas.setAttribute('aria-label','装备模型，方向键旋转，加减键缩放')
    host.append(canvas)
    let aspect=1,last=0,drag,clock=0,equipment,layout
    let dirty=true,animate=0,painting=false,refine=false
    function schedule(){
      if(!frame && !painting && !canceled)frame=requestAnimationFrame(tick)
    }
    function refresh(duration=0){
      clearTimeout(polish)
      refine=false
      dirty=true
      animate=Math.max(animate,duration)
      schedule()
    }
    const resize=()=>{
      const w=host.clientWidth,h=host.clientHeight
      if(!w || !h)return
      aspect=w/h
      const rect=q=>modal.querySelector(q).getBoundingClientRect()
      const frame=host.getBoundingClientRect()
      const upper=Math.max(rect('.selection').bottom,rect('h2').bottom)
      const lower=Math.min(rect('.caption').top,rect('.inspect-bar').top)
      const top=(upper-frame.top)/h,bottom=(frame.bottom-lower)/h
      const cap=software?(profile.quality==='auto'?1056:low?840:1200):low?920:1750
      const ratio=fine?sceneScale(w,h,devicePixelRatio,{fine},limit):
        Math.min(devicePixelRatio,1.6,cap/Math.max(w,h))
      const next=[w,h,ratio,top,bottom]
      if(next.every((v,i)=>v===layout?.[i]))return
      stage.fit(top,bottom)
      if(ratio!==layout?.[2])renderer.setPixelRatio(ratio)
      if(w!==layout?.[0] || h!==layout?.[1])renderer.setSize(w,h)
      layout=next
      refresh()
    }
    resize()
    observer=new ResizeObserver(resize)
    observer.observe(host)
    for(const item of modal.querySelectorAll('.selection,.caption,.inspect-bar'))observer.observe(item)
    const select=i=>{
      equipment=models[i].name
      host.setAttribute('aria-busy','true')
      for(const b of modal.querySelectorAll('[data-model]'))b.setAttribute('aria-pressed',Number(b.dataset.model)===i)
      $('unitLabel').textContent=models[i].name
      $('gearNote').textContent=models[i].note
      stage.select(i)
      raise.hidden=!!stage.weaponId
      raise.setAttribute('aria-pressed',false)
      fitGun.hidden=!stage.weaponId || !onConfigure
      fitGun.setAttribute('aria-label','去配装 · '+models[i].name)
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
    $('swap').onclick=()=>refresh(stage.reload()+.36)
    fitGun.onclick=()=>{
      const id=stage.weaponId
      if(!id || !onConfigure)return
      close()
      onConfigure(id)
    }
    canvas.onpointerdown=e=>{
      clearTimeout(polish)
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
    canvas.onlostpointercapture=()=>{drag=null;refresh()}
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
    async function tick(now){
      if(canceled)return
      frame=0
      if(!gate.ready())return schedule()
      // Render only the newest pose. Allow input to keep changing while
      // a frame is in flight, and refine that exact pose once it settles.
      const dt=last && !refine?Math.max(0,Math.min(.21,(now-last)*.001)):0
      last=now
      clock+=dt
      painting=true
      dirty=false
      animate=Math.max(0,animate-dt)
      const pass=!stage.progressive || refine?'still':drag || animate>0?'motion':'preview'
      const drawn=await stage.draw(clock,dt,aspect,pass)
      painting=false
      if(canceled)return
      if(drawn){
        gate.submitted()
        if(host.getAttribute('aria-busy')==='true'){
          canvas.setAttribute('aria-label',equipment+'装备模型，方向键旋转，加减键缩放')
          host.setAttribute('aria-busy','false')
        }
      }
      if(!software || dirty || animate>0)schedule()
      else if(pass!=='still' && !drag && stage.progressive){
        polish=setTimeout(()=>{refine=true;schedule()},180)
      }else last=0
    }
  } catch(error) {
    if(canceled)return
    clean()
    show('无法显示装备','<p>请检查网络和 WebGL 2 支持，然后重试。</p>')
  }
}
