import * as T from 'three'
import { form, textile } from './rider-parts.js'

// The cut and the graphics share the sleeve's UVs. Seams, perforations and
// race numbers deform with the cloth, including at the inside of the elbow.
const carbon = 0x18212e,
  midnight = 0x26364a,
  slate = 0x45586a,
  chalk = 0xd2dedb,
  teal = 0x1998a4
function print(pattern) {
  const n = 512,
    data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const color = pattern(x / n, y / n)
      const grain = 1 - 0.04 * ((x + y) % 2) - 0.19 * (x % 4 === 0 && (y + (x % 8) / 2) % 4 === 0)
      const i = 4 * (x + n * y)
      data[i] = (color >> 16) * grain
      data[i + 1] = ((color >> 8) & 255) * grain
      data[i + 2] = (color & 255) * grain
      data[i + 3] = 255
    }
  const mat = textile(0xffffff)
  mat.sheenColor.set(0x68717d)
  mat.roughness = 0.73
  mat.userData.ease = 0.48
  mat.map = new T.DataTexture(data, n, n)
  mat.map.colorSpace = T.SRGBColorSpace
  mat.map.wrapS = T.RepeatWrapping
  mat.map.generateMipmaps = true
  mat.map.magFilter = T.LinearFilter
  mat.map.minFilter = T.LinearMipmapLinearFilter
  mat.map.needsUpdate = true
  mat.normalMap = mat.normalMap.clone()
  mat.normalMap.repeat.set(2, 1.7)
  mat.normalScale.set(0.29, 0.29)
  return mat
}

const tau = 2 * Math.PI
export const jacket = print((u, v) => {
  const side = Math.abs(Math.cos(u * tau))
  const cut = v - 0.27 * side
  if (cut > 0.65 && cut < 0.71) return chalk
  if (cut > 0.62 && cut < 0.639) return teal
  if (cut > 0.61) return midnight
  const seam = side - 0.6 - 0.18 * Math.cos(5 * v)
  if (Math.abs(seam) < 0.022) return (v * 110) % 1 < 0.56 ? slate : carbon
  if (seam > 0 && v < 0.31) return (v * 43) % 1 < 0.22 ? carbon : midnight
  return seam > 0 ? slate : carbon
})

export const sleevePrint = print((u, v) => {
  const h = v + 0.14 * Math.sin(u * tau + 0.32)
  if (h < 0.219) return midnight
  if (h < 0.258) return teal
  if (h < 0.272) return carbon
  if (h < 0.375) return chalk
  if (h < 0.405) return slate
  if (h > 0.64 && h < 0.91) return (h * 46) % 1 < 0.45 ? carbon : midnight
  return Math.cos(tau * u) > 0.87 ? slate : midnight
})

export const leathers = print((u, v) => {
  const d = Math.abs(Math.sin(tau * u + 0.45 * v - 0.2))
  if (v > 0.69) return (v * 43) % 1 < 0.33 ? carbon : midnight
  if (d < 0.093 && v > 0.155) return teal
  if (Math.abs(d - 0.137) < 0.022 && v > 0.15) return chalk
  if (d < 0.48 && v > 0.205) return carbon
  if (Math.abs(d - 0.5) < 0.014) return (v * 117) % 1 > 0.4 ? slate : carbon
  return midnight
})

// Flat, white '03' stencilled around the back of the aerodynamic hump.
export const racePlate = print((u, v) => {
  const x = (0.25 - u) * tau - (v - 0.55) * 0.32
  const y = (v - 0.57) * 3.22
  const dx = Math.abs(Math.abs(x) - 0.331)
  if (dx < 0.27 && Math.abs(y) < 0.44) {
    const edge = dx > 0.147 || Math.abs(y) > 0.329
    if (x < 0 ? edge : Math.abs(y) < 0.059 || Math.abs(y) > 0.329 || x > 0.477) return chalk
  }
  if (Math.abs(x) < 0.68 && Math.abs(y + 0.558) < 0.03) return teal
  return Math.abs(x) > 1.14 ? midnight : carbon
})

export function fitted(parent, material, a, b, sections, patternLength) {
  const mesh = form(parent, material, a, b, sections, 32, patternLength)
  const uv = mesh.geometry.attributes.uv
  const length = Math.hypot(...a.map((v, i) => b[i] - v))
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / (4 * length))
  return mesh
}
