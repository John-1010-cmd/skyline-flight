import { sky, finish, polished, thread } from './finishes.js'
export { finish } from './finishes.js'
import * as T from 'three'
import { mount, part, oval, box, bar, shell } from './model-parts.js'

export function textile(color) {
  return new T.MeshPhysicalMaterial({
    color,
    envMap: sky,
    envMapIntensity: 0.29,
    sheen: 0.37,
    sheenColor: new T.Color(color).lerp(new T.Color(0xaab6bc), 0.33),
    sheenRoughness: 0.61,
    roughness: 0.986,
    map: thread.map,
    normalMap: thread.normal,
    normalScale: new T.Vector2(0.42, 0.42),
    roughnessMap: thread.map,
    bumpMap: thread.map,
    bumpScale: 0.00068,
  })
}
export const graphite = finish(0x1b2432, 0.57, 0.39),
  alloy = finish(0x9facb6, 0.86, 0.26),
  rubber = new T.MeshStandardMaterial({ color: 0x101620, roughness: 0.84 }),
  liner = textile(0x202b37),
  gold = finish(0xd58938, 0.86, 0.26)
export const light = (color) => new T.MeshBasicMaterial({ color })
export const ice = light(0xc6ffff),
  electric = light(0x00ecff)

// Rows follow a fitted pattern, with the folds tapering out before the ends.
// Use smaller angular ripples on the outside of a joint and bunched fabric
// on the inside, where both sleeves and trouser legs are under compression.
function drape(rows, length, seed) {
  const dense = []
  for (let k = 0; k < rows.length - 1; k++) {
    const a = rows[k],
      b = rows[k + 1]
    const steps = Math.max(2, Math.ceil(((b[0] - a[0]) * length) / 0.011))
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      const mix = (a, b) => a + (b - a) * t
      const f = mix(a[0], b[0])
      const pinch = 0.5 + 0.5 * Math.sin(f * 10.1 + seed)
      dense.push([
        f,
        mix(a[1], b[1]),
        mix(a[2] ?? a[1], b[2] ?? b[1]),
        mix(a[3] ?? 0, b[3] ?? 0),
        mix(a[4] ?? 0, b[4] ?? 0),
        pinch,
      ])
    }
  }
  dense.push(rows.at(-1))
  return dense
}

function fold(t, theta, seed, pinch) {
  const cross = Math.sin(theta * 2 + seed + 6 * t)
  const ridge = Math.sin(48 * t + seed + 2.6 * cross + Math.sin(3 * theta + 10 * t))
  const crinkle = Math.sin(85 * t + 5 * theta + Math.sin(t * 26 + theta * 4))
  const warp = Math.sin(3 * theta + seed + 9 * t) * Math.cos(5 * theta + 3 * t)
  const seam = Math.max(0, Math.cos(2 * theta + 0.72)) ** 34
  const end = Math.min(1, Math.max(0, Math.min(t + 0.08, 1.08 - t)) * 4)
  return 1 + end * ((0.026 + 0.036 * pinch) * ridge + 0.019 * crinkle + 0.024 * warp - 0.038 * seam)
}

// Cross-sections of a tailored limb or bodice along a joint-to-joint axis.
// Each ring supplies fraction along the axis, width radius, depth radius,
// forward offset and optional skew to break up the regularity of folds.
const xAxis = new T.Vector3(1, 0, 0)
export function form(parent, tone, a, b, sections, n = 16, patternLength) {
  const y = new T.Vector3(...b).sub(new T.Vector3(...a)),
    len = y.length()
  y.normalize()
  const z = new T.Vector3().crossVectors(xAxis, y).normalize()
  const x = new T.Vector3().crossVectors(y, z)
  const fabric = !!tone.bumpMap
  const seed = 1.7 + Math.abs(a[0]) * 15 + 3.2 * b[1] + a[2] * 5
  if (fabric) {
    sections = drape(sections, patternLength ?? len, seed)
    n = Math.max(n, 26)
  }
  const pos = [],
    uv = [],
    idx = []
  for (let i = 0; i < sections.length; i++) {
    const [t, w, h = w, shift = 0, skew = 0, pinch = 0] = sections[i]
    for (let j = 0; j <= n; j++) {
      const angle = (j * Math.PI * 2) / n
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const d = fabric ? 1 + (tone.userData.ease ?? 0.68) * (fold(t, angle, seed, pinch) - 1) : 1
      pos.push(w * cos * d, t * len + skew * Math.sin(2 * angle + t * 8.9), shift + h * sin * d)
      uv.push((2 * j) / n, t * len * 4)
      if (i && j) {
        const v = i * (n + 1) + j
        idx.push(v - n - 2, v - 1, v - n - 1, v - n - 1, v - 1, v)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const normal = geo.attributes.normal
  for (let i = 0; i < sections.length; i++) {
    const j = i * (n + 1)
    const smooth = new T.Vector3()
      .fromBufferAttribute(normal, j)
      .add(new T.Vector3().fromBufferAttribute(normal, j + n))
      .normalize()
    normal.setXYZ(j, smooth.x, smooth.y, smooth.z)
    normal.setXYZ(j + n, smooth.x, smooth.y, smooth.z)
  }
  const mesh = part(parent, geo, tone, ...a)
  if (fabric) mesh.userData.pattern = { columns: n + 1, stations: sections.map((r) => r[0]) }
  mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
  return mesh
}

export function line(parent, mat, path, radius, segments = 10) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  return part(parent, new T.TubeGeometry(curve, segments, radius, 6, false), mat)
}

export function sleeve(group, tone, a, b, u, v, r, end = r) {
  const at = (t) => a.map((x, i) => x + t * (b[i] - x))
  return bar(group, tone, at(u), at(v), r, end, 16)
}
export function halo(parent, tone, x, y, z, r, thickness, start = 0, arc = Math.PI * 2) {
  const segments = Math.max(12, Math.ceil((40 * arc) / (Math.PI * 2)))
  return part(parent, new T.TorusGeometry(r, thickness, 6, segments, arc).rotateZ(start), tone, x, y, z)
}

const amberShield = polished(0xf6a24b, 0.945, 0.112),
  polarShield = polished(0x3586a6, 0.95, 0.118)
export function visor(head, space) {
  const span = space ? 2.36 : 2.87,
    height = space ? 1.51 : 1.04
  for (const rim of [true, false]) {
    const w = span + (rim ? 0.17 : 0),
      h = height + (rim ? 0.16 : 0)
    const geo = new T.SphereGeometry(1, 36, 18, (3 * Math.PI - w) / 2, w, (Math.PI - h) / 2, h)
    const m = part(
      head,
      geo,
      rim ? graphite : space ? amberShield : polarShield,
      0,
      0.002,
      space ? -0.034 : -0.031,
    )
    if (space) m.scale.set(0.171, 0.189, 0.183)
    else m.scale.set(0.138, 0.149, 0.159)
    if (rim) m.scale.multiplyScalar(0.979)
  }
}

// The knuckles wrap around a real grip. The thumb opposes them on the inside.
export function glove(g, s, at, armor, trim, scale = 1) {
  const hand = mount(g, new T.Group(), ...at)
  hand.scale.setScalar(scale)
  oval(hand, liner, 0, 0.012, 0.007, 0.055, 0.044, 0.056)
  for (let j = 0; j < 4; j++) {
    const x = s * (j - 1.5) * 0.022
    const y = 0.008 - 0.003 * Math.abs(j - 1)
    line(
      hand,
      rubber,
      [
        [x, y + 0.019, 0.025],
        [x, y + 0.018, -0.029],
        [x, y - 0.011, -0.046],
        [x, y - 0.037, -0.024],
        [x, y - 0.028, 0.006],
      ],
      0.0115,
      8,
    )
    box(hand, armor, x, y + 0.025, -0.023, 0.019, 0.012, 0.021).rotation.x = 0.36
  }
  oval(hand, trim, -s * 0.045, 0.006, -0.016, 0.021, 0.024, 0.043).rotation.x = -0.56
  // Abrasion panels, a double stitched welt and the segmented back plate.
  oval(hand, trim, 0, 0.042, 0.009, 0.047, 0.014, 0.036)
  for (const k of [-1, 1]) {
    line(
      hand,
      armor,
      [
        [0.039 * k, 0.033, -0.017],
        [0.047 * k, 0.027, 0.004],
        [0.041 * k, 0.03, 0.031],
        [0.028 * k, 0.031, 0.048],
      ],
      0.0038,
      7,
    )
    const guard = box(hand, armor, 0.017 * k, 0.053, 0.014, 0.03, 0.009, 0.035)
    guard.rotation.z = -k * 0.118
    for (let j = 0; j < 3; j++)
      box(hand, rubber, 0.017 * k, 0.058, 0.004 + 0.009 * j, 0.018, 0.003, 0.003).rotation.z = -k * 0.118
  }
  return hand
}

export function boot(g, s, ankle, sole, insert, accent) {
  const shoe = mount(g, new T.Group(), ...ankle)
  shoe.rotation.y = -s * 0.059
  // Roll the outsole up at the toe, with a recessed arch and a raised heel.
  shell(
    shoe,
    sole,
    [
      [-0.212, 0.028, -0.108, -0.087],
      [-0.198, 0.052, -0.127, -0.087],
      [-0.166, 0.067, -0.14, -0.091],
      [-0.092, 0.069, -0.137, -0.09],
      [-0.048, 0.064, -0.127, -0.09],
      [-0.019, 0.062, -0.138, -0.09],
      [0.046, 0.063, -0.14, -0.085],
      [0.069, 0.057, -0.139, -0.079],
      [0.082, 0.044, -0.124, -0.076],
    ],
    0.51,
  )
  const toe = [0, -0.075, -0.207],
    heel = [0, -0.075, 0.082]
  form(
    shoe,
    insert,
    toe,
    heel,
    [
      [0, 0.022, 0.014, 0.009],
      [0.058, 0.047, 0.034, 0.004],
      [0.139, 0.062, 0.041, 0],
      [0.273, 0.067, 0.045, -0.007],
      [0.391, 0.067, 0.057, -0.018],
      [0.532, 0.065, 0.077, -0.034],
      [0.65, 0.065, 0.09, -0.052],
      [0.789, 0.066, 0.091, -0.052],
      [0.902, 0.061, 0.082, -0.042],
      [0.969, 0.047, 0.056, -0.025],
      [1, 0.021, 0.023],
    ],
    22,
  )
  form(
    shoe,
    graphite,
    toe,
    heel,
    [
      [-0.022, 0.002, 0.002, 0.014],
      [-0.006, 0.032, 0.024, 0.01],
      [0.032, 0.049, 0.034, 0.005],
      [0.095, 0.061, 0.044, 0],
      [0.163, 0.067, 0.048, -0.001],
      [0.19, 0.065, 0.041, -0.002],
    ],
    24,
  )
  shell(
    shoe,
    graphite,
    [
      [0.013, 0.067, -0.094, -0.068],
      [0.062, 0.067, -0.107, -0.042],
      [0.085, 0.049, -0.103, -0.056],
    ],
    0.5,
  )
  box(shoe, accent, 0, -0.065, 0.086, 0.083, 0.013, 0.005)
  for (const sign of [-1, 1]) {
    line(
      shoe,
      graphite,
      [
        [sign * 0.032, -0.097, -0.209],
        [sign * 0.069, -0.103, -0.147],
        [sign * 0.067, -0.096, -0.067],
        [sign * 0.066, -0.098, 0.053],
        [sign * 0.045, -0.092, 0.081],
      ],
      0.005,
    )
    for (let i = 0; i < 6; i++) {
      box(
        shoe,
        graphite,
        sign * 0.027,
        [-0.138, -0.138, -0.134, -0.13, -0.139, -0.138][i],
        -0.163 + 0.042 * i,
        0.055,
        0.011,
        0.016,
      ).rotation.y = sign * 0.34
    }
  }
  for (let j = 0; j < 3; j++) {
    const z = -0.112 + j * 0.032,
      y = -0.001 + j * 0.025
    line(
      shoe,
      liner,
      [
        [-0.064, y - 0.053, z],
        [-0.045, y - 0.014, z - 0.004],
        [0, y + 0.003, z],
        [0.047, y - 0.013, z],
        [0.064, y - 0.054, z],
      ],
      0.0085,
      12,
    )
    box(shoe, alloy, s * 0.058, y - 0.031, z, 0.009, 0.018, 0.021).rotation.z = -s * 0.49
  }
  return shoe
}

// A bright sheet of ionized gas inside a wider, colored falloff. Normal
// blending on the blue edge keeps it saturated even over bright water.
const plasma = new T.ShaderMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  uniforms: { time: { value: 0 } },
  vertexShader: `
    uniform float time;
    varying vec4 tint;
    varying float facing;
    void main() {
      vec3 p=position;
      float z=p.z;
      float ripple=sin(31.*z-28.*time)+.48*sin(46.*z-37.*time);
      p.xy*=1.+.078*z*ripple;
      p.y+=z*z*.105*sin(11.*z-8.*time);
      vec4 pt=modelViewMatrix*vec4(p,1.);
      facing=abs(dot(normalize(normalMatrix*normal),normalize(pt.xyz)));
      tint=color;
      gl_Position=projectionMatrix*pt;
    }`,
  fragmentShader: `
    varying vec4 tint;
    varying float facing;
    void main(){
      gl_FragColor=vec4(tint.rgb,tint.a*smoothstep(.0,.57,facing));
      #include <colorspace_fragment>
    }`,
})
function plumeLayer(g, stops) {
  const pos = [],
    color = [],
    idx = [],
    count = 18
  for (const [i, [z, w, hex, alpha]] of stops.entries()) {
    const c = new T.Color(hex)
    for (let k = 0; k < count; k++) {
      const a = (k * 2 * Math.PI) / count
      pos.push(w * Math.cos(a), w * Math.sin(a), z)
      color.push(c.r, c.g, c.b, alpha)
      if (i) {
        const j = (i - 1) * count + k,
          l = (i - 1) * count + ((k + 1) % count)
        idx.push(j, l, j + count, l, l + count, j + count)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 4))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return part(g, geo, plasma)
}
export function exhaust(parent, origin, width, height, length, s) {
  const mountPoint = mount(parent, new T.Group(), ...origin)
  mountPoint.scale.set(width, height, length)
  const fire = mount(mountPoint, new T.Group())
  fire.name = 'Exhaust plume'
  const haze = plumeLayer(fire, [
    [0, 1.14, 0x18faff, 0.66],
    [0.21, 1.21, 0x008cff, 0.47],
    [0.55, 0.99, 0x384bff, 0.37],
    [0.8, 0.57, 0x9c20ff, 0.21],
    [1.09, 0.036, 0xf543ff, 0],
  ])
  const jet = plumeLayer(fire, [
    [0, 1, 0xf3ffff, 1],
    [0.12, 0.89, 0x35ffff, 1],
    [0.28, 0.72, 0x00ccff, 0.98],
    [0.49, 0.61, 0x166bff, 0.94],
    [0.74, 0.28, 0x5423ff, 0.78],
    [1, 0.002, 0xdf4bff, 0],
  ])
  haze.renderOrder = 2
  jet.renderOrder = 1
  const core = plumeLayer(fire, [
    [0, 0.6, 0xffffff, 1],
    [0.19, 0.52, 0xdfffff, 1],
    [0.33, 0.31, 0x45ffff, 0.92],
    [0.58, 0.006, 0x25dfff, 0.22],
  ])
  core.renderOrder = 3
  return (p, t, asymmetry = 0) => {
    const power = Math.max(0.16, 0.29 + 0.83 * p.throttle + asymmetry)
    plasma.uniforms.time.value = t
    fire.visible = !p.grounded
    fire.scale.z = p.grounded ? 0.01 : power * (1 + 0.048 * Math.sin(t * 39 + s) + 0.031 * Math.sin(t * 24))
    fire.scale.y = 0.85 + 0.26 * power
    haze.scale.z = 1 + 0.092 * Math.sin(t * 31 + s)
    core.scale.z = 1 + 0.14 * Math.sin(t * 44 + s)
  }
}

export function drive(parent, z, radius) {
  const outlet = mount(parent, new T.Group(), 0, 0, z)
  outlet.scale.setScalar(radius)
  bar(outlet, graphite, [0, 0, -0.75], [0, 0, -0.03], 1.09, 0.94, 20)
  bar(outlet, alloy, [0, 0, -0.51], [0, 0, -0.35], 1.06, 1.04, 20)
  halo(outlet, electric, 0, 0, 0.01, 0.77, 0.055)
  bar(outlet, ice, [0, 0, -0.05], [0, 0, 0.02], 0.61, 0.57, 20)
  return exhaust(outlet, [0, 0, 0.03], 0.71, 0.71, 7, Math.sign(parent.position.x))
}
