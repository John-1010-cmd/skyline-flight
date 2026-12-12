import { Vector3, CatmullRomCurve3 } from 'three'
import { aircraft, angle, clamp } from './flight.js'
import { equip, profile } from './fleet.js'
import { heightAt } from './terrain.js'

export const angles = ['追尾', '机头', '侧向跟拍', '环绕']
export const scenes = [
  [
    '海湾大桥',
    [
      [0, 203, 95],
      [14, 192, -251],
      [63, 215, -672],
      [12, 267, -996],
      [-87, 312, -1300],
    ],
  ],
  [
    '雪山垭口',
    [
      [3680, 1450, -6180],
      [3260, 1520, -6330],
      [2830, 1570, -6630],
      [2480, 1560, -6810],
      [2050, 1680, -6850],
    ],
  ],
  [
    '贴湖掠影',
    [
      [-20, 18, 122],
      [-27, 9, -176],
      [36, 7, -425],
      [63, 13, -713],
      [30, 33, -943],
    ],
  ],
].map(([name, points]) => {
  const curve = new CatmullRomCurve3(points.map((v) => new Vector3(...v)))
  return { name, curve, length: curve.getLength() }
})
const point = new Vector3(),
  along = new Vector3(),
  ahead = new Vector3()
export const shotLength = 23
export function tourPose(p, seconds) {
  const index = Math.floor(seconds / shotLength) % scenes.length
  const { curve, length } = scenes[index]
  const u = (seconds % shotLength) / shotLength
  curve.getPointAt(u, point)
  curve.getTangentAt(u, along)
  curve.getTangentAt(Math.min(1, u + 0.035), ahead)
  const heading = Math.atan2(along.x, -along.z)
  const bend = angle(Math.atan2(ahead.x, -ahead.z) - heading)
  Object.assign(p, {
    x: point.x,
    y: point.y,
    z: point.z,
    heading,
    elapsed: seconds,
    speed: length / shotLength,
    bank: clamp(bend * 5.35, -0.54, 0.54),
    pitch: Math.asin(along.y),
    orientation: null,
  })
  p.surfaces.aileron = p.bank * 0.31
  return index
}

export function previewPose(kind) {
  return equip(aircraft(), kind)
}
const homeBank = { jet: 0.3, sport: 0.18, pack: -0.11, bike: 0.086, heli: 0.062 }
export function showcasePose(p, t) {
  p.x = 29 + Math.sin(t * 0.086) * 26
  p.z = -103 + Math.cos(t * 0.107) * 46
  p.y = 242 + Math.sin(t * 0.241) * 5
  p.heading = 2.28 + Math.sin(t * 0.182) * 0.105
  p.bank = homeBank[p.kind] + 0.065 * Math.sin(t * 0.346)
  p.pitch = 0.071 + 0.023 * Math.cos(t * 0.583)
}
const sight = new Vector3()
export function filmCamera(camera, p, style, t, dt, shortScreen = false) {
  const aspect = camera.aspect,
    f = profile(p)
  const home = style === 'home'
  const auto = style === 'auto'
  const start = t % shotLength
  const index = Math.floor(t / shotLength) % scenes.length
  // The two exposed pilots need a lower front three-quarter view to read
  // their posture. Leave room for the bike's nose on narrow screens.
  const pilot = p.kind === 'pack' || p.kind === 'bike'
  const portrait = style === 'side' && pilot
  const side = portrait ? 2.264 + 0.176 * Math.sin(t * 0.212) : 1.19 + 0.103 * Math.sin(t * 0.3)
  const az = home
    ? p.heading - 0.174 + Math.sin(t * 0.122) * 0.073
    : auto
      ? [0.49 + start * 0.127, 1.63 - start * 0.066, -1.29 + start * 0.078][index]
      : style === 'side'
        ? side
        : 0.34 + t * 0.337
  let around = az - p.heading
  // A loop flips the compass heading at the vertical. Pan through the
  // change rather than cutting to the other shoulder in a single frame.
  if (portrait && camera.zoom > 1 && dt !== undefined) {
    camera.getWorldDirection(sight)
    const previous = Math.atan2(-sight.x, -sight.z)
    around = previous + clamp(angle(around - previous), -2.55 * dt, 2.55 * dt)
  }
  // The long nose of the FX-09 swings towards the right edge on the home orbit.
  // Keep it clear of both the viewport edge and the row of aircraft below it.
  let homeDistance = p.kind === 'jet' ? Math.max(0.976, 1.793 / aspect) : Math.max(0.75, 1.405 / aspect)
  if (home && shortScreen) homeDistance *= p.kind === 'sport' ? 1.14 : 1.06
  // The portrait title sits above the aircraft, leaving the whole width
  // available for the turntable. Preserve space for the swept rotor tips.
  if (home && aspect < 0.91) {
    homeDistance *=
      p.kind === 'pack'
        ? Math.max(0.54, 0.9 * aspect)
        : p.kind === 'heli'
          ? 0.86
          : p.kind === 'bike'
            ? 0.69
            : 0.774
  }
  // Pull the lens back in step with the focal length to compress the
  // background. A nose-up bike needs extra height near the top of a loop.
  const zoom = portrait ? 1.52 : 1
  if (camera.zoom !== zoom) {
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }
  const sideDistance =
    p.kind === 'pack'
      ? Math.max(0.609, 0.755 / aspect)
      : Math.max(0.546 + 0.178 * Math.sin(p.pitch) ** 2, 0.864 / aspect)
  const dist = f.boom * zoom * (home ? homeDistance : portrait ? sideDistance : Math.max(0.92, 1.24 / aspect))
  const elevation = home
    ? 0.255 + 0.034 * Math.sin(t * 0.24)
    : auto
      ? 0.163 + 0.118 * Math.sin(start * 0.272 + 0.9)
      : portrait
        ? 0.104 + 0.052 * Math.sin(t * 0.264)
        : 0.193 + 0.06 * Math.sin(t * 0.37)
  const horizontal = dist * Math.cos(elevation)
  const eye = camera.position
  eye.set(
    p.x + Math.sin(around) * horizontal,
    p.y + dist * Math.sin(elevation),
    p.z + Math.cos(around) * horizontal,
  )
  eye.y = Math.max(1.1, heightAt(eye.x, eye.z) + 1.1, eye.y)
  camera.lookAt(p.x, p.y, p.z)
  if (home) {
    const compact = aspect < 0.91
    const offsetX = p.kind === 'jet' ? -0.175 : -0.19
    const offsetY =
      (p.kind === 'jet' ? 0.022 : p.kind === 'pack' ? 0.049 : -0.046) +
      (shortScreen ? (p.kind === 'sport' ? 0.085 : 0.043) : 0)
    camera.setViewOffset(
      aspect,
      1,
      compact ? 0 : offsetX * aspect,
      compact ? (p.kind === 'pack' ? 0.052 : 0.012) : offsetY,
      aspect,
      1,
    )
  }
  camera.updateMatrixWorld()
  return portrait || (home && pilot) ? eye.distanceTo(point.set(p.x, p.y, p.z)) : 0
}
