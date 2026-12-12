import * as T from 'three'
import { heightAt, randomStream } from './terrain.js'

import { porch, frontYard, halfWidth } from './districts.js'
import { streetNetwork, paveStreets } from './streets.js'
import { contactShadows } from './contact.js'

const limestone = 0xaaa18a,
  plaster = 0xffefd6,
  timber = 0x713e2b,
  slate = 0x394f64,
  blue = 0x27516a
const axisZ = new T.Vector3(0, 0, 1),
  axisY = new T.Vector3(0, 1, 0)
const rotate = (yaw, tilt) =>
  new T.Quaternion().setFromAxisAngle(axisY, yaw).multiply(new T.Quaternion().setFromAxisAngle(axisZ, tilt))

// Use rounded, low-poly volumes and two instanced batches across both villages.
// Local +X follows the footpath. All gait phases use distance actually walked.
function residents(scene, paths, rng) {
  const coats = [0xcc4127, 0xe8a329, 0x257480, 0x32725b, 0xf6eadc, 0x334e8a, 0x934654, 0x9dba52]
  const skins = [0xefbe98, 0xbe8053, 0xa46543, 0xf3c89c, 0x925739]
  const pick = (list) => list[Math.floor(rng() * list.length)]
  const people = paths.flatMap((street, j) =>
    Array.from({ length: Math.ceil(street.length / 33) }, (_, i) => ({
      street,
      speed: 1.14 + rng() * 0.56,
      phase: i * 37 + 29 * j + rng() * 7,
      lane: (i % 2 ? 1 : -1) * (0.58 + rng() * 0.81),
      coat: pick(coats),
      trim: pick(coats),
      skin: pick(skins),
      hair: pick([0x332820, 0x533227, 0xa7632e, 0xd4c7ab]),
      pants: pick([0x224161, 0x3a4852, 0x786247]),
      hat: rng() > 0.48,
      bag: rng() > 0.48,
      size: 0.84 + rng() * 0.26,
      offset: rng() * 34,
    })),
  )
  const shape = new T.SphereGeometry(0.5, 9, 7)
  const xyz = shape.attributes.position
  for (let i = 0; i < xyz.array.length; i++) {
    const v = xyz.array[i] * 2
    xyz.array[i] = Math.sign(v) * Math.abs(v) ** 0.72 * 0.5
  }
  shape.computeVertexNormals()
  const fabric = new T.MeshLambertMaterial()
  function batch(count, name) {
    const m = new T.InstancedMesh(shape, fabric, people.length * count)
    m.name = name
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
    return m
  }
  const bodies = batch(7, 'Village pedestrians'),
    detail = batch(14, 'Villagers · faces, boots and packs')
  const shadows = contactShadows(scene, people.length)
  const obj = new T.Object3D(),
    color = new T.Color()
  let painted = false
  function walk(t, view) {
    const close = !view || (view.y < 450 && Math.abs(view.x) < 1300 && Math.abs(view.z) < 1500)
    bodies.visible = detail.visible = close
    shadows.reset()
    if (!close && painted) return
    let bodyIndex = 0,
      detailIndex = 0
    for (const {
      street,
      speed,
      phase,
      lane,
      coat,
      skin,
      hat,
      hair,
      pants,
      trim,
      size,
      bag,
      offset,
    } of people) {
      const dir = Math.sign(lane),
        clock = t + offset,
        cycle = clock % 34
      const active = Math.floor(clock / 34) * 30 + Math.min(30, cycle)
      const d = (phase + dir * active * speed) % street.length
      const sample = (u) => street.at((u + street.length) % street.length, lane)
      const { x, y, z } = sample(d),
        next = sample(d + 0.4 * dir)
      const yaw = Math.atan2(z - next.z, next.x - x),
        cs = Math.cos(yaw),
        sn = Math.sin(yaw)
      const sway = Math.min(1, cycle * 3, Math.max(0, (30 - cycle) * 3))
      const step = active * speed * 5.16 + phase
      const wave = 1 - sway,
        stride = Math.sin(step) * sway
      const slope = (next.y - y) / Math.max(0.01, Math.hypot(next.x - x, next.z - z))
      const base = y + size * (0.008 - 0.069 * stride * stride + 0.007 * Math.sin(2 * t + phase))
      if (close) shadows.place(x, y, z, cs, sn, 0.66 * size, 0.39 * size, slope)
      const part = (mesh, u, v, w, l, h, b, c, tilt = 0, turn = 0) => {
        obj.position.set(x + (u * cs + w * sn) * size, base + v * size, z + (w * cs - u * sn) * size)
        obj.rotation.set(0, yaw + turn, tilt, 'YXZ')
        obj.scale.set(l * size, h * size, b * size)
        obj.updateMatrix()
        const i = mesh === bodies ? bodyIndex++ : detailIndex++
        mesh.setMatrixAt(i, obj.matrix)
        if (!painted) mesh.setColorAt(i, color.set(c))
      }
      const look = Math.sin(t * 0.92 + phase) * (0.13 + 0.52 * wave)
      part(bodies, 0, 1.102, 0, 0.345, 0.737, 0.514, coat, -0.062 * sway)
      part(bodies, 0.028, 1.61, 0, 0.348, 0.412, 0.358, skin, 0, look)
      part(
        bodies,
        hat ? 0.003 : -0.014,
        1.753,
        0,
        0.383,
        hat ? 0.192 : 0.217,
        0.391,
        hat ? trim : hair,
        0,
        look,
      )
      part(detail, 0.026, 1.412, 0, 0.371, 0.096, 0.474, trim)
      part(
        detail,
        -0.196,
        1.15,
        0,
        bag ? 0.223 : 0.047,
        bag ? 0.527 : 0.44,
        bag ? 0.402 : 0.19,
        bag ? pants : trim,
      )
      part(
        detail,
        hat ? 0.166 : -0.13,
        hat ? 1.708 : 1.596,
        0,
        hat ? 0.298 : 0.144,
        hat ? 0.048 : 0.253,
        hat ? 0.381 : 0.318,
        hat ? trim : hair,
        0,
        look,
      )
      part(detail, 0.197 * Math.cos(look) + 0.028, 1.566, -0.197 * Math.sin(look), 0.067, 0.074, 0.079, skin)
      for (const sign of [-1, 1]) {
        const leg = sign * stride * 0.502,
          shin = leg - 0.55 * Math.max(0, sign * Math.cos(step)) * sway
        const kx = 0.362 * Math.sin(leg),
          ky = 0.795 - 0.362 * Math.cos(leg),
          kz = sign * 0.125
        const fx = kx + 0.373 * Math.sin(shin),
          fy = ky - 0.373 * Math.cos(shin)
        part(bodies, kx * 0.5, (ky + 0.795) * 0.5, kz, 0.204, 0.458, 0.207, pants, leg)
        part(detail, kx + 0.5 * (fx - kx), ky + 0.5 * (fy - ky), kz, 0.17, 0.427, 0.18, pants, shin)
        const footHeight = 0.066 + slope * fx + (y - base) / size
        part(detail, fx + 0.049, Math.max(footHeight, fy), kz, 0.293, 0.145, 0.185, 0x26313d, shin * 0.39)
        const arm = -sign * stride * 0.47 + (sign === 1 ? wave * 1.62 : 0)
        const fore = arm + 0.33 + (sign === 1 ? wave * (1.02 + 0.38 * Math.sin(6 * t)) : 0)
        const ex = 0.296 * Math.sin(arm),
          ey = 1.331 - 0.296 * Math.cos(arm),
          ez = sign * 0.287
        const hx = ex + 0.286 * Math.sin(fore),
          hy = ey - 0.286 * Math.cos(fore)
        part(bodies, ex * 0.5, (ey + 1.331) * 0.5, ez, 0.187, 0.384, 0.173, coat, arm)
        part(detail, (ex + hx) * 0.5, (ey + hy) * 0.5, ez, 0.146, 0.345, 0.146, coat, fore)
        part(detail, hx, hy, ez, 0.137, 0.152, 0.132, skin, fore)
        const eye = sign * 0.075
        part(
          detail,
          0.028 + 0.161 * Math.cos(look) + eye * Math.sin(look),
          1.631,
          eye * Math.cos(look) - 0.161 * Math.sin(look),
          0.037,
          0.051,
          0.034,
          0x231c1a,
        )
      }
    }
    for (const mesh of [bodies, detail]) {
      mesh.instanceMatrix.needsUpdate = true
      if (!painted) mesh.instanceColor.needsUpdate = true
    }
    painted = true
    shadows.finish()
  }
  walk(0)
  return walk
}

export function villages(scene, props, plant) {
  const { box, trim, cyl, place } = props
  const rng = randomStream(4169)
  const network = streetNetwork()
  const { plots, gardens, loops } = network
  paveStreets(scene, props, network)
  const pavement = []
  for (const loop of loops) for (let s = 0; s < loop.length; s += 3) pavement.push(loop.at(s))
  const steps = network.stairs.flat()

  const gable = new T.Shape()
  gable.moveTo(-0.5, 0)
  gable.lineTo(0.5, 0)
  gable.lineTo(0, 1)
  gable.closePath()
  const attic = new T.ExtrudeGeometry(gable, { depth: 1, bevelEnabled: false })
  attic.translate(0, 0, -0.5)
  const hipRoof = new T.CylinderGeometry(0.18, 1, 1, 4).rotateY(Math.PI / 4)
  const crown = new T.DodecahedronGeometry(1)
  function tree(x, z, y = heightAt(x, z)) {
    if (pavement.some((q) => Math.hypot(q.x - x, q.z - z) < 5.3)) return
    const size = 2.5 + rng() * 1.4
    const kind = rng() < 0.28 ? 3 : 2
    const width = size * (2.12 + 0.34 * rng())
    if (steps.some((q) => Math.hypot(q.x - x, q.z - z) < 5.5)) return
    plant(x, y, z, { kind, width, treeHeight: size + 5.8 })
  }

  function home(lot) {
    const { x, z, y, width, depth, sn, cs, street, tower, steps, run, floors, hipped, ridge } = lot
    const { yaw } = street
    const front = depth * 0.5
    const site = (u, v) => heightAt(x + cs * u + sn * v, z - sn * u + cs * v)
    const wall = (u, v, w, l, h, b, c, r = yaw, solid = false) =>
      (solid ? box : trim)(x + u * cs + w * sn, y + v, z - u * sn + w * cs, l, h, b, c, r)
    wall(0, -0.65, 0, width + 0.4, 1.3, depth + 0.48, 0xa59a85, yaw, true)
    wall(0, -0.12, 0, width + 0.85, 0.31, depth + 0.87, 0xdac7a6)

    // A level porch, shallow steps and a flat stone walk meet the inside curb.
    const rise = y - street.y
    const landing = porch,
      toe = landing + steps * run
    const span = tower ? 3.64 : 2.9
    wall(0, -0.48, front + landing * 0.5, span + 0.4, 1.04, landing + 0.06, 0xdac7a6)
    wall(0, 0.022, front + landing * 0.5, span + 0.48, 0.09, landing + 0.11, 0xf0dfc2)
    for (let i = 0; i < steps; i++) {
      const h = (-(i + 1) * rise) / steps
      const w = front + landing + (i + 0.5) * run
      wall(0, h - 0.49, w, span, 1, run + 0.015, 0xb19a7e)
      wall(0, h + 0.024, w, span + 0.08, 0.076, run + 0.052, 0xead9b8)
    }
    const paving = frontYard - halfWidth + 0.12 - toe
    wall(0, -rise - 0.31, front + toe + paving * 0.5, span, 0.72, paving + 0.06, 0xdcc9ac)
    if (steps >= 6) {
      for (const s of [-1, 1]) {
        const edge = s * (span * 0.5 - 0.085)
        const point = (h, w) => [x + edge * cs + w * sn, y + h, z - edge * sn + w * cs]
        const start = front + landing - 0.12,
          end = front + toe + 0.06
        for (const [h, w] of [
          [0, start],
          [-rise, end],
        ])
          wall(edge, h + 0.45, w, 0.105, 0.94, 0.105, timber)
        props.line(point(0.9, start), point(0.9 - rise, end), 0.058, timber, 6)
      }
    }
    if (tower) {
      wall(0, 12, 0, 9.3, 24, 9.3, 0xf3dbad, yaw, true)
      for (const h of [3, 14.4, 20.6, 24.1]) wall(0, h, 0, 10.55, 0.85, 10.55, plaster)
      for (const s of [-1, 1]) {
        for (const u of [-1.35, 1.35]) {
          wall(u, 17.6, s * 4.72, 1.84, 4.44, 0.25, slate)
          wall(s * 4.72, 17.6, u, 0.25, 4.44, 1.84, slate)
        }
        wall(0, 10.8, s * 4.78, 3.94, 3.94, 0.23, timber)
        wall(0, 10.8, s * 4.98, 3.35, 3.35, 0.23, plaster)
        wall(-0.57, 10.8, s * 5.15, 1.47, 0.23, 0.16, slate)
        wall(0, 11.33, s * 5.15, 0.23, 1.36, 0.16, slate)
      }
      wall(0, 2.8, 4.75, 3, 5.7, 0.23, timber)
      cyl(x, y + 29.5, z, 0.36, 8, 11, 0x33776e, 4, yaw + Math.PI / 4)
      cyl(x, y + 36.25, z, 0.14, 0.23, 3.6, 0xf1c35a, 7)
      return
    }

    const roof = [0xb44326, 0xce572b, 0xd45e2a, 0x9e3324, 0x506679, 0xb55134][lot.roof]
    const paint = [0xf1dfbd, 0xf7d7a1, 0xfaf1d8, 0xf1ceb1, 0xe9ead5, 0xc1d4cc][lot.paint]
    const h = 1.14 + floors * 3.87
    wall(0, h * 0.5, 0, width, h, depth, paint, yaw, true)
    if (hipped) {
      place(
        hipRoof,
        x,
        y + h + ridge * 0.46,
        z,
        (width + 2) * Math.SQRT1_2,
        ridge,
        (depth + 2) * Math.SQRT1_2,
        roof,
        yaw,
      )
      wall(0, h - 0.07, 0, width + 1.98, 0.42, depth + 2.1, timber)
    } else place(attic, x, y + h, z, width, ridge, depth, paint, yaw)
    const slope = Math.atan2(ridge, width * 0.5)
    for (const s of [-1, 1]) {
      if (!hipped)
        wall(
          s * width * 0.26,
          h + ridge * 0.49,
          0,
          Math.hypot(width * 0.5, ridge) + 1.59,
          0.65,
          depth + 2.21,
          roof,
          rotate(yaw, -s * slope),
          true,
        )
      wall(s * width * 0.5, h - 0.48, 0, 0.65, 0.63, depth + 1.32, timber)
      wall(s * (width * 0.5 - 0.23), h * 0.5, front + 0.04, 0.48, h, 0.35, timber)
      for (let i = 0; i < floors; i++) {
        const v = 2.62 + 3.87 * i
        wall(s * width * 0.313, v, front + 0.08, 2.27, 2.48, 0.24, plaster)
        wall(s * width * 0.313, v, front + 0.24, 1.89, 2.05, 0.22, blue)
        wall(s * width * 0.313, v, front + 0.39, 0.14, 2.09, 0.075, 0xdac39b)
        for (const k of [-1, 1]) {
          wall(s * (width * 0.5 + 0.05), v, k * depth * 0.24, 0.24, 2.1, 1.83, blue)
          wall(s * width * 0.313 + k * 1.39, v, front + 0.11, 0.58, 2.24, 0.3, timber)
          wall(k * width * 0.267, v, -front - 0.01, 1.91, 2.18, 0.28, blue)
        }
      }
    }
    if (!hipped) {
      wall(0, h + ridge, 0.1, 0.63, 0.48, depth + 2.44, roof)
      wall(0, h + ridge * 0.36, front + 0.09, 1.62, 1.42, 0.28, slate)
    }
    wall(width * 0.28, h + ridge * 0.41, -depth * 0.27, 1.41, ridge + 2.3, 1.53, 0x915140)
    wall(width * 0.28, h + ridge * 0.91 + 1.12, -depth * 0.27, 1.83, 0.48, 1.82, limestone)
    wall(0, 1.88, front + 0.21, 2.34, 3.65, 0.52, timber)
    wall(0, 3.91, front + 0.75, 3.4, 0.27, 1.6, roof)
    if (floors > 1) {
      wall(0, 6.24, front + 0.13, 2.45, 3.49, 0.25, slate)
      wall(0, 4.51, front + 0.98, width * 0.87, 0.47, 2.06, timber)
      wall(0, 5.68, front + 1.98, width * 0.87, 0.22, 0.25, timber)
      for (let i = -4; i <= 4; i++) wall(i * 0.101 * width, 5.14, front + 1.98, 0.22, 1.24, 0.21, timber)
      for (const s of [-1, 1])
        wall(
          s * width * 0.29,
          4.96,
          front + 2.07,
          2.3,
          0.58,
          0.7,
          [0xe66353, 0xf3a432, 0xbb3455][lot.flowers[s === 1 ? 1 : 0]],
        )
    }
    // Keep a strip of planting beside each new entrance.
    for (const s of [-1, 1]) {
      const v = front + 3.2
      for (let j = 0; j < 3; j++) {
        const u = s * (2.84 + j * 1.59),
          h = site(u, v)
        place(
          crown,
          x + u * cs + v * sn,
          h + 0.5,
          z - u * sn + v * cs,
          1.37,
          1.12,
          1.32,
          j === 1 ? 0x76a033 : 0x548344,
          yaw,
          false,
        )
      }
    }
  }
  for (const lot of plots) home(lot)
  for (const { x, z } of gardens) tree(x, z)
  // Small, broken patches of juniper follow the downhill shoulder. Keep
  // openings for stair landings and leave sight lines along the kerb clear.
  const verge = randomStream(82241)
  for (const loop of loops)
    for (let s = 4; s < loop.length; s += 10 + verge() * 21) {
      const edge = loop.at(s, 8)
      const sign = edge.y - heightAt(edge.x, edge.z) > 1.75 ? 1 : -1
      const radius = 6.7 + verge() * 4,
        p = loop.at(s, radius * sign)
      if (
        p.y - heightAt(p.x, p.z) < 1.4 ||
        steps.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 6.6) ||
        plots.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.width * 0.55 + 4.7)
      )
        continue
      const count = 3 + Math.floor(verge() * 4)
      for (let k = 0; k < count; k++) {
        const { x, z } = loop.at(s + (k - count * 0.5) * 1.28, (radius + verge() * 2) * sign)
        const h = heightAt(x, z),
          size = 0.82 + verge() * 1.38
        const paint = [0x406c44, 0x63843c, 0x779c45, 0x668c39][Math.floor(verge() * 4)]
        place(
          crown,
          x,
          h + 0.25,
          z,
          size,
          size * (0.7 + verge() * 0.4),
          size * 1.14,
          paint,
          verge() * 3,
          false,
        )
      }
    }
  // An orchard at the edges and in the wider spaces between streets.
  const orchard = randomStream(1642)

  pavement.push(...steps)
  for (const [ox, oz, w, d] of [
    [274, -770, 348, 350],
    [-670, 567, 294, 237],
  ]) {
    for (let i = 0; i < 260; i++) {
      const x = ox + w * orchard(),
        z = oz + d * orchard(),
        h = heightAt(x, z)
      if (
        h < 9 ||
        pavement.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 71) ||
        plots.some((q) => Math.hypot(q.x - x, q.z - z) < q.width * 0.56 + 5)
      )
        continue
      const scale = 3 + 2.4 * orchard()
      if (orchard() > 0.63) {
        plant(x, h, z, { kind: scale < 4 ? 0 : 1, width: scale * 3.15, treeHeight: scale * 3.2 })
      } else tree(x, z, h)
    }
  }
  return residents(scene, loops, rng)
}
