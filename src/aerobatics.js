import { Euler, Quaternion, Vector3 } from 'three'
import { profile } from './fleet.js'

const axisX = new Vector3(1, 0, 0),
  axisY = new Vector3(0, 1, 0),
  axisZ = new Vector3(0, 0, 1)
const spin = new Vector3(),
  forward = new Vector3()
const up = new Vector3(),
  right = new Vector3()
const delta = new Quaternion(),
  newTurn = new Quaternion(),
  euler = new Euler()
const circle = 2 * Math.PI
const rollSeconds = 9,
  loopSeconds = 15

export function attitude(p, out) {
  return p.orientation
    ? out.copy(p.orientation.body)
    : out.setFromEuler(euler.set(p.pitch, -p.heading, -p.bank, 'YXZ'))
}

// All airborne controls use one local frame. There is no bank limit, target
// attitude or automatic levelling. The Euler angles are only readouts.
function frame(p) {
  if (!p.orientation) {
    p.orientation = {
      body: attitude(p, new Quaternion()),
      rate: new Vector3(),
      trick: null,
    }
  }
  return p.orientation
}

export const tricks = {
  KeyZ: { label: '左滚转', duration: rollSeconds, roll: -1 },
  KeyX: { label: '右滚转', duration: rollSeconds, roll: 1 },
  KeyL: { label: '内筋斗', duration: loopSeconds, roll: 0 },
}
export const trickProgress = (u) => u - (0.15 * Math.sin(circle * u)) / circle

export function startTrick(p, key) {
  if (!tricks[key] || p.grounded || p.orientation?.trick || p.speed < 25) return false
  const a = frame(p)
  a.rate.set(0, 0, 0)
  a.trick = { ...tricks[key], elapsed: 0 }
  return true
}

function readAngles(p, q) {
  forward.set(0, 0, -1).applyQuaternion(q)
  up.set(0, 1, 0).applyQuaternion(q)
  right.set(1, 0, 0).applyQuaternion(q)
  const horizontal = Math.hypot(forward.x, forward.z)
  p.pitch = Math.atan2(forward.y, horizontal)
  if (horizontal > 1e-5) {
    p.heading = Math.atan2(forward.x, -forward.z)
    p.bank = Math.atan2(-right.y, up.y)
  }
}

// Smooth the angular velocity on application, arrest it promptly on release.
// A short press is useful for lining up with the runway or skimming the lake.
const respond = (v, target, blend) => (target === 0 ? 0 : v + (target - v) * blend)

export function steer(p, input, dt) {
  const a = frame(p)
  let { turn, pitch, yaw } = input
  if (turn || pitch || yaw) a.trick = null
  const task = a.trick
  if (task) {
    // Integrating the difference includes the fractional frame at the end.
    // A revolution ends in the attitude in which it was started.
    const old = task.elapsed / task.duration
    task.elapsed += dt
    if (task.duration - task.elapsed < 1e-9) task.elapsed = task.duration
    const t = task.elapsed / task.duration
    const radians = (trickProgress(t) - trickProgress(old)) * circle
    const effort = 0.48 + 0.4 * Math.sin(Math.PI * t)
    turn = task.roll * effort
    pitch = task.roll ? 0 : effort
    yaw = 0
    delta.setFromAxisAngle(task.roll ? axisZ : axisX, task.roll ? -task.roll * radians : radians)
    if (task.elapsed === task.duration) a.trick = null
  } else {
    const f = profile(p)
    const control = f.agility * (f.lift ? 1 : Math.max(0.38, Math.min(1, p.speed / 31)))
    const rate = a.rate
    const blend = 1 - Math.exp(-dt * (f.controlRise ?? 8))
    rate.x = respond(rate.x, ((pitch * circle) / loopSeconds) * control, blend)
    rate.y = respond(
      rate.y,
      -yaw * (f.lift ? 0.33 + 0.75 * Math.max(0, 1 - p.speed / 27) : 0.33) * control,
      blend,
    )
    rate.z = respond(rate.z, ((-turn * circle) / rollSeconds) * control, blend)
    const speed = rate.length()
    if (speed > 1e-7) delta.setFromAxisAngle(spin.copy(rate).divideScalar(speed), speed * dt)
    else delta.identity()
    // A sustained bank bends the path in world space without changing bank
    // or pitch. This stays bounded through knife-edge and vertical flight.
    const lateral = Math.sin(p.bank) * Math.cos(p.pitch)
    const turnRate = (-12.7 * lateral * (p.kind === 'jet' ? 1.8 : 1)) / Math.max(28, p.speed)
    a.body.premultiply(newTurn.setFromAxisAngle(axisY, turnRate * dt))
  }
  a.body.multiply(delta).normalize()
  readAngles(p, a.body)
  return { turn, pitch, yaw }
}

export function moveSurfaces(p, controls, dt) {
  const s = p.surfaces
  const follow = 1 - Math.exp(-dt * 12)
  s.aileron += (controls.turn * 0.52 - s.aileron) * follow
  s.elevator += (-controls.pitch * 0.54 - s.elevator) * follow
  s.rudder +=
    (Math.max(-1, Math.min(1, controls.yaw + controls.turn * (p.grounded ? 0.8 : 0.21))) * 0.59 - s.rudder) *
    follow
  const flaps = p.grounded
    ? 0.29
    : p.speed < 38 && Math.abs(p.bank) < 0.5 && Math.abs(p.pitch) < 0.35
      ? 0.35
      : 0
  s.flaps += (flaps - s.flaps) * (1 - Math.exp(-dt * 3.4))
}
