import { weapon } from './weapons.js'
import { difficulty,LEVELS } from './challenge.js'
import { CAPACITY } from './cargo.js'

const KEY=globalThis.document?.documentElement?.hasAttribute('data-local-test')
  ?'tidal-lock-local-check-1':'tidal-lock-1'
const defaults=()=>({volume:true,sensitivity:100,quality:'auto',weapon:'ar',difficulty:'standard',patrol:true,third:false,side:1,history:[],stock:[],matches:0,wins:0,kills:0})
export const labels={escaped:'撤离成功',dead:'行动阵亡',abandoned:'放弃行动',timeout:'行动超时',lost:'连接中断'}
const amount=n=>Number.isSafeInteger(n) && n>=0?n:0
const validItem=it=>typeof it?.name==='string' && it.name.trim() && it.name.length<=64 &&
  amount(it.value)>0 && it.value<=1e9
const item=it=>({name:it.name,value:it.value,rarity:['rare','legendary','epic'].includes(it.rarity)?it.rarity:'common'})
const cargo=bag=>bag.slice(0,CAPACITY).filter(validItem).map(item)
function receipt(m){
  const row={status:m.status,online:m.online===true,kills:amount(m.kills),value:m.status==='escaped'?amount(m.value):0,
    time:Number.isFinite(m.time)?Math.min(180,Math.max(0,m.time)):0,
    date:amount(m.date)<=8640000000000000?amount(m.date):0}
  // Old ledgers have no manifest. Never manufacture a lost item from the
  // current warehouse or infer the old loadout from today's preferences.
  if(Array.isArray(m.bag) && m.bag.length<=CAPACITY && m.bag.every(validItem)){
    const bag=cargo(m.bag)
    if(m.status!=='escaped' || row.value===bag.reduce((sum,it)=>sum+it.value,0)){
      row.bag=bag
      row.rounds=amount(m.rounds)
      row.hits=Math.min(row.rounds,amount(m.hits))
      row.headshots=Math.min(row.hits,amount(m.headshots))
      row.level=m.online?'standard':difficulty(m.level)
    }
  }
  return row
}

function decode(raw){
  const d=defaults()
  const p=JSON.parse(raw)
  if(!p || typeof p!=='object' || Array.isArray(p))return d
  // Validate the two lists independently. A broken receipt cannot discard
  // a valid stash, block deployment, or enter the stock aggregation loop.
  if(Array.isArray(p.stock))for(const it of p.stock){
    if(!validItem(it) || !amount(it.count) || !Number.isSafeInteger(it.value*it.count))continue
    d.stock.push({...item(it),count:it.count})
  }
  if(Array.isArray(p.history))for(const m of p.history){
    if(typeof m?.status!=='string' || !Object.hasOwn(labels,m.status))continue
    d.history.push(receipt(m))
    if(d.history.length===30)break
  }
  const matches=Math.max(amount(p.matches),d.history.length)
  const knownWins=d.history.filter(m=>m.status==='escaped').length
  const knownKills=d.history.reduce((n,m)=>n+m.kills,0)
  const wins=Math.min(matches-d.history.length+knownWins,Math.max(knownWins,amount(p.wins)))
  return {...d,matches,wins,kills:Math.max(knownKills,amount(p.kills)),
    volume:p.volume!==false,quality:['low','high'].includes(p.quality)?p.quality:'auto',
    sensitivity:Number.isFinite(p.sensitivity)?Math.max(30,Math.min(200,Math.round(p.sensitivity))):100,
    patrol:p.patrol!==false,difficulty:difficulty(p.difficulty),weapon:weapon(p.weapon).id,third:p.third===true,side:p.side===-1?-1:1}
}
export function load(storage){
  try{return decode(storage().getItem(KEY))}catch{return defaults()}
}
export const profile=load(()=>localStorage)

function applyReceipt(p,m){
  if(m.status==='escaped'){
    p.wins++
    for(const it of m.bag??[]){
      const found=p.stock.find(s=>s.name===it.name && s.value===it.value)
      if(found)found.count++
      else p.stock.push({...it,count:1})
    }
  }
  p.kills+=m.kills
  p.matches++
  p.history.unshift(m)
  if(p.history.length>30)p.history.length=30
}

// An invitation often opens a second tab. Saving its view or volume
// must not replace a more recent deposit made by the first tab.
const pending=[]
function refreshLedger(saved){
  if(saved.matches<=profile.matches-pending.length)return
  for(const key of ['history','stock','matches','kills','wins'])profile[key]=saved[key]
  for(const m of pending)applyReceipt(profile,m)
}
export function save(){
  try{
    refreshLedger(load(()=>localStorage))
    localStorage.setItem(KEY,JSON.stringify(profile))
    pending.length=0
    return true
  }catch{return false}
}
export function syncLedger(event){
  if(event.key!==KEY || !event.newValue)return false
  try{
    refreshLedger(decode(event.newValue))
    return true
  }catch{return false}
}
export function record(p,player,online,time,level){
  if(!Object.hasOwn(labels,player.status))return
  const {bag,status,hits,rounds,headshots,kills,value}=player
  const m=receipt({bag,status,hits,rounds,headshots,kills,value,time,level,online:!!online,date:Date.now()})
  applyReceipt(p,m)
  if(p===profile)pending.push(m)
}
export const worth=()=>profile.stock.reduce((a,v)=>a+v.value*v.count,0)
export const fmt=n=>Number(n).toLocaleString('en-US')
export const clock=n=>[Math.floor(n/60),Math.floor(n)%60].map(i=>String(i).padStart(2,'0')).join(':')
export function escapeHTML(s){
  const t=document.createElement('span')
  t.textContent=String(s)
  return t.innerHTML
}
export function inventory(list){
  return '<section>'+list.map(it=>'<div class="entry"><span class="'+(['rare','legendary','epic'].includes(it.rarity)?it.rarity:'')+'">'+escapeHTML(it.name)+(it.count?' × '+fmt(it.count):'')+'</span><b class="credits">'+fmt(it.value*(it.count||1))+'</b></div>').join('')+'</section>'
}

export function historyEntry(m){
  const win=m.status==='escaped'
  const date=m.date?new Date(m.date).toLocaleDateString('zh-CN')+' · ':''
  const summary='<span class="'+(win?'ok':'')+'">'+labels[m.status]+'<small>'+date+(m.online?'在线':'单人')+'</small></span>'+
    '<span>'+clock(m.time)+'<small>'+fmt(m.kills)+' 击倒</small></span>'+
    '<b>'+(win?'+ '+fmt(m.value):'未入库')+'</b>'
  if(!m.bag)return '<div class="entry">'+summary+'</div>'
  const total=m.bag.reduce((sum,it)=>sum+it.value,0)
  const items=m.bag.map(it=>'<li><span class="'+it.rarity+'">'+escapeHTML(it.name)+'</span><b class="credits">'+fmt(it.value)+'</b></li>').join('')
  const heading=m.bag.length?(win?'带出':'损失')+' '+m.bag.length+' 件 · '+fmt(total):'空背包'
  return '<details class="receipt"><summary class="entry">'+summary+'</summary>'+
    '<div class="receiptBody"><strong>'+heading+'</strong>'+(items?'<ul>'+items+'</ul>':'')+
    '<small>'+LEVELS[m.level].label+' · 命中 '+m.hits+' / '+m.rounds+' 发 · 头部 '+m.headshots+' 发</small></div></details>'
}
