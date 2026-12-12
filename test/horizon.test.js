import test from 'node:test'
import assert from 'node:assert/strict'
import { airspaceRadius } from '../src/flight.js'
import { eachFace, heightAt, mountainTiers } from '../src/terrain.js'
import { horizonDistance, waterFadeDistance } from '../src/atmosphere.js'
import { waterExtent } from '../src/lake.js'

test('空域边缘向外看时，地形和水面在网格尽头前已渐变为天空', () => {
  const viewLimit = airspaceRadius + 35 // Include the whole chase-camera boom.
  assert.ok(mountainTiers.at(-1).extent - viewLimit > horizonDistance)
  assert.ok(waterExtent - viewLimit > waterFadeDistance)
})

test('十六个方位都有两层高低错落的远山，山峰之间保留鞍部', () => {
  for (const [start, minimum] of [
    [9000, 1200],
    [14500, 1800],
  ]) {
    for (let sector = 0; sector < 16; sector++) {
      const outline = []
      for (let i = 0; i < 16; i++) {
        const a = ((sector * 16 + i) * Math.PI) / 128
        let summit = 0
        for (let r = start; r <= start + 5400; r += 100) {
          summit = Math.max(summit, heightAt(Math.cos(a) * r, Math.sin(a) * r))
        }
        outline.push(summit)
      }
      assert.ok(Math.max(...outline) > minimum)
      assert.ok(Math.max(...outline) - Math.min(...outline) > 350)
    }
  }
})

test('远山不同精度的网格共用整条接缝上的顶点，边线均由两个三角形闭合', () => {
  const joins = new Map(
    mountainTiers.slice(1, -1).map(({ extent, step }) => [extent, { step, edges: new Map() }]),
  )
  function record(a, b) {
    const axis = a[0] === b[0] ? 0 : a[2] === b[2] ? 2 : -1
    if (axis < 0) return
    const extent = Math.abs(a[axis]),
      join = joins.get(extent)
    if (!join || Math.max(Math.abs(a[2 - axis]), Math.abs(b[2 - axis])) > extent) return
    assert.equal(Math.abs(a[2 - axis] - b[2 - axis]), join.step)
    const key = a[2 - axis] < b[2 - axis] ? a + '|' + b : b + '|' + a
    join.edges.set(key, (join.edges.get(key) ?? 0) + 1)
  }
  eachFace((a, b, c) => {
    if (Math.max(Math.abs(a[0]), Math.abs(a[2])) < 11000) return
    record(a, b)
    record(b, c)
    record(c, a)
  })
  for (const [extent, { step, edges }] of joins) {
    assert.equal(edges.size, (8 * extent) / step)
    for (const count of edges.values()) assert.equal(count, 2)
  }
})
