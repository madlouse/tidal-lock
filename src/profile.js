import { weapon } from './weapons.js'
import { difficulty } from './challenge.js'

const KEY=globalThis.document?.documentElement?.hasAttribute('data-local-test')
  ?'tidal-lock-local-check-1':'tidal-lock-1'
const defaults=()=>({volume:true,sensitivity:100,quality:'auto',weapon:'ar',difficulty:'standard',third:false,side:1,history:[],stock:[],matches:0,wins:0,kills:0})
export function load(storage){
  const d=defaults()
  try{
    const p=JSON.parse(storage().getItem(KEY))
    if(p && Array.isArray(p.history) && Array.isArray(p.stock) && Number.isFinite(p.matches)) return {
      ...d,...p,difficulty:difficulty(p.difficulty),weapon:weapon(p.weapon).id,
      third:p.third===true,side:p.side===-1?-1:1,
    }
  } catch { /* private browsing or corrupt data */ }
  return d
}
export const profile=load(()=>localStorage)
export function save(){
  try{localStorage.setItem(KEY,JSON.stringify(profile));return true}catch{return false}
}
export function record(p,player,online,time){
  const win=player.status==='escaped'
  if(win) {
    p.wins++
    for(const item of player.bag){
      const found=p.stock.find(s=>s.name===item.name)
      if(found) found.count++
      else p.stock.push({...item,count:1})
    }
  }
  p.kills+=player.kills
  p.matches++
  p.history.unshift({status:player.status,time,kills:player.kills,value:win?player.value:0,online,date:Date.now()})
  p.history=p.history.slice(0,30)
}
export const worth=()=>profile.stock.reduce((a,v)=>a+v.value*v.count,0)
export const fmt=n=>Number(n).toLocaleString('en-US')
export const clock=n=>[Math.floor(n/60),Math.floor(n)%60].map(i=>String(i).padStart(2,'0')).join(':')
export function escapeHTML(s){
  const t=document.createElement('span')
  t.textContent=String(s)
  return t.innerHTML
}
export const labels={escaped:'撤离成功',dead:'行动阵亡',abandoned:'放弃行动',timeout:'行动超时',lost:'连接中断'}
export function inventory(list){
  return '<section>'+list.map(it=>'<div class="entry"><span class="'+(['rare','legendary','epic'].includes(it.rarity)?it.rarity:'')+'">'+escapeHTML(it.name)+(it.count?' × '+fmt(it.count):'')+'</span><b class="credits">'+fmt(it.value*(it.count||1))+'</b></div>').join('')+'</section>'
}
