import * as T from 'three'

// A small, local reflection source for curved metal and visors. It stays in
// world space as the vehicle banks, and works in the thumbnail scene too.
function alpineSky() {
  const w = 512,
    h = 256,
    data = new Uint16Array(w * h * 4)
  const zenith = new T.Color(0x5188ce),
    skyline = new T.Color(0xf2f7ff)
  const forest = new T.Color(0x233743),
    ground = new T.Color(0x799594)
  const color = new T.Color()
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h
      const ridge =
        0.48 +
        0.036 * Math.sin(10 * Math.PI * u) +
        0.024 * Math.sin(26 * Math.PI * u) +
        0.012 * Math.sin(80 * Math.PI * u) +
        0.007 * Math.cos(158 * Math.PI * u)
      if (v < ridge) {
        const shore = 0.381 + 0.011 * Math.sin(16 * Math.PI * u)
        if (v < shore) color.set(0x355d74).lerp(ground, (shore - v) * 1.76)
        else color.copy(forest).lerp(ground, 0.19 + 0.11 * Math.sin(99 * u + v * 16))
      } else color.copy(skyline).lerp(zenith, Math.min(1, (v - ridge) * 2.7))
      const softbox = v > 0.599 && v < 0.81 && (Math.abs(u - 0.19) < 0.056 || Math.abs(u - 0.65) < 0.018)
      if (softbox) color.multiplyScalar(2.6)
      if (v > ridge + 0.008 && v < ridge + 0.015) color.multiplyScalar(1.62)
      if (v > ridge) {
        const wisp =
          Math.sin(u * 69 + v * 18) + 0.63 * Math.cos(u * 126 - v * 37) + 0.4 * Math.sin(u * 211 + v * 58)
        color.multiplyScalar(1 + Math.max(0, wisp - 0.6) * 0.32)
      }
      if (v < ridge && v > 0.394) color.multiplyScalar(0.79 + 0.23 * Math.sin(318 * u + v * 9))
      const spot = (u - 0.775) ** 2 + (v - 0.637) ** 2
      color.multiplyScalar(1 + 0.00027 / (0.000018 + spot))
      const k = (y * w + x) * 4
      data[k] = T.DataUtils.toHalfFloat(color.r)
      data[k + 1] = T.DataUtils.toHalfFloat(color.g)
      data[k + 2] = T.DataUtils.toHalfFloat(color.b)
      data[k + 3] = T.DataUtils.toHalfFloat(1)
    }
  const texture = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}
export const sky = alpineSky()

// Seamless, shared PBR tiles. Linear channels hold reflectance, roughness
// and tangent-space normals. Mipmaps keep thread and fastener detail stable.
export function tile(data, n) {
  const map = new T.DataTexture(data, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
function relief(height, n) {
  const bytes = new Uint8Array(4 * n * n),
    mask = n - 1
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const a = height[y * n + ((x - 1) & mask)] - height[y * n + ((x + 1) & mask)]
      const b = height[((y - 1) & mask) * n + x] - height[((y + 1) & mask) * n + x]
      const inv = 127 / Math.sqrt(1 + a * a + b * b)
      bytes[i * 4] = 128 + a * inv
      bytes[i * 4 + 1] = 128 + b * inv
      bytes[i * 4 + 2] = 128 + inv
      bytes[i * 4 + 3] = 255
    }
  return tile(bytes, n)
}
function grain(i) {
  let m = Math.imul(i ^ (i >>> 12), 0x253ab4b1)
  m = Math.imul(m ^ (m >>> 14), 0x39b98ba1)
  return ((m ^ (m >>> 16)) & 65535) / 65535
}

function woven() {
  const n = 1024,
    luminance = new Uint8Array(n * n * 4),
    height = new Float32Array(n * n)
  const wave = Array.from({ length: 32 }, (_, i) => Math.sin((Math.PI * i) / 16))
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const over = ((x >> 3) + (y >> 3)) % 4 < 2
      const strand = wave[(4 * (over ? x : y)) & 31],
        loop = wave[(x + 2 * y) & 31]
      const weft = wave[(y - 3 * x) & 31]
      const fuzzy = grain(i)
      const ridge = 0.57 * strand + 0.34 * loop + 0.11 * weft + 0.19 * (fuzzy - 0.5)
      const value = 210 + ridge * 30 + 10 * (grain(y) - 0.5) + 11 * (fuzzy - 0.5)
      height[i] = ridge
      luminance[i * 4] = luminance[i * 4 + 1] = luminance[i * 4 + 2] = value
      luminance[i * 4 + 3] = 255
    }
  return { map: tile(luminance, n), normal: relief(height, n) }
}
export const thread = woven()

// Mill marks in the clear coat, overlapping sheets and recessed fasteners.
// The same relief can be used on a separately painted camouflage layer.
function mill(n, plates) {
  const rgb = new Uint8Array(n * n * 4),
    orm = new Uint8Array(n * n * 4),
    h = new Float32Array(n * n)
  for (let y = 0, i = 0; y < n; y++) {
    const brushed = grain(y) - 0.5
    for (let x = 0; x < n; x++, i++) {
      const grit = grain(i)
      let albedo = 240 + grit * 10 + brushed * 6,
        rough = 192 + grit * 31 + brushed * 21,
        level = 0.043 * grit + 0.075 * brushed
      if (plates) {
        const row = y >> 7
        const u = (x + [64, 0, 128, 96][row & 3]) & 255,
          v = y & 127
        const dx = Math.min(u, 256 - u),
          dy = Math.min(v, 128 - v)
        let d = Math.min(dx, dy)
        const hatch = row % 3 === 0 && u > 28 && u < 119 && v > 33 && v < 95
        if (hatch) d = Math.min(d, u - 29, 118 - u, v - 34, 94 - v)
        const rivet = (dx === 5 && ((v + 4) & 15) <= 1) || (dy === 5 && ((u + 2) & 15) <= 1)
        const panel = grain(31 * row + ((x + [64, 0, 128, 96][row & 3]) >> 8))
        albedo -= panel * 18 + (hatch ? 12 : 0)
        rough += panel * 23
        if (d < 6) {
          albedo -= (6 - d) * 4
          rough += 24
          if (d <= 1) {
            level -= d === 0 ? 0.82 : 0.34
            albedo -= d === 0 ? 102 : 40
          }
          if (d === 2) {
            albedo += 18
            level += 0.13
          }
        }
        if (rivet) {
          level -= 0.6
          albedo -= 88
        }
      }
      if (grit > 0.996) {
        rough -= 57
        level += 0.09
      }
      h[i] = level
      rgb[i * 4] = rgb[i * 4 + 1] = rgb[i * 4 + 2] = Math.min(255, albedo)
      rgb[i * 4 + 3] = orm[i * 4 + 3] = 255
      orm[i * 4] = 255
      orm[i * 4 + 1] = Math.min(255, rough)
      orm[i * 4 + 2] = 222 + grit * 32
    }
  }
  return { map: tile(rgb, n), normalMap: relief(h, n), roughnessMap: tile(orm, n) }
}
const brushed = mill(512, false)
const skin = mill(1024, true)
export function finish(color, metalness = 0.64, roughness = 0.31) {
  return new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMap: sky,
    envMapIntensity: 0.81,
    ...brushed,
    metalnessMap: brushed.roughnessMap,
    normalScale: new T.Vector2(0.38, 0.38),
  })
}
export function enamel(color, metalness = 0.56, roughness = 0.48, base = skin.map) {
  const m = new T.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    envMap: sky,
    envMapIntensity: 0.76,
    ...skin,
    map: base,
    metalnessMap: skin.roughnessMap,
    normalScale: new T.Vector2(0.59, 0.59),
    clearcoat: 0.23,
    clearcoatRoughness: 0.37,
  })
  m.userData.panels = true
  return m
}
export function polished(color, metalness, roughness) {
  return new T.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    envMap: sky,
    envMapIntensity: 0.97,
    clearcoat: 0.49,
    clearcoatRoughness: 0.13,
    iridescence: 0.23,
    iridescenceIOR: 1.41,
    iridescenceThicknessRange: [185, 365],
    roughnessMap: brushed.roughnessMap,
  })
}

// Planar skins are projected in the local space of each moving assembly.
// Previously unwrapped meshes (including garments) keep their own UVs.
export function finishUVs(root, span = 1) {
  root.traverse((node) => {
    if (!node.isMesh || !node.material.normalMap || node.isSkinnedMesh) return
    const m = node.material
    if (node.geometry.hasAttribute('uv') && !m.userData.panels) return
    const geo = (node.geometry = node.geometry.clone())
    const p = geo.attributes.position,
      uv = new Float32Array(p.count * 2)
    const size = m.userData.panels ? span : 1
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      uv[2 * i] = (z + 0.23 * y + 0.043 * x) / size
      uv[2 * i + 1] = (x + 0.74 * y + 0.014 * z) / size
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  })
}
