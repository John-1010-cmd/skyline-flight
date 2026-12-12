import * as T from 'three'
import { runway } from './flight.js'
import { finish, sky } from './finishes.js'
import { layPavement } from './pavement.js'

const { y, start, end } = runway
const chalk = 0xeae9de,
  navy = 0x19334a,
  carbon = 0x101e2b,
  rust = 0xff621e
const zinc = 0xaebdc2,
  metal = 0x526477,
  yellow = 0xffb825
const tilt = (x, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, 0, z))

// Keep the reflective glass and sheet metal in two instanced draws for the entire apron.
function cladding(scene) {
  const panels = [],
    panes = []
  const dummy = new T.Object3D()
  const queue =
    (list) =>
    (x, h, z, w, height, d, color, rot = 0) => {
      dummy.position.set(x, y + h, z)
      dummy.scale.set(w, height, d)
      if (typeof rot === 'number') dummy.rotation.set(0, rot, 0)
      else dummy.quaternion.copy(rot)
      dummy.updateMatrix()
      list.push([dummy.matrix.clone(), color])
    }
  function add(items, material, name) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, items.length)
    const paint = new T.Color()
    mesh.name = name
    items.forEach(([m, color], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, paint.set(color))
    })
    scene.add(mesh)
  }
  return {
    skin: queue(panels),
    glass: queue(panes),
    finish() {
      const sheet = finish(0xffffff, 0.32, 0.56)
      sheet.onBeforeCompile = (s) => {
        // Rolled cladding has shallow ribs. Fade them at distance to avoid shimmer.
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          float rib = vMapUv.x * 16.;
          float relief = 1. - smoothstep(.05, .45, fwidth(rib));
          diffuseColor.rgb *= (.78 + .22 * smoothstep(0., .42, vMapUv.y))
            * (1. + relief * (.055 * sin(rib * 6.283) - .15 * step(.91, fract(rib))));
        `,
        )
      }
      add(panels, sheet, 'Hangar panels')
      const glass = new T.MeshStandardMaterial({
        envMap: sky,
        metalness: 0.67,
        roughness: 0.17,
        envMapIntensity: 1.42,
      })
      glass.onBeforeCompile = (s) => {
        s.vertexShader =
          'varying vec2 pane;\n' +
          s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n pane = uv;')
        s.fragmentShader =
          'varying vec2 pane;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `float edge = min(min(pane.x, 1.-pane.x),min(pane.y, 1.-pane.y));
          float streak = smoothstep(.975, 1., sin(pane.x * 7. - pane.y * 1.6));
          outgoingLight *= .48 + .52 * smoothstep(.0, .055, edge);
          outgoingLight += vec3(.055, .12, .16) * (pow(pane.y, 2.) + streak * .18);
          outgoingLight *= 1. - .49 * smoothstep(.90, 1., pane.y);
          #include <opaque_fragment>`,
          )
      }
      add(panes, glass, 'Terminal glazing')
    },
  }
}

// One decal sheet for the hangar logotypes, bay numbers and airside wayfinding.
function signs(scene) {
  const rows = ['SKYLINE', 'ALPINE BAY', '01', '02', '03', 'A1', 'A2', '36–18']
  const vertices = [],
    uv = []
  function place(text, x, h, z, w, d, angle = 0) {
    const row = rows.indexOf(text)
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const t = (u - 0.5) * w
      vertices.push(x + t * Math.cos(angle), y + h + (v - 0.5) * d, z - t * Math.sin(angle))
      uv.push(u, 1 - (row + 0.985 - 0.97 * v) / rows.length)
    }
  }
  function finish() {
    if (typeof document === 'undefined') return
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 1024
    const c = canvas.getContext('2d')
    rows.forEach((text, row) => {
      c.save()
      c.translate(0, row * 128)
      const taxi = row >= 5 && row < 7
      c.fillStyle = taxi ? '#131c21' : row === 7 ? '#d63622' : row >= 2 ? '#fb5813' : '#102a41'
      c.fillRect(0, 0, 1024, 128)
      c.fillStyle = taxi ? '#ffcf33' : '#fffcf1'
      if (taxi) {
        c.strokeStyle = c.fillStyle
        c.lineWidth = 9
        c.strokeRect(16, 8, 992, 112)
      }
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.font = (row === 0 ? 'italic ' : '') + '900 115px Arial, sans-serif'
      c.translate(row === 0 ? 596 : 512, 71)
      c.scale((row === 0 ? 712 : 818) / c.measureText(text).width, 1)
      c.fillText(text, 0, 0)
      c.restore()
    })
    for (const x of [61, 119]) {
      c.beginPath()
      c.moveTo(x, 106)
      c.lineTo(x + 47, 22)
      c.lineTo(x + 87, 22)
      c.lineTo(x + 40, 106)
      c.fillStyle = x === 61 ? '#ff6521' : '#fffaf0'
      c.fill()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    scene.add(new T.Mesh(geo, new T.MeshBasicMaterial({ map })))
  }
  return { place, finish }
}

function hangar({ box, trim, skin, glass, sign, line }, z, number) {
  const x = -104
  const open = number === '01'
  // Recessed folding doors, a continuous glazed strip and a pitched standing-seam roof.
  if (open) {
    // Give the partly open bay real depth, including its side walls and service gantry.
    box(-113, y + 7.9, z, 33.5, 15.8, 64, metal)
    box(-87, y + 14.7, z, 18, 2.2, 64, navy)
    for (const s of [-1, 1]) {
      box(-87.25, y + 6.8, z + 21.2 * s, 18, 13.6, 21.6, 0x8194a3)
      trim(-87, y + 6.6, z + 10.21 * s, 18, 13, 0.38, navy)
      for (let i = 0; i < 5; i++) {
        trim(-80 - i * 3.9, y + 6.75, z + 9.83 * s, 0.28, 13.5, 0.61, metal)
        trim(-80 - i * 3.9, y + 12.12, z + 5.3 * s, 0.47, 0.18, 7.6, 0xffefcb)
      }
      trim(-92, y + 1.52, z + 6.3 * s, 5, 2.91, 4.6, carbon)
      for (let i = 0; i < 3; i++) trim(-89.4, y + 0.62 + i, z + 6.3 * s, 0.24, 0.1, 4.51, yellow)
    }
    for (const h of [10.1, 11.2]) trim(-80, y + h, z, 0.39, 0.26, 20.9, yellow)
    for (let i = -5; i < 5; i++)
      line([-80, y + 10.1, z + i * 2], [-80, y + 11.2, z + i * 2 + 1.85], 0.095, rust)
    trim(-96, y + 5.2, z, 0.5, 10.2, 12, navy)
    for (let i = -3; i <= 3; i++) trim(-95.6, y + 8.25, z + 1.6 * i, 0.4, 1.6, 1.46, 0xffdfa2)
  } else box(x, y + 7.9, z, 51.5, 15.8, 64, 0x9daeb6)
  box(x, y + 16, z, 51.7, 1, 43, metal)
  box(x, y + 17, z, 51.7, 1.4, 24, metal)
  for (const s of [-1, 1]) {
    const face = z + s * 32
    const angle = s * 0.105
    skin(x, 16.95, z + s * 16.6, 55.6, 0.65, 33.6, metal, tilt(angle))
    for (let i = -13; i <= 13; i++)
      trim(x + i * 2, y + 17.31, z + s * 16.6, 0.12, 0.18, 33.6, zinc, tilt(angle))
    skin(x, 15.3, face + s * 0.77, 55.8, 0.78, 1.2, navy)
    trim(x, y + 14.73, face + s * 0.7, 55.6, 0.28, 1.15, rust)
    skin(x, 2, face + s * 0.1, 51.7, 3.9, 0.29, navy)
    skin(x, 9.11, face + s * 0.08, 51.7, 10.54, 0.29, zinc)
    for (let i = -6; i <= 6; i++) {
      const a = x + i * 3.9
      trim(a, y + 9.15, face + s * 0.22, 0.19, 10.7, 0.42, chalk)
      glass(a, 6.6, face + s * 0.45, 3.78, 2.1, 0.15, i % 3 ? 0x43798c : 0x39607b)
    }
    for (let i = -1; i <= 1; i++) {
      const a = x + 14 * i
      skin(a, 18.59, z + s * 6, 7.4, 0.72, 2.8, zinc)
      trim(a, y + 18.78, z + s * 7.48, 6.7, 0.31, 0.24, carbon)
    }
    skin(-77.85, 7.4, z + s * 29, 1.68, 14.8, 5.9, chalk)
    trim(-76.95, y + 7.4, z + s * 31.39, 0.3, 14.8, 0.83, rust)
    sign(number, -76.88, 10.4, z + s * 28.45, 4.35, 4.8, Math.PI / 2)
    trim(-76.96, y + 1.71, z + s * 28.45, 0.18, 3.38, 1.88, navy)
    glass(-76.83, 2.23, z + s * 28.45, 0.18, 0.78, 1.42, 0x3797ac)
    trim(-76.67, y + 3.51, z + s * 28.45, 1.45, 0.16, 2.54, metal)
    for (const j of [-1, 1]) {
      trim(-76.17, y + 0.66, z + s * 28.45 + j * 1.47, 0.22, 1.26, 0.22, yellow)
      trim(-76.17, y + 0.97, z + s * 28.45 + j * 1.47, 0.24, 0.21, 0.24, carbon)
    }
  }
  sign('SKYLINE', x + 5, 11.15, z + 32.55, 27, 4.2)
  if (!open) trim(-78.1, y + 7.1, z, 0.42, 14.2, 52.5, carbon)
  for (let i = 0; i < 10; i++) {
    const a = z + (i - 4.5) * 5.1
    const inset = open && i >= 3 && i <= 6
    if (inset) continue
    skin(-77.54, 6.65, a, 0.39, 13.1, 4.97, i % 2 ? 0x5a748a : 0x4f667c)
    glass(-77.29, 9.45, a, 0.15, 2.33, 4.61, 0x28536e)
    trim(-77.29, y + 3.6, a, 0.14, 0.54, 4.97, chalk)
    trim(-77.29, y + 3.15, a, 0.14, 0.21, 4.97, rust)
    trim(-77.18, y + 6.7, a - 2.5, 0.28, 13.4, 0.16, zinc)
  }
  skin(-77.4, 13.89, z, 3.4, 0.92, 52.2, navy)
  trim(-75.64, y + 13.93, z, 0.2, 0.26, 52.2, rust)
  for (let i = -2; i <= 2; i++) trim(-76.5, y + 13.37, z + 10 * i, 1.2, 0.15, 2.3, 0xffefbd)
}

function terminal({ box, trim, skin, glass, sign }) {
  box(-104, y + 6.1, 1245, 45, 12.2, 104, navy)
  for (let i = -12; i <= 12; i++) {
    const z = 1245 + 4.1 * i
    for (const h of [3, 8.8]) glass(-81.27, h, z, 0.44, 4.91, 3.98, i % 4 === 0 ? 0x31516c : 0x457697)
    trim(-80.94, y + 6.1, z - 2.04, 0.35, 12.2, 0.16, zinc)
    if (i % 3 === 0) trim(-77, y + 6.1, z, 0.5, 12.4, 0.7, chalk, tilt(0, -0.24))
  }
  for (const h of [0.4, 5.8, 11.9]) skin(-80.4, h, 1245, 3, 0.76, 104, chalk)
  for (let i = -4; i <= 4; i++) glass(-104 + 4.85 * i, 8.8, 1297.2, 4.66, 4.89, 0.45, 0x325d76)
  skin(-102, 12.58, 1245, 55.3, 1.24, 108, metal)
  trim(-74.18, y + 12.46, 1245, 0.26, 0.41, 108, rust)
  skin(-102, 13.47, 1245, 55.8, 0.62, 108.6, 0xabb5bf)
  for (let i = -3; i <= 3; i++) {
    skin(-106, 14.41, 1245 + i * 13, 9.6, 1.5, 7.5, zinc)
    glass(-106, 15.18, 1245 + i * 13, 8.5, 0.18, 6.67, 0x385774)
  }
  sign('ALPINE BAY', -74.44, 15.75, 1245, 36, 4.2, Math.PI / 2)
  sign('ALPINE BAY', -104, 3.1, 1297.32, 29, 4.2)
  for (const z of [1214, 1245, 1276]) {
    skin(-77.4, 4.64, z, 8.6, 0.42, 11.8, navy)
    trim(-73, y + 4.65, z, 0.23, 0.24, 11.82, rust)
    for (const s of [-1, 1]) {
      glass(-80.46, 2.12, z + s * 1.32, 0.24, 3.34, 2.49, 0x274154)
      trim(-74.2, y + 2.25, z + s * 5.33, 0.25, 4.5, 0.25, zinc)
      trim(-80.25, y + 1.82, z + s * 0.27, 0.12, 1.22, 0.09, chalk)
    }
    for (let i = 0; i < 3; i++) trim(-79 + i * 0.42, y + 0.24 - i * 0.06, z, 3, 0.42 - i * 0.12, 8.4, zinc)
  }
}

function tower(scene, { box, trim, line, cyl, glass, skin }) {
  const x = -85,
    z = 1358
  box(x, y + 3.7, z, 25, 7.4, 25, navy)
  skin(x, 7.6, z, 26.4, 0.78, 26.4, chalk)
  skin(x, 0.49, z, 25.4, 0.91, 25.4, metal)
  skin(x, 2.74, z, 25.8, 0.42, 25.8, zinc)
  skin(x, 6.8, z, 25.8, 0.26, 25.8, rust)
  for (let i = -2; i <= 2; i++) {
    trim(x + i * 4.2, y + 9.14, z + 10.9, 0.12, 2.22, 0.12, metal)
    trim(x + i * 4.2, y + 9.14, z - 10.9, 0.12, 2.22, 0.12, metal)
  }
  for (const s of [-1, 1])
    for (const h of [9.14, 10.21]) trim(x, y + h, z + s * 10.9, 16.94, 0.11, 0.11, metal)
  for (let i = -3; i <= 3; i++) {
    glass(x + i * 3.44, 4.7, z + 12.65, 3.25, 3.6, 0.34, 0x358096)
    glass(x + 12.65, 4.7, z + i * 3.44, 0.34, 3.6, 3.25, 0x358096)
  }
  const ring = (h, top, base, height, paint) => cyl(x, y + h, z, top, base, height, paint, 12)
  const at = (a, h, r) => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]
  ring(19.5, 4.45, 6.1, 24, chalk)
  ring(9, 6.5, 6.5, 2.2, zinc)
  ring(30, 6.1, 4.65, 3.2, metal)
  ring(33.5, 10.34, 6.1, 4.1, navy)
  ring(35.7, 11.75, 11.75, 0.76, chalk)
  ring(36.22, 11.78, 11.78, 0.36, rust)
  ring(37.3, 8.7, 8.7, 2.05, carbon)
  ring(40.64, 10.64, 8.4, 5.4, carbon)
  ring(43.55, 11.64, 11.64, 0.86, navy)
  ring(44.32, 11.77, 11.77, 0.86, chalk)
  ring(45.41, 5.6, 10.85, 1.5, metal)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      mid = a + Math.PI / 12
    line(at(a, 8, 6.1), at(a, 29, 4.8), 0.37, i % 3 ? zinc : navy)
    line(at(a, 31, 5.85), at(a, 35.4, 10.9), 0.31, chalk)
    line(at(a, 37.9, 8.93), at(a, 43.24, 11.2), 0.22, metal)
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(0.385, mid, 0, 'YXZ'))
    const [px, , pz] = at(mid, 40.65, 9.69)
    glass(px, 40.65, pz, 4.63, 5.43, 0.21, i % 4 ? 0x33799a : 0x265775, rotation)
    for (const h of [37.14, 37.84]) line(at(a, h, 11.52), at(a + Math.PI / 6, h, 11.52), 0.083, zinc)
    line(at(a, 36.3, 11.52), at(a, 37.9, 11.52), 0.12, metal)
  }
  for (let j = 0; j < 8; j++) trim(x + 0.88, y + 11 + j * 2.26, z + 5.85 - j * 0.162, 1.25, 1.7, 0.48, navy)
  for (let j = 0; j < 4; j++) ring(47.5 + j * 2.8, 0.32, 0.32, 2.8, j % 2 ? rust : chalk)
  cyl(x + 4.6, y + 48, z, 0.14, 0.22, 6.6, navy)
  box(x + 4.6, y + 50.6, z, 4.6, 0.4, 0.42, zinc)
  const dome = new T.Mesh(new T.SphereGeometry(2.42, 16, 10), new T.MeshStandardMaterial({ color: chalk }))
  dome.position.set(x - 4.2, y + 47.22, z + 0.6)
  const light = new T.Mesh(new T.SphereGeometry(0.55, 8, 6), new T.MeshBasicMaterial({ color: 0xff3521 }))
  light.position.set(x, y + 57.7, z)
  scene.add(dome, light)
  return (t) => {
    light.visible = t % 1.75 < 0.38
  }
}

function service({ box, trim, glass, cyl }, x, z) {
  // A ground handling tractor and a pair of baggage dollies, parked off the taxi lane.
  box(x, y + 0.94, z, 2.9, 1.18, 5.3, yellow)
  trim(x, y + 1.99, z + 0.88, 2.52, 1.18, 2.45, navy)
  glass(x, 2.03, z + 0.88, 2.56, 0.84, 2.49, 0x326077)
  trim(x, y + 2.63, z + 0.88, 2.77, 0.21, 2.68, chalk)
  trim(x, y + 2.93, z + 0.88, 0.48, 0.4, 0.46, rust)
  for (let i = 0; i < 3; i++) {
    const a = z - i * 5.8
    if (i > 0) {
      trim(x, y + 0.58, a + 2.66, 0.16, 0.17, 1.64, carbon)
      box(x, y + 1.16, a, 2.46, 1.28, 4.14, i === 2 ? metal : chalk)
    }
    for (const s of [-1, 1])
      for (const j of [-1, 1])
        cyl(x + s * 1.16, y + 0.51, a + j * 1.51, 0.47, 0.47, 0.66, carbon, 10, tilt(0, Math.PI / 2))
  }
  for (let i = 0; i < 4; i++) {
    const a = z + 4 - i * 2.6
    trim(x + 3, y + 0.14, a, 0.74, 0.14, 0.74, carbon)
    cyl(x + 3, y + 0.67, a, 0.085, 0.34, 1, rust, 8)
    trim(x + 3, y + 0.68, a, 0.39, 0.18, 0.39, chalk)
  }
}

function runwayDetails({ box, trim, cyl, sign }) {
  for (const z of [973, 1080, 1183, 1320, 1401, 1496]) {
    const x = -70
    cyl(x, y + 8.6, z, 0.19, 0.28, 17.2, metal, 8)
    trim(x, y + 1.27, z, 0.77, 2.5, 0.77, yellow)
    trim(x, y + 17, z, 0.34, 0.34, 4.35, carbon)
    for (const s of [-1.5, 0, 1.5]) {
      trim(x, y + 17.8, z + s, 0.54, 1.12, 1.32, carbon, tilt(0, 0.51))
      trim(x + 0.28, y + 17.71, z + s, 0.14, 0.89, 1.15, 0xffedc3, tilt(0, 0.51))
    }
  }
  for (const s of [-1, 1]) {
    for (let z = start + 6; z < end; z += 28) {
      if (s < 0 && (Math.abs(z - 963) <= 12 || Math.abs(z - 1480) <= 12)) continue
      const x = 34 * s
      trim(x, y + 0.09, z, 0.88, 0.18, 0.88, metal)
      cyl(x, y + 0.32, z, 0.13, 0.13, 0.44, yellow, 6)
      trim(x, y + 0.58, z, 0.54, 0.24, 0.54, yellow)
      trim(x, y + 0.79, z, 0.44, 0.22, 0.44, 0xfffee7)
    }
  }
  for (const [x, z, code] of [
    [-40, 1500, 'A1'],
    [-40, 988, 'A2'],
  ]) {
    box(x, y + 1.16, z, 7.45, 1.85, 0.7, carbon)
    for (const s of [-1, 1]) trim(x + s * 2.43, y + 0.21, z, 0.28, 0.42, 0.43, zinc)
    sign(code, x - 2.37, 1.16, z + 0.38, 2.6, 1.72)
    sign('36–18', x + 1.3, 1.16, z + 0.38, 4.61, 1.72)
  }
  for (let i = 0; i < 4; i++) {
    const x = 39 + i * 3.4
    trim(x, y + 0.45, 1465, 0.46, 0.9, 0.38, metal)
    trim(x, y + 0.92, 1465, 1.95, 0.72, 1.63, rust)
    trim(x, y + 0.92, 1465.85, 1.76, 0.4, 0.15, i > 1 ? 0xff3510 : 0xfffdea)
  }
}

function windsock(scene, { cyl }) {
  const x = 55,
    z = 1490
  for (let i = 0; i < 6; i++) cyl(x, y + i * 2 + 1, z, 0.16, 0.16, 2, i % 2 ? chalk : rust, 8)
  cyl(x, y + 0.37, z, 0.78, 1.13, 0.74, zinc, 8)
  const sock = new T.Group()
  sock.position.set(x, y + 12, z)
  scene.add(sock)
  const materials = [rust, chalk].map((color) => new T.MeshStandardMaterial({ color, side: T.DoubleSide }))
  for (let i = 0; i < 5; i++) {
    const section = new T.Mesh(
      new T.CylinderGeometry(0.96 - 0.12 * i, 1.08 - 0.12 * i, 1.52, 16, 1, true),
      materials[i % 2],
    )
    section.position.x = 1.47 * (i + 0.5)
    section.rotation.z = -Math.PI / 2
    sock.add(section)
  }
  return (t) => {
    sock.rotation.y = -0.18 + 0.27 * Math.sin(t * 0.82)
    sock.rotation.z = -0.21 + 0.066 * Math.sin(t * 1.4)
    sock.children.forEach((mesh, i) => {
      const k = Math.sin(4 * t - i * 0.77)
      mesh.position.y = i * 0.047 * k
      mesh.rotation.z = -Math.PI / 2 + 0.061 * k
    })
  }
}

export function airfield(scene, props) {
  layPavement(scene)
  const walls = cladding(scene),
    decals = signs(scene)
  const kit = { ...props, skin: walls.skin, glass: walls.glass, sign: decals.place }
  hangar(kit, 1448, '01')
  hangar(kit, 1130, '02')
  hangar(kit, 1030, '03')
  terminal(kit)
  const beacon = tower(scene, kit)
  for (const z of [1432, 1307, 1126]) service(kit, -72, z)
  runwayDetails(kit)
  const wave = windsock(scene, kit)
  walls.finish()
  decals.finish()
  return (t) => {
    beacon(t)
    wave(t)
  }
}
