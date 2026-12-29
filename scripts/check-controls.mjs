// Exercise mixed inputs in isolation so slow rendering cannot mask a
// missed edge. Keep the same HUD, bindings and pointer captures as a raid.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0]+'tests/hud.html')
  await page.evaluate(async()=>{
    const {controls}=await import('/src/controls.js')
    window.layout('entry',true)
    const surface=document.createElement('canvas')
    surface.id='world'
    document.getElementById('field').prepend(surface)
    window.triggerIds=new Set()
    document.getElementById('pad').addEventListener('pointerdown',e=>{window.padId=e.pointerId})
    const trigger=document.querySelector('[data-input=fire]')
    trigger.addEventListener('pointerdown',e=>window.triggerIds.add(e.pointerId))
    surface.addEventListener('gotpointercapture',e=>window.triggerIds.delete(e.pointerId))
    window.presses=0
    window.lifts=[]
    window.input=controls(surface,{yaw:0,pitch:0,weapon:'ar'},()=>{},()=>{},{third:false},(at,released)=>{
      if(released)window.lifts.push(at)
      else window.presses++
    })
  })
  const read=()=>page.evaluate(()=>window.input.sample(0))
  const results={}
  // A touch used to look around must not synthesize a shot on release.
  await page.touchscreen.tap(422,171)
  const look=await read()
  results.look=!look.fire&&!look.trigger
  const session=await page.context().newCDPSession(page)
  const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  // During a quick double swap the previous icon may be replaced
  // between pressing its silhouette and lifting on the same button.
  const shape=await page.locator('#gunShape svg').boundingBox()
  assert.ok(shape)
  const swap={id:7,x:shape.x+shape.width/2,y:shape.y+shape.height/2}
  await touch('touchStart',[swap])
  await page.evaluate(()=>{
    const shape=document.getElementById('gunShape')
    shape.replaceChildren(shape.firstChild.cloneNode(true))
  })
  await touch('touchEnd',[])
  const one=await read()
  await touch('touchStart',[swap])
  await touch('touchEnd',[])
  const two=await read()
  results.refreshedWeapon=one.weapon==='smg' && two.weapon==='sr'
  await page.evaluate(()=>window.input.reset())
  const pos=await page.locator('[data-input=fire]').boundingBox()
  const a={id:1,x:pos.x+.27*pos.width,y:pos.y+.5*pos.height},b={...a,id:2,x:pos.x+.73*pos.width}
  await touch('touchStart',[a])
  const first=await read()
  await touch('touchStart',[a,b])
  const second=await read()
  results.touchEdge=await page.evaluate(()=>window.presses===1)
  // Transfer one pointer out of the button while the other remains.
  await page.evaluate(()=>{
    const first=[...window.triggerIds][0]
    document.getElementById('world').setPointerCapture(first)
  })
  await touch('touchMove',[{...a,x:a.x-9},{...b,y:b.y+4}])
  const count=await page.evaluate(()=>window.triggerIds.size)
  const remaining=await read()
  await touch('touchEnd',[])
  const last=await read()
  results.touchUp=await page.evaluate(()=>window.lifts.length===1 && window.lifts[0]>0)
  results.sameKey=count===1&&first.fire&&first.trigger&&second.fire&&!second.trigger&&remaining.fire&&!remaining.trigger&&!last.fire
  await touch('touchStart',[a])
  const beforeCancel=await read()
  await touch('touchCancel',[])
  const cancelled=await read()
  results.noCancelledShot=await page.evaluate(()=>window.lifts.length===1)
  results.cancel=beforeCancel.fire&&beforeCancel.trigger&&!cancelled.fire&&!cancelled.trigger
  // An off-centre press already has direction. A second touch over
  // the stick cannot steal the first thumb, even while firing.
  const pad=page.locator('#pad'),nub=page.locator('#nub')
  const center=async()=>{
    const r=await pad.boundingBox()
    return {id:3,x:r.x+r.width/2,y:r.y+r.height/2}
  }
  const home=await center()
  const rim={...home,y:home.y-41}
  await touch('touchStart',[rim])
  const run=await read(),base=await pad.boundingBox(),dot=await nub.boundingBox()
  results.edgeStart=run.sprint&&run.forward>.99&&Math.abs(run.right)<.01&&dot.y>base.y&&dot.y<base.y+6
  const spare={...home,id:4,x:home.x+27}
  await touch('touchStart',[rim,spare])
  await touch('touchMove',[rim,{...spare,x:spare.x+6}])
  const original=await read()
  results.firstThumb=original.sprint&&original.forward>.99&&Math.abs(original.right)<.01
  await touch('touchCancel',[])
  const up=await read()
  results.noDrift=!up.forward&&!up.right&&!up.sprint
  // Take capture away before the next move. The old pointer must no
  // longer move the player when its coordinates change.
  await touch('touchStart',[rim])
  await touch('touchMove',[{...rim,y:rim.y-2}])
  await page.evaluate(()=>{
    const pad=document.getElementById('pad')
    if(!pad.hasPointerCapture(window.padId))throw Error('pad has no capture')
    document.getElementById('world').setPointerCapture(window.padId)
  })
  await touch('touchMove',[{...rim,x:rim.x-15}])
  const transferred=await read()
  results.releaseStick=!transferred.sprint&&!transferred.forward&&!transferred.right
  await touch('touchEnd',[])
  await touch('touchStart',[home])
  const drift={...home,x:home.x+2,y:home.y-2}
  await touch('touchMove',[drift])
  const dead=await read()
  results.stillCentre=!dead.forward&&!dead.right
  const walk={...home,x:home.x-20}
  await touch('touchMove',[walk])
  const partial=await read()
  results.analog=!partial.sprint&&partial.right<-.4&&partial.right>-.6&&Math.abs(partial.forward)<.01
  await touch('touchStart',[walk,a])
  const movingShot=await read()
  results.movingShot=movingShot.right<-.4&&movingShot.trigger&&movingShot.fire
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>innerWidth===390&&matchMedia('(orientation:portrait)').matches)
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const rotated=await read()
  results.rotate=!rotated.fire&&!rotated.forward&&!rotated.right&&!rotated.sprint
  await touch('touchCancel',[])
  const next=await center()
  await touch('touchStart',[{...next,y:next.y+39}])
  const reverse=await read()
  await touch('touchEnd',[])
  const rest=await read()
  results.portraitStick=reverse.forward<-.99&&reverse.sprint&&!rest.forward&&!rest.right&&!rest.sprint
  await page.setViewportSize({width:844,height:390})
  await page.waitForFunction(()=>innerWidth===844)
  // This browser has a touchscreen and a keyboard. Looking before the first
  // shot must also work here, without stealing browser shortcuts.
  await page.keyboard.press('Control+f')
  await page.keyboard.press('Meta+f')
  await page.keyboard.press('Alt+f')
  results.shortcuts=await page.evaluate(()=>document.pointerLockElement===null)
  await page.mouse.move(360,154)
  await page.keyboard.press('f')
  await page.waitForFunction(()=>document.pointerLockElement===document.getElementById('world'))
  const locked=await read()
  await page.mouse.move(476,186,{steps:5})
  const turned=await read()
  results.freeLook=!locked.fire&&!locked.trigger&&!locked.ads&&!turned.fire&&!turned.trigger&&
    turned.yaw!==locked.yaw&&turned.pitch!==locked.pitch
  await page.evaluate(()=>document.exitPointerLock())
  await page.waitForFunction(()=>document.pointerLockElement===null)
  const releases=await page.evaluate(()=>window.lifts.length)
  const start=await page.evaluate(()=>window.presses)
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  const held=await read()
  await page.mouse.move(422,171)
  await page.mouse.click(422,171,{button:'middle'})
  const middle=await read()
  await page.mouse.down({button:'right'})
  await page.mouse.down()
  const chord=await read()
  await page.mouse.up()
  const mouseUp=await read()
  await page.mouse.up({button:'right'})
  const rightUp=await read()
  results.keepHolding=(await page.evaluate(()=>window.lifts.length))===releases
  await page.keyboard.up('Space')
  results.chord=held.fire&&held.trigger&&middle.fire&&chord.ads&&!chord.trigger&&
    mouseUp.ads&&mouseUp.fire&&!rightUp.ads&&rightUp.fire&&!(await read()).fire
  await page.keyboard.press('Space')
  results.releaseEdge=(await page.evaluate(()=>window.lifts.length))===releases+2
  results.triggerEdge=(await page.evaluate(()=>window.presses))===start+2
  const quick=await read(),after=await read()
  results.tap=!!quick.trigger&&!quick.fire&&!after.trigger&&!after.fire
  await page.keyboard.down('Space')
  await page.keyboard.down('w')
  await page.evaluate(()=>window.input.reset())
  const reset=await read()
  results.reset=!reset.fire&&!reset.trigger&&!reset.ads&&!reset.forward
  await page.evaluate(()=>window.input.dispose())
  await page.keyboard.up('Space')
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  results.dispose=!(await read()).trigger
  console.log(results)
  assert.deepEqual(errors,[])
  for(const [name,ok] of Object.entries(results))assert.ok(ok,name)
}finally{await browser?.close();await server.close()}
