// Retrieve a small, editable precedent from the project guide. Run no commands
// from the guide or query. Current deployment facts come from this checkout.
import { readFileSync } from 'node:fs'
import { BOUNDS, CACHES } from '../src/map.js'
import { SEALS } from '../src/manifest.js'
import { load } from '../src/profile.js'
import { createGame } from '../src/sim.js'

const guide='docs/13-decisions.md'
const sections=readFileSync(new URL('../'+guide,import.meta.url),'utf8').split(/^## /m)
const cards=sections.flatMap(section=>{
  const [title,keys,...notes]=section.trim().split(/\r?\n(?:[ \t]*\r?\n)+/)
  if(!keys?.startsWith('检索词'))return []
  return [{title,terms:[title,...keys.slice(3).trim().split(/\s+/)],notes}]
})

const preset=load(()=>({getItem:()=>null}))
const solo=createGame(1,1,preset),duo=createGame(2,1,{patrol:true})
console.log('本分支 · '+solo.left+' 秒 · '+2*BOUNDS+' × '+2*BOUNDS+' m · '+CACHES.length+' 箱含 '+SEALS.length+' 密件 · 单人默认'+
  (preset.patrol?'巡逻':'固定哨')+' '+solo.bots.length+' 名守卫 · 双人 '+duo.bots.length+' 名守卫')
console.log('主线 · 先让玩家看见风险，再给反制或退出机会，最后核对带出的货。'+guide+'#核心主线')

// Keep longer phrases first so a repeated noun or the guard in "guard role"
// cannot crowd out the second constraint. English words match at boundaries.
const query=process.argv.slice(2).join(' ').normalize('NFKC').toLowerCase().trim()
function rank(card){
  let rest=query
  const hits=[]
  let first=Infinity
  for(const term of [...card.terms].sort((a,b)=>b.length-a.length)){
    const word=term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    const pattern=new RegExp(/^[a-z0-9]/i.test(term)?'\\b'+word+'\\b':word,'g')
    const index=rest.search(pattern)
    if(index<0)continue
    first=Math.min(first,index)
    hits.push(term)
    rest=rest.replace(pattern,' '.repeat(term.length))
  }
  return {...card,hits,first}
}
// Break ties by first mention.
const matches=query?cards.map(rank).filter(c=>c.hits.length)
  .sort((a,b)=>b.hits.length-a.hits.length || a.first-b.first):[]
if(!matches.length){
  if(query)console.log('没有匹配的案例。先定义两个可选操作和预期差异。')
  console.log('可查 · '+cards.map(c=>c.title).join(' / '))
  console.log('示例 · node scripts/find-decisions.mjs "增加一种新的守卫角色，复用现有装备和动作系统"')
}
for(const {title,hits,notes} of matches.slice(0,2)){
  console.log('\n'+title+' · 命中 '+hits.join('、')+' · '+guide+'#'+title)
  for(const note of notes)console.log(note.replaceAll('**','').replace(/\]\((?!https?:)([^)]+)\)/g,
    (_,link)=>']('+(link.startsWith('#')?guide+link:link.startsWith('../')?link.slice(3):'docs/'+link)+')'))
}
