import * as T from 'three'
import { clamp } from './flight.js'

// Contour roads with stair lanes between the terraces. Positive local Z faces the water.
const streets = [
  [
    [298, -715],
    [291, -666],
    [303, -606],
    [337, -553],
    [382, -501],
    [449, -462],
    [544, -441],
  ],
  [
    [345, -727],
    [328, -676],
    [337, -622],
    [370, -571],
    [419, -520],
    [480, -485],
    [572, -475],
  ],
  [
    [394, -731],
    [371, -673],
    [390, -609],
    [437, -561],
    [493, -534],
    [580, -518],
  ],
  [
    [453, -724],
    [425, -672],
    [434, -617],
    [496, -577],
    [587, -570],
  ],
  [
    [-635, 584],
    [-646, 645],
    [-640, 714],
    [-614, 787],
  ],
  [
    [-587, 590],
    [-601, 644],
    [-593, 711],
    [-557, 784],
  ],
  [
    [-514, 582],
    [-545, 625],
    [-548, 686],
    [-507, 749],
    [-442, 773],
    [-394, 760],
  ],
  [
    [-467, 596],
    [-489, 642],
    [-473, 692],
    [-401, 708],
  ],
]

// Hairpins join adjacent contours at BOTH ends. Control points follow the
// local ridgeline so the outer edge of each bend stays on the hillside.
const bends = [
  [
    [
      [570, -437],
      [592, -444],
      [595, -463],
    ],
    [
      [348, -740],
      [330, -744],
      [309, -735],
    ],
  ],
  [
    [
      [605, -517],
      [618, -534],
      [610, -557],
    ],
    [
      [458, -741],
      [438, -752],
      [412, -746],
    ],
  ],
  [
    [
      [-600, 802],
      [-574, 805],
      [-556, 796],
    ],
    [
      [-586, 576],
      [-601, 565],
      [-624, 569],
    ],
  ],
  [
    [
      [-380, 744],
      [-381, 726],
      [-389, 713],
    ],
    [
      [-458, 578],
      [-475, 567],
      [-499, 570],
    ],
  ],
]
const transfers = [
  [0, 1, 0.23, 0.21],
  [1, 2, 0.21, 0.2],
  [2, 3, 0.2, 0.24],
  [0, 1, 0.76, 0.75],
  [1, 2, 0.75, 0.72],
  [2, 3, 0.72, 0.69],
  [4, 5, 0.32, 0.34],
  [5, 6, 0.34, 0.27],
  [6, 7, 0.27, 0.26],
  [4, 5, 0.83, 0.82],
  [5, 6, 0.82, 0.58],
  [6, 7, 0.67, 0.92],
]
export const halfWidth = 3.05
export const porch = 1.18
export const frontYard = 8.3

// Start and finish square to the kerb even when two contour streets meet the
// stairway at different angles. Each node is the leading edge of one tread.
function stairLane([a, b]) {
  const inset = (p, q, d) => {
    const x = Math.sin(p.yaw),
      z = Math.cos(p.yaw)
    const side = Math.sign((q.x - p.x) * x + (q.z - p.z) * z)
    return new T.Vector3(p.x + x * d * side, 0, p.z + z * d * side)
  }
  const curb = halfWidth - 0.12
  const curve = new T.CubicBezierCurve3(
    inset(a, b, curb),
    inset(a, b, curb + 8),
    inset(b, a, curb + 8),
    inset(b, a, curb),
  )
  const length = curve.getLength(),
    porch = 1.52
  const count = Math.ceil(Math.abs(b.y - a.y) / 0.17),
    flights = Math.ceil(count / 12)
  const extra = 0.82,
    tread = (length - 2 * porch - extra * (flights - 1)) / (count - 1)
  const points = []
  let d = 0
  for (let i = 0; i <= count + 1; i++) {
    const t = Math.min(d / length, 1)
    const { x, z } = curve.getPointAt(t),
      tangent = curve.getTangentAt(t)
    const y = a.y + (b.y - a.y) * Math.min(1, i / count) + 0.035
    const landing =
      i === 0 || i >= count || Math.floor((i * flights) / count) > Math.floor(((i - 1) * flights) / count)
    points.push({ x, z, y, nx: -tangent.z, nz: tangent.x, landing })
    d += i === 0 || i === count ? porch : tread + (landing ? extra : 0)
  }
  return points
}

// Use one set of vertices for the paving, front doors and pedestrian routes.
function route(nodes, reverse = false) {
  const offsets = [0]
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      b = nodes[i]
    offsets.push(offsets[i - 1] + Math.hypot(b.x - a.x, b.z - a.z))
  }
  const length = offsets.at(-1)
  function at(distance, lane = 0) {
    const d = clamp(reverse ? length - distance : distance, 0, length)
    let lo = 0,
      hi = nodes.length - 1
    while (hi > lo + 1) {
      const mid = (hi + lo) >> 1
      if (offsets[mid] < d) lo = mid
      else hi = mid
    }
    const a = nodes[lo],
      b = nodes[hi],
      t = (d - offsets[lo]) / (offsets[hi] - offsets[lo])
    const side = reverse ? -1 : 1
    const nx = (a.nx + (b.nx - a.nx) * t) * side,
      nz = (a.nz + (b.nz - a.nz) * t) * side
    return {
      x: a.x + (b.x - a.x) * t + lane * nx,
      z: a.z + (b.z - a.z) * t + lane * nz,
      y: a.y + (b.y - a.y) * t + 0.06,
      yaw: Math.atan2(nx, nz),
    }
  }
  return { nodes, length, at }
}

export function planDistricts(ground, rng) {
  const loops = [],
    paths = []
  for (const [k, [end, start]] of bends.entries()) {
    const a = streets[2 * k],
      b = streets[2 * k + 1]
    const points = [...a, ...end, ...[...b].reverse(), ...start].map(([x, z]) => new T.Vector3(x, 0, z))
    const curve = new T.CatmullRomCurve3(points, true)
    const nodes = [],
      indices = []
    for (let i = 0; i < points.length; i++) {
      indices.push(nodes.length)
      const steps = Math.ceil(points[i].distanceTo(points[(i + 1) % points.length]) / 3.35)
      for (let j = 0; j < steps; j++) {
        const t = (i + j / steps) / points.length
        const { x, z } = curve.getPoint(t),
          tangent = curve.getTangent(t)
        const nx = -tangent.z,
          nz = tangent.x
        const y = ground(x, z) + 0.32
        nodes.push({ x, z, y, nx, nz })
      }
    }
    // Balance cuts and fills on both sides of a bend. The upper and lower
    // grade envelopes meet halfway, keeping the deck near the original contour.
    const profile = nodes.map((p) => p.y)
    const bounds = [-1, 1].map((sign) => {
      const values = profile.slice()
      for (const dir of [-1, 1]) {
        const n = nodes.length
        for (let k = 0; k < 2 * n; k++) {
          const i = (2 * n + dir * k) % n,
            j = (i + dir + n) % n
          const a = nodes[i],
            b = nodes[j]
          const rise = 0.215 * Math.hypot(a.x - b.x, a.z - b.z)
          if ((values[i] - values[j]) * sign > rise) values[j] = values[i] - sign * rise
        }
      }
      return values
    })
    for (let i = 0; i < nodes.length; i++) {
      let total = 0
      for (let k = -4; k <= 4; k++) {
        const j = (i + k + nodes.length) % nodes.length
        total += (bounds[0][j] + bounds[1][j]) * (5 - Math.abs(k))
      }
      nodes[i].y = total / 50
    }
    const j = a.length + end.length
    paths.push(
      route(nodes.slice(0, indices[a.length - 1] + 1)),
      route(nodes.slice(indices[j], indices[j + b.length - 1] + 1), true),
    )
    nodes.push(nodes[0])
    loops.push(route(nodes))
  }
  const crossings = () =>
    transfers.map(([a, b, u, v]) => [paths[a].at(paths[a].length * u), paths[b].at(paths[b].length * v)])

  // Ease large differences between adjacent streets over the length of a block.
  // This leaves space for landings on the transverse flights of steps.
  for (let i = 0; i < 5; i++)
    for (const [a, b] of crossings()) {
      const limit = (Math.hypot(a.x - b.x, a.z - b.z) - 2 * halfWidth) * 0.43
      const excess = b.y - a.y - clamp(b.y - a.y, -limit, limit)
      if (!excess) continue
      for (const loop of loops)
        for (const p of loop.nodes.slice(1)) {
          for (const [anchor, sign] of [
            [a, 1],
            [b, -1],
          ]) {
            const along = (p.x - anchor.x) * Math.cos(anchor.yaw) - (p.z - anchor.z) * Math.sin(anchor.yaw)
            const across = (p.x - anchor.x) * Math.sin(anchor.yaw) + (p.z - anchor.z) * Math.cos(anchor.yaw)
            const d = Math.hypot(along / 54, across / 19)
            if (d < 1) p.y += sign * 0.25 * excess * (1 + Math.cos(Math.PI * d))
          }
        }
    }
  // Form a short level junction, including both corners of the landing.
  const landings = new Map(),
    fixed = new Set()
  for (const p of crossings().flat()) landings.set(p.x + ',' + p.z, p)
  for (const a of landings.values())
    for (const loop of loops)
      for (const p of loop.nodes.slice(1)) {
        const d = Math.hypot(p.x - a.x, p.z - a.z)
        if (d >= 17) continue
        const t = clamp((d - 4.4) / 12.6, 0, 1)
        p.y += (a.y - p.y) * (1 - t * t * (3 - 2 * t))
        if (d <= 4.4) fixed.add(p)
      }
  // Spread any remaining grade change away from the level junctions.
  for (const { nodes } of loops)
    for (let pass = 0; pass < 30; pass++) {
      let change = 0
      for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1],
          b = nodes[i]
        const rise = b.y - a.y,
          limit = 0.225 * Math.hypot(a.x - b.x, a.z - b.z)
        const excess = rise - clamp(rise, -limit, limit)
        if (!excess || (fixed.has(a) && fixed.has(b))) continue
        const share = fixed.has(a) ? 0 : fixed.has(b) ? 1 : 0.5
        a.y += excess * share
        b.y -= excess * (1 - share)
        change = Math.max(change, Math.abs(excess))
      }
      if (change < 0.001) break
    }
  const alleys = crossings()
  const stairs = alleys.map(stairLane)
  const walkways = stairs.flat()
  // Plan the building pads before the height field is triangulated. The scene,
  // tree placement, pedestrians and terrain collisions then see the same levels.
  const plots = [],
    gardens = []
  const pavement = loops.flatMap((loop) => loop.nodes)
  function plot(street, width, depth, tower = false, keeper = false) {
    const sn = Math.sin(street.yaw),
      cs = Math.cos(street.yaw)
    const setback = depth * 0.5 + frontYard
    const x = street.x - setback * sn,
      z = street.z - setback * cs
    const site = (u, v) => ground(x + cs * u + sn * v, z - sn * u + cs * v)
    const levels = [site(0, 0)]
    for (const u of [-width * 0.5, width * 0.5])
      for (const v of [-depth * 0.5, depth * 0.5]) levels.push(site(u, v))
    const min = Math.min(...levels),
      max = Math.max(...levels)
    if (
      min < 2 ||
      max - min > 14 ||
      plots.some((p) => Math.hypot(p.x - x, p.z - z) < (p.width + width) * 0.54 + 3.2)
    )
      return
    if (
      walkways.some((p) => {
        const dx = p.x - x,
          dz = p.z - z
        return Math.abs(dx * cs - dz * sn) < width / 2 + 5 && Math.abs(dx * sn + dz * cs) < depth / 2 + 5
      })
    )
      return
    if (!keeper && pavement.some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(depth, width) * 0.5 + 3.65))
      return
    const count = clamp(Math.round(4 + (levels[0] - street.y) * 0.5), 3, 8)
    const rise = count * 0.16
    const lot = {
      x,
      z,
      sn,
      cs,
      street,
      width,
      depth,
      tower,
      keeper,
      y: street.y + rise,
      steps: count,
      run: 0.42,
    }
    plots.push(lot)
    if (!tower) {
      lot.roof = Math.floor(rng() * 6)
      lot.paint = Math.floor(rng() * 6)
      lot.floors = keeper ? 1 : 1 + Number(rng() < 0.85) + Number(rng() < 0.39)
      lot.ridge = width * (0.25 + rng() * 0.117)
      lot.hipped = plots.length % 4 === 2
      if (lot.floors > 1) lot.flowers = [Math.floor(rng() * 3), Math.floor(rng() * 3)]
      if (!keeper && rng() < 0.84)
        gardens.push({
          x: x + width * 0.43 * cs + (depth / 2 + 3.92) * sn,
          z: z - width * 0.43 * sn + (depth / 2 + 3.92) * cs,
        })
    }
  }
  for (const j of [1, 6]) plot(paths[j].at(paths[j].length * 0.475), 14, 12, true)
  for (const street of paths) {
    for (let s = 12; s < street.length - 8; s += 22 + rng() * 8) {
      const p = street.at(s)
      if (rng() < 0.144) gardens.push({ x: p.x - Math.sin(p.yaw) * 9, z: p.z - Math.cos(p.yaw) * 9 })
      else plot(p, 11.8 + rng() * 5.3, 9 + rng() * 4.2)
    }
  }
  plot({ x: -315, z: -461, y: ground(-315, -461), yaw: 0 }, 13, 10, false, true)
  return { paths, loops, alleys, stairs, plots, gardens }
}
