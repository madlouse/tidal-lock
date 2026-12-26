import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createActors } from '../src/actors.js'
import { createGame, EYE, step } from '../src/sim.js'

// CPU scene-graph checks for TL-05. Lighting and readability still require a
// browser capture. Inspect the actual viewmodel instead of an ideal aim vector.
function checkSight(camera) {
  const ray = new T.Raycaster()
  ray.near = camera.near
  ray.setFromCamera({ x: 0, y: 0 }, camera)
  const hits = ray.intersectObject(camera, true)
  assert.ok(hits.every(({object}) => object.material.transparent), 'blocked line of sight')
  const circles = new Set(hits.map(hit => hit.object).filter(o => o.geometry.type === 'CircleGeometry'))
  assert.equal(circles.size, 2, 'ray must pass through the dot and sight glass')
  for (const mesh of circles) {
    const center = mesh.getWorldPosition(new T.Vector3()).project(camera)
    assert.ok(mesh.visible && Math.hypot(center.x, center.y) < 1e-6)
    assert.ok(Math.abs(center.z) <= 1, 'aiming element outside camera depth')
  }
}

function inspect(low, index) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, 16/9, .025, 480)
  scene.add(camera)
  const game = createGame(2)
  const self = game.players[index]
  camera.position.set(self.x, EYE, self.z)
  camera.rotation.set(self.pitch, -self.yaw, 0, 'YXZ')
  const actors = createActors(scene, camera, { low })
  actors.update(0, game, index, 1, [])
  scene.updateMatrixWorld()
  checkSight(camera)

  let triangles = 0
  scene.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh) return
    const g = obj.geometry
    triangles += (g.index ?? g.attributes.position).count / 3
  })
  let last = 0, shots = 0
  for (let frame = 0; frame < 160; frame++) {
    const input = { fire: frame < 12, reload: frame === 16 }
    step(game, [input, input])
    const events = game.events.filter(e => e.id > last)
    if (events.length) last = events.at(-1).id
    shots += events.filter(e => e.type === 'shot').length
    actors.update(1/60, game, index, 0, events)
    scene.updateMatrixWorld()
    scene.traverse(obj => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
  }
  assert.ok(shots > 0 && self.kills === 1)
  assert.equal(self.mag, 30)
  actors.dispose()
  assert.equal(scene.children.length, 1)
  assert.equal(scene.children[0], camera)
  assert.equal(camera.children.length, 0)
  return triangles
}

test('TL-05: centered ADS, stable combat transforms and clean disposal in both quality modes', () => {
  const normal = inspect(false, 0)
  const low = inspect(true, 1)
  assert.ok(low > 0 && low < normal / 2, 'low quality must halve actor triangles')
})
