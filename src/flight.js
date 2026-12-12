import { steer, moveSurfaces } from './aerobatics.js'
import { equip, fleet, profile } from './fleet.js'

// Metres, seconds and radians. North is -Z, clockwise headings are positive.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const pad = (n) => String(n).padStart(2, '0')
export const timecode = (t) => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60))

export const runway = { x: 0, y: 14, start: 660, end: 1660, width: 66 }
export const airspaceRadius = 8600
export const returnWarningRadius = airspaceRadius - 1450
export const gearHeight = fleet.sport.gear
export const wingReach = fleet.sport.reach

// Match the lowest point used by the fuselage and wing collision checks.
export function waterClearance(p, groundAt) {
  if (p.grounded || p.y >= 50 || groundAt(p.x, p.z) >= 0) return null
  const f = profile(p)
  const lowWing = f.reach * Math.abs(Math.sin(p.bank) * Math.cos(p.pitch))
  return Math.max(0, p.y - Math.max(f.gear, lowWing))
}
export const onRunway = (x, z) => Math.abs(x) < runway.width / 2 && z >= runway.start && z <= runway.end
const origin = { x: 0, y: 210, z: 0 }
export const gates = [
  [0, 210, -420, 45],
  [215, 218, -1100, 60],
  [655, 248, -1810, 62],
  [1390, 260, -1920, 65],
  [2080, 235, -1220, 65],
  [2110, 215, -180, 65],
  [1650, 190, 780, 64],
  [910, 155, 1450, 64],
].map(([x, y, z, r], i, all) => {
  const [px, , pz] = all[i - 1] ?? [origin.x, 0, origin.z]
  const [nx, , nz] = all[i + 1] ?? [280, 0, 2080]
  const heading = i === 0 ? 0 : Math.atan2(nx - px, pz - nz)
  return { x, y, z, r, heading, dx: Math.sin(heading), dz: -Math.cos(heading) }
})

export function aircraft(ground = false) {
  return {
    ...origin,
    kind: 'sport',
    speed: 50,
    throttle: 0.65,
    heading: 0,
    pitch: 0,
    bank: 0,
    vertical: 0,
    grounded: ground,
    elapsed: 0,
    next: 0,
    stalled: false,
    orientation: null,
    surfaces: { aileron: 0, elevator: 0, rudder: 0, flaps: ground ? 0.29 : 0 },
    ...(ground ? { z: runway.end - 62, y: runway.y + gearHeight, speed: 0, throttle: 0 } : {}),
  }
}

// Spawn on the glide path. All departures use the same unrestricted controls.
export function approach(kind = 'sport') {
  const p = equip(aircraft(), kind)
  const f = profile(p)
  const pitch = -0.066
  const speed = kind === 'sport' ? 32.4 : Math.max(26, f.stall + 6)
  // Counter downhill acceleration on fixed wings. Powered lift has no glide term.
  const trim = f.lift ? 0 : (8.5 * Math.sin(pitch)) / f.response
  const throttle = kind === 'sport' ? 0.34 : (speed - f.idle + trim) / (f.top - f.idle)
  return { ...p, z: runway.end + 800, y: 78, pitch, speed, throttle }
}
export function skim(kind = 'sport') {
  const p = equip(aircraft(), kind)
  // Short camera booms need a lower starting point to keep the lake in frame.
  return { ...p, y: clamp(profile(p).boom * 0.5, 2.55, 5.5), z: 80 }
}
export function mountainPass() {
  return { ...aircraft(), x: 3450, y: 1530, z: -6080, heading: (-79 * Math.PI) / 180 }
}

export function recover(next, elapsed) {
  if (next === 0 || !gates[next]) return aircraft()
  const start = gates[next - 1]
  return {
    ...aircraft(),
    x: start.x,
    y: start.y,
    z: start.z,
    next,
    heading: bearing(start, gates[next]),
    elapsed,
  }
}

// Crossing a plane is robust to changing frame rate and to long, oblique approaches.
export function passes(from, to, g) {
  const side = (p) => (p.x - g.x) * g.dx + (p.z - g.z) * g.dz
  const s = side(from),
    e = side(to)
  if (s < 0 === e < 0) return false
  const t = s / (s - e)
  return (
    Math.hypot(
      from.x + (to.x - from.x) * t - g.x,
      from.y + (to.y - from.y) * t - g.y,
      from.z + (to.z - from.z) * t - g.z,
    ) <= g.r
  )
}

export function advance(p, input, dt, groundAt, course = true) {
  const before = { x: p.x, y: p.y, z: p.z }
  p.elapsed += dt
  p.throttle = clamp(input.throttle ?? p.throttle + input.power * dt * 0.46, 0, 1)
  const f = profile(p)
  if (f.lift && !p.grounded && input.brake) p.throttle = 0
  const cruise = f.idle + p.throttle * (f.top - f.idle)
  const steering = input.turn
  const target = course && gates[p.next]
  const hover = f.lift ? clamp(1 - p.speed / 16, 0, 1) : 0
  const command = p.grounded
    ? input
    : steer(p, hover ? { ...input, pitch: input.pitch * (1 - hover) } : input, dt)
  moveSurfaces(p, command, dt)

  if (p.grounded && f.lift) {
    p.speed = Math.max(0, p.speed - (input.brake ? 11 : 3) * dt)
    p.heading += input.yaw * 0.95 * dt
    if (!input.brake && (input.pitch > 0 || input.power > 0 || p.throttle > 0)) {
      p.grounded = false
      p.liftoff = 1.1
    }
  } else if (p.grounded) {
    if (input.brake) p.throttle = 0
    const accel =
      p.throttle * (p.kind === 'jet' ? 11.5 : 7.8) - 0.00155 * p.speed * p.speed - 1.3 - (input.brake ? 9 : 0)
    p.speed = Math.max(0, p.speed + accel * dt)
    p.heading += (input.yaw + steering) * Math.min(0.48, p.speed * 0.032) * dt
    p.pitch = damp(p.pitch, input.pitch > 0 && p.speed > f.stall - 5 ? 0.14 : 0, 4, dt)
    p.bank = 0
    if (p.speed >= f.stall + 3 && p.pitch > 0.055) p.grounded = false
  } else {
    p.stalled = p.speed < f.stall
    const drag = 0.8 * Math.abs(command.pitch) + 1.4 * Math.sin(p.bank) ** 2
    const gravity = f.lift ? 0 : 8.5 * Math.sin(p.pitch)
    const response = input.brake && f.airBrake ? f.airBrake : f.response
    p.speed = clamp(
      p.speed + ((cruise - p.speed) * response - gravity - drag) * dt,
      f.lift ? 0 : 12,
      f.top + (f.lift ? 0 : 20),
    )
    if (f.lift && !p.throttle && p.speed < 0.15) p.speed = 0
  }

  p.heading = angle(p.heading)
  const forward = p.speed * Math.cos(p.pitch) * dt
  p.x += Math.sin(p.heading) * forward
  p.z -= Math.cos(p.heading) * forward
  p.vertical = p.grounded ? 0 : p.speed * Math.sin(p.pitch)
  if (f.lift && !p.grounded) {
    // Let a sustained descent command ease into a vertical landing on the strip.
    const settling = input.pitch < 0 && onRunway(p.x, p.z) && p.y < runway.y + f.gear + 5
    p.vertical += (settling ? 3.5 : f.lift) * hover * input.pitch
    if (p.liftoff > 0) {
      p.liftoff -= dt
      p.vertical = Math.max(p.vertical, 4)
    }
  }
  if (p.stalled) p.vertical -= Math.max(0, f.stall - p.speed) * 0.85
  // At hover the pitch keys command lift, so the elevator animation alone
  // carries no information about the pilot's input. Keep both cues for the H-62.
  if (p.kind === 'heli') {
    const s = p.surfaces
    const lift = p.grounded ? 0 : clamp(p.vertical / f.lift, -1, 1)
    const surge = p.grounded ? 0 : clamp((cruise - p.speed) / 15, -1, 1)
    s.collective = damp(s.collective ?? 0, lift, 11, dt)
    s.surge = damp(s.surge ?? 0, surge, 8, dt)
  }
  p.y = Math.min(2400, p.y + p.vertical * dt)
  const strip = onRunway(p.x, p.z)
  const floor = strip ? runway.y : Math.max(0, groundAt(p.x, p.z))
  if (p.grounded && !strip) return 'overrun'
  if (!p.grounded && p.y <= floor + f.gear) {
    if (!strip) return floor > 0 ? 'terrain' : 'water'
    if (p.vertical < -5 || p.speed > 41 || Math.abs(p.bank) > 0.23 || Math.abs(Math.sin(p.heading)) > 0.25)
      return 'hard'
    Object.assign(p, {
      grounded: true,
      orientation: null,
      pitch: 0,
      bank: 0,
      y: runway.y + f.gear,
      vertical: 0,
      throttle: 0,
      stalled: false,
    })
    return 'landed'
  }
  if (Math.hypot(p.x, p.z) > airspaceRadius) return 'boundary'
  if (target && passes(before, p, target)) {
    p.next++
    return p.next === gates.length ? 'finish' : 'pass'
  }
  return null
}
