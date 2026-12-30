// Find a simulation event before paying for a capture. Match the default
// 30 fps clock in tests/combat.html, including its initial frame at t = 0.
import { createGame, step } from '../src/sim.js'
import { takes } from '../tests/scenarios.js'

function main([name,kind,occurrence='1',...rest]){
  if(name===undefined){
    console.log('node scripts/find-frames.mjs <take> [event|kill] [occurrence]')
    for(const [take,s] of Object.entries(takes))
      console.log(take,s.difficulty,s.weapon,'seed='+s.seed,'seconds='+s.seconds)
    return
  }
  if(!Object.hasOwn(takes,name))throw Error('Unknown take: '+name)
  if(kind==='')throw Error('Expected an event name')
  if(rest.length || !/^[1-9]\d*$/.test(occurrence))throw Error('Occurrence starts at 1')
  const script=takes[name],g=createGame(1,script.seed,script)
  const fps=30,count=Math.round(script.seconds*fps)
  let tick=0,last=0,found=0
  for(let n=0;n<count;n++){
    while(tick<Math.round(n/fps*60))step(g,[script.input(++tick/60)])
    for(const e of g.events){
      if(e.id<=last)continue
      last=e.id
      const row=['frame='+n,'id='+e.id,'who='+e.who,e.type,e.weapon,
        e.target==null?'':'target='+e.target,e.status,e.kill?'kill':''].filter(Boolean).join(' ')
      if(!kind){console.log(row);continue}
      const matches=kind==='kill'?e.type==='shot' && e.kill:e.type===kind
      if(!matches || ++found!==Number(occurrence))continue
      // Only OPTIONS goes to stdout, for direct use in a shell assignment.
      console.error(row)
      const samples=[n-1,n,n+1].filter(i=>i>=0 && i<count)
      console.log('take='+name+'&fps='+fps+'&width=960&samples='+samples.join(','))
      return
    }
  }
  if(kind)throw Error('No match: '+[name,kind,occurrence].join(' '))
}
try{main(process.argv.slice(2))}catch(err){
  console.error(err.message)
  process.exitCode=1
}
