import test from 'node:test'
import assert from 'node:assert/strict'
import { phrase } from '../src/music.js'
import { defaultMix, windMix, engineMix } from '../src/sound.js'

test('《晨航》在第二遍变换伴奏，64 小节后回到开头，所有音符都能在小节内起奏', () => {
  assert.notDeepEqual(phrase(0), phrase(32))
  for (let bar = 0; bar < 64; bar++) {
    const notes = phrase(bar)
    assert.deepEqual(notes, phrase(bar + 64))
    assert.equal(notes.filter((note) => note.string).length, 4)
    assert.ok(notes.some((note) => !note.string))
    for (const { pitch, at, gain, seconds, pan } of notes) {
      assert.ok(Number.isInteger(pitch) && pitch >= 28 && pitch <= 81)
      assert.ok(at >= 0 && at < (4 * 60) / 76)
      assert.ok(gain > 0 && gain < 1)
      assert.ok(seconds > 0 && seconds < 6)
      assert.ok(pan >= -1 && pan <= 1)
    }
  }
})

test('静止时风声归零，高速风声有上限，滑跑加速时发动机从低音量平滑恢复', () => {
  for (const load of [0, 0.75, 1]) {
    assert.equal(windMix(0, load).gain, 0)
    assert.ok(windMix(45, load).gain < windMix(85, load).gain)
    assert.deepEqual(windMix(85, load), windMix(300, load))
    assert.ok(windMix(300, load).hz <= 800 && windMix(300, load).gain < 0.5)
  }
  const parked = { grounded: true, speed: 0, throttle: 0 }
  assert.ok(engineMix(parked) < 0.25)
  assert.ok(engineMix(parked) < engineMix({ ...parked, throttle: 0.5 }))
  assert.equal(engineMix({ ...parked, throttle: 1 }), 1)
  assert.equal(engineMix({ ...parked, speed: 35 }), 1)
  assert.equal(engineMix({ ...parked, grounded: false }), 1)
})

test('旧设置升级保留机型，两路音量独立存储并支持零值，异常值回退到默认值', async (t) => {
  const previous = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: false })
  t.after(() => {
    if (previous) globalThis.matchMedia = previous
    else delete globalThis.matchMedia
  })
  const { preferences } = await import('../src/preferences.js')
  let saved = JSON.stringify({ kind: 'heli' })
  const storage = {
    getItem: () => saved,
    setItem: (_, value) => {
      saved = value
    },
  }
  const options = preferences(storage)
  assert.equal(options.kind, 'heli')
  assert.equal(options.music, defaultMix.music)
  assert.equal(options.effects, defaultMix.effects)
  options.music = 100
  options.effects = 0
  options.save()
  assert.equal(preferences(storage).music, 100)
  assert.equal(preferences(storage).effects, 0)
  saved = JSON.stringify({ music: 0, effects: 101 })
  assert.equal(preferences(storage).music, 0)
  assert.equal(preferences(storage).effects, defaultMix.effects)
  saved = JSON.stringify({ music: '60', effects: -5 })
  assert.equal(preferences(storage).music, defaultMix.music)
  assert.equal(preferences(storage).effects, defaultMix.effects)
})
