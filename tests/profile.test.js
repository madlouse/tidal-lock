import test from 'node:test'
import assert from 'node:assert/strict'
import { load,profile,record,save,syncLedger } from '../src/profile.js'

const read=value=>load(()=>({getItem:()=>JSON.stringify(value)}))
const parcel={name:'潮汐底图',rarity:'epic',value:6800}
const escaped={status:'escaped',kills:2,hits:5,headshots:2,rounds:8,bag:[parcel],value:6800}

test('J18: a damaged record cannot remove good deposits, recoverable settings or valid outcomes',()=>{
  const p=read({quality:'high',sensitivity:'300%',weapon:'sr',difficulty:'none',side:-1,volume:false,
    matches:1,wins:4,kills:-1,third:'no',
    stock:[null,{},true,{...parcel,count:0},{...parcel,count:2},{...parcel,name:[],count:8}],
    history:[null,42,{status:'other'},{status:'constructor'},escaped,{status:'dead',bag:[null],time:-3,value:50}]})
  assert.deepEqual(p.stock,[{...parcel,count:2}])
  assert.deepEqual([p.matches,p.wins,p.history.length,p.kills],[2,1,2,2])
  assert.deepEqual([p.quality,p.weapon,p.difficulty,p.side,p.sensitivity,p.volume,p.third],['high','sr','standard',-1,100,false,false])
  const loss=p.history[1]
  assert.equal(loss.value,0)
  assert.equal(loss.time,0)
  assert.ok(!loss.bag)
  const blank=read(null)
  assert.deepEqual(load(()=>{throw Error('private')}),blank)
  assert.deepEqual(load(()=>({getItem:()=>'{'})),blank)
  assert.equal(read({history:[],stock:null,weapon:'smg'}).weapon,'smg')
})

test('J18: previous records remain summaries, match receipts cannot re-credit a warehouse',()=>{
  const old={status:'escaped',value:380,time:31.8,online:false,kills:1,date:Date.now()}
  const p=read({matches:1,wins:1,kills:1,history:[old],stock:[]})
  assert.deepEqual(p.history[0],old)
  assert.deepEqual(p.stock,[])
  const player=structuredClone(escaped)
  record(p,player,false,67,'scout')
  player.bag[0].name='换出'
  assert.deepEqual(p.history[0].bag,[parcel])
  assert.equal(p.history[0].level,'scout')
  for(const status of ['abandoned','lost','dead','timeout']){
    record(p,{...escaped,status},true,55,'scout')
    assert.equal(p.history[0].value,0)
    assert.deepEqual(p.history[0].bag,[parcel])
    assert.equal(p.history[0].level,'standard')
  }
  record(p,{...escaped,status:'alive'},true,1)
  assert.equal(p.matches,6)
  assert.equal(p.wins,2)
  assert.deepEqual(read(p),p)
  assert.deepEqual(p.stock,[{...parcel,count:1}])
  for(let i=0;i<35;i++)record(p,escaped,true,i)
  assert.equal(p.history.length,30)
  assert.equal(p.matches,41)
  assert.equal(p.history[29].time,5)
  assert.equal(read(p).stock[0].count,36)
})

test('J18: a stale invitation tab saving settings merges a newer ledger, including pending local results',t=>{
  let raw=null,blocked=true
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>raw,
    setItem:(_,value)=>{if(blocked)throw Error('quota');raw=value}
  }})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage})
  const other=read(null)
  record(other,escaped,false,60)
  record(profile,{...escaped,status:'lost'},true,42)
  assert.equal(save(),false)
  raw=JSON.stringify(other)
  assert.ok(!syncLedger({key:'tidal-lock-local-check-1',newValue:raw}))
  assert.equal(profile.wins,0)
  blocked=false
  profile.weapon='sr'
  assert.equal(save(),true)
  assert.equal(save(),true)
  const merged=JSON.parse(raw)
  assert.deepEqual(merged.history.map(m=>m.status),['lost','escaped'])
  assert.equal(merged.matches,2)
  assert.equal(merged.stock[0].count,1)
  assert.equal(merged.weapon,'sr')
  record(merged,escaped,false,66)
  assert.equal(syncLedger({key:'tidal-lock-1',newValue:JSON.stringify(merged)}),true)
  assert.equal(profile.stock[0].count,2)
  assert.equal(profile.matches,3)
})
