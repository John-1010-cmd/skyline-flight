import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import {
  aircraft,
  advance,
  approach,
  bearing,
  angle,
  clamp,
  recover,
  gates,
  passes,
  runway,
  gearHeight,
  mountainPass,
  returnWarningRadius,
} from '../src/flight.js'
import { heightAt } from '../src/terrain.js'
import { scenery } from '../src/scenery.js'

const world = scenery(new Scene())
const neutral = { pitch: 0, yaw: 0, turn: 0, power: 0, brake: false }
function step(p, commands = {}, course = true, dt = 1 / 60) {
  const event = advance(p, { ...neutral, ...commands }, dt, heightAt, course)
  return event || (world.hit(p) ? 'obstacle' : null)
}

test('空中出发的初始航向穿过第一个环，帧率变化不影响计数', () => {
  for (const fps of [30, 60, 120]) {
    const p = aircraft()
    const events = []
    for (let i = 0; i < fps * 10; i++) {
      const event = step(p, {}, true, 1 / fps)
      if (event) events.push(event)
    }
    assert.deepEqual(events, ['pass'])
    assert.equal(p.next, 1)
    assert.ok(Math.abs(p.z + 500) < 1)
    assert.equal(p.y, 210)
  }
})

test('雪山出发可直飞 90 秒，沿途避开地形和返航警戒带', () => {
  const p = mountainPass()
  let clearance = Infinity
  for (let i = 0; i < 90 * 60; i++) {
    assert.equal(step(p, {}, false), null)
    assert.ok(Math.hypot(p.x, p.z) < returnWarningRadius)
    clearance = Math.min(clearance, p.y - heightAt(p.x, p.z))
  }
  assert.ok(clearance > 250)
  assert.ok(p.x < 0)
})

test('穿环按轨迹与圆面的交点计分，擦边绕过不能得分', () => {
  const gate = gates[0]
  const before = { ...gate, z: gate.z + 50 }
  const after = { ...gate, z: gate.z - 50 }
  assert.ok(passes(before, after, gate))
  assert.ok(passes(after, before, gate))
  assert.equal(passes({ ...before, x: gate.r + 1 }, { ...after, x: gate.r + 1 }, gate), false)
  assert.equal(passes(before, before, gate), false)
})

test('用左右压杆和反向修正飞完八环，不撞障碍，终点只结算一次', () => {
  const p = aircraft()
  const events = []
  let turn = 0
  for (let i = 0; i < 60 * 180; i++) {
    // Simulate a pilot tapping the keys, including opposite input to exit each turn.
    if (i % 6 === 0) {
      const error = angle(bearing(p, gates[p.next]) - p.heading)
      const bank = clamp(error * 3, -1.11, 1.11)
      turn = Math.abs(p.bank - bank) < 0.046 ? 0 : Math.sign(bank - p.bank)
    }
    const event = step(p, { turn })
    if (event) events.push(event)
    if (event && event !== 'pass') break
  }
  assert.deepEqual(events, [...Array(7).fill('pass'), 'finish'])
  assert.equal(p.next, 8)
  assert.equal(step(p), null)
})

test('从上一航环恢复保留进度和用时，机头对准下一环', () => {
  for (let next = 1; next < gates.length; next++) {
    const p = recover(next, 42)
    assert.equal(p.next, next)
    assert.equal(p.elapsed, 42)
    assert.equal(bearing(p, gates[next]), p.heading)
    let event
    for (let i = 0; i < 60 * 30 && !event; i++) event = step(p)
    assert.equal(event, next === 7 ? 'finish' : 'pass')
  }
})

test('自由飞行不计分，松杆保持俯仰和横滚角，倾斜时继续转弯', () => {
  const p = aircraft()
  for (let i = 0; i < 600; i++) assert.equal(step(p, {}, false), null)
  assert.equal(p.next, 0)
  for (let i = 0; i < 63; i++) step(p, { turn: 1, pitch: 1 }, false)
  assert.ok(p.bank > 0.6 && p.pitch > 0.2 && p.y > 210)
  const { bank, pitch, heading } = p
  for (let i = 0; i < 180; i++) step(p, {}, false)
  assert.ok(Math.abs(p.bank - bank) < 1e-8 && Math.abs(p.pitch - pitch) < 1e-8)
  assert.ok(Math.abs(angle(p.heading - heading)) > 0.1)
  assert.ok(Math.abs(p.surfaces.aileron) < 0.001 && Math.abs(p.surfaces.elevator) < 0.001)
})

test('跑道起飞必须先获得速度，持续滑跑不抬头会冲出跑道', () => {
  const p = aircraft(true)
  for (let i = 0; i < 60; i++) step(p, { pitch: 1 })
  assert.ok(p.grounded && p.speed === 0)
  for (let i = 0; i < 60 * 7; i++) assert.equal(step(p, { power: 1, pitch: 1 }), null)
  assert.ok(!p.grounded && p.y > runway.y + gearHeight + 5)
  const taxi = aircraft(true)
  let event
  for (let i = 0; i < 60 * 30 && !event; i++) event = step(taxi, { power: 1 })
  assert.equal(event, 'overrun')
})

test('降落练习可稳定接地并刹停，过快或下沉过猛会失败', () => {
  const p = approach()
  let event
  for (let i = 0; i < 60 * 40 && !event; i++) event = step(p, {}, false)
  assert.equal(event, 'landed')
  assert.ok(p.grounded && p.z > runway.start && p.z < runway.end)
  for (let i = 0; i < 60 * 4; i++) assert.equal(step(p, { brake: true }, false), null)
  assert.equal(p.speed, 0)
  for (const [speed, pitch] of [
    [56, -0.04],
    [33, -0.29],
  ]) {
    const fast = { ...aircraft(), z: 1400, y: runway.y + gearHeight + 0.01, speed, pitch }
    assert.equal(step(fast, {}, false), 'hard')
  }
})

test('水面、地面、桥塔和空域边界各自触发相应判定', () => {
  assert.equal(step({ ...aircraft(), y: 1 }), 'water')
  assert.equal(step({ ...aircraft(), x: -270, z: -480, y: 12 }), 'terrain')
  assert.equal(step({ ...aircraft(), x: 227, z: -1393, y: 156 }), 'obstacle')
  assert.equal(step({ ...aircraft(), x: 8750, y: 2260 }), 'boundary')
})
