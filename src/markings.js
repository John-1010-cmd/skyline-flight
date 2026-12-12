import * as T from 'three'
import { part } from './model-parts.js'

// Original condensed livery alphabet, cut into opaque strokes. Local axes
// keep the numbers readable when a fairing is mirrored or a fin deflects.
const letters = {
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [30, 1, 1, 14, 16, 16, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  6: [15, 16, 16, 30, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 30],
  '-': [0, 0, 0, 14, 0, 0, 0],
  S: [15, 16, 16, 14, 1, 1, 30],
  K: [17, 18, 20, 24, 20, 18, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  L: [16, 16, 16, 16, 16, 16, 31],
  I: [31, 4, 4, 4, 4, 4, 31],
  N: [17, 25, 25, 21, 19, 19, 17],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  X: [17, 17, 10, 4, 10, 17, 17],
  V: [17, 17, 17, 17, 10, 10, 4],
  P: [30, 17, 17, 30, 16, 16, 16],
  J: [7, 2, 2, 2, 2, 18, 12],
  H: [17, 17, 17, 31, 17, 17, 17],
}
const ink = new Map()
export function stencil(g, label, where, across, up, width, color = 0xeee6cc) {
  if (!ink.has(color))
    ink.set(
      color,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.67,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    )
  const origin = new T.Vector3(...where),
    x = new T.Vector3(...across).normalize(),
    y = new T.Vector3(...up).normalize()
  const units = label.length * 6 - 1
  const scale = width / units
  const pos = []
  const p = new T.Vector3()
  function at(u, v) {
    p.copy(origin)
      .addScaledVector(x, (u - units * 0.5 + (3.5 - v) * 0.132) * scale)
      .addScaledVector(y, (3.5 - v) * scale * 1.11)
    pos.push(...p.toArray())
  }
  for (let i = 0; i < label.length; i++) {
    const rows = letters[label[i]]
    for (let v = 0; v < 7; v++)
      for (let j = 0; j < 5; j++) {
        if (!(rows[v] & (16 >> j))) continue
        const start = i * 6 + j
        while (j < 4 && rows[v] & (8 >> j)) j++
        const end = i * 6 + j + 1
        at(start, v)
        at(start, v + 1)
        at(end, v + 1)
        at(start, v)
        at(end, v + 1)
        at(end, v)
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return part(g, geo, ink.get(color))
}
