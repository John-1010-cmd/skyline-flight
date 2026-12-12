import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const white = 0xf4f4e9,
  rubber = 0x15202a,
  metal = 0x8299a5,
  orange = 0xff5620,
  glass = 0x11354b
const sides = [-1, 1],
  materials = new Map()
function paint(color) {
  if (typeof color !== 'number') return color
  if (!materials.has(color))
    materials.set(
      color,
      new T.MeshPhongMaterial({
        color,
        shininess: color === glass ? 112 : 38,
        specular: color === glass ? 0xb9eeff : 0x364359,
      }),
    )
  return materials.get(color)
}
function mount(parent, node, x = 0, y = 0, z = 0) {
  parent.add(node)
  node.position.set(x, y, z)
  return node
}
const part = (p, geo, color, ...xyz) => mount(p, new T.Mesh(geo, paint(color)), ...xyz)
const unitBox = new T.BoxGeometry(),
  ballGeo = new T.SphereGeometry(1, 20, 13)
function box(p, color, x, y, z, w, h, d) {
  const m = part(p, unitBox, color, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function oval(p, color, x, y, z, w, h, d) {
  const m = part(p, ballGeo, color, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function bar(p, color, a, b, r, t = r, n = 12) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...b),
    v = end.clone().sub(start)
  const m = part(p, new T.CylinderGeometry(t, r, v.length(), n), color)
  m.position.lerpVectors(start, end, 0.5)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
  return m
}
function deck(p, color, points, y, depth) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, z)))
  const bevel = Math.min(0.035, depth * 0.22)
  const panel = part(
    p,
    new T.ExtrudeGeometry(shape, { depth, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel }),
    color,
    0,
    y + depth / 2,
    0,
  )
  panel.rotation.x = Math.PI / 2
  return panel
}
// Elliptical sections along the fuselage, ordered from nose to tail.
function hull(p, color, sections, n = 32) {
  const positions = [],
    indices = []
  sections.forEach(([z, w, h, y = 0], i) => {
    for (let j = 0; j < n; j++) {
      const a = (j * Math.PI * 2) / n
      positions.push(w * Math.cos(a), y + h * Math.sin(a), z)
      if (!i) continue
      const k = (i - 1) * n + j,
        l = (i - 1) * n + ((j + 1) % n)
      indices.push(k, l, k + n, l, l + n, k + n)
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  part(p, geo, color)
  // Match the loft at every station to keep glazing and paint clear of the skin.
  return function panel(side, tone, from, to, bottom, top, raised = 0.014) {
    const pos = [],
      idx = []
    const along = [from, ...sections.map((r) => r[0]).filter((z) => z > from && z < to), to]
    const count = Math.max(2, Math.ceil((top - bottom) * 7))
    along.forEach((z, i) => {
      const k = sections.findIndex((row) => row[0] >= z)
      const a = sections[k - 1],
        b = sections[k],
        u = (z - a[0]) / (b[0] - a[0])
      const at = (j) => a[j] + (b[j] - a[j]) * u
      for (let j = 0; j <= count; j++) {
        const angle = bottom + ((top - bottom) * j) / count
        pos.push(side * (at(1) + raised) * Math.cos(angle), at(3) + (at(2) + raised) * Math.sin(angle), z)
        if (i && j) {
          const v = i * (count + 1) + j
          const tri = [v - count - 2, v - count - 1, v - 1, v - 1, v - count - 1, v]
          idx.push(...(side < 0 ? tri.reverse() : tri))
        }
      }
    })
    const patch = new T.BufferGeometry()
    patch.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    patch.setIndex(idx)
    patch.computeVertexNormals()
    return part(p, patch, tone)
  }
}
function lamp(p, color, x, y, z, r) {
  return oval(p, new T.MeshBasicMaterial({ color }), x, y, z, r, r, r)
}
export { white, rubber, metal, orange, sides, mount, part, box, oval, bar, deck, hull, lamp }

// Hard-edged bodywork. Each cross-section is [z, half width, bottom, top, x centre].
// Using the same eight corners lets an entire panel sweep outwards as well as taper.
export function shell(parent, material, stations, bevel = 0.28) {
  const positions = []
  let previous
  function face(a, b, c) {
    positions.push(...a, ...b, ...c)
  }
  for (const [z, w, base, top, x = 0] of stations) {
    const step = (top - base) * bevel * 0.5,
      rim = w * (1 - bevel)
    const frame = [
      [x + w, base + step, z],
      [x + w, top - step, z],
      [x + rim, top, z],
      [x - rim, top, z],
      [x - w, top - step, z],
      [x - w, base + step, z],
      [x - rim, base, z],
      [x + rim, base, z],
    ]
    if (!previous) {
      for (let j = 1; j < 7; j++) face(frame[0], frame[j + 1], frame[j])
    } else {
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8
        face(previous[j], previous[k], frame[j])
        face(previous[k], frame[k], frame[j])
      }
    }
    previous = frame
  }
  for (let j = 1; j < 7; j++) face(previous[0], previous[j], previous[j + 1])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  // Wrap woven panels around the longitudinal axis before batching. Painted
  // airframe panels get their common projection after assembly instead.
  if (material.bumpMap) {
    const uv = []
    for (let i = 0; i < positions.length; i += 3) {
      uv.push(positions[i + 2] * 4, (positions[i] + positions[i + 1]) * 4)
    }
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  }
  geometry.computeVertexNormals()
  return part(parent, geometry, material)
}

// Batch fixed trim by material once, in each moving group's local space.
// Named meshes, lights with opacity and animated subgroups keep their own transforms.
export function batch(group) {
  const batches = new Map()
  for (const item of group.children) {
    if (item.isGroup || item.isBone) batch(item)
    if (!item.isMesh || item.name || item.material.transparent) continue
    if (!batches.has(item.material)) batches.set(item.material, [])
    batches.get(item.material).push(item)
  }
  for (const [material, items] of batches) {
    if (items.length < 2) continue
    // The H-62 projects one shared print after assembly. Tailored fabrics
    // already have seam-aligned UVs on each part and must retain them.
    const keepUV = material.map && items.every((item) => item.geometry.hasAttribute('uv'))
    const geometries = items.map((item) => {
      item.updateMatrix()
      const geo = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
      if (!keepUV) geo.deleteAttribute('uv')
      return geo.applyMatrix4(item.matrix)
    })
    group.remove(...items)
    part(group, mergeGeometries(geometries), material)
  }
}
