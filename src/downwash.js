import { DataTexture, LinearFilter, RGBAFormat, Vector2, Vector3, Vector4, Quaternion } from 'three'
import { heightAt } from './terrain.js'
import { attitude } from './aerobatics.js'
import { profile } from './fleet.js'
import { rotorLoad } from './rotor.js'

// A damped wave equation on a moving window of lake surface. Only the window
// moves with the aircraft: waves keep their world coordinates when it turns.
const N = 224,
  cell = 0.56,
  step = 1 / 60,
  count = N * N
const clamp = (x) => Math.max(0, Math.min(1, x))
export const rippleCeiling = 50
// A weak breeze high up, with a pronounced increase in pressure near the surface.
function proximity(y) {
  const t = clamp((rippleCeiling - y) / (rippleCeiling - 1))
  return t * (0.85 + 0.35 * t ** 3 + 0.36 * Math.exp(-Math.max(0, y) / 6))
}

export function downwash() {
  const pixels = new Uint8Array(count * 4)
  const texture = new DataTexture(pixels, N, N, RGBAFormat)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  const origin = new Vector2()
  const wing = new Vector3(),
    body = new Quaternion()
  // A few overlapping ring fronts resolve crests smaller than the wave grid.
  // Each source stays at the world position where the aircraft passed.
  const pulses = Array.from({ length: 7 }, () => new Vector4(0, 0, 0, 0))
  const flow = pulses.map(() => new Vector4(0, 0, 0, 0))
  let nextPulse = 0,
    lastPulse = -Infinity,
    stepsActive = false
  const uniforms = {
    surge: { value: texture },
    waveOrigin: { value: origin },
    waveSpan: { value: N * cell },
    disturbed: { value: 0 },
    pulses: { value: pulses },
    flow: { value: flow },
  }
  let heights = new Float32Array(count),
    previous = new Float32Array(count)
  const scratch = new Float32Array(count)
  const damping = Float32Array.from(
    { length: N },
    (_, i) => 0.981 - 0.31 * (1 - clamp(Math.min(i, N - 1 - i) / 15)),
  )
  let lastPlane,
    stamp,
    elapsed = 0,
    tail = 0,
    lastX,
    lastZ
  function move(field, dx, dz) {
    scratch.fill(0)
    const x0 = Math.max(dx, 0),
      x1 = N + Math.min(dx, 0)
    for (let j = Math.max(0, dz); j < N + Math.min(0, dz); j++)
      scratch.set(field.subarray(j * N + x0, j * N + x1), (j - dz) * N + x0 - dx)
    field.set(scratch)
  }
  function center(x, z, reset) {
    const ox = Math.round(x / cell) - N / 2,
      oz = Math.round(z / cell) - N / 2
    const dx = ox - Math.round(origin.x / cell),
      dz = oz - Math.round(origin.y / cell)
    const shift = Math.max(Math.abs(dx), Math.abs(dz))
    if (reset || shift >= N - 2) {
      heights.fill(0)
      previous.fill(0)
    } else if (shift > N / 6) {
      move(heights, dx, dz)
      move(previous, dx, dz)
    } else return
    origin.set(ox * cell, oz * cell)
  }
  function integrate() {
    for (let j = 1; j < N - 1; j++) {
      const border = damping[j]
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i,
          h = heights[k]
        const lap = heights[k - 1] + heights[k + 1] + heights[k - N] + heights[k + N] - 4 * h
        const loss = Math.min(damping[i], border)
        previous[k] =
          (h + (h - previous[k]) * loss + 0.316 * lap - 0.002 * h) * (0.999 - 0.2 * (0.981 - loss))
      }
    }
    const swap = heights
    heights = previous
    previous = swap
  }
  function push(x, z, r, strength) {
    const col = (x - origin.x) / cell,
      row = (z - origin.y) / cell,
      radius = r / cell
    for (let j = Math.floor(row - radius); j <= row + radius; j++)
      for (let i = Math.floor(col - radius); i <= col + radius; i++) {
        if (i < 2 || i >= N - 2 || j < 2 || j >= N - 2) continue
        const dist = ((j - row) ** 2 + (i - col) ** 2) / (radius * radius)
        if (dist < 1) heights[j * N + i] += strength * (1 - dist) ** 2 * (4 * dist - 1)
      }
  }
  function publish() {
    for (let k = N; k < count - N; k++) {
      const h = heights[k],
        gx = heights[k + 1] - heights[k - 1],
        gz = heights[k + N] - heights[k - N]
      pixels[k * 4] = 255 * clamp(0.502 + 0.84 * gx)
      pixels[k * 4 + 1] = 255 * clamp(0.502 + 0.84 * gz)
      pixels[k * 4 + 2] = 255 * clamp(0.5 + 0.76 * h)
      pixels[k * 4 + 3] = 255 * clamp(0.95 * (Math.abs(gx) + Math.abs(gz)) + 0.65 * Math.abs(h - previous[k]))
    }
    texture.needsUpdate = true
  }
  function update(p, time, flying) {
    const reset = lastPlane !== p || Math.hypot(p.x - lastX, p.z - lastZ) > 60
    if (reset) {
      stamp = time
      elapsed = 0
      tail = 0
      lastPlane = p
      lastX = p.x
      lastZ = p.z
      for (const pulse of pulses) pulse.w = 0
      lastPulse = -Infinity
      center(p.x, p.z, true)
    }
    const dt = Math.min(0.14, time - stamp)
    stamp = time
    const overLake = !p.grounded && p.y < rippleCeiling && heightAt(p.x, p.z) < 0
    const airflow = overLake
      ? clamp(
          p.kind === 'heli'
            ? 0.51 + 0.69 * rotorLoad(p) + p.speed / 170
            : 0.18 + p.speed / 74 + 0.22 * p.throttle,
        )
      : 0
    const power = airflow * proximity(p.y)
    tail = power > 0.001 ? 3.6 : Math.max(0, tail - dt)
    uniforms.disturbed.value = clamp(tail * 1.7)
    if (!tail) {
      if (elapsed || stepsActive) {
        heights.fill(0)
        previous.fill(0)
        elapsed = 0
        stepsActive = false
      }
      lastX = p.x
      lastZ = p.z
      return
    }
    center(p.x, p.z, false)
    stepsActive = true
    wing.set(profile(p).reach * 0.9, 0, 0).applyQuaternion(attitude(p, body))
    const left = airflow * proximity(p.y - wing.y)
    const right = airflow * proximity(p.y + wing.y)
    elapsed += dt
    const steps = Math.floor(elapsed / step)
    elapsed -= steps * step
    for (let n = 1; n <= steps; n++) {
      const x = lastX + ((p.x - lastX) * n) / steps,
        z = lastZ + ((p.z - lastZ) * n) / steps
      integrate()
      if (power > 0) {
        const phase = time - (steps - n) * step
        const pressure = (flying ? 0.134 : 0.018) * (0.78 + 0.22 * Math.sin(phase * 18))
        push(x, z, 2.55 + power * 2.48, power * pressure)
        for (const side of [-1, 1]) {
          const force = side === -1 ? left : right
          const dx = x + wing.x * side,
            dz = z + wing.z * side
          if (heightAt(dx, dz) < 0) push(dx, dz, 1.64 + 1.17 * force, pressure * force * 0.9)
        }
        if (phase - lastPulse >= (flying ? 0.136 : 0.48)) {
          lastPulse = phase
          pulses[nextPulse].set(x, z, phase, power * (flying ? 1 : 0.47))
          flow[nextPulse].set(
            Math.sin(p.heading),
            -Math.cos(p.heading),
            flying ? p.speed * Math.cos(p.pitch) : 0,
            Math.sin(p.bank),
          )
          nextPulse = (nextPulse + 1) % pulses.length
          push(x, z, 3.6 + power * 1.97, power * (flying ? 0.26 : 0.125))
        }
      }
    }
    if (steps > 0 || reset) publish()
    if (steps > 0) {
      lastX = p.x
      lastZ = p.z
    }
  }
  return { uniforms, update }
}
