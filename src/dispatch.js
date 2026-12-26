import { EXITS } from './map.js'

// Derived only from the current listener, contacts and audible events.
// Ranges below are game metres. An audio cue conveys a side, never coordinates.
export function spatialCue(me,source,yaw,range) {
  if(!source)return null
  const x=source.x-me.x,z=source.z-me.z,distance=Math.hypot(x,z)
  if(!distance || distance>=range)return null
  const pan=(x*Math.cos(yaw)+z*Math.sin(yaw))/distance
  const front=x*Math.sin(yaw)-z*Math.cos(yaw)
  return {pan,proximity:1-distance/range,side:Math.abs(pan)>.52?
    (pan<0?'左侧':'右侧'):front>0?'前方':'身后'}
}

export function dispatch() {
  let nextStep=0,lastStep=-1,stepSide='',opening=true,approach=true,late=true
  return (game,index,yaw,footfalls)=>{
    const p=game.players[index],t=game.time
    let step=null,line=''
    if(t>=nextStep) {
      for(const foot of footfalls) {
        const cue=spatialCue(p,foot,yaw,14)
        if(cue && (!step || cue.proximity>step.proximity))step=cue
      }
      if(step){
        nextStep=t+.112
        lastStep=t
        stepSide=step.side
      }
    }
    const nearExit=Math.hypot(p.x-EXITS[index].x,p.z-EXITS[index].z)
    if(opening) {
      opening=false
      if(game.players.length===1 && t<1)line='引航台 · 涨潮前带货到对岸'
    }
    if(approach && p.bag.length && nearExit<18) {
      approach=false
      if(!p.inExit)line='引航台 · 进绿圈，守住三秒'
    }
    if(late && game.left<=30) {
      late=false
      if(!p.inExit)line=p.bag.length?'引航台 · 最后半分钟':'引航台 · 先装一件货'
    }
    return {step,footHint:t-lastStep<.58?stepSide+'脚步':'',line}
  }
}
