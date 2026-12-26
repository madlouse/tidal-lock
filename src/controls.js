import { $, toast } from './ui.js'
import { profile } from './profile.js'

export function controls(canvas,player,menu,bag){
  const abort=new AbortController()
  const on=(obj,name,fn)=>obj.addEventListener(name,fn,{signal:abort.signal})
  const keys=new Set(),pulse=new Set()
  const view={yaw:player.yaw,pitch:player.pitch}
  let aim=false,drag,stick,forward=0,right=0
  const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
  $('field').classList.toggle('touch',touch)
  const updateAim=(x,y,isTouch=false)=>{
    const scale=((keys.has('ads')||aim) ? .52 : 1)*profile.sensitivity*.000023*(isTouch?1.8:1)
    view.yaw+=x*scale
    view.yaw=Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw))
    view.pitch=Math.max(-1.39,Math.min(1.39,view.pitch-y*scale))
  }
  const keymap={KeyE:'search',KeyR:'reload',KeyQ:'heal',Space:'fire'}
  function press(key){
    keys.add(key)
    if(['reload','heal','fire'].includes(key))pulse.add(key)
  }
  const reset=()=>{
    keys.clear()
    pulse.clear()
    drag=stick=null
    forward=right=0
    aim=false
    $('nub').style.transform=''
    $('aimBtn').classList.remove('selected')
  }
  on(window,'keydown',e=>{
    if($('modal').open)return
    if(['Tab','Escape','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape')return menu()
    if(e.code==='Tab')return bag()
    press(keymap[e.code]||e.code)
  })
  on(window,'keyup',e=>keys.delete(keymap[e.code]||e.code))
  on(canvas,'contextmenu',e=>e.preventDefault())
  let explained=false
  function fallback(){
    if(explained||abort.signal.aborted)return
    explained=true
    toast('鼠标未锁定，可按住拖动或用方向键转向')
  }
  on(document,'pointerlockerror',fallback)
  function lock(){
    if(!touch && !document.pointerLockElement){
      if(!canvas.requestPointerLock)return fallback()
      try {canvas.requestPointerLock()?.catch(fallback)}catch{fallback()}
    }
  }
  on(canvas,'mousedown',e=>{
    if(!e.sourceCapabilities?.firesTouchEvents){
      if(e.button===2)keys.add('ads')
      if(e.button===0){press('fire');lock()}
    }
  })
  on(window,'mouseup',e=>keys.delete(e.button===2?'ads':'fire'))
  let locked=false
  on(document,'pointerlockchange',()=>{
    const hadLock=locked
    locked=document.pointerLockElement===canvas
    if(hadLock&&!locked&&!$('modal').open)menu()
  })
  on(canvas,'pointerdown',e=>{
    if(!document.pointerLockElement && !drag)drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  on(document,'mousemove',e=>{
    if(document.pointerLockElement===canvas)updateAim(e.movementX,e.movementY)
  })
  on(window,'pointermove',e=>{
    if(drag?.id===e.pointerId && !document.pointerLockElement){
      updateAim(e.clientX-drag.x,e.clientY-drag.y,e.pointerType!=='mouse')
      drag.x=e.clientX
      drag.y=e.clientY
    }
    if(stick?.id===e.pointerId){
      const x=e.clientX-stick.x,y=e.clientY-stick.y
      const scale=Math.max(36,Math.hypot(x,y))
      right=x/scale;forward=-y/scale
      $('nub').style.transform='translate('+right*36+'px,'+(-forward*36)+'px)'
    }
  })
  for(const name of ['pointerup','pointercancel'])on(window,name,e=>{
    if(e.pointerId===drag?.id)drag=null
    if(e.pointerId===stick?.id){
      stick=null
      forward=right=0
      $('nub').style.transform=''
    }
  })
  on($('pad'),'pointerdown',e=>{
    const b=e.currentTarget.getBoundingClientRect()
    stick={id:e.pointerId,x:b.x+b.width/2,y:b.y+b.height/2}
  })
  for(const el of document.querySelectorAll('[data-input]')){
    const key=el.dataset.input
    on(el,'pointerdown',e=>{
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      if(key==='ads'){
        aim=!aim
        el.classList.toggle('selected',aim)
      }else press(key)
    })
    for(const name of ['pointerup','pointercancel','lostpointercapture'])on(el,name,()=>keys.delete(key))
  }
  on($('bagBtn'),'click',bag)
  on($('pause'),'click',menu)
  on(window,'blur',()=>{reset();if(!$('modal').open)menu()})
  on(document,'visibilitychange',()=>{if(document.hidden){reset();if(!$('modal').open)menu()}})
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  const active=k=>keys.has(k)||pulse.has(k)
  return {view,reset,lock,
    sample(dt){
      if(dt)updateAim(axis('ArrowRight','ArrowLeft')*dt*790,axis('ArrowDown','ArrowUp')*dt*500)
      const input={...view,forward:axis('KeyW','KeyS')+forward,right:axis('KeyD','KeyA')+right,
        sprint:keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.hypot(forward,right)>.93,
        fire:active('fire'),ads:keys.has('ads')||aim,heal:active('heal'),search:keys.has('search'),reload:active('reload')}
      pulse.clear()
      return input
    },
    dispose(){abort.abort();if(document.pointerLockElement===canvas)document.exitPointerLock()}
  }
}
