import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Box3,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Matrix4,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three'
import { advance, aircraft, approach, runway, skim, waterClearance } from '../src/flight.js'
import { startTrick } from '../src/aerobatics.js'
import { fleet, equip, types } from '../src/fleet.js'
import { filmCamera, previewPose, showcasePose, scenes, shotLength, tourPose } from '../src/cinema.js'
import { scenery } from '../src/scenery.js'
import { hangar, makeVehicle } from '../src/vehicles.js'
import { flightCamera } from '../src/camera.js'
import { weather, weatherAt } from '../src/weather.js'
import { heightAt } from '../src/terrain.js'
import { wildlife } from '../src/wildlife.js'

const tick = 1 / 90
function fly(p, duration, changes = {}, course = false) {
  const input = { power: 0, turn: 0, yaw: 0, pitch: 0, brake: false, ...changes }
  for (let i = 0; i < Math.round(duration / tick); i++) {
    const event = advance(p, input, tick, heightAt, course)
    if (event) return event
  }
  return null
}

test('五种机型均能穿首环、直接做特技，按各自进场速度着陆并刹停', () => {
  assert.deepEqual(types, ['sport', 'pack', 'bike', 'heli', 'jet'])
  const times = new Set()
  for (const kind of types) {
    const p = equip(aircraft(), kind)
    assert.equal(fly(p, 18, {}, true), 'pass', kind)
    times.add(p.elapsed)
    assert.equal(p.next, 1)
    assert.equal(startTrick(p, 'KeyX'), true)
    assert.equal(fly(p, 4.5), null)
    assert.ok(Math.abs(p.bank) > 3)
    const land = approach(kind)
    assert.equal(fly(land, 45), 'landed', kind)
    assert.equal(land.y, runway.y + fleet[kind].gear)
    assert.equal(fly(land, 6, { brake: true }), null)
    assert.equal(land.speed, 0)
    assert.ok(land.grounded && land.z > runway.start)
  }
  assert.equal(times.size, types.length)
})
test('两种固定翼能滑跑起飞，收油后会失速', () => {
  for (const kind of ['sport', 'jet']) {
    const p = equip(aircraft(true), kind)
    for (let i = 0; i < 1000 && p.grounded; i++) assert.equal(fly(p, tick, { power: 1, pitch: 1 }), null)
    assert.ok(!p.grounded && p.speed >= fleet[kind].stall + 3)
    const slow = equip(aircraft(), kind)
    assert.equal(fly(slow, 13, { power: -1 }), null)
    assert.ok(slow.stalled && slow.vertical < 0)
  }
})
test('背包、摩托和直升机可垂直起降，并可在空中刹至定点悬停、转向和再加速', () => {
  for (const kind of ['pack', 'bike', 'heli']) {
    const p = equip(aircraft(true), kind)
    const ground = p.y
    assert.equal(fly(p, 2, { pitch: 1 }), null)
    assert.ok(!p.grounded && p.y > ground + 7)
    assert.equal(p.speed, 0)
    assert.equal(fly(p, 6, { pitch: -1 }), 'landed', kind)
    const q = equip(aircraft(), kind)
    assert.equal(fly(q, 14, { brake: true }), null)
    assert.equal(q.speed, 0)
    const pos = [q.x, q.y, q.z]
    assert.equal(fly(q, 0.6, { yaw: 1 }), null)
    assert.ok(q.heading > 0.3 && !q.stalled)
    assert.deepEqual([q.x, q.y, q.z], pos)
    fly(q, 2, { power: 1 })
    assert.ok(q.speed > 12 && q.x > pos[0])
  }
})
test('机库中的新模型与跑道对齐，机翼宽度参与离水计算，旋翼和尾桨均随时间旋转', () => {
  for (const kind of types.slice(1)) {
    const p = equip(aircraft(true), kind)
    const v = makeVehicle(new Group(), kind)
    v.update(p, 1, 1, false, runway.y)
    const bounds = new Box3().setFromObject(v.plane, true)
    assert.ok(Math.abs(bounds.min.y - runway.y) < 0.05, kind)
    assert.ok(Math.abs(v.wingPos[1].distanceTo(v.wingPos[0]) - 2 * fleet[kind].reach) < 1e-5)
    if (kind === 'jet') assert.ok(bounds.max.y - p.y > 2.9)
    if (kind === 'heli') {
      const main = v.plane.getObjectByName('Main rotor'),
        tail = v.plane.getObjectByName('Tail rotor')
      const a = main.rotation.y,
        b = tail.rotation.x
      v.update(p, 0.1, 1.1, false, runway.y)
      assert.notEqual(main.rotation.y, a)
      assert.notEqual(tail.rotation.x, b)
    }
    const banked = { ...p, grounded: false, y: 10, bank: Math.PI / 2 }
    assert.equal(
      waterClearance(banked, () => -5),
      10 - Math.max(fleet[kind].gear, fleet[kind].reach),
    )
    v.update(banked, tick, 2, true, 0)
    assert.equal(v.plane.visible, false)
  }
})
test('FX-09 的双垂尾、翼面和起落架随飞行状态变化，切换模型后只显示当前机型', () => {
  const scene = new Group(),
    select = hangar(scene)
  assert.equal(fleet.jet.code, 'FX-09')
  const p = previewPose('jet')
  const model = select(p, 1, 0, false, 0)
  model.plane.traverse((node) => assert.ok(node.layers.isEnabled(2)))
  const part = (name) => model.plane.getObjectByName('FX-09 ' + name)
  assert.ok(part('canopy'))
  assert.ok(!part('gear').visible)
  assert.ok(part('left fin').rotation.z > Math.PI / 2 && part('right fin').rotation.z < Math.PI / 2)
  assert.equal(model.wingPos.length, 2)
  fly(p, 0.45, { pitch: 1, turn: 1, yaw: 1 })
  select(p, 0.45, 0.45, false, 0)
  assert.ok(part('right aileron').rotation.x < 0 && part('left aileron').rotation.x > 0)
  for (const side of ['left', 'right']) {
    assert.ok(part(side + ' tailplane').rotation.x < 0)
    assert.ok(part(side + ' rudder').rotation.x > 0)
  }
  select(previewPose('heli'), 1, 2, false, 0)
  assert.equal(model.plane.parent.visible, false)
  assert.equal(select(equip(aircraft(true), 'jet'), 1, 3, false, runway.y), model)
  assert.ok(model.plane.parent.visible && part('gear').visible)
  assert.equal(scene.children.filter((o) => o.visible).length, 1)
})
test('首页环绕全程，FX-09 机鼻和翼尖不会出框或遮住标题、机库', () => {
  const p = previewPose('jet'),
    model = makeVehicle(new Group(), 'jet')
  const vp = new Matrix4(),
    projected = new Matrix4(),
    point = new Vector3()
  for (const aspect of [0.93, 1.33, 1.6, 16 / 9, 21 / 9]) {
    const camera = new PerspectiveCamera(53, aspect, 0.32, 19500)
    for (let t = 0; t <= 120; t += 3) {
      showcasePose(p, t)
      filmCamera(camera, p, 'home', t)
      model.update(p, 0.1, t, false, 0)
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      model.plane.traverseVisible((o) => {
        if (!o.isMesh) return
        projected.multiplyMatrices(vp, o.matrixWorld)
        const pos = o.geometry.attributes.position
        for (let n = 0; n < pos.count; n++) {
          point.fromBufferAttribute(pos, n).applyMatrix4(projected)
          if (point.x < -0.21 || point.x > 0.92 || point.y < -0.49 || point.y > 0.72)
            assert.fail('FX-09 framing ' + [aspect, t, ...point.toArray()].join(' / '))
        }
      })
    }
  }
})
test('贴湖出发时五种机型均有安全余量，投影下方和尾波起点进入追尾画面', () => {
  for (const kind of types)
    for (const aspect of [1, 16 / 9, 21 / 9]) {
      const p = skim(kind),
        camera = new PerspectiveCamera(53, aspect, 0.32, 19500)
      assert.equal(p.kind, kind)
      assert.ok(waterClearance(p, heightAt) > 1.4)
      flightCamera(camera)(p, false, tick)
      const center = new Vector3(p.x, p.y, p.z).project(camera)
      const wake = new Vector3(p.x, 0, p.z + 0.4).project(camera)
      assert.ok(wake.y > -0.98 && wake.y < center.y, kind)
    }
})
test('五种实景的时光流转能平滑循环，手动选择时同时更新环境光、雾和太阳', () => {
  const sequence = ['dawn', 'day', 'sea', 'grey', 'dusk', 'dawn']
  for (const [i, name] of sequence.entries()) {
    const t = i * 24
    assert.deepEqual(weatherAt('cycle', t), weatherAt(name, t))
    if (i)
      assert.ok(
        weatherAt('cycle', t - 0.01)
          .sub(weatherAt(name, t))
          .length() < 0.0001,
      )
  }
  const scene = new Scene(),
    sun = new DirectionalLight(),
    hemi = new HemisphereLight()
  scene.fog = new FogExp2()
  const sky = weather(scene, sun, hemi)
  sky.update('day', 0)
  const direct = sun.intensity,
    ambient = hemi.intensity,
    fog = scene.fog.density
  const ray = sky.uniforms.sunDir.value.clone()
  sky.update('grey', 0.1)
  assert.ok(sky.uniforms.climate.value.z > 0 && sky.uniforms.climate.value.z < 0.5)
  sky.update('grey', 4)
  assert.ok(sun.intensity < direct && hemi.intensity < ambient && scene.fog.density > fog)
  sky.update('dusk', 10)
  assert.ok(ray.distanceTo(sky.uniforms.sunDir.value) > 0.18)
})
test('三段巡航都能避开障碍和山坡，各机型在自动、侧拍、环绕镜头中保持居中', () => {
  const world = scenery(new Scene())
  const camera = new PerspectiveCamera(53, 16 / 9, 0.32, 19500)
  assert.deepEqual(
    scenes.map((s) => s.name),
    ['海湾大桥', '雪山垭口', '贴湖掠影'],
  )
  const pos = new Vector3()
  for (const kind of types) {
    const p = previewPose(kind)
    for (let i = 0; i < scenes.length * 200; i++) {
      const t = (i * shotLength) / 200
      assert.equal(tourPose(p, t), Math.floor(i / 200))
      assert.ok(!world.hit(p) && p.y > Math.max(0, heightAt(p.x, p.z)) + fleet[kind].gear)
      for (const style of ['auto', 'side', 'orbit']) {
        filmCamera(camera, p, style, t)
        const eye = camera.position
        assert.ok(eye.y > Math.max(0, heightAt(eye.x, eye.z)))
        pos.set(p.x, p.y, p.z).project(camera)
        assert.ok(Math.abs(pos.x) < 0.001 && Math.abs(pos.y) < 0.001 && Math.abs(pos.z) < 1)
      }
    }
    assert.equal(tourPose(p, shotLength * 3), 0)
  }
})
test('首页给标题留出空间，侧拍和环绕视角随时间变化且不改动玩家姿态', () => {
  const camera = new PerspectiveCamera(53, 16 / 9, 0.32, 19500)
  for (const kind of types) {
    const p = previewPose(kind)
    showcasePose(p, 0)
    filmCamera(camera, p, 'home', 0)
    const center = new Vector3(p.x, p.y, p.z).project(camera)
    assert.ok(center.x > 0.29 && center.x < 0.5)
    camera.clearViewOffset()
    const original = structuredClone(p)
    filmCamera(camera, p, 'side', 0)
    const side = camera.position.clone()
    filmCamera(camera, p, 'orbit', 0)
    const first = camera.position.clone()
    filmCamera(camera, p, 'orbit', 9)
    assert.ok(first.distanceTo(side) > 1 && first.distanceTo(camera.position) > 5)
    assert.deepEqual(p, original)
  }
})
test('鹿群、湖鸥和山鹰按栖息地间歇出现，镜头爬升不会让鸥群瞬移', () => {
  const scene = new Scene(),
    update = wildlife(scene)
  const pieces = scene.getObjectByName('Wildlife · meadow and lake')
  const m = new Matrix4()
  const sample = (t, x, y, z) => {
    update(t, { x, y, z })
    assert.ok(pieces.count <= pieces.instanceMatrix.count)
    return Array.from({ length: pieces.count }, (_, i) => {
      pieces.getMatrixAt(i, m)
      return new Vector3().setFromMatrixPosition(m)
    })
  }
  const herd = sample(0, -843, 86, -545)
  assert.ok(herd.length >= 60)
  assert.ok(herd.every((p) => p.y - heightAt(p.x, p.z) > -0.1 && p.y - heightAt(p.x, p.z) < 3))
  assert.notDeepEqual(herd, sample(1, -843, 86, -545))
  const arriving = sample(71, -843, 86, -545)
  const opacity = pieces.geometry.getAttribute('coverage').getX(0)
  assert.ok(opacity > 0 && opacity < 1)
  assert.ok(arriving.every((p) => p.y - heightAt(p.x, p.z) > -0.1))
  assert.equal(sample(30, -843, 86, -545).length, 0)
  const lake = sample(1, 0, 84, -390)
  assert.ok(lake.some((p) => p.y < 20) && lake.some((p) => p.y > 180))
  assert.deepEqual(lake, sample(1, 0, 86, -390))
  assert.equal(sample(30, 0, 10, -390).length, 0)
  assert.ok(sample(1, 1940, 1540, -6420).length)
  assert.equal(sample(37, 1940, 1540, -6420).length, 0)
  assert.equal(pieces.visible, false)
})
test('村民步行时屈膝，停步时会抬手，切到远景后停止绘制', () => {
  const scene = new Scene(),
    world = scenery(scene)
  const bodies = scene.getObjectByName('Village pedestrians')
  const details = scene.getObjectByName('Villagers · faces, boots and packs')
  const matrix = new Matrix4()
  const position = (mesh, i) => {
    mesh.getMatrixAt(i, matrix)
    return new Vector3().setFromMatrixPosition(matrix)
  }
  const view = { x: 460, y: 110, z: -611 }
  let raised = 0,
    bent = 0
  for (let i = 0; i < bodies.count / 7; i++) {
    const knee = position(bodies, i * 7 + 3),
      boot = position(details, i * 14 + 5)
    if (Math.hypot(knee.x - boot.x, knee.z - boot.z) > 0.18) bent++
    const hand = position(details, i * 14 + 12),
      head = position(bodies, i * 7 + 1)
    if (hand.y > head.y - 0.25) raised++
  }
  assert.ok(raised > 0 && bent > 0)
  const initial = details.instanceMatrix.array.slice()
  world.update(0.31, view)
  assert.notDeepEqual(initial, details.instanceMatrix.array)
  world.update(0.2, { x: 3000, y: 1550, z: -6300 })
  assert.ok(!bodies.visible && !details.visible)
  world.update(0.2, view)
  assert.ok(bodies.visible && details.visible)
})
