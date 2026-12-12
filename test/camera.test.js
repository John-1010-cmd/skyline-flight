import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { aircraft, advance, skim, waterClearance } from '../src/flight.js'
import { attitude, startTrick, tricks } from '../src/aerobatics.js'
import { flightCamera } from '../src/camera.js'

const dt = 1 / 60
const neutral = { pitch: 0, turn: 0, yaw: 0, power: 0 }
const viewUp = (camera) => new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y
test('低空保持翼展占比，掠过湖面时能看到机身和最初六米的尾波', () => {
  for (const aspect of [0.62, 1, 16 / 9]) {
    const camera = new PerspectiveCamera(53, aspect, 0.32, 19500)
    const follow = flightCamera(camera)
    const p = skim()
    let span
    for (const y of [2.5, 5.5, 21, 38, 46, 80, 38, 5.5]) {
      p.y = y
      for (let i = 0; i < 120; i++) follow(p, false, dt)
      follow(p, false, dt)
      const body = new Vector3(p.x, p.y, p.z).project(camera)
      const projectedSpan = new Vector3(p.x + 6.3, p.y, p.z).project(camera).x
      span ??= projectedSpan
      assert.ok(Math.abs(projectedSpan - span) < 0.01 && projectedSpan > 0.42 && projectedSpan < 0.76)
      assert.ok(Math.abs(body.y) < 0.35)
      if (y <= 5.5) {
        const wake = new Vector3(p.x, 0, p.z + 6).project(camera)
        assert.ok(wake.y > -0.95 && wake.y < body.y)
      }
    }
  }
})

test('贴湖和爬升时连续滚转，两侧翼尖始终留在画面内', () => {
  for (const aspect of [0.62, 1, 16 / 9, 21 / 9]) {
    const camera = new PerspectiveCamera(53, aspect, 0.32, 19500)
    const follow = flightCamera(camera)
    for (const y of [7, 15, 38, 80]) {
      const p = { ...skim(), y }
      for (let degrees = 0; degrees <= 360; degrees++) {
        p.bank = (degrees * Math.PI) / 180
        follow(p, false, 1 / 40)
        const q = attitude(p, new Quaternion())
        for (const side of [-1, 1]) {
          const tip = new Vector3(side * 6.31, 0.436, 0.06).applyQuaternion(q).add(p).project(camera)
          assert.ok(Math.abs(tip.x) < 0.95 && Math.abs(tip.y) < 0.95)
        }
      }
    }
  }
})

test('离水净空按最低碰撞点显示，过岸或升高后隐藏', () => {
  const p = skim()
  const water = () => -12
  assert.equal(waterClearance(p, water).toFixed(1), '4.2')
  p.bank = Math.PI / 4
  assert.equal(waterClearance(p, water).toFixed(1), '1.3')
  p.bank = Math.PI / 2
  assert.equal(waterClearance(p, water), 0)
  assert.equal(
    waterClearance(p, () => 1),
    null,
  )
  assert.equal(waterClearance({ ...p, y: 51 }, water), null)
})
test('内筋斗到顶倒飞时，追尾镜头中天空仍然朝上', () => {
  const camera = new PerspectiveCamera(53, 1, 0.32, 19500)
  const follow = flightCamera(camera)
  const p = aircraft()
  startTrick(p, 'KeyL')
  for (let i = 0; i < tricks.KeyL.duration / 2 / dt; i++) {
    advance(p, neutral, dt, () => 0, false)
    follow(p, false, dt)
  }
  assert.ok(Math.abs(p.bank) > 3.13 && Math.abs(p.pitch) < 0.01)
  assert.ok(viewUp(camera) > 0.85, 'camera up.y = ' + viewUp(camera).toFixed(3))
})

test('追尾和机头视角连续穿越垂直姿态、倒飞与交叉操纵时始终朝上且无跳转', () => {
  for (const first of [false, true])
    for (const fps of [30, 90]) {
      const camera = new PerspectiveCamera(first ? 76 : 53, 1, 0.32, 19500)
      const follow = flightCamera(camera)
      const p = { ...aircraft(), y: 1000 }
      const last = camera.quaternion.clone()
      const center = new Vector3()
      follow(p, first, 1 / fps)
      for (const [seconds, controls] of [
        [7.625, { pitch: 1 }],
        [0.42, { turn: -1 }],
        [4, {}],
        [9, { pitch: -1, turn: 0.5 }],
        [12, { turn: 0.5, yaw: -1, pitch: 0.9 }],
        [5, {}],
      ]) {
        for (let i = 0; i < Math.round(seconds * fps); i++) {
          last.copy(camera.quaternion)
          advance(p, { ...neutral, ...controls }, 1 / fps, () => 0, false)
          follow(p, first, 1 / fps)
          assert.ok(viewUp(camera) > 0)
          assert.ok(last.angleTo(camera.quaternion) < 3 / fps)
          if (!first) {
            center.set(p.x, p.y, p.z).project(camera)
            assert.ok(Math.abs(center.x) < 0.01 && Math.abs(center.y) < 0.5)
          }
        }
      }
    }
})
