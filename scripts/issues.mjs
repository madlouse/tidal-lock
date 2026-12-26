// Reads the approved work breakdown and only writes missing issues when --apply is set.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const repo = 'madlouse/tidal-lock'
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8'}).trim()
const apply=process.argv.includes('--apply')
const rows=readFileSync(new URL('../docs/04-issues.md',import.meta.url),'utf8')
  .split('\n').filter(row=>row.startsWith('| TL-'))
const existing=apply?JSON.parse(gh('issue','list','-R',repo,'--limit','500','--state','all','--json','title,url')):[]
for(const row of rows){
  const [,id,summary,accept,dependencies]=row.split('|').map(s=>s.trim())
  const title='['+id+'] '+summary
  const body='## 目标与验收\n'+accept+'\n\n## 前置工作\n'+dependencies+
    '\n\n[需求与验证路径](https://github.com/'+repo+'/blob/main/docs/01-prd.md) · [交互设计](https://github.com/'+repo+'/blob/main/docs/02-ux.md) · [验证记录](https://github.com/'+repo+'/blob/main/docs/05-validation.md)'
  const prior=existing.find(x=>x.title.startsWith('['+id+']'))
  console.log(prior?.url || (apply?gh('issue','create','-R',repo,'--title',title,'--body',body):title))
}
