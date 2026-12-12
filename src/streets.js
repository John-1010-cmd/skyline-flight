import * as T from 'three'
import { heightAt, villagesPlan } from './terrain.js'
import { halfWidth } from './districts.js'

export function streetNetwork() {
  return villagesPlan
}

export function paveStreets(scene, props, network) {
  const positions = [],
    colors = [],
    tone = new T.Color()
  function quad(a, b, c, d, paint) {
    tone.set(paint)
    for (const p of [a, b, c, a, c, d]) {
      positions.push(...p)
      colors.push(tone.r, tone.g, tone.b)
    }
  }
  function edge(p, r, up = 0) {
    return [p.x + p.nx * r, p.y + up, p.z + p.nz * r]
  }
  const wall = 0x9c927f,
    curb = 0xe0d1b6
  const entrances = network.stairs.flatMap((path) => [path[0], path.at(-1)])
  for (const { street: p, sn, cs } of network.plots)
    entrances.push({ x: p.x - sn * halfWidth, z: p.z - cs * halfWidth })
  // Low rails belong on the downhill verge only. Posts stop on the inset
  // coping, leaving the masonry face uninterrupted below the pavement.
  function guard(p, sign) {
    const r = sign * 8
    return (
      p.y - heightAt(p.x + p.nx * r, p.z + p.nz * r) > 1.62 &&
      !entrances.some(
        (a) => Math.hypot(a.x - p.x - p.nx * sign * halfWidth, a.z - p.z - p.nz * sign * halfWidth) < 3.55,
      )
    )
  }
  for (const loop of network.loops) {
    const nodes = loop.nodes
    const rails = [-1, 1].map((sign) => nodes.map((p) => guard(p, sign)))
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        b = nodes[i]
      quad(edge(a, -halfWidth), edge(a, halfWidth), edge(b, halfWidth), edge(b, -halfWidth), 0xc9b59a)
      for (const sign of [-1, 1]) {
        const r = sign * halfWidth,
          inside = r - sign * 0.34
        const u = edge(a, r),
          v = edge(b, r)
        const base = ([x, , z]) => [x, heightAt(x, z) - 0.38, z]
        quad(u, v, base(v), base(u), wall)
        quad(edge(a, r, 0.075), edge(a, inside, 0.075), edge(b, inside, 0.075), edge(b, r, 0.075), curb)
        quad(u, v, edge(b, r, 0.075), edge(a, r, 0.075), curb)
        quad(edge(a, inside), edge(b, inside), edge(b, inside, 0.075), edge(a, inside, 0.075), curb)
        const row = rails[sign === 1 ? 1 : 0]
        if (!row[i - 1] || !row[i]) continue
        const offset = r - sign * 0.185
        const post = (p) => {
          const [x, y, z] = edge(p, offset)
          props.trim(x, y + 0.55, z, 0.124, 1, 0.124, 0x594e42)
        }
        post(a)
        if (!row[i === nodes.length - 1 ? 1 : i + 1]) post(b)
        props.line(edge(a, offset, 1.02), edge(b, offset, 1.02), 0.059, 0x775638, 6)
        props.line(edge(a, offset, 0.53), edge(b, offset, 0.53), 0.034, 0x756450, 5)
      }
      props.collider(
        Math.min(a.x, b.x) - halfWidth,
        Math.min(a.y, b.y, heightAt(a.x, a.z)) - 5,
        Math.min(a.z, b.z) - halfWidth,
        Math.max(a.x, b.x) + halfWidth,
        Math.max(a.y, b.y) + 0.2,
        Math.max(a.z, b.z) + halfWidth,
      )
    }
    const lamps = Math.round(loop.length / 26)
    for (let i = 0; i < lamps; i++) {
      const { x, y, z } = loop.at(((i + 0.35) * loop.length) / lamps, 2.51)
      if (entrances.some((p) => Math.hypot(x - p.x, z - p.z) < 2.85)) continue
      props.trim(x, y + 1.89, z, 0.18, 3.9, 0.18, 0x394f64)
      props.trim(x, y + 4.04, z, 0.68, 0.8, 0.68, 0xffde8a)
      props.trim(x, y + 4.5, z, 0.93, 0.2, 0.93, 0x394f64)
    }
  }
  // Consecutive treads share their edge vertices around each curved approach.
  for (const path of network.stairs) {
    const span = 1.6
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        delta = a.y - b.y
      const left = edge(a, -span),
        right = edge(a, span)
      const endLeft = edge(b, -span, delta),
        endRight = edge(b, span, delta)
      quad(left, right, endRight, endLeft, a.landing ? 0xe7d7bc : 0xdec9a9)
      if (delta) quad(endLeft, endRight, edge(b, span), edge(b, -span), 0xa79070)
      for (const side of [-span, span]) {
        const p = edge(a, side),
          q = edge(b, side, delta)
        quad(p, q, edge(b, side, -1.52), edge(a, side, -1.52), wall)
      }
      props.collider(
        Math.min(a.x, b.x) - span,
        a.y - 1.5,
        Math.min(a.z, b.z) - span,
        Math.max(a.x, b.x) + span,
        a.y + 0.1,
        Math.max(a.z, b.z) + span,
      )
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const paving = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  paving.name = 'Hillside streets'
  scene.add(paving)
}
