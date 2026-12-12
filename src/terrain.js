import { airspaceRadius, clamp, runway } from './flight.js'
import { road } from './crossing.js'
import { planDistricts } from './districts.js'
import { gradeVillages } from './earthworks.js'

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const rand = randomStream(236)
const noiseTable = Float32Array.from({ length: 65536 }, () => rand() * 2 - 1)
const ease = (t) => t * t * (3 - 2 * t)
export const smooth = (a, b, t) => ease(clamp((t - a) / (b - a), 0, 1))
export function noise(x, z) {
  const ix = Math.floor(x),
    iz = Math.floor(z)
  const i = ix & 255,
    j = (ix + 1) & 255,
    k = (iz & 255) << 8,
    l = ((iz + 1) & 255) << 8
  const u = ease(x - ix),
    v = ease(z - iz)
  return (
    (noiseTable[i + k] * (1 - u) + noiseTable[j + k] * u) * (1 - v) +
    (noiseTable[i + l] * (1 - u) + noiseTable[j + l] * u) * v
  )
}

// Elliptical headlands cut by warped ridges and coves. Outside the bay, the high
// mountains form a continuous watershed, so there is scenery in every direction.
const land = [
  [-645, -565, 441, 248, 120],
  [-438, -470, 230, 160, 93],
  [-280, -475, 127, 118, 82],
  [-968, -310, 340, 630, 330],
  [-1070, -1370, 614, 685, 534],
  [-862, -1610, 620, 440, 265],
  [-1550, -790, 630, 1150, 410],
  [-525, -1410, 240, 280, 127],
  [855, -760, 598, 452, 175],
  [470, -657, 274, 273, 89],
  [730, -1155, 367, 539, 199],
  [622, -1420, 340, 224, 119],
  [1270, -865, 468, 667, 353],
  [1080, 0, 363, 443, 127],
  [535, -175, 165, 125, 66],
  [195, -293, 65, 52, 38],
  [550, 610, 335, 220, 93],
  [-466, 678, 249, 278, 83],
  [-1100, 1360, 582, 704, 317],
  [-1550, 2050, 1035, 945, 410],
  [2540, -1990, 799, 482, 470],
  [3160, -160, 755, 1144, 525],
  [2630, 1500, 788, 750, 430],
  [1320, 2390, 700, 732, 304],
  [-430, -2650, 591, 465, 237],
  [-1770, -2920, 1310, 871, 712],
  [1550, -3310, 1110, 818, 631],
]
// Each massif has its own strike. Offset summits break up the skyline while
// the connected lower ridges carry all the way down into the cirques.
const peaks = [
  [-1430, -5280, 1620, 1705, 0.27],
  [-2120, -4890, 1110, 1260, -0.78],
  [1630, -5720, 1950, 1910, -0.43],
  [915, -5300, 1210, 1480, -0.84],
  [245, -4610, 940, 1130, 0.48],
  [-3810, -3980, 1820, 1720, 0.87],
  [-4290, -3090, 1200, 1150, 1.27],
  [3910, -4230, 1730, 1720, 0.71],
  [3290, -4360, 1140, 1310, -0.22],
  [4470, -3610, 1380, 1450, 1.24],
  [5270, -2250, 1480, 1600, -1.18],
  [5520, 1160, 1670, 1970, -0.49],
  [4600, 2480, 1360, 1230, -0.98],
  [-5170, 1630, 1760, 1630, 1.19],
  [-5580, 500, 1410, 1390, -0.83],
  [1150, 5530, 1710, 1780, 0.41],
  [2020, 5080, 1330, 1420, -0.66],
  [-2700, 4760, 1750, 1930, -0.71],
  [-1870, 4890, 1320, 1360, 0.33],
].map(([x, z, r, h, angle]) => ({ x, z, r, h, cs: Math.cos(angle), sn: Math.sin(angle) }))

function highlands(x, z, n, rough) {
  const a = x + 144 * noise(x * 0.0013, z * 0.0013)
  const b = z + 153 * noise(x * 0.0014 + 7, z * 0.0012)
  const divide = 1 - Math.abs(noise(a * 0.00142, b * 0.00165))
  let h = 224 + 310 * noise(a * 0.00074, b * 0.00083) + 400 * divide ** 2
  for (const peak of peaks) {
    const dx = (a - peak.x) / peak.r,
      dz = (b - peak.z) / peak.r
    if (Math.abs(dx) > 1.5 || Math.abs(dz) > 1.5) continue
    const u = dx * peak.cs + dz * peak.sn,
      v = dz * peak.cs - dx * peak.sn
    const spine = Math.abs(v + 0.15 * u + 0.041 * n)
    const summit = 1 - 0.39 * Math.hypot(0.81 * u, v) - 0.41 * Math.abs(u) - 0.67 * spine
    const spur = 1 - 0.3 * Math.hypot(u, v) - 0.83 * Math.abs(u - 0.47 * v) - 0.7 * Math.abs(v)
    h = Math.max(h, peak.h * Math.max(summit, spur - 0.093))
  }
  // Chutes have broad mouths at the valley floor and narrow, branching heads.
  const fold = Math.abs(noise(a * 0.0038, b * 0.0038))
  const seam = Math.abs(noise((a + b * 0.45) * 0.0078 + n * 0.26, b * 0.0048))
  const rib = 1 - Math.abs(noise((a - b * 0.33) * 0.0107, b * 0.0063))
  return h + 97 * n + rough * 32 - 166 * fold - 94 * seam + 60 * rib ** 3
}
// Two offset, broken watersheds outside the flight area. Their summits are
// fixed in world space so the nearer spurs slide past the high divide in turns.
// Each row is [x, z, half length, relief, strike].
const divides = [
  [-5710, -10530, 3150, 1010, -0.78],
  [-900, -12250, 3970, 1360, -0.32],
  [3450, -11600, 3460, 1810, 0.42],
  [7840, -7830, 3030, 860, 1.17],
  [11750, -3950, 4350, 1460, 1.05],
  [11110, 2510, 3380, 1150, -1.16],
  [8610, 9020, 3950, 1760, -0.46],
  [2750, 11300, 3530, 970, 0.44],
  [-3230, 12420, 4240, 1530, -0.29],
  [-8530, 7680, 3090, 1210, 0.81],
  [-12040, 3810, 3940, 1680, 1.29],
  [-11580, -3420, 3650, 960, -1.34],
  [-9180, -7310, 2970, 1510, -0.69],
  [-9080, -14450, 4950, 2120, -0.64],
  [-3680, -17040, 4530, 2550, 0.35],
  [2350, -18700, 5460, 1540, -0.28],
  [8560, -15130, 4670, 2240, 0.77],
  [14200, -10670, 5320, 1840, 0.42],
  [17600, -2680, 5990, 2470, 1.36],
  [16100, 5850, 4350, 1540, -1.06],
  [13200, 12400, 5650, 2110, -0.68],
  [5600, 17000, 5120, 2420, -0.31],
  [-1290, 17400, 5280, 1820, 0.56],
  [-9520, 15340, 4680, 2290, 0.72],
  [-14500, 8970, 4390, 1650, 1.19],
  [-18100, 3150, 5020, 2170, 1.04],
  [-17110, -3970, 5660, 2580, -1.34],
  [-13600, -10420, 4070, 1690, -0.34],
].map(([x, z, length, height, angle]) => ({ x, z, length, height, cs: Math.cos(angle), sn: Math.sin(angle) }))

function distantHeight(x, z) {
  const a = x + 480 * noise(x / 1810, z / 1680) + 114 * noise(x / 481, z / 472)
  const b = z + 520 * noise(x / 1720 + 13, z / 2050) + 130 * noise(x / 543, z / 521)
  const ridge = 1 - Math.abs(noise(a / 1260, b / 1150))
  const ravine = Math.abs(noise((a + b * 0.42) / 572, b / 710))
  let relief = 0
  for (const peak of divides) {
    const dx = (a - peak.x) / peak.length,
      dz = (b - peak.z) / peak.length
    if (Math.abs(dx) > 1.4 || Math.abs(dz) > 1.4) continue
    const u = dx * peak.cs + dz * peak.sn,
      v = dz * peak.cs - dx * peak.sn
    const crest = 1 - Math.abs(u) * 0.76 - Math.abs(v + u * 0.13) * 1.45
    const shoulder = 0.8 - Math.abs(u - 0.44) * 0.91 - Math.abs(v - 0.08) * 1.17
    const spur = 0.91 - Math.abs(u + v * 0.77) * 1.55 - Math.abs(v) * 1.26
    relief = Math.max(relief, peak.height * Math.max(crest, shoulder, spur))
  }
  return 340 + relief + 380 * ridge ** 2 - 229 * ravine + 112 * noise(a / 341, b / 395)
}

function terrain(x, z) {
  const r = Math.hypot(x, z)
  // Leave a whole interpolation cell clear outside the collision boundary.
  const distant = smooth(airspaceRadius + 160, 10750, r)
  if (distant === 1) return distantHeight(x, z)
  const dx = noise(x * 0.0034, z * 0.0041) * 50 + noise(x * 0.013 + 9, z * 0.013) * 14
  const dz = noise(x * 0.0035 + 13, z * 0.0038) * 45 + noise(x * 0.012, z * 0.012 + 6) * 16
  const a = x + dx,
    b = z + dz
  const n = noise(a * 0.003, b * 0.003)
  const rough = noise(a * 0.008, b * 0.008) * 0.6 + noise(a * 0.025, b * 0.025) * 0.4
  let h = -65
  if (r < 4800) {
    for (const [cx, cz, rx, rz, height] of land) {
      const u = Math.abs((a - cx) / rx)
      if (u > 1.15) continue
      const v = (b - cz) / rz
      const d = u * u + v * v
      if (d < 1.35) h = Math.max(h, (1 - Math.pow(d, 0.72)) * height - 22)
    }
    h += n * (14 + Math.max(h, 0) * 0.26) + rough * (16 + Math.max(h, 0) * 0.14)
    // A craggy shelf beneath the meadows.
    h += smooth(-5, 17, h) * 9
    // Overlapping spurs and branching gullies continue through the foothills.
    if (h > 135) {
      const axis = a + 0.51 * b
      const spine = 1 - Math.abs(noise(a * 0.0058 + n * 0.5, b * 0.003))
      const gully = 1 - Math.abs(noise(axis * 0.0088 + 0.42 * n, (b - a * 0.29) * 0.0044))
      const ledge = 1 - Math.abs(noise((a - b * 0.34) * 0.015 + 0.43 * gully, b * 0.012))
      h +=
        smooth(135, 455, h) * ((spine ** 2 - 0.41) * 131 - (gully ** 3 - 0.3) * 93 + (ledge ** 2 - 0.38) * 41)
    }
    // Build a continuous ridge behind both portals, then cut a level approach
    // through the two grid rows bordering the road. The last row rises over the vault.
    const chainage = Math.abs(x),
      verge = Math.abs(z - road.z)
    if (chainage > 336 && chainage < 880 && verge < 250) {
      const cover =
        smooth(430, 630, chainage) * (1 - smooth(645, 880, chainage)) * (1 - smooth(12, 250, verge))
      h = Math.max(h, (152 + 11 * rough + 9 * n) * cover - 16)
      const cut =
        smooth(336, 432, chainage) *
        (1 - smooth(road.portal + 40, road.portal + 64, chainage)) *
        (1 - smooth(30, 72, verge))
      h += (road.surface - 0.58 - h) * cut
    }
  }
  if (r > 3030) {
    const mountain = highlands(a, b, n, rough)
    h = Math.max(h, (0.93 * mountain + 130) * smooth(3030, 4470, r) - 130)
  }
  if (distant > 0) return h + distant * (distantHeight(x, z) - h)
  const airportDist = Math.max(Math.abs(x + 32) - 151, Math.abs(z - (runway.start + runway.end) / 2) - 560)
  const runwayBlend = 1 - smooth(0, 125, airportDist + (Math.abs(x) > 100 ? dx * 0.67 : 0))
  return h + (runway.y - h) * runwayBlend
}

const cell = 24
const count = 320
export const half = (count * cell) / 2
// A coarse cell meets two cells on the inner side of every join.
export const mountainTiers = [
  { extent: 6528, step: 48 },
  { extent: 12096, step: 96 },
  { extent: 18432, step: 192 },
  { extent: 26496, step: 384 },
]
const grid = new Float32Array((count + 1) * (count + 1))
for (let j = 0; j <= count; j++)
  for (let i = 0; i <= count; i++) {
    grid[i + j * (count + 1)] = terrain(i * cell - half, j * cell - half)
  }

// Lazily cache mountain samples on grid nodes, never on arbitrary flight positions.
const outerSamples = new Map()
function mountainNode(x, z) {
  const key = x * 65536 + z
  if (!outerSamples.has(key)) outerSamples.set(key, terrain(x, z))
  return outerSamples.get(key)
}
function mountainHeight(x, z, step) {
  const u = Math.floor(x / step) * step,
    v = Math.floor(z / step) * step
  if (x === u && z === v) return mountainNode(u, v)
  const a = (x - u) / step,
    b = (z - v) / step
  const h10 = mountainNode(u + step, v),
    h01 = mountainNode(u, v + step)
  return a + b < 1
    ? mountainNode(u, v) * (1 - a - b) + h10 * a + h01 * b
    : mountainNode(u + step, v + step) * (a + b - 1) + h01 * (1 - a) + h10 * (1 - b)
}

// Piecewise linear interpolation on the same diagonal as the visible triangles.
function naturalHeight(x, z) {
  const radius = Math.max(Math.abs(x), Math.abs(z))
  if (radius > half) {
    for (const tier of mountainTiers) {
      if (radius <= tier.extent) return mountainHeight(x, z, tier.step)
    }
    return distantHeight(x, z)
  }
  if (radius === half) return terrain(x, z)
  const u = (x + half) / cell,
    v = (z + half) / cell
  const i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j
  const k = i + j * (count + 1),
    m = k + count + 1
  return a + b < 1
    ? grid[k] * (1 - a - b) + grid[k + 1] * a + grid[m] * b
    : grid[m + 1] * (a + b - 1) + grid[m] * (1 - a) + grid[k + 1] * (1 - b)
}

export const villagesPlan = planDistricts(naturalHeight, randomStream(4156))
const { detail, patch } = gradeVillages(villagesPlan, naturalHeight, cell, smooth)

export function heightAt(x, z) {
  const sample = patch(x, z)
  return sample ? sample(x, z) : naturalHeight(x, z)
}

export function eachFace(emit) {
  function tile(x, z, step) {
    const a = [x, heightAt(x, z), z],
      b = [x + step, heightAt(x + step, z), z]
    const c = [x, heightAt(x, z + step), z + step],
      d = [x + step, heightAt(x + step, z + step), z + step]
    if (Math.max(a[1], b[1], c[1]) >= -1) emit(a, c, b)
    if (Math.max(b[1], c[1], d[1]) >= -1) emit(b, c, d)
  }
  for (let j = -half; j < half; j += cell)
    for (let i = -half; i < half; i += cell) {
      if (!patch(i, j)) tile(i, j, cell)
      else
        for (let z = j; z < j + cell; z += detail)
          for (let x = i; x < i + cell; x += detail) tile(x, z, detail)
    }
  function tier(inner, outer, span) {
    for (let z = -outer; z < outer; z += span)
      for (let x = -outer; x < outer; x += span) {
        if (x >= -inner && x < inner && z >= -inner && z < inner) continue
        // Split the edge shared with the higher resolution tier into two.
        const side = (x === -inner - span || x === inner) && z >= -inner && z < inner
        const end = (z === -inner - span || z === inner) && x >= -inner && x < inner
        if (!side && !end) {
          tile(x, z, span)
          continue
        }
        const cx = x + span / 2,
          cz = z + span / 2,
          center = [cx, heightAt(cx, cz), cz]
        const pts = []
        for (const [sx, sz, dx, dz] of [
          [0, 0, 0, 1],
          [0, 1, 1, 0],
          [1, 1, 0, -1],
          [1, 0, -1, 0],
        ]) {
          const steps = (dx === 0 ? Math.abs(x + sx * span) : Math.abs(z + sz * span)) === inner ? 2 : 1
          for (let i = 0; i < steps; i++) {
            const a = x + (sx + (dx * i) / steps) * span,
              b = z + (sz + (dz * i) / steps) * span
            pts.push([a, heightAt(a, b), b])
          }
        }
        pts.forEach((p, i) => emit(p, pts[(i + 1) % pts.length], center))
      }
  }
  let inner = half
  for (const { extent, step } of mountainTiers) {
    tier(inner, extent, step)
    inner = extent
  }
}
