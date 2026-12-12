import * as T from 'three'
import { runway, damp } from './flight.js'
import { sides, mount, oval, bar, deck, hull, lamp, batch, shell, box } from './model-parts.js'
import { shadeAssembly } from './costume-shading.js'
import { finish, enamel, polished, finishUVs } from './finishes.js'
import { stencil } from './markings.js'
import { line } from './rider-parts.js'
import { twinFlame } from './jet-flame.js'
const shadowAlloy = finish(0x334351, 0.76, 0.5)
const darkGlass = polished(0x2b4c66, 0.8, 0.18)
const fairing = enamel(0xbac8cd, 0.63, 0.53)
const edge = finish(0xb5c3c7, 0.79, 0.32)
const bronze = finish(0xc87b34, 0.79, 0.38)
function airshowTrim(g, canopy) {
  // Raised seals and a narrow sun visor behind the laminated glazing.
  for (const s of sides) {
    line(
      g,
      shadowAlloy,
      [
        [s * 0.082, 0.512, -5.58],
        [s * 0.453, 0.598, -4.62],
        [s * 0.596, 0.644, -3.78],
        [s * 0.618, 0.702, -2.81],
        [s * 0.539, 0.784, -1.667],
        [s * 0.308, 0.849, -0.711],
        [s * 0.11, 0.871, -0.438],
      ],
      0.043,
      32,
    )
    line(
      g,
      edge,
      [
        [s * 0.113, 0.518, -5.49],
        [s * 0.465, 0.586, -4.65],
        [s * 0.582, 0.608, -3.89],
        [s * 0.643, 0.68, -2.815],
        [s * 0.562, 0.723, -1.69],
        [s * 0.329, 0.788, -0.761],
      ],
      0.015,
      28,
    )
    // Sculpted inlet shoulders taper back into the body.
    shell(
      g,
      fairing,
      [
        [-3.24, 0.062, -0.23, 0.091, s * 0.874],
        [-2.671, 0.32, -0.494, 0.316, s * 1.144],
        [-2.224, 0.462, -0.559, 0.395, s * 1.282],
        [-1.314, 0.556, -0.651, 0.486, s * 1.343],
        [0.41, 0.491, -0.645, 0.491, s * 1.335],
        [2.635, 0.183, -0.414, 0.31, s * 1.548],
        [3.892, 0.067, -0.231, 0.232, s * 1.456],
      ],
      0.61,
    )
    shell(
      g,
      shadowAlloy,
      [
        [-2.856, 0.167, -0.31, 0.131, s * 1.087],
        [-2.476, 0.381, -0.464, 0.21, s * 1.254],
        [-2.332, 0.407, -0.42, 0.213, s * 1.274],
      ],
      0.42,
    )
    shell(
      g,
      rubberPaint,
      [
        [-2.893, 0.122, -0.279, 0.066, s * 1.085],
        [-2.5, 0.347, -0.369, 0.159, s * 1.27],
      ],
      0.47,
    )
    for (let j = 0; j < 4; j++)
      bar(
        g,
        shadowAlloy,
        [s * (0.983 + j * 0.056), -0.231, -2.9],
        [s * (1.166 + j * 0.129), -0.35, -2.55],
        0.012,
      )
    // Thin raised panel breaks, flush covers and contrast on the spine.
    line(
      g,
      shadowAlloy,
      [
        [s * 0.19, 0.293, -6.878],
        [s * 0.364, 0.38, -5.698],
        [s * 0.523, 0.435, -4.97],
        [s * 0.731, 0.399, -3.39],
        [s * 0.86, 0.299, -2.359],
      ],
      0.015,
      28,
    )
    line(
      g,
      shadowAlloy,
      [
        [s * 0.822, 0.513, -1.031],
        [s * 0.943, 0.602, 0.575],
        [s * 1.031, 0.641, 1.899],
        [s * 1.149, 0.66, 3.201],
        [s * 1.066, 0.614, 4.631],
        [s * 0.941, 0.587, 5.477],
      ],
      0.022,
    )
    for (let j = 0; j < 7; j++) {
      const z = 0.19 + j * 0.145
      bar(
        g,
        shadowAlloy,
        [s * 0.327, 0.946 - 0.044 * z, z],
        [s * 0.549, 0.8 - 0.02 * z, z + 0.073],
        0.027,
        0.025,
        8,
      )
    }
    // Main wing inspection panels and navigation strip.
    const top = (x, z) => [s * x, 0.197, z]
    for (const v of [
      [
        [2.57, -0.82],
        [3.31, -0.159],
        [3.31, 2.61],
      ],
      [
        [4.831, 0.984],
        [4.831, 2.604],
      ],
      [
        [2.378, 2.612],
        [5.763, 2.612],
      ],
      [
        [2.553, -0.92],
        [5.668, 1.74],
      ],
    ]) {
      for (let k = 1; k < v.length; k++) bar(g, shadowAlloy, top(...v[k - 1]), top(...v[k]), 0.011, 0.011, 6)
    }
    for (let j = 0; j < 4; j++) {
      const x = s * (2.63 + j * 0.957)
      bar(g, shadowAlloy, [x - 0.087, 0.174, 2.733], [x + 0.087, 0.174, 2.733], 0.038, 0.038, 8)
    }
    for (let j = 0; j < 2; j++) {
      const x = s * (3.03 + 1.049 * j)
      oval(g, shadowAlloy, x, 0.193, 1.842, 0.217, 0.014, 0.121)
      oval(g, edge, x, 0.202, 1.842, 0.187, 0.011, 0.105)
    }
    stencil(g, s < 0 ? 'FX-09' : 'SKYLINE', [s * 5.316, 0.222, 2.361], [1, 0, 0], [0, 0, -1], 1.104, 0x192935)
    bar(g, bronze, [s * 6.194, 0.197, 1.906], [s * 6.194, 0.197, 3.253], 0.024)
    // Rolled metal surrounds at the rear, each band with a slightly different patina.
    for (let k = 0; k < 3; k++) {
      const z = 5.118 + k * 0.19,
        r = 0.77 - 0.021 * k
      bar(
        g,
        k === 1 ? shadowAlloy : edge,
        [s * 0.91, -0.084, z],
        [s * 0.91, -0.084, z + 0.081],
        r,
        r - 0.012,
        32,
      )
    }
  }
  for (const z of [-3.46, -2.24]) {
    shell(
      canopy,
      shadowAlloy,
      [
        [z - 0.196, 0.316, 0.657, 1.002],
        [z + 0.021, 0.301, 0.727, 1.157],
        [z + 0.212, 0.282, 0.753, 1.249],
      ],
      0.53,
    )
    oval(canopy, edge, 0, 1.12, z - 0.12, 0.144, 0.166, 0.172)
    oval(canopy, darkGlass, 0, 1.136, z - 0.223, 0.133, 0.093, 0.109)
  }
  for (let i = 0; i < 5; i++) box(g, shadowAlloy, 0, 0.992 - i * 0.028, 1.047 + 0.293 * i, 0.32, 0.023, 0.112)
}
const rubberPaint = finish(0x101720, 0.23, 0.71)

// FX-09. A fictional, unarmed air-show jet. All of its geometry is local to the model.
export function jet(g) {
  const titanium = enamel(0x9daeb8, 0.63, 0.52),
    silver = fairing,
    slate = enamel(0x526675, 0.64, 0.56),
    navy = enamel(0x152a40, 0.47, 0.51),
    cyan = enamel(0x5c9fae, 0.57, 0.448),
    white = enamel(0xe0dbca, 0.39, 0.63),
    orange = enamel(0xe36e2c, 0.46, 0.52),
    metal = edge,
    rubber = rubberPaint
  const skin = hull(
    g,
    titanium,
    [
      [-9.08, 0.013, 0.013, -0.196],
      [-8.27, 0.232, 0.185, -0.157],
      [-6.82, 0.525, 0.411, -0.084],
      [-5.29, 0.75, 0.552, -0.017],
      [-4.12, 0.821, 0.667, 0.054],
      [-2.22, 0.923, 0.776, 0.045],
      [-0.39, 1.208, 0.86, 0.042],
      [1.62, 1.46, 0.813, 0.035],
      [3.66, 1.311, 0.697, 0.002],
      [5.36, 0.932, 0.526, -0.057],
      [6.42, 0.381, 0.291, -0.114],
      [6.87, 0.026, 0.048, -0.129],
    ],
    44,
  )
  const canopy = mount(g, new T.Group())
  canopy.name = 'FX-09 canopy'
  const visor = polished(0x44657b, 0.82, 0.146)
  visor.transparent = true
  visor.depthWrite = false
  visor.opacity = 0.77
  const canopySkin = hull(canopy, visor, [
    [-5.63, 0.006, 0.008, 0.427],
    [-5.21, 0.315, 0.307, 0.453],
    [-4.46, 0.528, 0.558, 0.566],
    [-3.65, 0.625, 0.721, 0.635],
    [-2.87, 0.622, 0.741, 0.681],
    [-2.07, 0.579, 0.642, 0.679],
    [-1.28, 0.475, 0.493, 0.683],
    [-0.48, 0.218, 0.23, 0.719],
    [-0.36, 0.02, 0.032, 0.768],
  ])
  hull(
    g,
    slate,
    [
      [-1.92, 0.28, 0.22, 0.764],
      [-1.16, 0.483, 0.42, 0.737],
      [0.15, 0.542, 0.31, 0.715],
      [2.71, 0.416, 0.235, 0.625],
      [4.1, 0.272, 0.119, 0.578],
      [5.33, 0.02, 0.02, 0.434],
    ],
    16,
  )
  const gear = mount(g, new T.Group())
  gear.name = 'FX-09 gear'
  const controls = []
  for (const s of sides) {
    const sideName = s < 0 ? 'left' : 'right'
    const mirror = (outline) => outline.map(([x, z]) => [s * x, z])
    skin(s, navy, -9.075, -6.81, -1.576, 1.576, 0.014)
    skin(s, orange, -6.798, -6.672, -1.576, 1.576, 0.022)
    skin(s, navy, -6.62, -2.125, -0.033, 0.184, 0.023)
    skin(s, cyan, -6.56, -2.205, -0.138, -0.043, 0.024)
    canopySkin(s, navy, -4.671, -4.57, 0.015, 1.58, 0.021)
    canopySkin(s, navy, -1.791, -1.606, 0.015, 1.58, 0.021)

    // The upper shoulders flow into the wing roots; the two nacelles taper behind them.
    const pod = mount(g, new T.Group(), s * 0.91, -0.069, 0)
    hull(
      pod,
      slate,
      [
        [-2.722, 0.486, 0.442, -0.184],
        [-1.681, 0.754, 0.593, -0.089],
        [0.31, 0.921, 0.736, -0.039],
        [2.64, 0.894, 0.747, -0.023],
        [4.751, 0.787, 0.708, -0.013],
        [5.615, 0.702, 0.666, -0.01],
        [5.89, 0.664, 0.627, -0.01],
      ],
      32,
    )
    oval(pod, navy, 0, -0.18, -2.725, 0.49, 0.455, 0.048)
    oval(pod, 0x091423, 0, -0.185, -2.759, 0.403, 0.366, 0.033)
    deck(
      g,
      silver,
      mirror([
        [0.41, -5.471],
        [1.959, -2.095],
        [2.47, -1.474],
        [1.662, 2.65],
        [0.542, 2.391],
      ]),
      0.207,
      0.169,
    )
    deck(
      g,
      titanium,
      mirror([
        [0.76, -2.885],
        [2.29, -1.813],
        [7.125, 2.269],
        [7.125, 3.338],
        [5.893, 3.266],
        [5.88, 2.684],
        [2.379, 2.684],
        [2.366, 3.08],
        [1.161, 4.5],
      ]),
      0.075,
      0.159,
    )
    deck(
      g,
      navy,
      mirror([
        [1.959, -2.062],
        [2.277, -1.846],
        [7.132, 2.254],
        [7.132, 3.34],
        [6.293, 3.294],
        [6.281, 1.942],
      ]),
      0.076,
      0.186,
    )
    deck(
      g,
      orange,
      mirror([
        [6.316, 1.923],
        [6.813, 2.236],
        [6.813, 3.317],
        [6.316, 3.291],
      ]),
      0.077,
      0.211,
    )
    // Paint sits just above the wing bevel so it remains visible as the jet banks.
    deck(
      g,
      cyan,
      mirror([
        [2.24, -1.42],
        [5.931, 1.904],
        [5.931, 2.248],
        [3.216, 0.452],
      ]),
      0.202,
      0.013,
    )
    deck(
      g,
      navy,
      mirror([
        [1.567, 0.105],
        [4.86, 2.406],
        [3.451, 2.406],
        [1.56, 1.294],
      ]),
      0.201,
      0.012,
    )
    lamp(g, s > 0 ? 0x58ffcc : 0xff442f, s * 7.14, 0.096, 3.15, 0.079)
    const aileron = mount(g, new T.Group(), 0, 0.077, 2.726)
    aileron.name = 'FX-09 ' + sideName + ' aileron'
    deck(
      aileron,
      slate,
      mirror([
        [2.427, 0.018],
        [5.832, 0.018],
        [5.832, 0.532],
        [2.427, 0.382],
      ]),
      0,
      0.092,
    )
    // Both separate tailplanes pivot. Their painted tips move with them.
    const stabilizer = mount(g, new T.Group(), 0, 0.011, 5.426)
    stabilizer.name = 'FX-09 ' + sideName + ' tailplane'
    deck(
      stabilizer,
      titanium,
      mirror([
        [1.11, -1.94],
        [1.985, -1.188],
        [4.355, 0.902],
        [4.355, 1.79],
        [1.28, 1.101],
      ]),
      0,
      0.117,
    )
    deck(
      stabilizer,
      navy,
      mirror([
        [2.47, -0.761],
        [4.356, 0.881],
        [4.356, 1.789],
        [3.654, 1.639],
      ]),
      0.002,
      0.144,
    )
    deck(
      stabilizer,
      orange,
      mirror([
        [3.876, 0.495],
        [4.15, 0.71],
        [4.15, 1.74],
        [3.876, 1.685],
      ]),
      0.003,
      0.162,
    )
    const fin = mount(g, new T.Group(), s * 1.247, 0.292, 2.723)
    fin.name = 'FX-09 ' + sideName + ' fin'
    fin.rotation.z = Math.PI / 2 - s * 0.35
    deck(
      fin,
      navy,
      [
        [0, -0.34],
        [0.635, -0.057],
        [2.969, 1.975],
        [2.969, 3.188],
        [0.4, 3.942],
        [0, 3.926],
      ],
      0,
      0.118,
    )
    deck(
      fin,
      orange,
      [
        [2.519, 1.606],
        [2.961, 1.99],
        [2.961, 3.177],
        [2.519, 3.304],
      ],
      0,
      0.145,
    )
    deck(
      fin,
      white,
      [
        [1.137, 0.491],
        [2.03, 1.271],
        [2.03, 1.893],
        [1.137, 1.147],
      ],
      0,
      0.138,
    )
    deck(
      fin,
      cyan,
      [
        [0.717, 0.111],
        [0.964, 0.333],
        [0.964, 1.057],
        [0.717, 0.846],
      ],
      0,
      0.135,
    )
    const rudder = mount(fin, new T.Group(), 0, 0, 3.44)
    rudder.name = 'FX-09 ' + sideName + ' rudder'
    deck(
      rudder,
      slate,
      [
        [0.64, 0.43],
        [2.445, -0.096],
        [2.445, 0.155],
        [0.64, 0.766],
      ],
      0,
      0.093,
    )
    bar(pod, navy, [0, -0.01, 5.817], [0, -0.01, 6.241], 0.673, 0.613, 24)
    bar(pod, metal, [0, -0.01, 5.833], [0, -0.01, 5.955], 0.686, 0.668, 24)
    stencil(fin, '09', [1.761, -s * 0.094, 2.411], [0, 0, -s], [1, 0, 0], 1.016)
    stencil(fin, 'SKYLINE', [1.066, -s * 0.096, 2.272], [0, 0, -s], [1, 0, 0], 1.558)
    for (let j = 0; j < 3; j++)
      bar(
        fin,
        edge,
        [0.146 + j * 0.081, -s * 0.08, 0.35 + j * 0.12],
        [0.146 + j * 0.081, -s * 0.08, 3.668 - j * 0.15],
        0.016,
        0.011,
        6,
      )
    const burn = twinFlame(pod, s)
    controls.push({ s, aileron, stabilizer, rudder, burn })
  }
  for (const [x, z] of [
    [0, -4.12],
    [1.36, 1.47],
    [-1.36, 1.47],
  ]) {
    bar(gear, metal, [x, -0.36, z], [x, -1.293, z], 0.063)
    bar(gear, rubber, [x - 0.141, -1.309, z], [x + 0.141, -1.309, z], 0.251, 0.251, 18)
    bar(gear, metal, [x - 0.15, -1.309, z], [x + 0.15, -1.309, z], 0.113, 0.113, 18)
  }
  airshowTrim(g, canopy)
  batch(g)
  finishUVs(g, 7.62)
  shadeAssembly(g, 5.16, 0.59)
  return (p, dt, t) => {
    const down =
      p.grounded ||
      (Math.abs(p.x) < 105 && p.y < runway.y + 38 && p.z > runway.start - 300 && p.z < runway.end + 410)
    gear.scale.y = damp(gear.scale.y, down ? 1 : 0, 6, dt)
    gear.visible = gear.scale.y > 0.4
    for (const { s, aileron, stabilizer, rudder, burn } of controls) {
      aileron.rotation.x = -s * p.surfaces.aileron + p.surfaces.flaps * 0.46
      stabilizer.rotation.x = p.surfaces.elevator * 0.68 - s * p.surfaces.aileron * 0.21
      rudder.rotation.x = p.surfaces.rudder * 0.69
      burn(p, t)
    }
  }
}
