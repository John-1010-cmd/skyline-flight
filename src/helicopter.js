import { shadeAssembly } from './costume-shading.js'
import { finish, enamel, polished, finishUVs } from './finishes.js'
import { stencil as marking } from './markings.js'
import * as T from 'three'
import { mount, part, box, bar, oval, deck, shell, sides, lamp, batch } from './model-parts.js'
import { noise } from './terrain.js'
import { rotorLoad, rotorRate } from './rotor.js'

const trim = finish(0x303931, 0.6, 0.573),
  tire = finish(0x15191d, 0.055, 0.941),
  steel = finish(0x909991, 0.814, 0.364),
  amber = finish(0xe6a03b, 0.37, 0.481),
  stencil = finish(0xe2d9b4, 0.32, 0.64),
  drab = finish(0x747955, 0.34, 0.682),
  sideGlass = polished(0x254559, 0.821, 0.186)

// A single digital woodland print at a consistent scale over the skin, roof,
// wheel fairings and tail. No external texture files or per-frame texture work.
function woodland() {
  const w = 1024,
    h = 512,
    data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x >> 1) / 2,
        v = (y >> 1) / 2
      const a = noise(u / 14, v / 9) + 0.46 * noise(u / 6, v / 4) + 0.211 * noise(u / 2, v / 2)
      const b = noise(5 + u / 10, 72 + v / 7) + 0.38 * noise(u / 3, 12 + v / 3)
      const c = b < -0.52 ? 0x222d29 : a > 0.52 ? 0xa29972 : a > -0.09 ? 0x697451 : 0x414f3f
      const light =
        1 + 0.08 * noise(x / 36, y / 12) + 0.072 * noise(x / 4, y / 3) - 0.18 * (x % 80 === 0 || y % 68 === 0)
      const i = 4 * (x + w * y)
      data[i] = (c >> 16) * light
      data[i + 1] = ((c >> 8) & 255) * light
      data[i + 2] = (c & 255) * light
      data[i + 3] = 255
    }
  const map = new T.DataTexture(data, w, h)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const coat = enamel(0xffffff, 0.368, 0.753, map)
  coat.clearcoat = 0.104
  return coat
}

function projectPrint(mesh) {
  const geometry = mesh.geometry,
    p = geometry.attributes.position
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    // Oblique projection also covers the tops of the sponsons and the nose.
    uv[2 * i] = (4 + p.getZ(i) + 0.29 * p.getX(i)) / 16
    uv[2 * i + 1] = (4 + p.getY(i) - 0.68 * p.getX(i)) / 8
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  mesh.name = 'H-62 camouflage'
}

function upright(g, tone, yz, x, width) {
  const m = deck(g, tone, yz, 0, width)
  m.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZXY')
  m.position.set(x - width / 2, 0, 0)
}

function cockpit(g, camo) {
  const glazing = polished(0x92bcbe, 0.65, 0.173)
  glazing.vertexColors = true
  glazing.transparent = true
  glazing.opacity = 0.726
  glazing.depthWrite = false
  glazing.side = T.DoubleSide
  for (const s of sides) {
    const sill = [
      [0, 0.07, -3.154],
      [s * 0.719, 0.067, -3.154],
      [s * 1.014, 0.087, -2.248],
      [s * 1.097, 0.113, -0.719],
    ]
    const brow = [
      [0, 0.971, -2.102],
      [s * 0.64, 0.908, -2.057],
      [s * 0.884, 0.861, -1.686],
      [s * 0.939, 0.923, -0.719],
    ]
    const roof = [
      [0, 1.05, -0.58],
      [s * 0.54, 1.02, -0.61],
      [s * 0.713, 0.989, -0.642],
      [s * 0.901, 0.938, -0.655],
    ]
    function pane(tone, a, b, c, d) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...d], 3))
      geo.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2))
      if (tone === glazing) {
        const colors = [0x133442, 0x6695a2, 0x568297, 0x11303e].map((hex) => new T.Color(hex).toArray())
        geo.setAttribute('color', new T.Float32BufferAttribute(colors.flat(), 3))
      }
      geo.computeVertexNormals()
      part(g, geo, tone)
    }
    for (let i = 0; i < 3; i++) {
      const j = i + 1
      pane(glazing, sill[i], brow[i], brow[j], sill[j])
      pane(camo, brow[i], roof[i], roof[j], brow[j])
      bar(g, trim, sill[j], brow[j], 0.045, 0.054, 8)
      bar(g, trim, brow[i], brow[j], 0.059, 0.06, 8)
      bar(g, trim, sill[i], sill[j], 0.051, 0.05, 8)
      const [x, , z] = sill[j],
        bottom = [x, -0.169, z]
      pane(camo, [sill[i][0], -0.169, sill[i][2]], sill[i], sill[j], bottom)
    }
    pane(camo, sill[3], brow[3], [s * 0.902, 0.941, -0.593], [s * 1.104, 0.113, -0.579])
    bar(g, trim, brow[3], roof[3], 0.044)
    bar(g, trim, [s * 0.622, 0.109, -3.13], [s * 0.184, 0.316, -2.887], 0.017)
    // Corner lights recessed in the chamfer of the nose
    bar(g, tire, [s * 0.249, -0.327, -3.486], [s * 0.249, -0.327, -3.547], 0.106, 0.092, 12)
    lamp(g, 0xffedbd, s * 0.249, -0.327, -3.55, 0.064)
  }
  bar(g, trim, [0, 0.07, -3.154], [0, 0.971, -2.102], 0.04, 0.047, 8)
  shell(g, trim, [
    [-3.551, 0.318, -0.242, -0.161],
    [-3.244, 0.562, -0.119, 0.049],
    [-3.095, 0.573, -0.063, 0.077],
  ])
}

function sideDoor(g, s, camo) {
  const x = 1.112 * s
  upright(
    g,
    trim,
    [
      [-0.727, -0.602],
      [0.66, -0.602],
      [0.746, -0.521],
      [0.746, 0.855],
      [0.632, 0.962],
      [-0.666, 0.962],
      [-0.73, 0.872],
    ],
    x,
    0.034,
  )
  upright(
    g,
    camo,
    [
      [-0.694, -0.571],
      [0.669, -0.571],
      [0.709, -0.504],
      [0.709, 0.836],
      [0.612, 0.927],
      [-0.616, 0.927],
      [-0.695, 0.844],
    ],
    x + s * 0.021,
    0.026,
  )
  // Clipped cabin windows, sliding rail, hinges and a painted fleet number.
  upright(
    g,
    tire,
    [
      [0.057, -0.483],
      [0.63, -0.483],
      [0.63, 0.524],
      [0.48, 0.696],
      [0.057, 0.696],
    ],
    x + s * 0.043,
    0.03,
  )
  upright(
    g,
    sideGlass,
    [
      [0.109, -0.43],
      [0.572, -0.43],
      [0.572, 0.496],
      [0.459, 0.642],
      [0.109, 0.642],
    ],
    x + s * 0.064,
    0.023,
  )
  box(g, trim, x + s * 0.045, 0.757, 0.325, 0.036, 0.043, 1.823)
  box(g, steel, x + s * 0.062, -0.046, 0.669, 0.051, 0.061, 0.243)
  for (const y of [-0.468, 0.582]) box(g, drab, x + s * 0.051, y, -0.564, 0.072, 0.126, 0.077)
  box(g, trim, x + s * 0.044, -0.126, 0.04, 0.014, 0.313, 0.557)
  for (const [i, segments] of ['acdefg', 'abdeg'].entries()) {
    const z = 0.04 + (i === 0 ? 1 : -1) * 0.134 * s
    for (const [key, dy, u] of [
      ['a', 1, 0],
      ['b', 0.5, 1],
      ['c', -0.5, 1],
      ['d', -1, 0],
      ['e', -0.5, -1],
      ['f', 0.5, -1],
      ['g', 0, 0],
    ]) {
      if (segments.includes(key))
        box(
          g,
          stencil,
          x + s * 0.056,
          -0.126 + dy * 0.119,
          z - u * 0.079 * s,
          0.011,
          u ? 0.101 : 0.036,
          u ? 0.04 : 0.171,
        )
    }
  }
}

function flanks(g, s, camo) {
  // Raised shoulders over the cabin, paired exhaust shrouds and dark grilles
  const x = s * 0.773
  shell(
    g,
    camo,
    [
      [-0.955, 0.203, 0.731, 1.067, x],
      [-0.614, 0.383, 0.661, 1.279, x],
      [0.614, 0.412, 0.644, 1.321, x],
      [1.49, 0.343, 0.587, 1.171, x],
      [1.889, 0.245, 0.661, 1.057, x],
    ],
    0.47,
  )
  shell(
    g,
    trim,
    [
      [-0.987, 0.207, 0.794, 1.052, x],
      [-0.886, 0.272, 0.763, 1.129, x],
    ],
    0.46,
  )
  for (let i = 0; i < 4; i++) {
    box(g, tire, x, 0.847 + i * 0.057, -0.992, 0.327, 0.037, 0.016)
    box(g, trim, s * 1.178, 0.912, 0.068 + i * 0.119, 0.042, 0.321, 0.078).rotation.x = 0.424
  }
  const end = (z) => [x, 0.881, z]
  bar(g, trim, end(1.423), end(1.976), 0.347, 0.303, 12)
  bar(g, steel, end(1.937), end(2.058), 0.31, 0.304, 12)
  bar(g, tire, end(2.055), end(2.064), 0.246, 0.246, 12)
  bar(g, trim, end(2.065), end(2.077), 0.131, 0.122, 12)
  // A broad, tapered fairing over each wheel instead of long landing rails.
  shell(
    g,
    camo,
    [
      [-1.766, 0.106, -0.549, -0.342, s * 0.969],
      [-0.782, 0.261, -0.739, -0.268, s * 1.146],
      [0.374, 0.341, -0.777, -0.312, s * 1.29],
      [1.201, 0.316, -0.685, -0.179, s * 1.269],
      [1.689, 0.182, -0.491, -0.127, s * 1.031],
    ],
    0.42,
  )
  shell(
    g,
    trim,
    [
      [-1.42, 0.046, -0.57, -0.491, s * 1.1],
      [0.454, 0.095, -0.71, -0.594, s * 1.49],
      [1.157, 0.058, -0.63, -0.516, s * 1.473],
    ],
    0.44,
  )
  for (let i = 0; i < 3; i++)
    box(g, trim, s * 1.625, -0.514, 0.372 + i * 0.154, 0.03, 0.175, 0.082).rotation.x = -0.39
  lamp(g, s > 0 ? 0x52ffd5 : 0xff3a33, s * 1.593, -0.368, 0.852, 0.057)
}

function undercarriage(g) {
  function wheel(x, y, z, r, width) {
    const axis = (u) => [x + u * width, y, z]
    bar(g, tire, axis(-0.5), axis(0.5), r, r, 24)
    bar(g, steel, axis(-0.513), axis(0.513), r * 0.59, r * 0.59, 16)
    bar(g, trim, axis(-0.556), axis(0.556), r * 0.398, r * 0.398, 12)
    bar(g, drab, axis(-0.57), axis(0.57), r * 0.193, r * 0.193, 8)
  }
  for (const s of sides) {
    const hub = [s * 1.29, -1.234, 0.826]
    bar(g, trim, [s * 0.821, -0.534, 0.041], hub, 0.075, 0.067, 8)
    bar(g, steel, [s * 1.26, -0.704, 0.829], hub, 0.078, 0.063, 8)
    bar(g, trim, [s * 1.26, -0.704, 0.829], [s * 1.271, -0.926, 0.829], 0.103, 0.098, 8)
    wheel(s * 1.38, -1.234, 0.826, 0.286, 0.206)
    bar(g, steel, [s * 0.161, -0.651, -2.091], [s * 0.094, -1.315, -2.219], 0.042, 0.034, 8)
    bar(g, trim, [s * 0.118, -0.771, -1.697], [s * 0.096, -1.19, -2.193], 0.046, 0.036, 8)
  }
  wheel(0, -1.315, -2.219, 0.205, 0.167)
}

function tail(g, camo) {
  shell(
    g,
    camo,
    [
      [1.312, 0.67, -0.37, 0.749],
      [2.407, 0.448, -0.094, 0.723],
      [4.958, 0.221, 0.404, 0.916],
      [6.222, 0.149, 0.654, 1.036],
      [6.505, 0.071, 0.821, 0.996],
    ],
    0.43,
  )
  upright(
    g,
    camo,
    [
      [0.432, 5.353],
      [0.99, 5.512],
      [2.468, 6.386],
      [2.502, 6.855],
      [0.395, 6.259],
      [-0.069, 5.981],
      [-0.085, 5.706],
    ],
    0,
    0.146,
  )
  upright(
    g,
    trim,
    [
      [2.109, 6.168],
      [2.468, 6.387],
      [2.499, 6.856],
      [2.159, 6.761],
    ],
    0,
    0.16,
  )
  upright(
    g,
    amber,
    [
      [2.18, 6.215],
      [2.311, 6.292],
      [2.324, 6.806],
      [2.207, 6.77],
    ],
    0,
    0.179,
  )
  lamp(g, 0xff4629, 0, 2.516, 6.577, 0.063)
  for (const s of sides) {
    deck(
      g,
      camo,
      [
        [s * 0.063, 3.814],
        [s * 1.706, 4.275],
        [s * 1.862, 4.594],
        [s * 1.869, 4.864],
        [s * 0.062, 4.592],
      ],
      0.613,
      0.123,
    )
    deck(
      g,
      trim,
      [
        [s * 1.622, 4.248],
        [s * 1.775, 4.314],
        [s * 1.891, 4.609],
        [s * 1.884, 4.875],
        [s * 1.656, 4.843],
      ],
      0.614,
      0.136,
    )
    deck(
      g,
      amber,
      [
        [s * 1.541, 4.246],
        [s * 1.617, 4.26],
        [s * 1.649, 4.821],
        [s * 1.562, 4.81],
      ],
      0.614,
      0.139,
    )
    lamp(g, s > 0 ? 0x69ffdc : 0xff5949, s * 1.904, 0.626, 4.696, 0.061)
    bar(g, trim, [s * 0.303, 0.541, 3.017], [s * 0.134, 0.904, 5.775], 0.025, 0.021, 8)
  }
}

function airframeDetail(g) {
  const bolt = finish(0x9b9a82, 0.84, 0.39)
  const seal = finish(0x151e21, 0.18, 0.78)
  // Layered flight deck. The coaming hides the cabin floor at grazing angles.
  shell(
    g,
    trim,
    [
      [-3.11, 0.674, -0.054, 0.101],
      [-2.73, 0.717, -0.044, 0.281],
      [-2.38, 0.724, -0.027, 0.238],
    ],
    0.56,
  )
  box(g, seal, 0, -0.017, -1.634, 1.863, 0.075, 1.827)
  for (const s of sides) {
    const at = (x, y, z) => [s * x, y, z]
    shell(
      g,
      seal,
      [
        [-1.958, 0.247, 0.005, 0.147, s * 0.416],
        [-1.65, 0.263, 0.034, 0.581, s * 0.416],
        [-1.43, 0.232, 0.023, 0.666, s * 0.416],
      ],
      0.52,
    )
    const pilot = mount(g, new T.Group(), s * 0.416, 0.676, -1.66)
    pilot.rotation.y = -s * 0.093
    oval(pilot, drab, 0, 0, 0, 0.181, 0.199, 0.204)
    oval(pilot, seal, 0, -0.029, -0.042, 0.179, 0.129, 0.198)
    oval(pilot, sideGlass, 0, 0.009, -0.119, 0.17, 0.092, 0.133)
    oval(pilot, seal, 0, -0.112, -0.151, 0.089, 0.073, 0.078)
    for (const k of sides) {
      bar(pilot, trim, [k * 0.155, -0.023, 0.004], [k * 0.197, -0.023, 0.004], 0.082, 0.076, 16)
      bar(pilot, drab, [k * 0.197, -0.023, 0.004], [k * 0.202, -0.023, 0.004], 0.053, 0.042)
      bar(pilot, tire, [k * 0.178, -0.042, -0.014], [k * 0.072, -0.102, -0.222], 0.012)
      bar(pilot, drab, [k * 0.167, -0.177, -0.107], [k * 0.084, -0.367, -0.173], 0.031, 0.04, 6)
      bar(pilot, steel, [k * 0.146, -0.231, -0.116], [k * 0.13, -0.255, -0.144], 0.036, 0.039, 6)
    }
    bar(g, trim, at(0.415, 0.5, -1.672), at(0.43, 0.129, -1.772), 0.185, 0.252, 12)
    bar(g, trim, at(0.132, 0.082, -3.174), at(0.522, 0.573, -2.611), 0.014, 0.013, 10)
    bar(g, steel, at(0.254, 0.361, -2.844), at(0.633, 0.71, -2.444), 0.017, 0.016, 10)
    // Polished gasket edge and fasteners on the front windows.
    bar(g, steel, at(0.744, 0.084, -3.16), at(0.662, 0.891, -2.084), 0.014, 0.015)
    bar(g, trim, at(0.952, 0.957, -0.754), at(0.864, 0.907, -1.739), 0.021)
    for (let j = 0; j < 7; j++) {
      const y = 0.131 + j * 0.109
      oval(g, bolt, s * (0.753 - (0.078 * j) / 7), y, -3.139 + 0.143 * j, 0.018, 0.016, 0.013)
    }
    const x = s * 1.186
    for (const y of [-0.521, 0.803])
      for (let j = 0; j < 8; j++)
        bar(
          g,
          bolt,
          [x - 0.025 * s, y, -0.563 + 0.17 * j],
          [x - 0.012 * s, y, -0.563 + 0.17 * j],
          0.014,
          0.014,
          7,
        )
    bar(g, trim, at(1.084, -0.34, -1.832), at(1.19, -0.69, -1.928), 0.027)
    bar(g, trim, at(1.128, -0.321, -1.103), at(1.193, -0.69, -1.11), 0.027)
    bar(g, steel, at(1.191, -0.686, -1.928), at(1.19, -0.69, -1.102), 0.037)
    for (let j = 0; j < 6; j++)
      bar(g, seal, at(1.193, -0.674, -1.819 + j * 0.098), at(1.193, -0.674, -1.781 + j * 0.098), 0.033)
    // Narrow sill with aircraft identifier and service markings.
    box(g, trim, s * 1.13, 0.157, -0.243, 0.055, 0.145, 0.734)
    marking(g, 'SKYLINE', at(1.164, 0.161, -0.253), [0, 0, -s], [0, 1, 0], 0.558, 0xe0d8af)
    for (let k = 0; k < 3; k++)
      bar(
        g,
        k === 0 ? amber : steel,
        at(1.164, -0.364 - k * 0.034, -0.501),
        at(1.164, -0.364 - k * 0.034, -0.196 + 0.052 * k),
        0.009,
      )
    for (let j = 0; j < 5; j++) {
      const z = 2.505 + j * 0.57
      const radius = 0.447 - (z - 2.407) * 0.089
      const base = -0.09 + 0.196 * (z - 2.407)
      bar(g, trim, [s * radius, base + 0.185, z], [s * radius, 0.595 + (z - 2.407) * 0.101, z], 0.012)
      for (let k = 0; k < 3; k++)
        oval(g, bolt, s * (radius + 0.004), base + 0.216 + 0.097 * k, z, 0.014, 0.015, 0.016)
    }
    marking(g, 'H-62', at(0.089, 1.584, 6.119), [0, 0, -s], [0, 1, 0], 0.584, 0xf6ecd0)
    // Louvered metal lips around both upper fairings.
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6
      const end = (z, r) => [s * 0.773 + r * Math.cos(angle), 0.881 + r * Math.sin(angle), z]
      bar(g, steel, end(1.749, 0.327), end(1.965, 0.306), 0.012, 0.01, 6)
      bar(g, trim, end(2.073, 0.123), end(2.071, 0.246), 0.012, 0.008, 6)
    }
    bar(g, steel, at(0.36, -0.622, -3.11), at(0.37, -0.961, -2.981), 0.0135)
    // Fine sidewall tread and machined rings on the wheel hubs.
    for (let j = 0; j < 14; j++) {
      const a = (j * Math.PI) / 7
      const where = (x, r) => at(x, -1.234 + Math.cos(a) * r, 0.826 + Math.sin(a) * r)
      bar(g, trim, where(1.325, 0.28), where(1.432, 0.28), 0.006, 0.007, 6)
      if (!(j % 2)) bar(g, bolt, where(1.486, 0.117), where(1.505, 0.117), 0.012, 0.012, 8)
    }
  }
  for (let i = 0; i < 6; i++)
    bar(g, steel, [-0.382, -0.343 - i * 0.031, -3.507], [0.382, -0.343 - i * 0.031, -3.507], 0.009)
  bar(g, trim, [0, 1.049, 1.72], [0, 1.665, 2.077], 0.029, 0.009)
}

function bladeMotion(tilt) {
  const effect = new T.ShaderMaterial({
    uniforms: { angle: { value: 0 }, load: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 radial;
      void main(){
        radial=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 radial;
      uniform float angle,load;
      void main(){
        float r=length(radial);
        float turn=mod(atan(radial.y,radial.x)+angle+6.283185,1.570796);
        float sweep=exp(-turn*(6.3-2.*load));
        float tip=smoothstep(5.03,5.15,r);
        float alpha=(.021+sweep*(.153+load*.15))*smoothstep(.61,1.5,r)*(1.-smoothstep(5.23,5.43,r));
        gl_FragColor=vec4(mix(vec3(.027,.039,.052),vec3(.92,.466,.043),tip),alpha);
        #include <colorspace_fragment>
      }`,
  })
  const disc = part(tilt, new T.RingGeometry(0.57, 5.43, 88), effect)
  disc.name = 'H-62 blade trails'
  disc.rotation.x = Math.PI / 2
  return disc
}

function rotors(g) {
  const tilt = mount(g, new T.Group(), 0, 1.953, -0.122)
  tilt.name = 'H-62 swashplate'
  const main = mount(tilt, new T.Group())
  main.name = 'Main rotor'
  const rear = mount(g, new T.Group(), 0.311, 1.207, 6.037)
  rear.name = 'Tail rotor'
  bar(g, trim, [-0.204, 1.207, 6.037], [0.356, 1.207, 6.037], 0.094)
  bar(rear, steel, [-0.088, 0, 0], [0.115, 0, 0], 0.137, 0.104, 10)
  const hub = (y) => [0, y, -0.122]
  bar(g, steel, hub(1.236), hub(1.963), 0.102)
  bar(g, trim, hub(1.278), hub(1.599), 0.364, 0.226, 12)
  bar(g, steel, hub(1.674), hub(1.774), 0.326, 0.299, 12)
  bar(main, trim, [0, -0.089, 0], [0, 0.068, 0], 0.257, 0.203, 12)
  oval(main, drab, 0, 0.096, 0, 0.309, 0.099, 0.309)
  const blades = []
  for (let i = 0; i < 4; i++) {
    const blade = mount(main, new T.Group())
    blades.push(blade)
    blade.rotation.order = 'YZX'
    blade.rotation.y = (i * Math.PI) / 2
    bar(blade, steel, [0.131, 0, 0], [0.837, 0, 0], 0.081, 0.064, 8)
    bar(blade, trim, [0.19, -0.257, 0], [0.53, 0, 0], 0.036, 0.036, 8)
    deck(
      blade,
      tire,
      [
        [0.587, -0.055],
        [1.094, -0.146],
        [4.873, -0.146],
        [5.394, 0.011],
        [5.398, 0.208],
        [4.914, 0.124],
        [1.106, 0.137],
        [0.587, 0.062],
      ],
      0,
      0.036,
    )
    deck(
      blade,
      amber,
      [
        [5.108, -0.078],
        [5.4, 0.009],
        [5.404, 0.21],
        [5.108, 0.159],
      ],
      0,
      0.045,
    )
    box(blade, stencil, 4.922, 0, 0.007, 0.069, 0.058, 0.274)
    const arm = mount(rear, new T.Group())
    arm.rotation.x = (i * Math.PI) / 2
    box(arm, tire, 0, 0.525, 0.031, 0.037, 0.912, 0.137)
    box(arm, amber, 0, 0.891, 0.031, 0.048, 0.139, 0.143)
  }
  const disc = bladeMotion(tilt)
  return (p, dt) => {
    const load = rotorLoad(p)
    const rate = rotorRate(p, load)
    const { aileron, elevator, rudder, surge = 0 } = p.surfaces
    // The disc leans into a command before the fuselage has built up bank.
    // This visual deflection never writes back into the flight attitude.
    const cyclic = p.grounded ? 0 : 1
    tilt.rotation.set(-cyclic * (elevator * 0.16 + surge * 0.057), 0, -cyclic * aileron * 0.235)
    g.rotateX(-cyclic * surge * 0.104)
    for (const blade of blades) {
      blade.rotation.z = load * 0.05
      blade.rotation.x = load * 0.18
    }
    main.rotation.y += dt * rate
    rear.rotation.x += dt * rate * (2.7 + 0.58 * rudder)
    disc.position.y = load * 0.16
    disc.material.uniforms.load.value = load
    disc.material.uniforms.angle.value = main.rotation.y
    disc.visible = !p.grounded
  }
}

export function helicopter(g) {
  const camo = woodland()
  shell(
    g,
    camo,
    [
      [-3.508, 0.431, -0.528, -0.138],
      [-3.154, 0.719, -0.695, 0.065],
      [-2.248, 1.014, -0.841, 0.083],
      [-0.719, 1.097, -0.92, 0.11],
      [-0.611, 1.104, -0.951, 0.948],
      [0.972, 1.095, -0.94, 0.972],
      [1.745, 0.926, -0.698, 0.864],
      [2.72, 0.412, -0.16, 0.667],
    ],
    0.32,
  )
  shell(
    g,
    trim,
    [
      [-3.264, 0.394, -0.694, -0.48],
      [-2.231, 0.723, -0.948, -0.622],
      [0.902, 0.844, -0.993, -0.693],
      [1.906, 0.572, -0.654, -0.387],
    ],
    0.47,
  )
  shell(
    g,
    camo,
    [
      [-1.432, 0.316, 0.899, 1.05],
      [-0.783, 0.662, 0.83, 1.301],
      [0.302, 0.691, 0.79, 1.389],
      [1.353, 0.434, 0.661, 1.122],
      [1.988, 0.346, 0.547, 0.849],
    ],
    0.32,
  )
  cockpit(g, camo)
  for (const s of sides) {
    sideDoor(g, s, camo)
    flanks(g, s, camo)
  }
  tail(g, camo)
  undercarriage(g)
  airframeDetail(g)
  const animate = rotors(g)
  batch(g)
  finishUVs(g, 7.2)
  projectPrint(g.children.find((item) => item.material === camo))
  shadeAssembly(g, 6.85, 0.61)
  return animate
}
