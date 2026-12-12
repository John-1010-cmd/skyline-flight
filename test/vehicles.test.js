import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Box3,
  Group,
  SRGBColorSpace,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  Scene,
  Color,
  HemisphereLight,
} from 'three'
import { advance, aircraft, runway, skim } from '../src/flight.js'
import { equip } from '../src/fleet.js'
import { makeVehicle } from '../src/vehicles.js'
import { filmCamera } from '../src/cinema.js'
import { portraitLens } from '../src/portrait-lens.js'
import { flightCamera } from '../src/camera.js'
import { rotorLoad, rotorRate } from '../src/rotor.js'

test('JP-01 的头盔和双喷口响应操纵，喷流随油门拉长，接地时熄灭', () => {
  const model = makeVehicle(new Group(), 'pack')
  const p = equip(aircraft(), 'pack')
  const head = model.plane.getObjectByName('JP-01 helmet')
  const arm = model.plane.getObjectByName('JP-01 left arm')
  const shin = model.plane.getObjectByName('JP-01 left shin')
  const gauge = model.plane.getObjectByName('JP-01 power indicator')
  const lit = () => gauge.children.filter((s) => s.visible).length
  const pods = ['left', 'right'].map((side) => model.plane.getObjectByName('JP-01 ' + side + ' pod'))
  const plumes = pods.map((pod) => pod.getObjectByName('Exhaust plume'))
  p.throttle = 0.15
  model.update(p, 1, 1, false, 0)
  const previous = pods.map((pod) => pod.quaternion.clone())
  const initialLights = lit()
  const initialArm = arm.rotation.z
  const initialShin = shin.rotation.x
  const idle = plumes.map((plume) => plume.scale.z)
  p.throttle = 0.9
  p.surfaces.aileron = 0.43
  p.surfaces.elevator = 0.32
  model.update(p, 1 / 60, 1.1, false, 0)
  assert.ok(head.rotation.y < 0)
  assert.ok(lit() > initialLights)
  assert.notEqual(arm.rotation.z, initialArm)
  assert.notEqual(shin.rotation.x, initialShin)
  for (const [i, pod] of pods.entries()) {
    assert.ok(pod.quaternion.angleTo(previous[i]) > 0.06)
    assert.ok(plumes[i].visible && plumes[i].scale.z > idle[i])
  }
  model.update(equip(aircraft(true), 'pack'), 1 / 60, 2, false, runway.y)
  assert.ok(plumes.every((plume) => !plume.visible))
  assert.equal(lit(), 0)
})

test('VX-03 的骑手和两侧推进舱随转弯倾斜，飞行收起支架，悬停或进场时放下', () => {
  const model = makeVehicle(new Group(), 'bike')
  const p = equip(aircraft(), 'bike')
  const pads = model.plane.getObjectByName('VX-03 landing pads')
  const rider = model.plane.getObjectByName('VX-03 rider')
  const left = model.plane.getObjectByName('VX-03 left fan')
  const right = model.plane.getObjectByName('VX-03 right fan')
  const leftJet = left.getObjectByName('Exhaust plume')
  const rightJet = right.getObjectByName('Exhaust plume')
  p.surfaces.aileron = 0.45
  model.update(p, 1, 1, false, 0)
  assert.ok(!pads.visible && rider.rotation.z < 0)
  assert.ok(left.rotation.x > 0 && right.rotation.x < 0)
  assert.ok(leftJet.parent.scale.x > leftJet.parent.scale.y * 2)
  assert.ok(leftJet.scale.z < rightJet.scale.z)
  assert.equal(leftJet.children.length, 3)
  p.speed = 0
  model.update(p, 1, 2, false, 0)
  assert.ok(pads.visible && pads.position.y < 0.001)
  p.speed = 30
  model.update(p, 1, 3, false, 0)
  assert.ok(!pads.visible)
  p.y = runway.y + 3
  p.z = runway.end - 20
  model.update(p, 1, 4, false, runway.y)
  assert.ok(pads.visible && pads.position.y < 0.001)
  model.update(equip(aircraft(true), 'bike'), 1 / 60, 5, false, runway.y)
  assert.ok(!leftJet.visible && !rightJet.visible)
})

test('H-62 的机鼻、机身与尾梁共用一张多色迷彩贴图，整张蒙皮的纹理坐标有效', () => {
  const model = makeVehicle(new Group(), 'heli')
  const skin = model.plane.getObjectByName('H-62 camouflage')
  const bounds = new Box3().setFromObject(skin, true)
  assert.ok(bounds.min.z < -3 && bounds.max.z > 6)
  const { position, uv } = skin.geometry.attributes
  assert.equal(position.count, uv.count)
  assert.ok(uv.array.every((value) => value >= 0 && value <= 1))
  const map = skin.material.map
  assert.ok(map.isDataTexture && map.colorSpace === SRGBColorSpace)
  const { data } = map.image
  const tones = new Set()
  for (let i = 0; i < data.length; i += 4) tones.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
  assert.ok(tones.size >= 4)
  model.update(equip(aircraft(), 'heli'), 1, 1, false, 0)
  assert.equal(skin.material.map, map)
})

const dt = 1 / 90
function simulate(p, controls, steps) {
  const command = { pitch: 0, yaw: 0, turn: 0, power: 0, brake: false, ...controls }
  for (let i = 0; i < steps; i++)
    assert.equal(
      advance(p, command, dt, () => 0, false),
      null,
    )
}

test('H-62 轻推后有明确的滚转和桨盘响应，松杆消除桨盘偏转且保留机身倾角', () => {
  const p = equip(aircraft(), 'heli')
  const model = makeVehicle(new Group(), 'heli')
  const hub = model.plane.getObjectByName('H-62 swashplate')
  simulate(p, { turn: 1 }, 18)
  const angle = p.bank
  assert.ok(angle > 0.08 && angle < 0.12)
  model.update(p, dt, 0.2, false, 0)
  assert.ok(hub.rotation.z < -0.08)
  simulate(p, {}, 90)
  model.update(p, dt, 1.2, false, 0)
  assert.ok(Math.abs(angle - p.bank) < 1e-6)
  assert.ok(Math.abs(hub.rotation.z) < 1e-4)
})

test('H-62 空格制动可快速刹至悬停，原地升降时主旋翼和下洗的负载跟随升降变化', () => {
  const p = equip(aircraft(), 'heli')
  const model = makeVehicle(new Group(), 'heli')
  const hub = model.plane.getObjectByName('H-62 swashplate')
  const rotor = model.plane.getObjectByName('Main rotor')
  const blade = rotor.children.find((node) => node.isGroup)
  simulate(p, { brake: true }, 23)
  model.update(p, dt, p.elapsed, false, 0)
  assert.ok(hub.rotation.x > 0.03 && model.plane.rotation.x > 0.065)
  simulate(p, { brake: true }, 280)
  assert.equal(p.speed, 0)
  const base = rotorLoad(p)
  let previous = rotor.rotation.y
  simulate(p, { pitch: 1 }, 45)
  model.update(p, dt, p.elapsed, false, 0)
  const pitchUp = blade.rotation.x
  assert.ok(rotorLoad(p) > base + 0.2 && p.vertical > 9 && p.throttle === 0)
  assert.ok(Math.abs((rotor.rotation.y - previous) / dt - rotorRate(p, rotorLoad(p))) < 1e-6)
  simulate(p, { pitch: -1 }, 45)
  model.update(p, dt, p.elapsed, false, 0)
  assert.ok(rotorLoad(p) < base - 0.2 && p.vertical < -9 && blade.rotation.x < pitchUp)
})

test('H-62 悬停偏航时追尾有短暂跟随延迟，松杆后追上机头方向', () => {
  const p = equip(aircraft(), 'heli')
  p.speed = p.throttle = 0
  const camera = new PerspectiveCamera(53, 16 / 9, 0.32, 19500)
  const follow = flightCamera(camera)
  follow(p, false, dt)
  for (let i = 0; i < 37; i++) {
    simulate(p, { yaw: 1 }, 1)
    follow(p, false, dt)
  }
  assert.ok(p.heading + camera.rotation.y > 0.09 && p.heading + camera.rotation.y < 0.2)
  for (let i = 0; i < 90; i++) {
    simulate(p, {}, 1)
    follow(p, false, dt)
  }
  assert.ok(Math.abs(p.heading + camera.rotation.y) < 0.001)
})

test('两套飞行服合批后仍有织物贴图坐标，头盔面罩保留环境反射', () => {
  for (const kind of ['pack', 'bike']) {
    const model = makeVehicle(new Group(), kind)
    let fabric = 0
    model.plane.traverse((o) => {
      if (!o.isMesh || !o.material.bumpMap) return
      const { position, uv } = o.geometry.attributes
      assert.equal(uv.count, position.count)
      assert.ok(uv.array.every(Number.isFinite))
      fabric++
    })
    assert.ok(fabric > 0)
    const helmet = model.plane.getObjectByName((kind === 'bike' ? 'VX-03' : 'JP-01') + ' helmet')
    assert.ok(helmet.children.some((o) => o.material?.envMap && o.material.roughness < 0.15))
  }
})

test('三款垂直起降机型在贴湖与高空滚转一周时，追尾画面保留完整的模型轮廓', () => {
  const vp = new Matrix4(),
    mvp = new Matrix4(),
    v = new Vector3()
  for (const kind of ['pack', 'bike', 'heli']) {
    const model = makeVehicle(new Group(), kind)
    for (const p of [skim(kind), equip(aircraft(), kind)]) {
      const camera = new PerspectiveCamera(53, 16 / 9, 0.32, 19500)
      const follow = flightCamera(camera)
      p.surfaces.aileron = 0.52
      for (let n = 0; n <= 36; n++) {
        p.bank = (n * Math.PI) / 18
        follow(p, false, 0.1)
        model.update(p, 0.1, n / 10, false, 0)
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        model.plane.traverseVisible((o) => {
          if (!o.isMesh || o.material.transparent) return
          mvp.multiplyMatrices(vp, o.matrixWorld)
          const pts = o.geometry.attributes.position
          for (let i = 0; i < pts.count; i++) {
            v.fromBufferAttribute(pts, i).applyMatrix4(mvp)
            if (!(Math.abs(v.x) < 0.99 && Math.abs(v.y) < 0.99))
              assert.fail(kind + ' ' + n * 10 + '° ' + v.toArray())
          }
        })
      }
    }
  }
})

test('VX-03 加速、减速与左右压弯时手臂长度不变，肘和握把始终相接', () => {
  const model = makeVehicle(new Group(), 'bike')
  const p = equip(aircraft(), 'bike')
  const joint = new Vector3(),
    end = new Vector3()
  for (const side of [-1, 1]) {
    const find = (part) => model.plane.getObjectByName('VX-03 ' + part + ' ' + side)
    const upper = find('upper'),
      forearm = find('forearm'),
      hand = find('glove')
    const initialUpper = upper.scale.y,
      initialForearm = forearm.scale.y
    for (const aileron of [-1, -0.5, 0, 0.5, 1])
      for (const throttle of [0, 0.4, 1]) {
        p.throttle = throttle
        p.surfaces.aileron = aileron
        p.bank = aileron * 1.1
        model.update(p, dt, 1, false, 0)
        assert.ok(Math.abs(upper.scale.y - initialUpper) < 1e-6)
        assert.ok(Math.abs(forearm.scale.y - initialForearm) < 1e-6)
        for (const [from, to] of [
          [upper, forearm],
          [forearm, hand],
        ]) {
          end.set(0, 1, 0).applyMatrix4(from.matrixWorld)
          assert.ok(end.distanceTo(to.getWorldPosition(joint)) < 1e-6)
        }
      }
  }
})

test('人物装备和衣料的接触阴影烘焙在顶点上，转向时重复使用', () => {
  for (const kind of ['pack', 'bike']) {
    const model = makeVehicle(new Group(), kind)
    const p = equip(aircraft(), kind)
    const colors = new Map()
    let dark = 1,
      bright = 0
    model.plane.traverse((node) => {
      if (!node.isMesh || !node.material.isMeshStandardMaterial) return
      const { color, position } = node.geometry.attributes
      assert.ok(node.material.vertexColors && color.normalized)
      assert.equal(color.count, position.count)
      colors.set(node, color)
      if (!node.material.bumpMap) return
      assert.ok(node.material.sheen > 0 && node.material.roughness > 0.6)
      for (let i = 0; i < color.count; i++) {
        dark = Math.min(dark, color.getX(i))
        bright = Math.max(bright, color.getX(i))
      }
    })
    assert.ok(dark < 0.55 && bright > 0.92)
    p.surfaces.aileron = -0.45
    model.update(p, dt, 1, false, 0)
    for (const [node, color] of colors) assert.equal(node.geometry.attributes.color, color)
  }
})

test('两种人物侧拍在横竖屏和翻转时留出边距，切回环绕恢复焦距', () => {
  const vp = new Matrix4(),
    mvp = new Matrix4(),
    point = new Vector3()
  for (const kind of ['pack', 'bike']) {
    const p = equip(aircraft(), kind)
    const model = makeVehicle(new Group(), kind)
    for (const aspect of [9 / 16, 1.33, 16 / 9]) {
      const camera = new PerspectiveCamera(53, aspect, 0.32, 19500)
      for (let n = 0; n < 16; n++) {
        p.pitch = (Math.sin((n * Math.PI) / 8) * Math.PI) / 2
        p.bank = 0.58 * n
        p.surfaces.aileron = 0.49
        model.update(p, dt, n, false, 0)
        filmCamera(camera, p, 'side', n)
        assert.ok(camera.zoom > 1)
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        model.plane.traverseVisible((node) => {
          if (!node.isMesh || node.material.transparent) return
          mvp.multiplyMatrices(vp, node.matrixWorld)
          const pos = node.geometry.attributes.position
          for (let i = 0; i < pos.count; i++) {
            point.fromBufferAttribute(pos, i).applyMatrix4(mvp)
            if (!(Math.abs(point.x) < 0.99 && Math.abs(point.y) < 0.99))
              assert.fail(kind + ' ' + aspect + ' ' + n + ' ' + point.toArray())
          }
        })
      }
      filmCamera(camera, p, 'orbit', 1)
      assert.equal(camera.zoom, 1)
    }
  }
})

test('人物侧拍通过竖直方向时平滑转向，只有选机和侧拍对人物合焦', () => {
  const camera = new PerspectiveCamera(53, 16 / 9, 0.32, 19500)
  const p = equip(aircraft(), 'bike')
  p.pitch = Math.PI / 2 - 0.006
  const aim = new Vector3(p.x, p.y, p.z)
  const focus = filmCamera(camera, p, 'side', 0.8, dt)
  assert.ok(Math.abs(focus - aim.distanceTo(camera.position)) < 1e-6)
  const before = camera.quaternion.clone()
  p.heading += Math.PI
  p.bank = Math.PI
  filmCamera(camera, p, 'side', 0.8 + dt, dt)
  assert.ok(before.angleTo(camera.quaternion) < 0.035)
  assert.equal(filmCamera(camera, p, 'auto', 1), 0)
  assert.equal(filmCamera(camera, p, 'orbit', 1), 0)
  assert.ok(filmCamera(camera, p, 'home', 1) > 0)
  assert.equal(filmCamera(camera, equip(aircraft(), 'heli'), 'side', 1), 0)
})

test('景深只柔化景物，前景与地形共用灯光，绘制后恢复视图与缓冲区', () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const landscape = new Group(),
    pilot = new Group(),
    light = new HemisphereLight()
  landscape.layers.enable(1)
  light.layers.enable(1)
  scene.add(landscape, pilot, light)
  const bg = (scene.background = new Color(0xaccddd))
  const focus = portraitLens(scene)
  let buffer = null
  const passes = []
  const renderer = {
    autoClear: true,
    getDrawingBufferSize: (v) => v.set(960, 600),
    getRenderTarget: () => buffer,
    setRenderTarget: (target) => {
      buffer = target
    },
    render(s, c) {
      if (s !== scene) return
      passes.push([
        c.layers.test(landscape.layers),
        c.layers.test(pilot.layers),
        c.layers.test(light.layers),
        this.autoClear,
        !!buffer?.depthTexture,
      ])
    },
  }
  focus(renderer, camera, 3)
  assert.deepEqual(passes, [
    [true, false, true, true, true],
    [false, true, true, false, false],
  ])
  assert.equal(camera.layers.mask, 1)
  assert.equal(renderer.autoClear, true)
  assert.equal(buffer, null)
  assert.equal(scene.background, bg)
})
