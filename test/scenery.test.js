import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Scene, Vector3 } from 'three'
import { heightAt } from '../src/terrain.js'
import { road, traffic } from '../src/crossing.js'
import { scenery } from '../src/scenery.js'
import { aircraft, runway } from '../src/flight.js'
import { equip, types } from '../src/fleet.js'
import { paveStreets, streetNetwork } from '../src/streets.js'
import { halfWidth, porch, frontYard } from '../src/districts.js'

test('机场建筑和塔台有碰撞，五种机型的起飞、滑跑和进场路线畅通', () => {
  const scene = new Scene()
  const world = scenery(scene)
  const airport = scene.getObjectByName('Alpine Bay Airport')
  assert.ok(airport.getObjectByName('Runway 36 / 18').receiveShadow)
  for (const name of ['Terminal glazing', 'Hangar panels']) {
    const surface = airport.getObjectByName(name)
    assert.ok(surface.isInstancedMesh && surface.castShadow && surface.material.isMeshStandardMaterial)
  }
  const tower = { ...aircraft(), x: -85, y: runway.y + 25, z: 1358 }
  assert.ok(world.hit(tower))
  assert.ok(world.hit({ ...tower, x: -104, y: runway.y + 10, z: 1448 }))
  assert.ok(!world.hit({ ...tower, y: runway.y + 65 }))
  for (const kind of types) {
    const p = equip(aircraft(true), kind)
    assert.ok(p.grounded && p.speed === 0 && p.throttle === 0 && !world.hit(p))
    for (let z = runway.start; z <= runway.end; z += 4) {
      for (const x of [-20, 0, 20]) assert.equal(world.hit({ ...p, x, z }), false)
    }
  }
})

test('各段住宅路在两端闭合，弯道两侧均高于山坡，两岸都有跨环路梯道', () => {
  const { paths, loops, alleys } = streetNetwork()
  assert.equal(paths.length, 8)
  assert.equal(loops.length, 4)
  for (const [i, loop] of loops.entries()) {
    assert.deepEqual(loop.at(0), loop.at(loop.length))
    for (const path of paths.slice(2 * i, 2 * i + 2)) {
      for (const node of path.nodes) assert.ok(loop.nodes.includes(node))
    }
    for (let s = 0; s < loop.length; s += 0.75) {
      for (const lane of [-3.05, 0, 3.05]) {
        const p = loop.at(s, lane)
        const clearance = p.y - 0.06 - heightAt(p.x, p.z)
        assert.ok(clearance > 0.1 && clearance < 0.8, '路面与地形间距 ' + clearance)
      }
    }
  }
  const loopAt = (p) =>
    loops.findIndex((loop) => loop.nodes.some((n) => Math.hypot(n.x - p.x, n.z - p.z) < 2.6))
  const links = new Set()
  for (const [a, b] of alleys) {
    const start = loopAt(a),
      end = loopAt(b)
    assert.ok(start >= 0 && end >= 0)
    if (start !== end) links.add([start, end].sort().join('-'))
  }
  assert.deepEqual(links, new Set(['0-1', '2-3']))
})

test('护栏立柱落在路缘上，栏杆下方没有伸进山坡的通长粗柱', () => {
  let posts = 0
  const props = {
    collider() {},
    line() {},
    trim(x, y, z, width, h, depth) {
      if (h === 3.9 && width === 0.18) return // street lights
      if (h < 0.85) return // lamp caps
      posts++
      assert.ok(width <= 0.15 && depth <= 0.15 && h <= 1.1)
      assert.ok(y - h / 2 > heightAt(x, z))
    },
  }
  paveStreets(new Scene(), props, streetNetwork())
  assert.ok(posts > 40)
})

test('住宅门槛、门廊和短台阶对齐路缘，后墙和入口无遮挡', () => {
  const { plots } = streetNetwork()
  assert.ok(plots.length >= 55)
  assert.equal(plots.filter((p) => p.tower).length, 2)
  for (const { x, y, z, street, sn, cs, width, depth, steps, run } of plots) {
    const ground = (u, v) => heightAt(x + u * cs + v * sn, z - u * sn + v * cs)
    const rise = (y - street.y) / steps
    assert.ok(steps >= 3 && steps <= 8 && rise > 0 && rise <= 0.17 && run >= 0.4)
    assert.ok(frontYard - halfWidth - porch - steps * run > 0.65)
    for (const u of [-width / 2, 0, width / 2])
      for (const v of [-depth / 2, 0, depth / 2]) assert.ok(ground(u, v) < y)
    for (let i = 1; i <= steps; i++) {
      for (const u of [-1.45, 0, 1.45]) {
        const v = depth / 2 + porch + (i - 1) * run
        assert.ok(ground(u, v) < y - i * rise + 0.05)
      }
    }
  }
})

test('跨街梯道每段都有平台，台阶从两侧路缘连续露出地面', () => {
  const { alleys, stairs } = streetNetwork()
  assert.equal(stairs.length, 12)
  for (const [k, path] of stairs.entries()) {
    const [a, b] = alleys[k]
    assert.ok(Math.abs(path[0].y - a.y) < 0.05 && Math.abs(path.at(-1).y - b.y) < 0.05)
    let flight = 0
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1],
        q = path[i]
      flight = p.landing ? 0 : flight + 1
      assert.ok(flight < 12)
      assert.ok(Math.abs(q.y - p.y) <= 0.171)
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > (p.landing ? 1 : 0.3))
      for (const lane of [-1.6, 0, 1.6])
        for (const end of [p, q]) {
          const h = heightAt(end.x + lane * end.nx, end.z + lane * end.nz)
          assert.ok(p.y > h && p.y - h < 1.25)
        }
    }
  }
})

test('周围各方向都有可飞越的高山，主峰与次峰之间留有起伏', () => {
  const skyline = new Array(8).fill(0)
  for (let z = -6816; z <= 6816; z += 96)
    for (let x = -6816; x <= 6816; x += 96) {
      const sector = Math.floor(((Math.atan2(z, x) * 4) / Math.PI + 8.5) % 8)
      skyline[sector] = Math.max(skyline[sector], heightAt(x, z))
    }
  assert.ok(skyline.every((peak) => peak > 1050 && peak < 2300))
  assert.ok(Math.max(...skyline) - Math.min(...skyline) > 200)
})

test('四种树木随视距切换细节，树干避开环路和梯道', () => {
  const scene = new Scene(),
    world = scenery(scene)
  const { loops, stairs } = streetNetwork()
  const forest = scene.children.filter(
    (o) => o.isInstancedMesh && ['Spruce', 'Silver fir', 'Oak', 'Birch'].includes(o.name),
  )
  const centerlines = loops.flatMap((loop) => loop.nodes).concat(stairs.flat())
  const bounds = new Box3().setFromPoints(centerlines.map((p) => new Vector3(p.x, 0, p.z))).expandByScalar(6)
  const m = new Matrix4(),
    point = new Vector3()
  for (const tree of forest) {
    for (let i = 0; i < tree.count; i++) {
      tree.getMatrixAt(i, m)
      point.setFromMatrixPosition(m)
      point.y = 0
      if (!bounds.containsPoint(point)) continue
      assert.ok(!centerlines.some((p) => (p.x - point.x) ** 2 + (p.z - point.z) ** 2 < 5 ** 2))
    }
  }
  world.update(0, new Vector3(0, 2300, 0))
  const distant = forest.map((tree) => tree.geometry.attributes.position.count)
  world.update(0, new Vector3(315, 48, 585))
  const detailed = forest.filter((tree, i) => tree.geometry.attributes.position.count > distant[i])
  assert.equal(new Set(detailed.map((tree) => tree.name)).size, 4)
  for (const tree of detailed) {
    const { position, color, normal } = tree.geometry.attributes
    assert.equal(position.count, color.count)
    assert.equal(position.count, normal.count)
  }
})

test('路基不穿过四条车道，车辆双向穿过洞口后才在山体内循环', () => {
  for (const side of [-1, 1]) {
    for (let x = 315; x <= road.portal + 32; x++) {
      for (let z = -10; z <= 10; z++) {
        assert.ok(heightAt(x * side, road.z + z) < road.surface)
      }
    }
  }
  const scene = new Scene(),
    move = traffic(scene),
    m = new Matrix4()
  const mesh = scene.getObjectByName('Bridge traffic')
  const vehicles = []
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    if (m.elements[0] > 5.5) vehicles.push({ id: i, passes: 0, wraps: 0, x: m.elements[12] })
  }
  assert.ok(vehicles.length > 16)
  const sides = new Set()
  for (let n = 1; n <= 900; n++) {
    move(n * 0.1)
    for (const v of vehicles) {
      mesh.getMatrixAt(v.id, m)
      const x = m.elements[12],
        z = m.elements[14],
        delta = x - v.x
      const dir = Math.sign(z - road.z)
      sides.add(dir)
      if (Math.abs(delta) > 3) {
        assert.ok(Math.abs(v.x) > road.portal + 60 && Math.abs(x) > road.portal + 60)
        for (const cx of [v.x, x])
          for (const dx of [-3.2, 3.2])
            for (const dz of [-1.5, 1.5]) assert.ok(heightAt(cx + dx, z + dz) > road.surface + 10)
        v.wraps++
      } else {
        assert.ok(dir * delta > 1 && dir * delta < 2.4)
        if (v.x * dir < road.portal && x * dir >= road.portal) v.passes++
      }
      v.x = x
    }
  }
  assert.equal(sides.size, 2)
  assert.ok(vehicles.every((v) => v.wraps >= 1 && v.passes >= 1))
})

test('两岸村落都建有住宅，居民沿高于地面的步道持续移动，暂停时停留原地', () => {
  const scene = new Scene(),
    world = scenery(scene)
  const residents = scene.getObjectByName('Village pedestrians')
  const rooflines = scene.children.filter((o) => o.isInstancedMesh && o.geometry.type === 'ExtrudeGeometry')
  const m = new Matrix4(),
    p = new Vector3()
  const banks = new Set()
  for (const roof of rooflines)
    for (let i = 0; i < roof.count; i++) {
      roof.getMatrixAt(i, m)
      p.setFromMatrixPosition(m)
      assert.ok(p.y > heightAt(p.x, p.z))
      banks.add(Math.sign(p.z))
    }
  assert.equal(banks.size, 2)
  assert.ok(residents.count >= 70 * 7)
  const start = Array.from(residents.instanceMatrix.array)
  world.update(0)
  assert.deepEqual(Array.from(residents.instanceMatrix.array), start)
  world.update(1)
  const walking = new Set()
  for (let i = 0; i < residents.count; i += 7) {
    residents.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    assert.ok(p.y > heightAt(p.x, p.z))
    const stride = Math.hypot(p.x - start[16 * i + 12], p.z - start[16 * i + 14])
    assert.ok(stride < 2.5)
    if (stride > 0.8) walking.add(Math.sign(p.z))
  }
  assert.equal(walking.size, 2)
})
