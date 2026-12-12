import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Quaternion, Vector3 } from 'three'
import { advance, aircraft, angle, skim } from '../src/flight.js'
import { attitude, startTrick } from '../src/aerobatics.js'
import { airfoils, animateSurfaces } from '../src/airplane.js'
import { downwash } from '../src/downwash.js'

const water = () => 0
function fly(p, seconds, controls = {}, fps = 60) {
  const input = { power: 0, yaw: 0, turn: 0, pitch: 0, ...controls }
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    assert.equal(advance(p, input, 1 / fps, water, false), null)
  }
}

test('空中无需切换即可向两侧连续滚转两圈，松杆可保持倒飞', () => {
  for (const turn of [-1, 1]) {
    const p = aircraft()
    let total = 0
    for (let i = 0; i < 36; i++) {
      const bank = p.bank
      fly(p, 0.5, { turn })
      total += angle(p.bank - bank)
    }
    assert.ok(Math.abs(total * turn - 4 * Math.PI) < 0.15)
    fly(p, 4.62, { turn })
    assert.ok(Math.abs(p.bank) > 3.12)
    const inverted = p.bank
    fly(p, 2)
    assert.ok(Math.abs(angle(p.bank - inverted)) < 1e-8)
  }
})

test('持续拉杆穿过垂直姿态和倒飞，可连续完成两次内筋斗', () => {
  const p = aircraft()
  for (let round = 0; round < 2; round++) {
    const altitude = p.y
    fly(p, round === 0 ? 7.62 : 7.5, { pitch: 1 })
    assert.ok(Math.abs(p.bank) > 3.12 && Math.abs(p.heading) > 3.12)
    assert.ok(p.y > altitude + 90)
    fly(p, 7.5, { pitch: 1 })
    assert.ok(Math.abs(p.heading) < 0.02 && Math.abs(p.pitch) < 0.02 && Math.abs(p.bank) < 0.02)
  }
})

test('一键滚转耗时 9 秒，内筋斗 15 秒，完成后回到动作前的姿态', () => {
  for (const [key, duration] of [
    ['KeyZ', 9],
    ['KeyX', 9],
    ['KeyL', 15],
  ]) {
    for (const fps of [60, 120]) {
      const p = { ...aircraft(), pitch: 0.09, bank: 0.28, heading: 0.49 }
      const initial = attitude(p, new Quaternion())
      assert.equal(startTrick(p, key), true)
      fly(p, duration / 2, {}, fps)
      assert.ok(initial.angleTo(p.orientation.body) > Math.PI - 0.001)
      assert.ok(p.orientation.trick)
      fly(p, duration / 2, {}, fps)
      assert.equal(p.orientation.trick, null)
      assert.ok(initial.angleTo(p.orientation.body) < 1e-6)
    }
  }
})

test('手动操纵可以随时接管一键动作，地面无法触发翻转', () => {
  assert.equal(startTrick(aircraft(true), 'KeyX'), false)
  const p = aircraft()
  startTrick(p, 'KeyX')
  fly(p, 1.25)
  assert.ok(p.bank > 0.6 && p.bank < 1)
  fly(p, 0.15, { turn: -1 })
  const bank = p.bank
  assert.equal(p.orientation.trick, null)
  fly(p, 9)
  assert.ok(Math.abs(p.bank - bank) < 1e-8 && bank > 0.4)
})

test('真实活动舵面随输入偏转，副翼反向，升降舵同向，方向舵跟舵', () => {
  const parts = airfoils(new Group(), () => null)
  const tip = (name) =>
    new Vector3(0, 0, 1).applyQuaternion(parts.find((p) => p.mesh.name === name).mesh.quaternion)
  const p = aircraft()
  fly(p, 0.5, { turn: 1, pitch: 1, yaw: 1 })
  animateSurfaces(parts, p.surfaces)
  assert.ok(tip('aileronLeft').y < -0.4 && tip('aileronRight').y > 0.4)
  assert.ok(tip('elevatorLeft').y > 0.4 && tip('elevatorRight').y > 0.4)
  assert.ok(tip('rudder').x > 0.4)
  animateSurfaces(parts, aircraft(true).surfaces)
  assert.ok(tip('flapsLeft').y < -0.2 && tip('flapsRight').y < -0.2)
})

test('贴湖产生波纹，越低扰动越强，爬升后余波消退，陆地不激起水波', () => {
  function simulate(y) {
    const p = { ...skim(), y }
    const lake = downwash()
    lake.update(p, 0, true)
    for (let i = 1; i <= 30; i++) {
      p.z -= 0.8
      lake.update(p, i / 60, true)
    }
    const { data } = lake.uniforms.surge.value.image
    let energy = 0,
      area = 0
    for (let i = 3; i < data.length; i += 4) {
      energy += data[i]
      if (data[i] > 4) area++
    }
    return { p, lake, energy, area }
  }
  const { p, lake, energy } = simulate(5.5)
  const samples = [2.5, 5.5, 12, 24, 38, 46, 50].map(simulate)
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i - 1].energy > samples[i].energy)
    assert.ok(samples[i - 1].area > samples[i].area)
  }
  assert.equal(samples.at(-1).energy, 0)
  p.y = 60
  lake.update(p, 0.6, true)
  assert.equal(lake.uniforms.disturbed.value, 1)
  for (let i = 7; i <= 45; i++) lake.update(p, i / 10, true)
  assert.equal(lake.uniforms.disturbed.value, 0)
  lake.update({ ...aircraft(), z: 1400, y: 25 }, 5, true)
  assert.equal(lake.uniforms.disturbed.value, 0)
})
