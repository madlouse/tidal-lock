// In a local two-player simulation, isolate how an instant defeat on entry can round to 3.0 s.
// Does not reproduce a particular guard, a server packet or the exact input from a live match.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const dir=pathToFileURL(resolve(process.argv[2])+'/')
const {createGame,step}=await import(new URL('src/sim.js',dir))
const {EXITS}=await import(new URL('src/map.js',dir))
const {record}=await import(new URL('src/profile.js',dir))
const rows=[]
for(const hz of [30,60,120]){
 for(const wait of [0,1,6]){
  const g=createGame(2,729)
  g.bots=[]
  g.time=9
  const [a,b]=g.players
  Object.assign(a,EXITS[0],{hp:1,bag:[{name:'应急电池',value:720,rarity:'common'}],value:720})
  b.z=a.z+3
  for(let i=0;i<wait;i++)step(g,[],1/hz)
  const before=a.extract
  step(g,[{},{yaw:0,fire:true}],1/hz)
  assert.equal(a.status,'dead')
  assert.equal(a.extract,0)
  const expected=3-(wait+1)/hz
  assert(Math.abs(a.extractLeft-expected)<1e-6)
  if(!wait)assert.equal(a.extractLeft.toFixed(1),'3.0')
  const ledger={stock:[],history:[],wins:0,matches:0,kills:0}
  record(ledger,a,true,g.time)
  assert.equal(ledger.stock.length,0)
  assert.equal(ledger.history[0].extractLeft,undefined)
  rows.push({hz,wait,progressBefore:before,progressAfter:a.extract,cause:a.status,seconds:a.extractLeft,rounding:a.extractLeft.toFixed(1),deposits:ledger.stock.length})
 }
}
console.log(JSON.stringify(rows,null,2))
