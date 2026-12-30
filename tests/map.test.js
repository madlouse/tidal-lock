import test from 'node:test'
import assert from 'node:assert/strict'
import { BLOCKS, BOTS, BOUNDS, CACHES, EXITS } from '../src/map.js'
import { createGame, EYE } from '../src/sim.js'

const overlaps = (a,b) => Math.abs(a.x-b.x) < (a.w+b.w)/2 &&
  Math.abs(a.z-b.z) < (a.d+b.d)/2

test('cover leaves the main road clear, and no crate or spawn is embedded', () => {
  assert.equal(BOUNDS,48)
  assert.equal(CACHES.length,12)
  assert.equal(BOTS.length,6)
  assert.equal(EXITS.length,2)
  for (const [i,b] of BLOCKS.entries()) {
    assert.ok(b.h>EYE && b.w>0 && b.d>0)
    assert.ok(Math.abs(b.x)+b.w/2<=BOUNDS && Math.abs(b.z)+b.d/2<=BOUNDS)
    assert.ok(Math.abs(b.x)-b.w/2>=2.8)
    assert.ok(!BLOCKS.slice(i+1).some(c=>overlaps(b,c)), 'overlapping cover '+i)
    for (const {x,z} of [...CACHES,...BOTS]) {
      assert.ok(!overlaps(b,{x,z,w:1.4,d:1}), 'covered spawn or crate at '+x+', '+z)
    }
  }
})

test('each player begins next to a cache, looking down the open lane to a guard and their far exit', () => {
  for (const p of createGame(2).players) {
    assert.equal(p.near,'cache')
    const bot=BOTS[p.id], exit=EXITS[p.id], side=Math.sign(p.z)
    assert.equal(p.x,0)
    assert.equal(bot.x,0)
    assert.equal(exit.x,0)
    assert.equal(Math.cos(p.yaw),side)
    assert.equal((p.z-bot.z)*side,17)
    assert.equal((p.z-exit.z)*side,68)
    for (const e of EXITS) {
      assert.ok(Math.abs(e.z-p.z)>3)
      assert.ok(Math.abs(e.z)+3<=BOUNDS)
      assert.ok(!BLOCKS.some(b=>overlaps(b,{...e,w:6,d:6})))
    }
  }
})

test('players can walk to both exits, all spawns and all twelve caches without crossing obstacles', () => {
  // Use a quarter-metre grid inflated by the player radius. Occupied border
  // cells prevent a flood across the seam between neighboring rows.
  const radius=.36, step=.25, n=2*BOUNDS/step+1
  const cell = ({x,z})=>Math.round((z+BOUNDS)/step)*n + Math.round((x+BOUNDS)/step)
  const grid = new Uint8Array(n*n)
  for (let i=0; i<grid.length; i++) {
    const x=(i%n)*step-BOUNDS, z=Math.floor(i/n)*step-BOUNDS
    if (Math.max(Math.abs(x),Math.abs(z))+radius>BOUNDS ||
        BLOCKS.some(b=>Math.abs(b.x-x)<b.w/2+radius && Math.abs(b.z-z)<b.d/2+radius))
      grid[i]=1
  }
  const players=createGame(2).players, start=cell(players[0])
  assert.equal(grid[start],0)
  grid[start]=2
  const queue=[start]
  for (const i of queue) {
    for (const j of [i-n,i+n,i-1,i+1]) {
      if (grid[j]!==0) continue
      grid[j]=2
      queue.push(j)
    }
  }
  for (const p of [...players,...EXITS,...BOTS,...CACHES]) {
    assert.equal(grid[cell(p)],2,'unreachable at '+p.x+', '+p.z)
  }
  assert.ok(!grid.includes(0),'isolated walkable cell behind cover')
})
