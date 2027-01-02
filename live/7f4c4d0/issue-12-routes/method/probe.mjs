export function probe(){
  const by=id=>document.getElementById(id)
  let live,run
  const clock=()=>performance.now(),round=x=>Math.round(x*10)/10
  const signal=(ev)=>{if(!live||!run||ev.repeat)return
    const t=round(clock()-run.start)
    if(ev.type==='mousemove')return
    const code=ev.code||'mouse'+ev.button
    const item={at:t,key:code,action:ev.type,queue:round(clock()-ev.timeStamp),trusted:ev.isTrusted,held:live.dataset.held}
    run.inputs.push(item)
    if((code==='Space'||code==='mouse0')&&ev.type.endsWith('down'))run.pending={item,shot:live.dataset.shot,ammo:Number(by('ammo')?.textContent)}
  }
  for(const e of ['keydown','keyup','mousedown','mouseup'])addEventListener(e,signal,true)
  const ob=new MutationObserver(()=>{
    if(!run||!live||!run.pending)return
    const {item,shot,ammo}=run.pending, t=round(clock()-run.start-item.at)
    if(t>1000||live.dataset.held!==item.held){delete run.pending;return}
    if(Number(by('ammo')?.textContent)<ammo&&item.hud==null)item.hud=t
    if(live.dataset.shot!==shot){item.receipt=t;delete run.pending}
  })
  let last,prev,prior,prevHud
  function loop(){
    const w=by('world'),now=clock()
    if(w&&w!==live&&!by('field').hidden&&by('hp')&&w.framing){
      live=w;prev=now;last=w.framing;prior=0;prevHud=''
      run=window.readings={start:now,date:new Date().toISOString(),dataset:{...w.dataset},buffer:[w.width,w.height],inputs:[],gaps:[],events:[],sizes:[],hidden:0,frames:0}
      ob.disconnect();ob.observe(w,{attributes:true,attributeFilter:['data-shot']});ob.observe(by('ammo'),{childList:true,subtree:true,characterData:true})
    }
    if(w&&live===w&&!by('field').hidden&&!by('modal').open){
      run.frames++
      if(document.hidden)run.hidden++
      const t=round(now-run.start)
      if(w.framing!==last){last=w.framing;run.gaps.push([t,round(now-prev)]);prev=now}
      if(by('hint')?.textContent?.includes('撤离中')){
        const extent=by('meter')?.style.width
        if(extent && run.exitFrames?.at(-1)?.[1]!==extent)(run.exitFrames??=[]).push([t,extent])
      }
      if(now-prior>55){
        prior=now
        if(w.width!==(run.sizes.at(-1)||[])[1])run.sizes.push([t,w.width,w.height])
        const details=['hp','distance','bagCount','value','ammo','cameraLabel','message','contact','hint','hitText','identify','meds'].map(id=>{let n=by(id);return n&&!n.hidden?n.textContent:''})
        details.push(w.dataset.camera,w.dataset.weapon,document.pointerLockElement===w)
        const state=details.join('|')
        if(state!==prevHud){run.events.push([t,...details]);prevHud=state}
      }
    }else if(live&&(!w||by('field').hidden)){ob.disconnect();live=null}
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
