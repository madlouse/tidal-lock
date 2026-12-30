import test from 'node:test'
import assert from 'node:assert/strict'
import {packLayout,exchangeSlot,packOffer,receiveItem} from '../src/cargo.js'

test('sorting and manual exchange persist for this raid through a fresh snapshot and new loot',()=>{
  const layout=packLayout()
  const bag=[12,5,12].map(value=>({name:'同名',value}))
  const original=structuredClone(bag)
  assert.deepEqual(layout.order([]),[])
  assert.deepEqual(layout.order(bag.slice(0,1)),[0])
  assert.equal(layout.swap(0,2),false)
  layout.order(bag)
  assert.ok(layout.swap(0,2))
  assert.deepEqual(layout.order(structuredClone(bag)),[2,1,0])
  layout.byValue(bag)
  assert.deepEqual(layout.order(bag),[2,0,1])
  assert.deepEqual(bag,original)
  assert.deepEqual(layout.order([...bag,{value:999}]),[2,0,1,3])
  assert.deepEqual(packLayout().order(bag),[0,1,2])
})
test('the displayed item keeps its real slot and offer revision, even after rearrangement',()=>{
  const player={bag:[4,2,6,1,3,5].map(value=>({value})),value:21,cargoVersion:8}
  const layout=packLayout()
  layout.byValue(player.bag)
  const slot=layout.order(player.bag)[0]
  const offer=packOffer(player,slot)
  assert.ok(layout.swap(slot,4))
  assert.equal(exchangeSlot(player,offer),2)
  assert.equal(player.value,21)
  player.exchange=exchangeSlot(player,offer)
  assert.equal(receiveItem(player,{value:7}).previous.value,6)
  assert.equal(exchangeSlot(player,offer),null)
  assert.equal(player.value,22)
  assert.equal(new Set(layout.order(player.bag)).size,6)
  assert.equal(player.bag.length,6)
})
