import * as T from 'three'
import { heightAt, randomStream, noise } from './terrain.js'
import { runway } from './flight.js'
import { profile } from './fleet.js'
import { attitude } from './aerobatics.js'
import { approaches, road, traffic } from './crossing.js'
import { villages } from './village.js'
import { wildlife, inGlade } from './wildlife.js'
import { lakeTraffic } from './boats.js'
import { treeLibrary, tile } from './trees.js'

const rng = randomStream(822)
const pick = (list) => list[Math.floor(rng() * list.length)]
const up = new T.Vector3(0, 1, 0)
const color = new T.Color()
const white = 0xfff9e6,
  orange = 0xe45128,
  stone = 0xa69d82,
  steel = 0x37495b,
  slate = 0x405773

// Group static props by primitive so the draw count stays small, even in the villages.
// Index scenery once in horizontal cells. Broad-phase bounds are intentionally
// simple, and the low-wing and high-wing samples follow the aircraft in a bank.
function collisionGrid(craft) {
  const cells = new Map()
  const wingAxis = new T.Vector3(),
    orientation = new T.Quaternion()
  const key = (x, z) => x * 1000 + z
  function add(x0, y0, z0, x1, y1, z1) {
    const obstacle = { x0, y0, z0, x1, y1, z1 }
    for (let x = Math.floor(x0 / 72); x <= Math.floor(x1 / 72); x++)
      for (let z = Math.floor(z0 / 72); z <= Math.floor(z1 / 72); z++) {
        const k = key(x, z)
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(obstacle)
      }
  }
  function contains(x, y, z) {
    const objects = cells.get(key(Math.floor(x / 72), Math.floor(z / 72)))
    return objects?.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1)
  }
  function hit(p) {
    if (p.y > 1800) return false
    wingAxis.set(1, 0, 0).applyQuaternion(attitude(p, orientation))
    const { x: dx, y: dy, z: dz } = wingAxis

    const reach = profile(p).reach
    for (const offset of [0, -reach * 0.5, reach * 0.5, -reach, reach]) {
      const x = p.x + offset * dx,
        y = p.y + offset * dy,
        z = p.z + offset * dz
      if (contains(x, y, z) || craft.contains(x, y, z) || (offset !== 0 && y < Math.max(0, heightAt(x, z))))
        return true
    }
    return false
  }
  return { add, hit }
}

function batch(scene, collisions) {
  const shapes = new Map(),
    dummy = new T.Object3D()
  const boxGeo = new T.BoxGeometry()
  const rockGeo = new T.DodecahedronGeometry(1)
  const stems = new Map()
  function place(geo, x, y, z, w, h, d, paint, rot = 0, solid = true) {
    if (!shapes.has(geo)) shapes.set(geo, [])
    dummy.position.set(x, y, z)
    if (typeof rot === 'number') dummy.rotation.set(0, rot, 0)
    else dummy.quaternion.copy(rot)
    dummy.scale.set(w, h, d)
    dummy.updateMatrix()
    shapes.get(geo).push([dummy.matrix.clone(), paint])
    if (!solid) return
    if (!geo.boundingBox) geo.computeBoundingBox()
    const { min, max } = geo.boundingBox.clone().applyMatrix4(dummy.matrix)
    if (max.y > 0.1)
      collisions.add(min.x - 0.5, min.y - 0.5, min.z - 0.5, max.x + 0.5, max.y + 0.5, max.z + 0.5)
  }
  function box(x, y, z, w, h, d, c, r) {
    place(boxGeo, x, y, z, w, h, d, c, r)
  }
  function trim(x, y, z, w, h, d, c, r) {
    place(boxGeo, x, y, z, w, h, d, c, r, false)
  }
  function cyl(x, y, z, top, bot, h, c, n = 9, rot) {
    const ratio = top / bot,
      key = n + '-' + ratio.toFixed(3)
    if (!stems.has(key)) stems.set(key, new T.CylinderGeometry(ratio, 1, 1, n))
    place(stems.get(key), x, y, z, bot, h, bot, c, rot)
  }
  function line(a, b, r, c, n = 6) {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const h = v.length()
    cyl(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      r,
      h,
      c,
      n,
      new T.Quaternion().setFromUnitVectors(up, v.normalize()),
    )
  }
  function rock(x, y, z, r) {
    place(
      rockGeo,
      x,
      y,
      z,
      r,
      r * (0.58 + rng() * 0.38),
      r * 0.78,
      pick([0x6c7780, 0x8c928b, 0xb8ad92, 0xa19379]),
      rng() * 3,
    )
  }
  function finish() {
    const mat = new T.MeshLambertMaterial({ flatShading: true })
    for (const [geo, items] of shapes) {
      const obj = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([matrix, paint], i) => {
        obj.setMatrixAt(i, matrix)
        obj.setColorAt(i, color.set(paint))
      })
      scene.add(obj)
    }
    shapes.clear()
  }
  return { box, cyl, line, rock, trim, place, finish, collider: collisions.add }
}

function forest(scene, props, collisions) {
  const rand = randomStream(276),
    pickTone = (a) => a[Math.floor(rand() * a.length)]
  const library = treeLibrary()
  const varieties = randomStream(4210)
  const pines = [0xdcffec, 0xf9ffee, 0xc1e9d7, 0xe6f7bd, 0xbde2ee]
  const leaves = [0xe8f3ba, 0xffe7a4, 0xe5f5ca, 0xc2fba0, 0xffecbf]

  const shadowMat = new T.MeshBasicMaterial({
    color: 0x102a30,
    transparent: true,
    opacity: 0.51,
    vertexColors: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const blocks = new Map(),
    dummy = new T.Object3D()
  function tree(x, z, near, cluster) {
    if (inGlade(x, z)) return false
    const h = heightAt(x, z)
    if (h < 1 || h > 545) return false
    if (h < 14) {
      if (!cluster && rand() < 0.4) props.rock(x, h - 4, z, 4 + rand() * 10)
      return false
    }
    if (
      (Math.abs(x + 32) < 190 && z > 560 && z < 1760) ||
      Math.hypot(x + 277, z + 489) < 33 ||
      (x > 268 && x < 630 && z < -409 && z > -779) ||
      (x > -670 && x < -365 && z > 548 && z < 820) ||
      (Math.abs(x) < 584 && Math.abs(z - road.z) < 38)
    )
      return false
    const woods = noise(x * 0.006, z * 0.006) + 0.53 * noise(x * 0.019, z * 0.021)
    if (woods < -0.52 || (!cluster && woods < rand() * 0.71 - 0.58)) return false
    const gx = (heightAt(x + 4, z) - heightAt(x - 4, z)) / 8
    const gz = (heightAt(x, z + 4) - heightAt(x, z - 4)) / 8
    if (Math.hypot(gx, gz) > 0.89) return false
    const wide = Number(h < 185 && rand() < 0.23 + noise(x * 0.014 + 33, z * 0.014) * 0.21)
    const size = (wide ? 7 + rand() * 10 : 10 + rand() * 18) * (cluster ? 0.81 : 1) * (1 + woods * 0.12)
    const kind = wide
      ? varieties() < 0.28
        ? 3
        : 2
      : varieties() < 0.34 + noise(x * 0.009, z * 0.007) * 0.22
        ? 1
        : 0
    const width = size * (0.84 + varieties() * 0.35)
    const treeHeight = size * (0.92 + rand() * 0.2)
    plant(x, h, z, { kind, width, treeHeight, near })
    return woods > 0.08
  }

  // Village gardens and the wild forest share the same models, shadows and collision grid.
  function plant(x, h, z, { kind, width, treeHeight, near = true }) {
    const wide = kind >= 2
    const col = Math.floor(x / tile),
      row = Math.floor(z / tile)
    const key = col * 100 + row
    if (!blocks.has(key))
      blocks.set(key, {
        groves: [[], [], [], []],
        shadows: [],
        alpha: [],
        cx: (col + 0.5) * tile,
        cz: (row + 0.5) * tile,
      })
    const block = blocks.get(key)
    dummy.position.set(x, h - 0.24, z)
    dummy.scale.set(width, treeHeight, width)
    dummy.rotation.set(0, rand() * Math.PI * 2, 0)
    dummy.updateMatrix()
    const c = color.set(pickTone(wide ? leaves : pines)).multiplyScalar(0.85 + rand() * 0.44)
    block.groves[kind].push([dummy.matrix.clone(), c.clone()])
    const r = width * (wide ? 0.278 : 0.146)
    collisions.add(x - r, h, z - r, x + r, h + treeHeight - 0.24, z + r)
    if (near) {
      const radius = width * (wide ? 0.42 : 0.28)
      for (let j = 0; j < 8; j++)
        for (const k of [j, j + 1, -1]) {
          const a = k * Math.PI * 0.25
          const sx = x + treeHeight * 0.22 + (k < 0 ? 0 : Math.sin(a) * radius * 1.77)
          const sz = z - treeHeight * 0.067 + (k < 0 ? 0 : Math.cos(a) * radius)
          block.shadows.push(sx, heightAt(sx, sz) + 0.21, sz)
          block.alpha.push(1, 1, 1, k < 0 ? 1 : 0)
        }
    }
  }
  for (let i = 0; i < 61000; i++) {
    const near = i < 21800
    const x = (rand() - 0.5) * (near ? 3100 : 7100),
      z = (rand() - 0.5) * (near ? 3400 : 7000) - (near ? 510 : 0)
    if (!tree(x, z, near, false) || !near) continue
    // Groups of saplings create glades and irregular forest edges.
    for (let j = 0; j < 3; j++) {
      const a = rand() * Math.PI * 2,
        r = 7 + rand() * 19
      tree(x + Math.cos(a) * r, z + Math.sin(a) * r, true, true)
    }
  }
  function finish() {
    for (const { groves, shadows, alpha, cx, cz } of blocks.values()) {
      library.populate(scene, groves, cx, cz)
      if (shadows.length) {
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(shadows, 3))
        geo.setAttribute('color', new T.Float32BufferAttribute(alpha, 4))
        scene.add(new T.Mesh(geo, shadowMat))
      }
    }
    library.update(0, { x: 0, y: 210, z: 0 })
    return library.update
  }
  return { plant, finish }
}

function lighthouse({ box, cyl, line }) {
  const x = -277,
    z = -489,
    h = heightAt(x, z)
  cyl(x, h - 3, z, 14, 18, 12, stone, 12)
  cyl(x, h + 3, z, 11, 13, 3, white, 12)
  for (let i = 0; i < 5; i++)
    cyl(x, h + 8 + i * 7, z, 8.5 - i * 0.73, 9.23 - i * 0.73, 7.1, i % 2 ? orange : white, 16)
  cyl(x, h + 40, z, 8.1, 6, 2.5, steel, 16)
  cyl(x, h + 44, z, 4.6, 4.6, 6.5, 0x194463, 12)
  cyl(x, h + 44, z, 4.83, 4.83, 3.6, 0xffda70, 12)
  cyl(x, h + 49, z, 0.58, 6.8, 5.1, orange, 12)
  cyl(x, h + 53, z, 0.28, 0.35, 5, steel)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const pt = (t, y, r) => [x + Math.sin(t) * r, h + y, z + Math.cos(t) * r]
    line(pt(a, 41, 7.7), pt(a, 43, 7.7), 0.15, steel)
    line(pt(a, 43, 7.7), pt(a + Math.PI / 6, 43, 7.7), 0.18, steel)
    line(pt(a, 41, 4.85), pt(a, 47, 4.85), 0.25, steel)
  }
  for (let j = 0; j < 3; j++) box(x, h + 9 + j * 12, z + 8.55 - j * 1.25, 2.4, 4, 1.3, steel)
}

function bridge({ box, cyl, line }) {
  const top = 203,
    span = 227,
    deck = 72,
    z = road.z,
    red = 0xc6351b,
    vermilion = 0xf2491d
  box(0, deck, z, 1072, 6, 29, 0x633836)
  box(0, deck + 3, z, 1072, 0.25, 24, 0x666d76)
  for (let x = -530; x <= 530; x += 17) box(x, deck + 3.18, z, 9, 0.13, 0.54, 0xffdb80)
  for (let s of [-1, 1]) {
    const x = span * s
    box(x, 3, z, 39, 18, 64, 0x897b70)
    box(x, 15, z, 34, 9, 58, 0xc4b396)
    box(x, 19, z, 37, 1.8, 62, stone)
    for (let side of [-1, 1]) {
      const base = z + side * 17
      box(x, 108, base, 14, 180, 11, red)
      box(x, 202, base, 16, 8, 13, vermilion)
      box(x, 207, base, 12, 2, 10, 0xffead4)
      box(x, 209, base, 4.5, 3, 4.5, red)
      cyl(x, 212, base, 1.4, 1.4, 3, 0xffaa48, 8)
      for (const edge of [-1, 1]) box(x + 6.8 * edge, 111, base + side * 5.2, 1.8, 183, 2, vermilion)
      for (let y = 27; y < 198; y += 34) box(x, y, base, 15.1, 3.2, 13, vermilion)
    }
    for (let y = 33; y < top; y += 33) {
      box(x, y, z, 11, 7, 37, red)
      if (y > 87 && y + 31 <= top) {
        line([x, y, z - 15], [x, y + 31, z + 15], 1.45, vermilion)
        line([x, y, z + 15], [x, y + 31, z - 15], 1.45, vermilion)
      }
    }
    const outside = z + s * 14
    box(0, deck + 3.56, z + s * 10.8, 1066, 0.06, 0.46, white)
    box(0, deck + 4, outside, 2 * (road.portal - 2), 3, 2.5, vermilion)
    box(0, deck - 5.7, outside, 1060, 2, 2, red)
    for (let i = 0; i < 82; i++) {
      const xa = -525 + i * 12.8
      line(
        [xa, deck + (i % 2 ? 3 : -5.3), outside],
        [xa + 12.8, deck + (i % 2 ? -5.3 : 3), outside],
        0.82,
        vermilion,
        4,
      )
    }
    for (let x = -409; x <= 409; x += 43) {
      box(x, deck + 9.4, z + s * 12, 0.48, 11, 0.48, steel)
      box(x, deck + 15, z + s * 10.7, 0.64, 0.58, 3.5, 0xd2d7cf)
      box(x, deck + 14.7, z + s * 9.42, 0.9, 0.4, 1.7, 0xffefad)
    }
  }
  for (const x of [-443, -351, 351, 443]) {
    cyl(x, 31, z, 7, 10, 78, stone, 8)
    box(x, 62, z, 19, 9, 33, stone)
  }
  for (const offset of [-17, 17]) {
    let last
    for (let i = -48; i <= 48; i++) {
      const x = (i * span) / 24,
        t = Math.abs(i) / 24
      const y = t <= 1 ? 101 + (top - 101) * t * t : 77 + (top - 77) * (2 - t) ** 2
      const pt = [x, y, z + offset]
      if (last) line(last, pt, 2.15, vermilion, 8)
      if (i % 2 === 0 && Math.abs(i) < 48) {
        line(pt, [x, deck + 4, z + offset], 0.74, red)
        box(x, y, z + offset, 2.2, 4.75, 5.1, red)
      }
      last = pt
    }
  }
}

function airfield({ box, cyl, line }) {
  const { y, start, end, width } = runway,
    middle = (start + end) / 2,
    strip = end - start
  box(0, y + 0.01, middle, width, 0.16, strip, 0x4c5967)
  box(-82, y + 0.02, 1130, 117, 0.16, 405, 0x8c9795)
  box(-41, y + 0.042, 962, 35, 0.15, 36, 0x616d74)
  box(-41, y + 0.042, 1314, 35, 0.15, 36, 0x616d74)
  for (let z = start + 32; z < end - 10; z += 34) box(0, y + 0.119, z, 1.1, 0.05, 17, white)
  for (let s of [-1, 1]) {
    box(s * 30, y + 0.12, middle, 0.75, 0.05, strip - 9, white)
    for (let z = start + 2; z < end; z += 32) {
      cyl(s * 34, y + 0.4, z, 0.4, 0.43, 0.8, 0xffce42, 6)
      box(s * 34, y + 0.9, z, 0.8, 0.32, 0.8, white)
    }
    for (const z of [start + 22, end - 22])
      for (let i = 0; i < 7; i++) box(s * (4 + i * 3.4), y + 0.12, z, 2, 0.05, 25, white)
    for (const z of [start + 130, end - 130]) box(s * 15, y + 0.12, z, 6, 0.05, 39, white)
  }
  for (const z of [1010, 1100, 1190]) {
    box(-132, y + 8, z, 51, 16, 59, 0xbecaca)
    box(-132, y + 16, z, 55, 2, 62, slate)
    box(-106, y + 6, z, 1, 12, 48, steel)
    for (let j = -2; j <= 2; j++) box(-105.5, y + 6, z + j * 9, 0.45, 12, 0.45, white)
  }
  cyl(-110, y + 18, 1275, 4.4, 7, 36, white, 9)
  cyl(-110, y + 37, 1275, 10, 6, 5, slate, 9)
  cyl(-110, y + 42, 1275, 11, 9, 5.3, 0x316482, 9)
  cyl(-110, y + 45, 1275, 11.5, 11.4, 1.4, white, 9)
  line([-110, y + 45, 1275], [-110, y + 59, 1275], 0.3, orange)
  cyl(56, y + 6, 1490, 0.24, 0.24, 12, white)
  for (let i = 0; i < 5; i++)
    line(
      [56 + i * 1.33, y + 12 - i * 0.41, 1490],
      [57.33 + i * 1.33, y + 11.59 - i * 0.41, 1490],
      1 - i * 0.127,
      i % 2 ? white : orange,
    )
}

function turbines(scene, { cyl }, collisions) {
  const rotors = []
  const mat = new T.MeshLambertMaterial({ color: 0xfffff5 })
  const blade = new T.CylinderGeometry(0.39, 1.86, 33, 5)
  const hub = new T.SphereGeometry(2.56, 8, 6)
  for (const [x, z] of [
    [540, -949],
    [646, -1060],
    [778, -930],
    [890, -1130],
    [-940, 1020],
    [-1050, 887],
    [-1180, 1200],
  ]) {
    const y = heightAt(x, z)
    cyl(x, y + 32, z, 1.74, 3.35, 74, white, 8)
    const rotor = new T.Group()
    rotor.position.set(x, y + 69, z + 3)
    collisions.add(x - 26, y + 40, z - 3, x + 26, y + 98, z + 9)
    rotor.rotation.set(0, -0.47, rng() * 6)
    rotor.add(new T.Mesh(hub, mat))
    for (let a = 0; a < 3; a++) {
      const b = new T.Mesh(blade, mat),
        t = (a * 2 * Math.PI) / 3
      b.position.set(-Math.sin(t) * 17, Math.cos(t) * 17, 0)
      b.rotation.z = t
      rotor.add(b)
    }
    scene.add(rotor)
    rotors.push(rotor)
  }
  return rotors
}

export function scenery(scene) {
  const craft = lakeTraffic(scene)
  const collisions = collisionGrid(craft)
  const props = batch(scene, collisions)
  const woods = forest(scene, props, collisions)
  lighthouse(props)
  const walkers = villages(scene, props, woods.plant)
  const animals = wildlife(scene)
  const updateTrees = woods.finish()
  bridge(props)
  approaches(props)
  const cars = traffic(scene)
  let elapsed = 0
  airfield(props)
  const rotors = turbines(scene, props, collisions)
  props.finish()
  return {
    hit: collisions.hit,
    update(dt, view, quality) {
      elapsed += dt
      updateTrees(dt, view, quality?.trees)
      cars(elapsed)
      walkers(elapsed, view)
      animals(elapsed, view)
      craft.update(elapsed, view)
      rotors.forEach((r) => (r.rotation.z -= dt * 0.65))
    },
  }
}
