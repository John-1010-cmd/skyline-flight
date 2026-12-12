import * as T from 'three'
import { damp, runway } from './flight.js'
import { attitude } from './aerobatics.js'

const paint = (color, shininess = 48) =>
  new T.MeshPhongMaterial({ color, shininess, specular: 0x42434a, side: T.DoubleSide })
const orange = paint(0xff5911)
const white = paint(0xfffdf1)
const navy = paint(0x142738)
const trim = paint(0x354556)
const dark = paint(0x0c1924)
const alloy = paint(0xa8bbbf, 90)
const rubber = paint(0x161c22, 5)

function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function strut(parent, from, to, radius, mat) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to),
    v = b.clone().sub(a)
  const mesh = part(parent, new T.CylinderGeometry(radius, radius, v.length(), 9), mat)
  mesh.position.lerpVectors(a, b, 0.5)
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
  return mesh
}

// Loft successive elliptical cross sections along the fuselage axis. The sides of
// the airframe share vertices so the paint reflects a continuous, curved surface.
function loft(parent, frames, material, arc = [0, Math.PI * 2], steps = 48) {
  const xyz = [],
    idx = []
  for (const [z, w, h, center] of frames) {
    for (let i = 0; i <= steps; i++) {
      const a = arc[0] + ((arc[1] - arc[0]) * i) / steps
      xyz.push(w * Math.sin(a), center + h * Math.cos(a), z)
    }
  }
  for (let j = 0; j < frames.length - 1; j++)
    for (let i = 0; i < steps; i++) {
      const k = j * (steps + 1) + i,
        n = k + steps + 1
      idx.push(k, n, k + 1, n, n + 1, k + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return part(parent, g, material)
}

function decal(side, tail) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 512
  const c = canvas.getContext('2d')
  c.scale(1.536, 1.024)
  c.fillStyle = '#fffdf4'
  c.fillRect(0, 0, 1000, 500)
  const draw = (fill, ...points) => {
    c.fillStyle = fill
    c.beginPath()
    c.moveTo(...points[0])
    points.slice(1).forEach((p) => c.lineTo(...p))
    c.closePath()
    c.fill()
  }
  const tangerine = '#ff5309',
    ink = '#112537'
  draw(tangerine, [0, 0], [1000, 0], [1000, 65], [0, 110])
  draw(ink, [0, 86], [1000, 28], [1000, 43], [0, 103])
  if (!tail) {
    draw(tangerine, [648, 0], [1000, 0], [1000, 500], [802, 500])
    draw(ink, [564, 0], [639, 0], [780, 500], [718, 500])
    draw(ink, [521, 0], [544, 0], [694, 500], [676, 500])
    draw('#fdfcf3', [863, 0], [900, 0], [977, 500], [952, 500])
    draw(ink, [985, 0], [1000, 0], [1000, 500], [985, 500])
    draw(tangerine, [0, 0], [180, 0], [98, 500], [0, 500])
    draw(ink, [179, 0], [209, 0], [128, 500], [98, 500])
    c.save()
    if (side === 1) {
      c.translate(394, 280)
      c.rotate(-0.032)
      c.transform(1, 0, -0.12, 1, 0, 0)
      c.font = '900 132px Arial, sans-serif'
      c.textAlign = 'center'
      c.fillStyle = ink
      c.fillText('SX-07', 0, 34, 294)
    } else {
      c.translate(408, 244)
      c.scale(-1.2, 1.25)
      draw(ink, [-105, 55], [-30, -80], [103, -80], [27, -4], [-10, -4], [-33, 55])
      draw(ink, [-18, 55], [13, 10], [81, 10], [40, 55])
      draw(tangerine, [-157, 55], [-80, -80], [-45, -80], [-118, 55])
    }
    c.restore()
  } else {
    draw(tangerine, [0, 0], [1000, 0], [1000, 500], [438, 500])
    draw(ink, [173, 0], [281, 0], [620, 500], [490, 500])
    draw('#fffdf5', [349, 0], [399, 0], [736, 500], [692, 500])
    draw(ink, [944, 0], [1000, 0], [1000, 500], [957, 500])
  }
  c.fillStyle = 'rgba(18,34,47,.65)'
  const seam = tail ? 325 : 347
  c.fillRect(158, seam, 800, 5)
  c.fillRect(158, seam, 3, 500 - seam)
  c.fillRect(956, seam, 3, 500 - seam)
  if (!tail) c.fillRect(508, seam, 3, 500 - seam)
  c.fillStyle = 'rgba(36,57,68,.23)'
  for (const x of [211, 502, 794, 927]) c.fillRect(x, 75, 1.8, 286)
  for (let i = 0; i < 74; i++) c.fillRect(161 + i * 11, seam - 9, 1.8, 3.3)
  for (const x of [208, 485, 548, 917]) {
    c.fillStyle = '#a8b3b7'
    c.fillRect(x, seam - 3, 17, 17)
    c.fillStyle = ink
    c.fillRect(x + 2, seam, 13, 8)
  }
  const shadow = c.createLinearGradient(0, 0, tail ? 186 : 235, 0)
  shadow.addColorStop(0, 'rgba(12,24,40,.56)')
  shadow.addColorStop(1, 'rgba(12,24,40,0)')
  c.fillStyle = shadow
  c.fillRect(0, 0, 250, 500)
  const tex = new T.CanvasTexture(canvas)
  tex.anisotropy = 8
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function wing(parent, side, tail, surfaceMap) {
  // Span station, leading and trailing edge, dihedral, section thickness.
  const stations = tail
    ? [
        [0, 2.39, 4.13, 0.22, 0.105],
        [0.85, 2.64, 4.18, 0.27, 0.094],
        [2.18, 3.22, 4.26, 0.35, 0.06],
        [2.26, 3.37, 4.19, 0.365, 0.047],
        [2.29, 3.49, 4.11, 0.375, 0.012],
      ]
    : [
        [0, -1.88, 0.85, -0.095, 0.209],
        [1.1, -1.78, 0.8, -0.09, 0.196],
        [4.8, -1.25, 0.62, 0.209, 0.127],
        [6.01, -1.07, 0.47, 0.345, 0.095],
        [6.2, -0.93, 0.39, 0.393, 0.072],
        [6.29, -0.76, 0.2, 0.423, 0.025],
        [6.31, -0.56, 0.06, 0.436, 0.005],
      ]
  // The fixed leading section and each trailing section share a chordwise
  // texture coordinate. Each movable surface rotates on its own swept hinge.
  const span = stations.at(-1)[0],
    joint = tail ? 0.65 : 0.695
  const skin = new T.MeshPhongMaterial({
    map: surfaceMap(side, tail),
    specular: 0x262322,
    shininess: 29,
    side: T.DoubleSide,
  })
  function station(x) {
    const i = stations.findIndex((s, j) => j > 0 && s[0] >= x)
    const a = stations[i - 1],
      b = stations[i]
    return a.map((v, k) => v + ((b[k] - v) * (x - a[0])) / (b[0] - a[0]))
  }
  function edge(row) {
    const [x, a, b, h, r] = row
    return new T.Vector3(x * side, h + r * 0.045, a + (b - a) * joint)
  }
  const fixed = [
    [0, 0],
    [0.025, 0.55],
    [0.11, 0.88],
    [0.29, 1],
    [0.53, 0.78],
    [joint - 0.004, 0.51],
    [joint - 0.004, -0.45],
    [0.5, -0.53],
    [0.15, -0.64],
    [0.03, -0.4],
    [0, 0],
  ]
  const aft = [
    [joint + 0.004, 0.5],
    [0.985, 0.07],
    [1, 0],
    [0.98, -0.21],
    [joint + 0.004, -0.45],
    [joint + 0.004, 0.5],
  ]
  const parts = []
  function shell(lo, hi, profile, channel, sign = 1) {
    const rows = [station(lo), ...stations.filter((s) => s[0] > lo && s[0] < hi), station(hi)]
    const origin = edge(rows[0]),
      end = edge(rows.at(-1))
    const axis = end.clone().sub(origin).normalize().multiplyScalar(side)
    const xyz = [],
      uv = [],
      idx = []
    const count = profile.length
    for (const [x, a, b, h, r] of rows)
      for (const [f, y] of profile) {
        xyz.push(x * side - origin.x, h + r * y - origin.y, a + (b - a) * f - origin.z)
        uv.push(x / span, 1 - f)
      }
    for (let i = 1; i < rows.length; i++)
      for (let j = 0; j < count - 1; j++) {
        const k = (i - 1) * count + j
        idx.push(k, k + 1, k + count, k + 1, k + 1 + count, k + count)
      }
    const last = (rows.length - 1) * count
    for (let i = 1; i < count - 2; i++) idx.push(0, i + 1, i, last, last + i, last + i + 1)
    if (side < 0) idx.reverse()
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const mesh = part(parent, geo, skin)
    mesh.position.copy(origin)
    if (channel) {
      mesh.name = channel + (side === 1 ? 'Right' : 'Left')
      parts.push({ mesh, axis, channel, sign })
      strut(parent, origin.toArray(), end.toArray(), tail ? 0.025 : 0.038, trim)
    }
  }
  const inner = tail ? 0.32 : 1.01,
    outer = tail ? 2.18 : 6.04
  shell(0, span, fixed)
  shell(0, inner - 0.009, aft)
  if (tail) shell(inner, outer, aft, 'elevator')
  else {
    shell(inner, 3.19, aft, 'flaps')
    shell(3.21, outer, aft, 'aileron', -side)
    const light = new T.MeshBasicMaterial({ color: side > 0 ? 0x40ffe2 : 0xff240b })
    const bulb = part(parent, new T.SphereGeometry(0.073, 10, 8), light, side * 6.28, 0.428, -0.5)
    bulb.scale.set(0.86, 0.88, 2.15)
  }
  shell(outer + 0.009, span, aft)
  return parts
}

function rudder(parent) {
  function panel(outline) {
    const shape = new T.Shape()
    outline.forEach(([z, y], i) => (i ? shape.lineTo(-z, y) : shape.moveTo(-z, y)))
    shape.closePath()
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 0.084,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelThickness: 0.036,
      bevelSize: 0.016,
    })
    geo.rotateY(Math.PI / 2)
    geo.translate(-0.042, 0, 0)
    return part(parent, geo, orange)
  }
  const fin = panel([
    [1.62, 0.26],
    [2.45, 0.81],
    [3.5, 2.07],
    [3.63, 2.13],
    [3.93, 0.16],
    [3.67, 0.07],
    [2.52, 0.07],
  ])
  const blade = panel([
    [3.985, 0.16],
    [3.682, 2.12],
    [4.05, 2.1],
    [4.39, 0.16],
  ])
  const band = (group, y, z, w, h, mat) => {
    const m = part(group, new T.BoxGeometry(0.163, h, w), mat, 0, y, z)
    m.rotation.x = 0.15
  }
  band(fin, 1.65, 3.408, 0.59, 0.24, white)
  band(fin, 1.45, 3.365, 0.72, 0.125, navy)
  band(blade, 1.65, 3.945, 0.395, 0.24, white)
  band(blade, 1.45, 3.978, 0.397, 0.125, navy)
  band(blade, 2.065, 3.875, 0.38, 0.085, navy)
  strut(blade, [0, 0.21, 4.413], [0, 2.086, 4.078], 0.043, navy)
  strut(parent, [0, 0.16, 3.96], [0, 2.12, 3.658], 0.037, trim)
  part(
    blade,
    new T.SphereGeometry(0.053, 10, 8),
    new T.MeshBasicMaterial({ color: 0xff4020 }),
    0,
    2.149,
    3.79,
  )
  const hinge = new T.Group()
  parent.add(hinge)
  hinge.position.set(0, 0.16, 3.96)
  hinge.name = 'rudder'
  hinge.add(blade)
  blade.position.copy(hinge.position).negate()
  return { mesh: hinge, axis: new T.Vector3(0, 1, -0.154).normalize(), channel: 'rudder', sign: 1 }
}

export function airfoils(parent, surfaceMap = decal) {
  const parts = [rudder(parent)]
  for (const side of [-1, 1]) {
    parts.push(...wing(parent, side, false, surfaceMap), ...wing(parent, side, true, surfaceMap))
  }
  return parts
}

export function animateSurfaces(parts, controls) {
  for (const { mesh, axis, channel, sign } of parts)
    mesh.quaternion.setFromAxisAngle(axis, controls[channel] * sign)
}

function groundShadow(scene) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.filter = 'blur(4px)'
  ctx.fillStyle = '#08121f'
  ctx.translate(192, 128)
  ctx.scale(26, 26)
  ctx.beginPath()
  ctx.moveTo(0, -3.88)
  for (const [x, z] of [
    [0.67, -3.15],
    [0.79, -1.79],
    [6.16, -1.07],
    [6.31, 0.44],
    [0.68, 0.81],
    [0.39, 2.57],
    [2.25, 3.28],
    [2.22, 4.21],
    [0, 4.33],
    [-2.22, 4.21],
    [-2.25, 3.28],
    [-0.39, 2.57],
    [-0.68, 0.81],
    [-6.31, 0.44],
    [-6.16, -1.07],
    [-0.79, -1.79],
    [-0.67, -3.15],
  ])
    ctx.lineTo(x, z)
  ctx.closePath()
  ctx.fill()
  const alpha = new T.CanvasTexture(canvas)
  return part(
    scene,
    new T.PlaneGeometry(384 / 26, 256 / 26),
    new T.MeshBasicMaterial({ map: alpha, transparent: true, opacity: 0.37, depthWrite: false }),
  )
}

export function makeAirplane(scene) {
  const plane = new T.Group()
  scene.add(plane)
  const hull = [
    [-3.49, 0.39, 0.43, 0.05],
    [-3.43, 0.56, 0.52, 0.05],
    [-3.17, 0.675, 0.639, 0.047],
    [-2.1, 0.759, 0.74, 0.039],
    [-1, 0.78, 0.77, 0.025],
    [-0.15, 0.759, 0.748, 0.026],
    [0.8, 0.66, 0.649, 0.052],
    [1.64, 0.526, 0.526, 0.091],
    [2.78, 0.322, 0.346, 0.136],
    [3.5, 0.194, 0.213, 0.18],
    [4.1, 0.108, 0.147, 0.19],
    [4.36, 0.011, 0.039, 0.19],
  ]
  loft(plane, hull, orange)
  const ribbon = hull.map(([z, w, h, y]) => [z, w + 0.009, h + 0.009, y])
  loft(plane, ribbon, white, [1.12, Math.PI * 2 - 1.12])
  loft(
    plane,
    ribbon.map(([z, w, h, y]) => [z, w + 0.006, h + 0.006, y]),
    navy,
    [1.31, 1.66],
    8,
  )
  loft(
    plane,
    ribbon.map(([z, w, h, y]) => [z, w + 0.006, h + 0.006, y]),
    navy,
    [Math.PI * 2 - 1.66, Math.PI * 2 - 1.31],
    8,
  )
  const glazing = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `varying vec3 n;varying vec3 v;
      void main(){vec4 p=modelMatrix*vec4(position,1.); v=cameraPosition-p.xyz;
        n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 n;varying vec3 v;
      void main(){vec3 N=normalize(n),V=normalize(v);vec3 r=reflect(-V,N);
        float f=pow(1.-abs(dot(N,V)),3.);
        vec3 col = mix(vec3(.028,.075,.11),vec3(.086,.208,.32),smoothstep(-.35,.42,r.y));
        col+= vec3(.27,.42,.51)*(.76*f+.24*smoothstep(.33,.83,r.y));
        col+= vec3(.52,.63,.72)*pow(max(0.,dot(r,normalize(vec3(-.72,.88,.37)))),26.);
        col+=vec3(.34,.46,.52)*pow(max(0.,dot(r,normalize(vec3(-.65,.59,-.49)))),32.);
        col+=vec3(.32,.58,.79)*smoothstep(.74,.98,r.y);
        gl_FragColor=vec4(col,1.);}`,
  })
  const canopy = [
    [-1.966, 0.26, 0.15, 0.61],
    [-1.77, 0.475, 0.413, 0.58],
    [-1.34, 0.607, 0.72, 0.537],
    [-0.876, 0.634, 0.847, 0.517],
    [-0.34, 0.636, 0.865, 0.504],
    [0.181, 0.597, 0.802, 0.489],
    [0.724, 0.52, 0.61, 0.477],
    [1.287, 0.41, 0.357, 0.439],
    [1.55, 0.255, 0.19, 0.429],
  ]
  loft(plane, canopy, glazing, [-1.57, 1.57])
  for (const i of [2, 5, 7]) {
    const [z, w, h, y] = canopy[i]
    const [z2, w2, h2, y2] = canopy[i + 1]
    const edge = [
      [z, w + 0.017, h + 0.018, y],
      [z + (z2 - z) * 0.18, w + 0.015 + (w2 - w) * 0.18, h + 0.018 + (h2 - h) * 0.18, y + (y2 - y) * 0.18],
    ]
    loft(plane, edge, i === 7 ? orange : navy, [-1.55, 1.55])
  }
  const parts = airfoils(plane)
  for (const side of [-1, 1]) {
    strut(plane, [side * 0.609, 0.54, -1.44], [side * 0.506, 0.518, 0.936], 0.031, navy)
    for (let i = 0; i < 4; i++) {
      const vent = part(
        plane,
        new T.BoxGeometry(0.055, 0.31, 0.056),
        dark,
        side * 0.703,
        0.15,
        -2.95 + i * 0.135,
      )
      vent.rotation.x = 0.21
    }
  }
  // Fairings, wheel-well covers and a tapered keel stripe are visible during inverted flight.
  const keel = ribbon.map(([z, w, h, y]) => [z, w + 0.013, h + 0.013, y])
  loft(plane, keel, navy, [Math.PI - 0.325, Math.PI + 0.325], 16)
  loft(
    plane,
    keel.map(([z, w, h, y]) => [z, w + 0.005, h + 0.005, y]),
    orange,
    [Math.PI - 0.183, Math.PI + 0.183],
    10,
  )
  for (const side of [-1, 1]) {
    const cover = part(plane, new T.SphereGeometry(1, 16, 8), trim, side * 1.156, -0.166, 0.08)
    cover.scale.set(0.283, 0.091, 0.615)
    const fairing = part(plane, new T.SphereGeometry(1, 16, 8), orange, side * 1.156, -0.185, 0.08)
    fairing.scale.set(0.218, 0.093, 0.528)
    strut(plane, [side * 0.42, -0.52, -3.03], [side * 0.48, -0.63, -2.58], 0.068, navy)
  }
  loft(
    plane,
    [
      [-3.98, 0.012, 0.012, 0.044],
      [-3.88, 0.175, 0.175, 0.044],
      [-3.63, 0.32, 0.32, 0.044],
      [-3.46, 0.331, 0.331, 0.044],
    ],
    navy,
  )
  const prop = part(
    plane,
    new T.CircleGeometry(1.46, 60),
    new T.MeshBasicMaterial({
      color: 0x354553,
      transparent: true,
      opacity: 0.118,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    0,
    0.05,
    -3.526,
  )
  part(
    prop,
    new T.RingGeometry(1.394, 1.46, 64),
    new T.MeshBasicMaterial({
      color: 0xfff6d8,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  for (let i = 0; i < 3; i++) {
    part(
      prop,
      new T.RingGeometry(1.391, 1.464, 16, 1, (Math.PI * 2 * i) / 3, 0.31),
      new T.MeshBasicMaterial({
        color: 0xffc073,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    part(
      prop,
      new T.RingGeometry(0.32, 1.435, 16, 1, (Math.PI * 2 * i) / 3, 0.24),
      new T.MeshBasicMaterial({
        color: 0x202b37,
        transparent: true,
        opacity: 0.21,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
  }
  const gear = new T.Group()
  gear.position.y = -0.19
  gear.scale.y = 0.1
  plane.add(gear)
  for (const [x, z] of [
    [-1.13, 0.21],
    [1.13, 0.21],
    [0, -2.58],
  ]) {
    strut(gear, [x * 0.44, 0, z - 0.15], [x, -0.91, z], 0.058, trim)
    strut(gear, [x * 0.44, 0, z - 0.15], [x * 0.926, -0.77, z - 0.023], 0.114, white)
    const tire = part(gear, new T.TorusGeometry(0.192, 0.079, 10, 24), rubber, x, -0.88, z)
    tire.rotation.y = Math.PI / 2
    const hub = part(gear, new T.CylinderGeometry(0.12, 0.12, 0.142, 16), alloy, x, -0.88, z)
    hub.rotation.z = Math.PI / 2
  }
  const shadow = groundShadow(scene)
  shadow.rotation.x = -Math.PI / 2
  const wingPos = [new T.Vector3(), new T.Vector3()]
  return {
    plane,
    wingPos,
    update(p, dt, t, first, floor) {
      plane.visible = !first
      plane.position.set(p.x, p.y, p.z)
      const flying = p.grounded ? 0 : 1
      attitude(p, plane.quaternion)
      plane.rotateX((0.022 + Math.sin(t * 1.4) * 0.004) * flying)
      plane.rotateZ(Math.sin(t * 0.83) * 0.009 * flying)
      animateSurfaces(parts, p.surfaces)

      const nearRunway = Math.abs(p.x - runway.x) < 115 && p.z > runway.start - 480 && p.z < runway.end + 480
      const gearDown = p.grounded || (nearRunway && p.y - runway.y < 36)
      gear.scale.y = p.grounded ? 1 : damp(gear.scale.y, gearDown ? 1 : 0.1, 4, dt)
      gear.visible = gear.scale.y > 0.13
      prop.rotation.z += dt * (5 + 23 * p.throttle)
      shadow.visible = p.y - floor < 58 && p.y > floor
      if (shadow.visible) {
        shadow.position.set(p.x + (p.y - floor) * 0.68, floor + 0.19, p.z - (p.y - floor) * 0.39)
        shadow.material.opacity = 0.46 * (1 - (p.y - floor) / 58)
        shadow.rotation.z = -p.heading
      }
      plane.updateMatrixWorld()
      for (let i = 0; i < 2; i++) wingPos[i].set(i ? 6.19 : -6.19, 0.38, 0.34).applyMatrix4(plane.matrixWorld)
    },
  }
}
