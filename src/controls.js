import { $, toast, touchControls } from './ui.js'
import { profile, save } from './profile.js'
import { SLOTS } from './weapons.js'
import { recoverAudio } from './audio.js'

export function controls(canvas,player,menu,bag,trial,onTrigger){
  const abort=new AbortController()
  const on=(obj,name,fn)=>obj.addEventListener(name,fn,{signal:abort.signal})
  // Remember the owner of each press. Releasing a mouse button must
  // not release Space or a second finger holding the same control.
  const down=new Map(),pulse=new Set(),contacts=new Map()
  function held(key){
    for(const value of down.values())if(value===key)return true
    return false
  }
  // A headset change or call need not blur the page. A touch release
  // can restore audio even if a touch control suppresses its click.
  on(window,'pointerup',recoverAudio)
  on(window,'keydown',recoverAudio)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const view={yaw:player.yaw,pitch:player.pitch,third:trial?.third??profile.third,side:profile.side,reduced:reduced.matches}
  on(reduced,'change',()=>{view.reduced=reduced.matches})
  let id=player.weapon,requested,slot=SLOTS.indexOf(id),wheel=-Infinity
  function select(i){
    slot=(i+SLOTS.length)%SLOTS.length
    requested=SLOTS[slot]
  }
  function camera(switchSide=false){
    if(switchSide){
      view.third=true
      view.side=-view.side
    }else view.third=!view.third
    if(trial)return
    profile.third=view.third
    profile.side=view.side
    save()
  }
  let aim=false,drag,stick,forward=0,right=0
  const touch=touchControls()
  $('field').classList.toggle('touch',touch)
  const updateAim=(x,y,isTouch=false,keyboard=false)=>{
    if(!x && !y)return
    const {yaw,pitch}=view
    const zoomScale=id==='sr'?.245:id==='smg'?.65:.52
    const scale=((held('ads')||aim) ? zoomScale : 1)*profile.sensitivity*.000023*(isTouch?1.8:1)
    view.yaw+=x*scale
    view.yaw=Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw))
    view.pitch=Math.max(-1.39,Math.min(1.39,view.pitch-y*scale))
    // The optional local probe pairs an accepted input with its submitted
    // frame by sequence only. Do not record pointer paths or aim angles.
    if(canvas.onTurn && (yaw!==view.yaw || pitch!==view.pitch)){
      view.turn=(view.turn||0)+1
      canvas.onTurn(view.turn,keyboard)
    }
  }
  const keymap={KeyE:'search',KeyR:'reload',KeyQ:'heal',Space:'fire'}
  function press(owner,key){
    const edge=!held(key)
    if(edge && ['reload','heal','fire'].includes(key))pulse.add(key)
    down.set(owner,key)
    if(edge && key==='fire')onTrigger?.()
  }
  const pad=$('pad'),nub=$('nub')
  function centreStick(){
    stick=null
    forward=right=0
    nub.style.transform=''
    pad.classList.remove('outer')
  }
  function steer(e){
    const x=e.clientX-stick.x,y=e.clientY-stick.y
    // Ignore small shifts at rest, then map the usable radius continuously.
    // Keep the cap inside the ring even on the smallest layout.
    const d=Math.hypot(x,y),gain=Math.min(1,Math.max(0,(d-4)/32))
    right=gain*x/Math.max(d,1)
    forward=-gain*y/Math.max(d,1)
    pad.classList.toggle('outer',gain>.93)
    nub.style.transform='translate('+right*stick.travel+'px,'+(-forward*stick.travel)+'px)'
  }
  const reset=()=>{
    down.clear()
    contacts.clear()
    canvas.classList.remove('tracking','keyAim')
    pulse.clear()
    drag=null
    centreStick()
    aim=false
    requested=undefined
    slot=SLOTS.indexOf(id)
    $('aimBtn').classList.remove('selected')
  }
  on(window,'keydown',e=>{
    if($('modal').open)return
    if(['Tab','Escape','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape')return menu()
    if(e.code==='Tab')return bag()
    // Enter free look without also spending a round or starting the trial.
    // A hybrid laptop may report touch even with a keyboard and mouse.
    if(e.code==='KeyF'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)return lock(true)
    if(e.code==='KeyV')return camera()
    if(e.code==='KeyX')return camera(true)
    if(/^Digit[123]$/.test(e.code))return select(Number(e.code.at(-1))-1)
    // Keep the parked pointer off the target during keyboard fire and
    // look. The next deliberate mouse motion restores it without a click.
    if(e.code==='Space'||e.code.startsWith('Arrow'))canvas.classList.add('keyAim')
    press(e.code,keymap[e.code]||e.code)
  })
  on(window,'keyup',e=>down.delete(e.code))
  on(canvas,'wheel',e=>{
    e.preventDefault()
    if(!$('modal').open && e.deltaY && e.timeStamp-wheel>125){
      wheel=e.timeStamp
      select(slot+Math.sign(e.deltaY))
    }
  })
  // A pan or a second finger can suppress the compatibility click. Handle
  // release on the original button and send one ordinary click through
  // the existing audio, mouse, keyboard and accessibility path.
  function button(id,activate){
    const el=$(id),scrollable=id==='resume'
    on(el,'click',activate)
    const listen=(name,fn)=>el.addEventListener(name,fn,{passive:false,signal:abort.signal})
    listen('touchstart',e=>{
      if(!scrollable && e.cancelable)e.preventDefault()
      const {identifier,clientX:x,clientY:y}=e.changedTouches[0]
      if(!contacts.has(el))contacts.set(el,{identifier,x,y})
    })
    // Swiping through a long sheet must not resume play, even if the
    // finger comes back to the button before lifting.
    const moved=(finger,start)=>Math.hypot(finger.clientX-start.x,finger.clientY-start.y)>12
    if(scrollable)on(el,'touchmove',e=>{
      const start=contacts.get(el)
      if(!start)return
      for(const finger of e.changedTouches){
        if(finger.identifier===start.identifier && moved(finger,start))contacts.delete(el)
      }
    })
    listen('touchend',e=>{
      if(e.cancelable)e.preventDefault()
      const start=contacts.get(el)
      if(!start)return
      for(const finger of e.changedTouches){
        if(finger.identifier!==start.identifier)continue
        contacts.delete(el)
        if(scrollable && moved(finger,start))return
        if(el.contains(document.elementFromPoint(finger.clientX,finger.clientY)))el.click()
      }
    })
    on(el,'touchcancel',()=>contacts.delete(el))
  }
  button('cameraBtn',()=>camera())
  button('sideBtn',()=>camera(true))
  button('weapon',()=>select(slot+1))
  button('bagBtn',bag)
  button('pause',menu)
  on(canvas,'contextmenu',e=>e.preventDefault())
  let explained=false
  function fallback(){
    if(explained||abort.signal.aborted)return
    explained=true
    toast('鼠标未锁定，可按住右键拖动或用方向键转向')
  }
  on(document,'pointerlockerror',fallback)
  function lock(mouse=false){
    if((mouse||!touch) && !document.pointerLockElement){
      if(!canvas.requestPointerLock)return fallback()
      try {canvas.requestPointerLock()?.catch(fallback)}catch{fallback()}
    }
  }
  on(canvas,'mousedown',e=>{
    if(!e.sourceCapabilities?.firesTouchEvents){
      if(e.button===2){
        canvas.classList.add('tracking')
        press('right','ads')
      }
      if(e.button===0){press('left','fire');if(!abort.signal.aborted)lock(true)}
    }
  })
  on(window,'mouseup',e=>{
    if(e.button===0)down.delete('left')
    if(e.button===2){
      canvas.classList.remove('tracking')
      down.delete('right')
    }
  })
  on(window,'pointercancel',e=>{
    if(e.pointerType!=='mouse')return
    canvas.classList.remove('tracking')
    down.delete('right')
    down.delete('left')
  })
  let locked=false
  on(document,'pointerlockchange',()=>{
    const hadLock=locked
    locked=document.pointerLockElement===canvas
    if(hadLock&&!locked&&!$('modal').open)menu()
  })
  on(canvas,'pointerdown',e=>{
    // Suppress compatibility mouse events even if sourceCapabilities
    // isn't supported. A tap on the view only orients the camera.
    if(e.pointerType!=='mouse')e.preventDefault()
    if(!document.pointerLockElement && !drag)drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  on(document,'mousemove',e=>{
    if(document.pointerLockElement===canvas)updateAim(e.movementX,e.movementY)
    else if((e.movementX||e.movementY) && canvas.classList.contains('keyAim'))canvas.classList.remove('keyAim')
  })
  on(window,'pointermove',e=>{
    if(drag?.id===e.pointerId && !document.pointerLockElement){
      updateAim(e.clientX-drag.x,e.clientY-drag.y,e.pointerType!=='mouse')
      drag.x=e.clientX
      drag.y=e.clientY
    }
    if(stick?.id===e.pointerId)steer(e)
  })
  // A pointer can be retargeted before the browser actually grants
  // capture. The original button then sees neither lost capture nor up.
  const release=e=>{
    down.delete(e.pointerId)
    if(e.pointerId===drag?.id)drag=null
    if(e.pointerId===stick?.id)centreStick()
  }
  for(const name of ['pointerup','pointercancel'])on(window,name,release)
  on(window,'gotpointercapture',e=>{
    const key=down.get(e.pointerId)
    if((key && key!==e.target.dataset?.input) || (e.pointerId===stick?.id && e.target!==pad))release(e)
  })
  on(pad,'pointerdown',e=>{
    e.preventDefault()
    if(stick)return
    pad.setPointerCapture(e.pointerId)
    const b=pad.getBoundingClientRect()
    const travel=Math.max(0,(b.width-nub.offsetWidth)/2-3)
    stick={id:e.pointerId,x:b.x+b.width/2,y:b.y+b.height/2,travel}
    steer(e)
  })
  on(pad,'lostpointercapture',release)
  // A rotation moves the controls under held fingers. Clear their old
  // inputs even on a browser that does not emit pointercancel.
  if(touch)on(matchMedia('(orientation:portrait)'),'change',()=>{
    contacts.clear()
    for(const key of down.keys())if(typeof key==='number')down.delete(key)
    drag=null
    centreStick()
  })
  for(const el of document.querySelectorAll('[data-input]')){
    const key=el.dataset.input
    on(el,'pointerdown',e=>{
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      if(key==='ads'){
        aim=!aim
        el.classList.toggle('selected',aim)
      }else{
        if(key==='fire' && !drag)drag={id:e.pointerId,x:e.clientX,y:e.clientY}
        press(e.pointerId,key)
      }
    })
    on(el,'lostpointercapture',release)
  }
  on(window,'blur',()=>{reset();if(!$('modal').open)menu()})
  on(document,'visibilitychange',()=>{if(document.hidden){reset();if(!$('modal').open)menu()}})
  const axis=(a,b)=>Number(held(a))-Number(held(b))
  const active=k=>held(k)||pulse.has(k)
  return {view,reset,lock,equip(value){id=value},
    bindResume(resume){button('resume',resume)},
    sample(dt){
      if(dt)updateAim(axis('ArrowRight','ArrowLeft')*dt*790,axis('ArrowDown','ArrowUp')*dt*500,false,true)
      const input={yaw:view.yaw,pitch:view.pitch,forward:axis('KeyW','KeyS')+forward,right:axis('KeyD','KeyA')+right,
        sprint:held('ShiftLeft')||held('ShiftRight')||Math.hypot(forward,right)>.93,
        fire:held('fire'),ads:held('ads')||aim,heal:active('heal'),search:held('search'),reload:active('reload')}
      if(requested){input.weapon=requested;requested=undefined}
      if(pulse.has('fire'))input.trigger=true
      pulse.clear()
      return input
    },
    dispose(){abort.abort();if(document.pointerLockElement===canvas)document.exitPointerLock()}
  }
}
