import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { flightCamera } from '../src/camera.js'
import { deflection, inclination, flightControls } from '../src/controls.js'
import { autoQuality, levels } from '../src/performance.js'
import { advance, aircraft } from '../src/flight.js'
import { equip } from '../src/fleet.js'

test('触控摇杆中心无漂移，斜向也能达到完整行程', () => {
  for (const mode of ['normal', 'fine', 'fast']) {
    assert.deepEqual(deflection(0.06, 0.06, mode), { x: 0, y: 0 })
    assert.equal(deflection(1, 0, mode).x, 1)
    const d = deflection(-2, 2, mode)
    assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-6)
    assert.ok(d.x < 0 && d.y > 0)
  }
  assert.ok(deflection(0.48, 0, 'fine').x < deflection(0.48, 0).x)
  assert.ok(deflection(0.48, 0, 'fast').x > deflection(0.48, 0).x)
})

test('两种横握方向给出相同的体感指令', () => {
  const left = inclination(16, -32, 90),
    right = inclination(-16, 32, 270)
  assert.ok(left.roll > 0 && left.pitch > 0)
  for (const axis of ['pitch', 'roll']) assert.ok(Math.abs(left[axis] - right[axis]) < 1e-6)
})

test('油门滑杆直接设定推力，悬停与刹车在所有机型都能清零', () => {
  for (const kind of ['pack', 'heli', 'bike', 'sport', 'jet']) {
    const p = equip(aircraft(true), kind)
    const commands = { power: 0, pitch: 0, turn: 0, yaw: 0, brake: false, throttle: 0.86 }
    const step = () => advance(p, commands, 1 / 60, () => 0, false)
    step()
    assert.equal(p.throttle, 0.86)
    assert.equal(p.grounded, ['sport', 'jet'].includes(kind))
    commands.throttle = null
    step()
    assert.equal(p.throttle, 0.86)
    commands.throttle = 0
    commands.brake = true
    step()
    assert.equal(p.throttle, 0)
    if (!p.grounded) {
      for (let i = 0; i < 220; i++) step()
      assert.equal(p.speed, 0)
      commands.pitch = 1
      step()
      assert.ok(p.vertical > 0)
    }
  }
})

test('双手控制互相独立，取消指针或转屏会释放捕获，不遗留偏航和滑杆输入', (t) => {
  const old = globalThis.document
  t.after(() => {
    if (old) globalThis.document = old
    else delete globalThis.document
  })
  const make = () => {
    const held = new Set()
    return {
      style: { setProperty() {} },
      firstElementChild: { style: {} },
      classList: { add() {}, remove() {} },
      getBoundingClientRect: () => ({ width: 100, height: 100, left: 0, top: 0, right: 100, bottom: 100 }),
      setPointerCapture: (id) => held.add(id),
      hasPointerCapture: (id) => held.has(id),
      releasePointerCapture: (id) => held.delete(id),
    }
  }
  const nodes = Object.fromEntries(
    ['stick', 'pad', 'thrust', 'lever', 'look', 'leverValue'].map((id) => [id, make()]),
  )
  nodes.lever.querySelector = () => nodes.lever
  globalThis.document = { getElementById: (id) => nodes[id] }
  const controls = flightControls({ stick: 'floating' }, () => {})
  const point = (pointerId, x, y) => ({ pointerId, button: 0, clientX: x, clientY: y, preventDefault() {} })
  nodes.pad.onpointerdown(point(1, 50, 50))
  nodes.pad.onpointermove(point(1, 90, 50))
  nodes.pad.onpointerdown(point(2, 51, 54))
  nodes.pad.onpointerup(point(2))
  nodes.thrust.onpointerdown(point(3, 60, 27))
  const p = equip(aircraft(true), 'heli')
  assert.deepEqual(controls.read(p), { x: 0, y: 0, brake: false, yaw: 1, target: 0.73 })
  assert.deepEqual(controls.read(aircraft()), { x: 1, y: 0, brake: false, yaw: 0, target: 0.73 })
  nodes.pad.onpointercancel(point(1))
  assert.equal(controls.read({}).x, 0)
  assert.equal(controls.read(p).yaw, 0)
  controls.clear()
  assert.equal(nodes.pad.hasPointerCapture(1), false)
  assert.equal(nodes.thrust.hasPointerCapture(3), false)
  assert.deepEqual(controls.read({}), { x: 0, y: 0, brake: false, yaw: 0, target: null })
  nodes.thrust.onpointerdown(point(5, 60, 105))
  nodes.thrust.onpointerup(point(5))
  const rolling = { ...aircraft(true), speed: 12 }
  assert.equal(controls.read(rolling).target, 0)
  assert.equal(controls.read(rolling).brake, true)
  assert.equal(controls.read(p).brake, false)
  assert.equal(controls.read({ ...p, grounded: false, speed: 8 }).brake, true)
  assert.equal(controls.read({ ...p, throttle: 0.1 }).brake, false)
})

test('五张机型卡片和四张投影图独立打包，不依赖移动端 GPU 回读', () => {
  const art = JSON.parse(readFileSync('src/fleet-art.json', 'utf8'))
  const seen = new Set()
  for (const kind of ['sport', 'pack', 'bike', 'heli', 'jet']) {
    for (const key of kind === 'sport' ? ['card'] : ['card', 'shadow']) {
      const uri = art[kind][key]
      const data = Buffer.from(uri.split(',')[1], 'base64')
      assert.match(uri, /^data:image\/png;base64,/)
      assert.deepEqual(
        [data.readUInt32BE(16), data.readUInt32BE(20)],
        key === 'card' ? [288, 144] : [192, 192],
      )
      assert.ok(!seen.has(uri), kind + ' ' + key)
      seen.add(uri)
    }
  }
})

test('镜头旋转和双指变焦不会改变飞机姿态，恢复默认后取景一致', () => {
  const camera = new PerspectiveCamera(53, 844 / 390, 0.32, 19500)
  const follow = flightCamera(camera),
    p = aircraft()
  const start = structuredClone(p)
  follow(p, false, 0.016)
  const eye = camera.position.clone()
  follow(p, false, 0.016, false, { yaw: 1.3, pitch: -0.24, zoom: 1.45 })
  assert.ok(camera.position.distanceTo(eye) > 10)
  assert.equal(camera.zoom, 1.45)
  const center = new Vector3(p.x, p.y, p.z).project(camera)
  assert.ok(Math.abs(center.x) < 0.001 && Math.abs(center.y) < 0.95)
  follow(p, false, 0.016, false, { yaw: 0, pitch: 0, zoom: 1 })
  assert.ok(eye.distanceTo(camera.position) < 0.001)
  assert.equal(camera.zoom, 1)
  assert.deepEqual(p, start)
})

test('自动画质过滤单次卡顿，持续低帧降级并在稳定后恢复，手动画质固定', () => {
  const q = autoQuality('auto', true)
  const step = (seconds, fps) => {
    for (let i = 0; i < seconds * fps; i++) q.frame(1 / fps)
  }
  assert.equal(q.name, 'balanced')
  q.frame(0.75)
  step(1, 20)
  assert.equal(q.name, 'balanced')
  step(3, 20)
  assert.equal(q.name, 'smooth')
  step(4, 20)
  assert.ok(q.pixelRatio(844, 390, 3) < 1)
  step(34, 60)
  assert.equal(q.name, 'high')
  assert.ok(q.pixelRatio(3840, 2160, 3) ** 2 * 3840 * 2160 <= levels.high.pixels + 1)
  q.set('balanced')
  step(20, 15)
  assert.equal(q.name, 'balanced')
  for (const key of ['cloudSteps', 'trees', 'reflection', 'lens'])
    assert.ok(levels.smooth[key] < levels.high[key])
})

test('离线应用的入口和图标使用项目相对路径，启动方向为横屏', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.equal(manifest.orientation, 'landscape')
  assert.equal(manifest.scope, './')
  assert.equal(manifest.start_url, './')
  for (const icon of manifest.icons) {
    const image = readFileSync('public/' + icon.src)
    assert.equal(image.readUInt32BE(16) + 'x' + image.readUInt32BE(20), icon.sizes)
  }
})

test('长按摇杆、双触点和 WebKit 手势阻止网页缩放，单指按钮和菜单滚动仍可用', async (t) => {
  const previous = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: false })
  t.after(() => {
    if (previous) globalThis.matchMedia = previous
    else delete globalThis.matchMedia
  })
  const { guardGestures } = await import('../src/display.js')
  const listeners = new Map()
  guardGestures({ addEventListener: (event, listener) => listeners.set(event, listener) })
  function prevented(event, name, count) {
    let cancelled = false
    listeners.get(event)({
      cancelable: true,
      target: { closest: (list) => list.includes(name) },
      touches: { length: count },
      preventDefault: () => {
        cancelled = true
      },
    })
    return cancelled
  }
  for (const event of ['touchstart', 'touchmove']) {
    for (const id of ['#pad', '#lever', '#look']) assert.ok(prevented(event, id, 1))
    assert.ok(prevented(event, '#modelStage', 2))
    for (const id of ['#launch', '#panel', '#fullFlight']) assert.equal(prevented(event, id, 1), false)
  }
  assert.ok(prevented('contextmenu', '#pad', 1))
  assert.ok(prevented('gesturestart', '#modelStage', 2))
})
