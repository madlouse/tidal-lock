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

// One source for the reader and the CLI. Keep the case link explicit:
// related vocabulary alone must not turn a rejected idea into a task.
const table=sections.find(s=>/^二十条设计取舍\s*$/m.test(s))
if(!table)throw Error(guide+' 中缺少二十条设计取舍')
const ideas=table.split(/\r?\n/).filter(s=>/^\|\s*\d+\s*\|/.test(s)).map(line=>{
  const [id,title,choice,keys,question,limit,link]=line.split('|').slice(1,-1).map(s=>s.trim())
  const target=link?.match(/\]\(#([^)]+)\)$/)?.[1]
  const card=cards.find(c=>c.title===target)
  if(!card || !title || !keys || !question || !limit || !['已用','转用','暂缓','舍弃'].includes(choice))
    throw Error('设计取舍缺少有效判断或案例 · '+id)
  return {id,title,choice,terms:[title,...keys.split(/\s+/)],question,limit,card}
})
if(ideas.length!==20 || ideas.some((i,n)=>i.id!==String(n+1)))
  throw Error(guide+' 中设计取舍应按 1 到 20 排列')

const args=process.argv.slice(2)
const query=args.join(' ').normalize('NFKC').toLowerCase().trim()
// "第 2 条路线", J18, issue numbers and bare numbers aren't idea requests.
const ordinal=query.match(/第\s*(\d+)\s*条(.*)$/)
const explicit=ordinal && (!ordinal[2] || /^[\s:·,。]/.test(ordinal[2]) ||
  ideas.some(i=>i.id===ordinal[1] && ordinal[2].startsWith(i.title)))
const requested=args[0]==='--idea'?query.slice(6).trim():explicit?ordinal[1]:null
const selected=ideas.find(i=>i.id===requested)
if(requested!=null && !selected){
  console.error('找不到该设计取舍。用 --idea 1 到 --idea 20 查原图序号。')
  process.exit(1)
}

const preset=load(()=>({getItem:()=>null}))
const solo=createGame(1,1,preset),duo=createGame(2,1,{patrol:true})
console.log('本分支 · '+solo.left+' 秒 · '+2*BOUNDS+' × '+2*BOUNDS+' m · '+CACHES.length+' 箱含 '+SEALS.length+' 密件 · 单人默认'+
  (preset.patrol?'巡逻':'固定哨')+' '+solo.bots.length+' 名守卫 · 双人 '+duo.bots.length+' 名守卫')
console.log('主线 · 先让玩家看见风险，再给反制或退出机会，最后核对带出的货。'+guide+'#核心主线')

// Keep longer phrases first so a repeated noun or the guard in "guard role"
// cannot crowd out the second constraint. English words match at boundaries.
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
const lookup=list=>query?list.map(rank).filter(c=>c.hits.length)
  .sort((a,b)=>b.hits.length-a.hits.length || a.first-b.first):[]
const idea=selected??lookup(ideas)[0]
const matches=lookup(cards)
// For briefs and scripts, return the design questions alongside a worked case.
const brief=matches.findIndex(c=>c.title==='基本设计与剧本')
if(brief>0)matches.unshift(...matches.splice(brief,1))
if(idea){
  console.log('\n第 '+idea.id+' 条 · '+idea.title+' · '+idea.choice+' · '+guide+'#二十条设计取舍')
  console.log(idea.question+'　'+idea.limit)
  if(!matches.slice(0,2).some(c=>c.title===idea.card.title))
    matches.splice(1,0,{...idea.card,hits:[idea.title]})
}
if(!matches.length){
  if(query)console.log('没有匹配的案例。先定义两个可选操作和预期差异。')
  console.log('可查 · '+cards.map(c=>c.title).join(' / '))
  console.log('示例 · node scripts/find-decisions.mjs "增加一种新的守卫角色，复用现有装备和动作系统"')
  console.log('设计 · node scripts/find-decisions.mjs --idea 18')
}
for(const {title,hits,notes} of matches.slice(0,2)){
  console.log('\n'+title+' · 命中 '+hits.join('、')+' · '+guide+'#'+title)
  for(const note of notes)console.log(note.replaceAll('**','').replace(/\]\((?!https?:)([^)]+)\)/g,
    (_,link)=>']('+(link.startsWith('#')?guide+link:link.startsWith('../')?link.slice(3):'docs/'+link)+')'))
}
