import { Quaternion, Vector3 } from 'three'
import { heightAt, smooth } from './terrain.js'
import { angle, clamp, damp, runway } from './flight.js'
import { attitude } from './aerobatics.js'
import { profile } from './fleet.js'

// A horizon lock belongs to the view only. Never feed camera rotation back to the aircraft.
export function flightCamera(camera) {
  const pilot = new Vector3(),
    body = new Quaternion()
  let lastPlane, azimuth, lowPass
  return function positionCamera(p, first, dt, cut = false, look) {
    const pos = camera.position
    const overWater = p.y < 24 && !p.grounded ? smooth(0, 8, -heightAt(p.x, p.z)) : 0
    const skim = overWater * (1 - smooth(7, 24, p.y)) * (1 - smooth(0.17, 0.65, Math.abs(p.pitch)))
    if (cut || lastPlane !== p) {
      lastPlane = p
      azimuth = p.heading
      lowPass = skim
    } else {
      lowPass = damp(lowPass, skim, 3.6, dt)
    }
    // A nose passing through the zenith/nadir changes compass heading by 180°.
    // Orbit around the vertical axis at a bounded rate instead of snapping across the pole.
    const error = angle(p.heading - azimuth)
    const limit = 2.55 * dt
    const helicopter = !first && p.kind === 'heli'
    const follow = helicopter ? damp(0, error, 6.8, dt) : error
    if (Math.cos(p.pitch) > 0.001) azimuth = angle(azimuth + clamp(follow, -limit, limit))
    let lookPitch
    const yaw = azimuth + (look?.yaw ?? 0)
    const tilt = look?.pitch ?? 0
    if (first) {
      pilot.set(0, profile(p).eye, 0).applyQuaternion(attitude(p, body))
      pos.set(p.x, p.y, p.z).add(pilot)
      pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 0.45, 0.45)
      lookPitch = clamp(p.pitch + tilt, -1.562, 1.562)
    } else {
      const scale = Math.max(1, clamp(0.85 + camera.aspect * 0.44, 1.08, 1.47) / camera.aspect)
      // Keep aircraft size constant. Lower the eye just above the tail on a
      // skim so the moving shadow and the start of the wake remain visible.
      // Reserve the bottom of the frame for both plumes at high throttle.
      const thrust = p.kind === 'jet' ? smooth(0.21, 1, p.throttle) : 0
      const boom = profile(p).boom * scale * (helicopter ? 0.91 : 1 + 0.168 * thrust)
      const baseElevation = (camera.aspect < 0.78 ? 0.238 : 0.263) - 0.084 * lowPass
      const elevation = baseElevation + (helicopter ? 0.046 : 0)
      const orbit = clamp(p.pitch - elevation + tilt, -1.4, 1.27)
      const radius = boom * Math.cos(orbit)
      pos.set(p.x - radius * Math.sin(yaw), p.y - boom * Math.sin(orbit), p.z + radius * Math.cos(yaw))
      pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 1.6, 1.3)
      // At steep banks the wings fill the frame vertically. Center their span
      // without zooming out, rolling the horizon or changing the flight path.
      const verticalSpan = Math.sin(p.bank) * Math.cos(p.pitch)
      // The rotor mast and tall fin hang below the center when inverted.
      // Reserve room for them and for the riders' boots above the instruments.
      const inverted = Math.max(0, -Math.cos(p.bank))
      const margin = helicopter ? 0.067 + 0.17 * inverted : profile(p).lift ? 0.108 : 0
      const offset = baseElevation - 0.113 - 0.168 * lowPass - margin * (1 - lowPass)
      // Leave room above the tower at the threshold. Ease to the usual framing on climb.
      const runwayView =
        (1 - smooth(5, 28, p.y - runway.y)) *
        (1 - smooth(35, 110, Math.abs(p.x))) *
        (1 - smooth(500, 610, Math.abs(p.z - (runway.start + runway.end) / 2)))
      const aim =
        offset +
        (-0.014 - offset) * verticalSpan ** 2 -
        (p.kind === 'jet' ? (0.083 + 0.092 * thrust) * (1 - 0.55 * lowPass) : 0) +
        runwayView * (helicopter ? 0.055 : profile(p).lift ? 0.073 : p.kind === 'jet' ? 0.065 : 0)
      lookPitch = Math.atan2(p.y - pos.y, radius) + aim / (look?.zoom ?? 1)
    }
    if (look && camera.zoom !== look.zoom) {
      camera.zoom = look.zoom
      camera.updateProjectionMatrix()
    }
    camera.rotation.set(clamp(lookPitch, -1.562, 1.562), -yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
  }
}
