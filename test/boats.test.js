import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { lakeTraffic } from '../src/boats.js'
import { mastZ } from '../src/sails.js'
import { heightAt } from '../src/terrain.js'

function bay() {
  const scene = new Scene()
  const craft = lakeTraffic(scene)
  const find = (name) => scene.children.filter((obj) => obj.name === name)
  return {
    ...craft,
    boats: find('Sailing yacht'),
    launches: ['Cabin launch', 'Sport launch'].map((name) => scene.getObjectByName(name)),
    wakes: find('Launch wake'),
  }
}

test('帆船有两张弧形帆，静止点附近随波摇摆，碰撞位置跟随桅杆', () => {
  const { boats, update, contains } = bay()
  assert.equal(boats.length, 7)
  assert.equal(
    new Set(boats.map((b) => b.children.find((o) => o.name.startsWith('Regatta sails')).material)).size,
    3,
  )
  const before = boats.map((b) => b.quaternion.clone())
  update(4.2)
  for (const [i, boat] of boats.entries()) {
    assert.ok(boat.quaternion.angleTo(before[i]) > 0.001)
    const sail = boat.children.find((o) => o.name.startsWith('Regatta sails'))
    const { position, uv, gust } = sail.geometry.attributes
    const n = position.count / 2
    assert.equal(uv.count, n * 2)
    for (const start of [0, n]) {
      assert.equal(gust.getX(start), 0)
      assert.ok(gust.array.slice(start, start + n).some((x) => x > 0.04))
      const xs = position.array.slice(start * 3, (start + n) * 3).filter((x, i) => i % 3 === 0)
      assert.ok(Math.max(...xs) > 1)
    }
    const hit = (x, y, z) => contains(...boat.localToWorld(new Vector3(x, y, z)).toArray())
    assert.ok(hit(0, 18, mastZ) && hit(0, 1, -2) && hit(0, 1.9, 1))
    assert.ok(!hit(2, 18, mastZ) && !hit(0, 22, mastZ) && !hit(1.8, 1, -5.89))
    assert.ok(heightAt(boat.position.x, boat.position.z) < -4)
  }
})

test('两条闭合航线全程避开岸线和帆船，船首与前进方向一致', () => {
  const { boats, launches, wakes, update } = bay()
  assert.equal(wakes.length, 2)
  const forward = new Vector3(),
    motion = new Vector3()
  const prev = launches.map((b) => b.position.clone())
  // Ninety seconds covers a complete lap, including the wrap of each heading.
  for (let tick = 1; tick <= 900; tick++) {
    update(tick / 10)
    for (const [i, boat] of launches.entries()) {
      motion.subVectors(boat.position, prev[i])
      motion.y = 0
      forward.set(0, 0, -1).applyQuaternion(boat.quaternion)
      assert.ok(forward.dot(motion.normalize()) > 0.994)
      prev[i].copy(boat.position)
      for (const other of boats) assert.ok(boat.position.distanceTo(other.position) > 18)
      assert.ok(heightAt(boat.position.x, boat.position.z) < -4)
      const { position } = wakes[i].geometry.attributes
      for (let k = 0; k < position.count; k += 9) assert.ok(heightAt(position.getX(k), position.getZ(k)) < 0)
    }
  }
})

test('弯道尾流沿历史轨迹扩散，暂停和远近切换都不会重置航程', () => {
  const { update, boats, launches, wakes } = bay()
  const near = new Vector3(-123, 15, -388)
  update(15, near)
  const snapshot = wakes.map((o) => o.geometry.attributes.position.array.slice())
  const old = launches.map((b) => b.position.clone())
  const attitude = boats[0].quaternion.clone()
  assert.ok(boats[0].getObjectByName('Deck fittings').visible)
  update(15, new Vector3(0, 2450, 0))
  assert.ok(!boats[0].getObjectByName('Deck fittings').visible)
  assert.ok(boats[0].getObjectByName('Hull').visible)
  assert.ok(wakes.every((w) => !w.visible))
  update(15, near)
  assert.ok(boats[0].quaternion.equals(attitude))
  for (const [i, boat] of launches.entries()) {
    assert.ok(boat.position.equals(old[i]))
    assert.ok(wakes[i].visible)
    assert.deepEqual(wakes[i].geometry.attributes.position.array, snapshot[i])
  }
  update(20.695, near)
  for (const [i, wake] of wakes.entries()) {
    const pos = wake.geometry.attributes.position
    const middle = (k) =>
      new Vector3().fromBufferAttribute(pos, k).lerp(new Vector3().fromBufferAttribute(pos, k + 1), 0.5)
    const end = middle(pos.count - 2),
      bow = middle(0)
    assert.ok(end.distanceTo(old[i]) < 6)
    assert.ok(end.distanceTo(launches[i].position) > 45)
    assert.ok(bow.distanceTo(launches[i].position) < 7)
    assert.ok(!launches[i].position.equals(old[i]))
  }
})
