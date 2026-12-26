// Original meshes for TL-05. Each rigid joint is a single draw, with a shared
// material and vertex colours. Dimensions below are in millimetres.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const halfPi = Math.PI / 2
const dark = 0x151c23, black = 0x080e12, steel = 0x41505a, edge = 0x78858c
const sand = 0xb19669, tan = 0x826946, orange = 0xff8c13, olive = 0x495043

// Transforms are baked once when the round starts. Cylinders point down Y
// unless rotated; the shooter looks towards -Z.
function part(material, receiveShadow = false) {
  const pieces = []
  const low = material.userData.low
  function add(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const rgb = new T.Color(color)
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
    g.setAttribute('color', attr)
    pieces.push(g)
  }
  return {
    add,
    box(color, w, h, d, x, y, z, radius = 0, rx = 0, ry = 0, rz = 0) {
      // Keep the silhouette of the sight, helmet and shoulder pads on
      // reduced quality. Skip bevels too small to resolve at 480p.
      const bevel = radius && (!low || (receiveShadow ? radius >= 36 : radius >= 12))
      const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d)
      add(g, color, x, y, z, rx, ry, rz)
    },
    tube(color, radius, length, x, y, z, rx = halfPi, rz = 0, n = 12) {
      add(new T.CylinderGeometry(radius, radius, length, low ? Math.min(7, n) : n), color, x, y, z, rx, 0, rz)
    },
    link(color, r1, r2, a, b) {
      const start = new T.Vector3(...a), end = new T.Vector3(...b)
      const axis = end.sub(start), length = axis.length()
      const center = start.addScaledVector(axis, 0.5)
      const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
      add(new T.CylinderGeometry(r2, r1, length, low ? 6 : 9).applyQuaternion(turn), color, ...center)
    },
    mesh() {
      const mesh = new T.Mesh(mergeGeometries(pieces), material)
      mesh.receiveShadow = receiveShadow
      return mesh
    }
  }
}

function receiver(material) {
  const { box, tube, add, mesh } = part(material)

  // Sliding stock, cheek rest, rear latch and the back plate facing the eye.
  box(black, 52, 58, 173, 0, -5, 168, 9)
  box(steel, 60, 39, 125, 0, 10, 180, 8)
  box(dark, 66, 31, 116, 0, 21, 182, 8)
  box(sand, 61, 76, 42, 0, -1, 93, 7)
  box(black, 49, 12, 18, 0, 38, 103, 3)
  box(steel, 86, 10, 23, 0, 38, 110, 3)
  for (let i = -2; i <= 2; i++) box(dark, 4, 9, 2, i * 14, 38, 122)
  for (const side of [-1, 1]) {
    tube(black, 6, 2, side * 21, 25, 114)
    tube(edge, 3, 3, side * 21, 25, 114)
  }

  // Layered receiver, forward assist, grip, trigger guard and selector.
  box(tan, 58, 68, 231, 0, 3, -38, 9)
  box(sand, 62, 42, 218, 0, 17, -39, 8)
  box(dark, 58, 44, 223, 0, -27, -36, 6)
  box(black, 37, 126, 57, 0, -102, 49, 6, -0.23)
  box(black, 23, 9, 83, 0, -77, -16, 3)
  box(steel, 8, 30, 11, 0, -58, -4, 2, 0.35)
  box(dark, 61, 42, 80, 0, -46, -101, 5, 0.08)
  for (const side of [-1, 1]) {
    box(steel, 6, 12, 91, side * 30, 11, -59, 2)
    box(black, 7, 8, 70, side * 30, 11, -63, 2)
    box(black, 6, 7, 43, side * 30, 24, 38, 2)
    box(orange, 7, 5, 20, side * 30, 24, 49)
    for (const z of [-121, 1, 67]) {
      tube(steel, 5, 68, 0, 9, z, 0, halfPi)
      tube(black, 2.6, 70, 0, 9, z, 0, halfPi, 6)
    }
    tube(black, 9, 68, 0, -19, 28, 0, halfPi)
    box(edge, 8, 8, 28, side * 33, -13, 37, 2, 0.53)
    for (let i = 0; i < 3; i++) box(orange, 3, 16, 5, side * 30, -32, -115 + i * 10, 0, 0.38)
  }

  // Ventilated handguard, continuous rail, folded front sight and slotted brake.
  box(dark, 58, 69, 263, 0, 3, -281, 10)
  box(steel, 61, 62, 38, 0, 2, -175, 7)
  box(sand, 65, 54, 156, 0, 0, -317, 9)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      box(black, 4, 10, 22, side * 32, 12, -260 - i * 29, 2)
      box(tan, 4, 6, 18, side * 32, -11, -263 - i * 29)
    }
    box(dark, 8, 31, 76, side * 33, -1, -195, 3)
    for (let i = 0; i < 6; i++) box(steel, 6, 32, 7, side * 39, -1, -163 - i * 13)
  }
  box(black, 36, 11, 501, 0, 41, -164)
  for (let i = 0; i < 37; i++) box(steel, 39, 6, 8, 0, 49, 78 - i * 13.5)
  box(dark, 39, 14, 51, 0, 57, -386, 4)
  box(steel, 26, 11, 42, 0, 67, -373, 3)
  box(orange, 12, 5, 10, 0, 71, -355)
  tube(steel, 16, 188, 0, 3, -488)
  tube(dark, 22, 24, 0, 3, -435)
  tube(orange, 22, 6, 0, 3, -447)
  tube(black, 22, 83, 0, 3, -550)
  for (let i = 0; i < 5; i++) tube(steel, 23, 7, 0, 3, -525 - i * 14)

  // Open, faceted reflex sight. The aperture center is y=126 at both ends.
  box(black, 66, 21, 94, 0, 61, 4, 4)
  box(steel, 77, 16, 93, 0, 75, 4, 5)
  box(dark, 95, 18, 87, 0, 80, 4, 5)
  for (let i = 0; i < 3; i++) box(steel, 14, 9, 5, (i - 1) * 20, 79, 49, 2)
  box(orange, 8, 2, 3, -20, 79, 52)
  box(0x98eef3, 8, 2, 3, 20, 79, 52)
  box(0x98eef3, 2, 7, 3, 20, 79, 52)
  function ring(radius, thickness, depth, color, z) {
    const shape = new T.Shape(), hole = new T.Path()
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (i + .5) / 4
      const x = Math.cos(a), y = Math.sin(a)
      const op = i ? 'lineTo' : 'moveTo'
      shape[op](radius * x, radius * y)
      hole[op]((radius - thickness) * x, (radius - thickness) * y)
    }
    shape.holes.push(hole)
    add(new T.ExtrudeGeometry(shape, {
      depth, bevelEnabled: !material.userData.low, bevelSegments: 1, bevelSize: 1.2, bevelThickness: 1,
    }), color, 0, 126, z)
  }
  ring(57, 11, 54, dark, -26)
  ring(58, 9, 4, steel, 29)
  ring(54, 8, 3, black, 33)
  ring(58, 8, 4, steel, -31)
  for (const side of [-1, 1]) {
    box(orange, 4, 15, 3, side * 46, 126, 37)
    for (const sign of [-1, 1]) tube(edge, 2.2, 4, side * 35, 126 + 35 * sign, 36)
  }
  tube(black, 18, 17, -56, 120, -5, 0, halfPi)
  tube(steel, 16, 6, -65, 120, -5, 0, halfPi)
  tube(dark, 13, 7, -66, 120, -5, 0, halfPi)
  tube(edge, 4, 8, -67, 120, -5, 0, halfPi)
  return mesh()
}

function magazine(material) {
  const { box, mesh } = part(material)
  box(steel, 47, 118, 70, 0, -117, -104, 4, 0.09)
  box(black, 50, 17, 76, 0, -176, -110, 3, 0.09)
  box(orange, 49, 11, 72, 0, -146, -107, 2, 0.09)
  for (let i = 0; i < 4; i++) box(dark, 48, 66, 8, 0, -104, -129 + 16 * i, 2, 0.09)
  return mesh()
}

function sleeve(material, side) {
  const { link, mesh, box } = part(material)
  // Local origin at the palm, pointing up and forward from the elbow.
  const start = [side * 64, -55, 76], end = [side * 410, -253, 416]
  link(olive, 55, 111, start, end)
  link(dark, 62, 66, start, [side * 118, -86, 129])
  link(tan, 69, 72, [side * 112, -83, 122], [side * 133, -95, 143])
  link(orange, 73, 74, [side * 133, -95, 143], [side * 139, -99, 149])
  link(black, 75, 77, [side * 139, -99, 149], [side * 149, -104, 159])
  link(steel, 78, 78, [side * 164, -112, 174], [side * 185, -123, 195])
  box(dark, 59, 91, 115, 0, -20, 15, 17, 0.16, -0.23 * side)
  link(dark, 41, 58, [0, -34, 27], start)
  box(steel, 26, 65, 69, side * 21, -9, 14, 10, 0.18, -0.12 * side)
  for (let i = 0; i < 4; i++) {
    const y = -i * 21
    box(black, 75, 24, 36, -side * 22, y, -36, 8, 0, 0.39 * side)
    box(olive, 24, 16, 24, side * 8, y + 3, -21, 5)
  }
  link(dark, 22, 18, [side * 6, 3, 43], [-side * 25, 45, 0])
  box(olive, 33, 35, 56, -side * 27, 45, -16, 12, .06)
  return mesh()
}

export function rifle(material) {
  const root = new T.Group()
  root.scale.setScalar(0.001)
  const mag = magazine(material), left = sleeve(material, -1), right = sleeve(material, 1)
  const muzzle = new T.Object3D()
  muzzle.position.set(0, 3, -595)
  right.position.set(37, -70, 46)
  root.add(receiver(material), mag, left, right, muzzle)
  return { root, mag, left, muzzle }
}

function guardBody(material, human) {
  const { box, tube, link, mesh, add } = part(material, true)
  const armor = human ? tan : 0x36464f, mark = human ? 0xffac1a : 0xe43a28
  const lens = human ? 0x3ceaff : 0xff6221

  // Plate carrier, collar, pack and belt.
  link(armor, 180, 233, [0, 874, 0], [0, 1390, -34])
  box(dark, 456, 420, 298, 0, 1178, -28, 50, -.06)
  box(armor, 342, 280, 65, 0, 1235, -178, 36, -.07)
  box(mark, 330, 82, 43, 0, 1310, -201, 16, -.07)
  box(black, 402, 79, 321, 0, 930, -6, 26)
  box(armor, 353, 426, 210, 0, 1210, 172, 42)
  box(mark, 316, 53, 25, 0, 1295, 276)
  box(dark, 289, 158, 38, 0, 1123, 284, 12)
  tube(black, 9, 395, -173, 1415, 169, 0, 0, 6)
  for (let i = -1; i <= 1; i++) {
    box(olive, 99, 163, 104, i * 113, 1094, -203, 12)
    box(tan, 92, 39, 18, i * 113, 1156, -252)
  }
  for (const s of [-1, 1]) {
    box(mark, 138, 141, 199, s * 243, 1354, -54, 43, .25, 0, s * .17)
    box(steel, 63, 125, 58, s * 172, 1328, -163, 12)
    box(olive, 112, 142, 187, s * 203, 925, 0, 22)
  }

  // Balaclava, helmet shell, visor, ear pads and center lamp.
  tube(black, 124, 181, 0, 1490, -61, 0)
  add(new T.SphereGeometry(1, 10, 7).scale(156, 177, 166), dark, 0, 1590, -76)
  box(black, 291, 130, 105, 0, 1627, -182, 36)
  box(lens, 261, 65, 65, 0, 1626, -211, 19)
  box(steel, 148, 96, 83, 0, 1545, -207, 28)
  box(black, 113, 31, 24, 0, 1545, -246)
  add(new T.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, halfPi)
    .scale(189, 156, 211), armor, 0, 1664, -64)
  box(armor, 359, 51, 390, 0, 1670, -90, 23)
  box(mark, 114, 75, 54, 0, 1726, -248, 14)
  for (const s of [-1, 1]) tube(black, 81, 73, 159 * s, 1605, -62, 0, halfPi, 8)
  return mesh()
}

function guardWeapon(material) {
  // Relative to the shoulder pivot, so aiming rotates the entire firing pose.
  const { box, link, tube, mesh } = part(material, true)
  link(dark, 96, 80, [229, 0, -32], [312, -247, -206])
  link(olive, 87, 59, [312, -247, -206], [77, -27, -394])
  link(dark, 93, 77, [-233, 0, -49], [-269, -219, -365])
  link(olive, 77, 56, [-269, -219, -365], [43, -18, -655])
  box(black, 119, 122, 123, 90, -18, -390, 36)
  box(black, 122, 98, 119, 39, -9, -650, 36)
  box(black, 84, 123, 617, 74, 66, -436, 19)
  box(steel, 72, 186, 102, 74, -51, -480, 10, .17)
  box(tan, 94, 91, 184, 74, 66, -628, 12)
  tube(black, 33, 254, 74, 66, -819)
  tube(steel, 42, 80, 74, 66, -923)
  tube(black, 51, 136, 74, 152, -395)
  tube(0x7cc7c8, 36, 4, 74, 152, -463)
  return mesh()
}

function guardLeg(material, side) {
  const thigh = part(material, true)
  thigh.link(olive, 121, 85, [0, 0, 0], [0, -396, -30])
  thigh.box(dark, 81, 183, 144, 83 * side, -171, 0, 15)
  thigh.box(tan, 201, 52, 190, 0, -248, -22, 18)
  const shin = part(material, true)
  shin.link(olive, 92, 73, [0, 0, 0], [0, -315, 34])
  shin.box(steel, 158, 160, 90, 0, -9, -72, 35)
  shin.box(dark, 156, 210, 157, 0, -316, 21, 28)
  shin.box(black, 169, 102, 311, 0, -418, -43, 29)
  const upper = thigh.mesh(), lower = shin.mesh()
  upper.position.set(119 * side, 862, 43 * side)
  lower.position.set(0, -396, -30)
  upper.add(lower)
  return upper
}

export function guard(material, human) {
  const root = new T.Group()
  root.scale.setScalar(0.001)
  const arms = guardWeapon(material)
  arms.position.y = 1384
  const muzzle = new T.Object3D()
  muzzle.position.set(74, 66, -967)
  arms.add(muzzle)
  root.add(guardBody(material, human), arms, guardLeg(material, -1), guardLeg(material, 1))
  return root
}
