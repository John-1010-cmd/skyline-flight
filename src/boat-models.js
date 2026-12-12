import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bar, box, part, shell, sides } from './model-parts.js'
import { stencil } from './markings.js'
import { mastZ, boomRoot, boomEnd, tack, clew, head, regattaSails } from './sails.js'

const porcelain = 0xfff8df,
  teak = 0xc98954,
  oak = 0x98613b,
  chrome = 0xc0d5d6,
  ink = 0x112b41,
  glass = 0x194760,
  cable = 0x354d5a,
  lifeOrange = 0xff5418,
  rubber = 0x182632,
  cushion = 0xe4d5b5
const hullPaint = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 34,
  specular: 0x303339,
  side: T.DoubleSide,
})
const headShape = new T.SphereGeometry(1, 9, 7)

// Bake fixed fittings in boat space. Every livery is built only once and
// cloned at the moorings. The deck furniture can be culled as a single draw.
function paintwork(group, name) {
  const parts = []
  group.updateMatrixWorld(true)
  group.traverse((o) => {
    if (!o.isMesh) return
    const geom = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geom.deleteAttribute('uv')
    geom.applyMatrix4(o.matrixWorld)
    const colors = new Uint8Array(geom.attributes.position.count * 3)
    const tint = o.material.color
    // Glazing picks up blue overhead light and darkens towards the sill.
    const window = tint.getHex() === glass
    if (window) geom.computeBoundingBox()
    const bounds = geom.boundingBox
    for (let j = 0; j < colors.length; j += 3) {
      const light = window
        ? Math.max(
            0,
            (geom.attributes.position.getY(j / 3) - bounds.min.y) /
              Math.max(0.001, bounds.max.y - bounds.min.y),
          )
        : 0
      colors[j] = Math.round(tint.r * 255 + light * 10)
      colors[j + 1] = Math.round(tint.g * 255 + light * 28)
      colors[j + 2] = Math.round(tint.b * 255 + light * 37)
    }
    geom.setAttribute('color', new T.BufferAttribute(colors, 3, true))
    parts.push(geom)
  })
  const mesh = new T.Mesh(mergeGeometries(parts), hullPaint)
  mesh.name = name
  return mesh
}

function beam(g, paint, a, b, r = 0.026) {
  return bar(g, paint, a, b, r, r, 6)
}
function ring(g, paint, at, r, width, rot = 0, start = 0, length = Math.PI * 2) {
  const geo = new T.TorusGeometry(r, width, 6, Math.ceil((24 * length) / (Math.PI * 2)), length)
  geo.rotateZ(start).rotateY(rot)
  return part(g, geo, paint, ...at)
}
function lifeBuoy(g, at, turn = 0) {
  ring(g, lifeOrange, at, 0.279, 0.074, turn)
  for (let k = 0; k < 4; k++) ring(g, porcelain, at, 0.279, 0.08, turn, (k * Math.PI) / 2 + 0.53, 0.33)
}

// [longitudinal station, half beam, sheer]. The waterline and the rub
// rail follow different sections, while the deck crowns towards the stem.
const yacht = [
  [-6.53, 0.041, 0.39],
  [-5.55, 0.62, 0.24],
  [-4.1, 1.29, 0.113],
  [-2.48, 1.83, 0.035],
  [-0.64, 2.098, 0],
  [1.5, 2.16, 0],
  [3.58, 2.033, 0],
  [5.14, 1.786, 0.014],
  [6.04, 1.57, 0.058],
]
const launch = [
  [-7.1, 0.054, 0.59],
  [-6.36, 0.92, 0.435],
  [-5.19, 1.588, 0.24],
  [-3.46, 2.06, 0.082],
  [-1.58, 2.204, 0],
  [1.75, 2.234, 0],
  [4.22, 2.192, 0],
  [5.87, 2.064, 0],
]
export function topsides(motor, z) {
  const profile = motor ? launch : yacht
  for (let i = 1; i < profile.length; i++) {
    const [front, w] = profile[i - 1],
      [back, b] = profile[i]
    if (z >= front && z <= back) return w + ((b - w) * (z - front)) / (back - front)
  }
  return 0
}

// Each strip spans the full length. Hard chines, a narrow boot stripe
// and the slight overhang at the bow remain readable even at lake level.
function hull(g, trim, style) {
  const { motor, accent, body } = style
  const rows = motor ? launch : yacht
  const strips = new Map()
  function face(tone, a, b, c, d) {
    if (!strips.has(tone)) strips.set(tone, [])
    strips.get(tone).push(...a, ...b, ...d, ...b, ...c, ...d)
  }
  const courses = [
    [0, -1.09, ink],
    [0.64, -0.62, ink],
    [0.875, -0.08, ink],
    [0.913, 0.14, porcelain],
    [0.931, 0.235, body],
    [0.986, 0.862, accent],
    [0.995, 0.938, porcelain],
    [1, 1.13, ink],
    [1.019, 1.17, porcelain],
    [1.019, 1.248, porcelain],
    [0.89, 1.248, teak],
    [0, 1.248, teak],
  ]
  const edge = ([z, w, rise], s, i) => {
    const [width, y] = courses[i]
    const bow = Math.max(0, (-z - 3) / 4)
    return [
      s * w * width,
      y + rise * Math.min(1, Math.max(0, y + 0.1)),
      z + bow * Math.max(0, 0.9 - y) * 0.54,
    ]
  }
  for (const s of sides) {
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1],
        b = rows[j]
      for (let i = 1; i < courses.length; i++) {
        face(courses[i - 1][2], edge(a, s, i - 1), edge(a, s, i), edge(b, s, i), edge(b, s, i - 1))
      }
      // Inlaid teak strips track the taper of the foredeck.
      for (let k = 1; k <= 7; k++) {
        const at = ([z, w, rise], x) => [s * (w * k * 0.111 + x), 1.255 + rise, z]
        face(oak, at(a, -0.007), at(a, 0.007), at(b, 0.007), at(b, -0.007))
      }
      for (const [h, col, r] of [
        [0.62, chrome, 0.025],
        [0.31, chrome, 0.013],
      ]) {
        if (motor && b[0] > 1) continue
        const pt = ([z, w, rise]) => [s * w * 0.944, 1.25 + rise + h, z]
        beam(trim, col, pt(a), pt(b), r)
      }
    }
    for (const [z, w, rise] of rows) {
      if (!motor || z < 1)
        beam(trim, chrome, [s * w * 0.944, 1.23 + rise, z], [s * w * 0.944, 1.88 + rise, z], 0.029)
    }
    for (const z of [-3.09, -1.49, 0.15, 1.68, 3.24]) {
      const w = topsides(motor, z)
      // Recessed portlights with a raised stainless rim.
      const angle = s * Math.atan2(topsides(motor, z + 0.36) - topsides(motor, z - 0.36), 0.72)
      for (const [offset, h, d, tone] of [
        [0.004, 0.279, 0.751, chrome],
        [0.023, 0.213, 0.682, ink],
        [0.038, 0.053, 0.58, 0x5389a6],
      ]) {
        const pane = box(trim, tone, s * (w * 0.965 + offset), tone === ink ? 0.603 : 0.62, z, 0.049, h, d)
        pane.rotation.set(0, angle, -s * 0.084, 'YXZ')
      }
    }
    for (const z of [-3.6, 1.42, 4.6]) {
      const x = s * topsides(motor, z) * 0.91
      box(trim, chrome, x, 1.313 + Math.max(0, -z - 2) * 0.063, z, 0.112, 0.103, 0.317)
    }
  }
  for (const end of [rows[0], rows.at(-1)])
    for (let i = 1; i <= 9; i++) {
      face(courses[i - 1][2], edge(end, 1, i - 1), edge(end, -1, i - 1), edge(end, -1, i), edge(end, 1, i))
    }
  for (const [paint, points] of strips) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.computeVertexNormals()
    part(g, geo, paint)
  }

  const stern = motor ? 5.87 : 6.04
  shell(
    g,
    ink,
    [
      [stern - 0.09, 1.68, 0.286, 0.49],
      [stern + 0.59, 1.55, 0.27, 0.418],
    ],
    0.26,
  )
  box(g, teak, 0, 0.454, stern + 0.305, 3.07, 0.069, 0.569)
  for (let k = 0; k < 3; k++) box(trim, oak, 0, 0.497, stern + 0.126 + k * 0.159, 2.94, 0.018, 0.017)
  for (const s of sides)
    beam(trim, chrome, [s * 0.34, 1.3, stern - 0.14], [s * 0.34, 0.31, stern + 0.48], 0.036)
  for (let k = 0; k < 3; k++)
    box(trim, porcelain, 0, 0.584 + k * 0.233, stern + 0.329 - k * 0.147, 0.723, 0.042, 0.144)
}

// Seated figures give the decks scale when viewed from the jetpack.
function skipper(g, x, y, z, coat, skin) {
  const at = (u, v, w) => [x + u, y + v, z + w]
  const blob = (tone, pos, w, h, d) => part(g, headShape, tone, ...pos).scale.set(w, h, d)
  blob(coat, at(0, 0.328, 0), 0.239, 0.377, 0.167)
  blob(skin, at(0, 0.785, -0.049), 0.137, 0.164, 0.148)
  blob(ink, at(0, 0.879, -0.046), 0.151, 0.105, 0.161)
  box(g, ink, ...at(0, 0.863, -0.191), 0.244, 0.026, 0.174)
  box(g, rubber, ...at(0, 0.795, -0.183), 0.217, 0.056, 0.043)
  for (const s of sides) {
    const shoulder = at(s * 0.2, 0.489, 0),
      elbow = at(s * 0.286, 0.268, -0.142)
    const knee = at(s * 0.176, 0.069, -0.396)
    beam(g, coat, shoulder, elbow, 0.081)
    beam(g, skin, elbow, at(s * 0.168, 0.354, -0.369), 0.058)
    beam(g, ink, at(s * 0.109, 0.013, 0), knee, 0.112)
    beam(g, cable, knee, at(s * 0.175, -0.352, -0.404), 0.085)
    blob(porcelain, at(s * 0.175, -0.359, -0.477), 0.097, 0.073, 0.161)
  }
}
function helm(g, x, y, z) {
  box(g, porcelain, x, y + 0.34, z - 0.096, 0.331, 0.787, 0.32)
  box(g, ink, x, y + 0.685, z, 0.321, 0.212, 0.213)
  ring(g, chrome, [x, y + 0.735, z + 0.117], 0.334, 0.028)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    beam(
      g,
      cable,
      [x, y + 0.735, z + 0.117],
      [x + 0.333 * Math.cos(a), y + 0.735 + 0.333 * Math.sin(a), z + 0.117],
      0.017,
    )
  }
  bar(g, chrome, [x, y + 0.735, z + 0.07], [x, y + 0.735, z + 0.162], 0.071)
}
function deckhouse(g, d, style) {
  shell(
    g,
    porcelain,
    [
      [-4.39, 0.528, 1.295, 1.52],
      [-2.64, 1.241, 1.198, 1.88],
      [-0.36, 1.478, 1.193, 2.088],
      [1.973, 1.249, 1.191, 2.004],
    ],
    0.21,
  )
  shell(
    g,
    glass,
    [
      [-3.74, 0.867, 1.454, 1.598],
      [-2.61, 1.24, 1.493, 1.806],
      [-0.49, 1.498, 1.553, 2.001],
      [1.852, 1.305, 1.528, 1.916],
    ],
    0.09,
  )
  shell(
    g,
    porcelain,
    [
      [-3.45, 0.777, 1.61, 1.764],
      [-0.93, 1.373, 1.948, 2.168],
      [0.127, 1.393, 1.955, 2.19],
      [2.154, 1.173, 1.856, 2.07],
    ],
    0.34,
  )
  for (const s of sides) {
    for (const [z, w, h] of [
      [-2.513, 1.246, 1.7],
      [-0.188, 1.469, 1.767],
      [1.286, 1.373, 1.726],
    ]) {
      box(d, porcelain, s * w, h, z, 0.095, 0.449, 0.102).rotation.x = 0.213
    }
    beam(d, chrome, [s * 0.846, 1.888, -2.55], [s * 0.915, 2.266, 0.037], 0.032)
    beam(d, chrome, [s * 0.915, 2.266, 0.037], [s * 0.911, 2.128, 1.753], 0.032)
    box(g, porcelain, s * 1.336, 1.42, 3.79, 0.682, 0.446, 3.321)
    box(d, cushion, s * 1.336, 1.706, 3.79, 0.635, 0.152, 3.286)
    for (const z of [2.647, 4.078])
      bar(d, chrome, [s * 1.65, 1.332, z], [s * 1.65, 1.772, z], 0.122, 0.092, 10)
    // An inflated fender, its two caps and a lashing to the guardrail.
    for (const z of [1.78, 3.49]) {
      const x = s * (topsides(false, z) + 0.162)
      beam(d, chrome, [x, 1.295, z], [x - 0.31 * s, 1.878, z], 0.018)
      bar(d, ink, [x, 0.55, z], [x, 1.336, z], 0.137, 0.129)
      bar(d, porcelain, [x, 0.654, z], [x, 1.264, z], 0.151, 0.141)
    }
  }
  for (const [z, y] of [
    [-1.816, 2.067],
    [0.849, 2.168],
  ]) {
    box(d, ink, 0, y, z, 1.052, 0.086, 0.699).rotation.x = z < 0 ? -0.15 : 0.059
    box(d, 0x347087, 0, y + 0.048, z, 0.898, 0.046, 0.535).rotation.x = z < 0 ? -0.15 : 0.059
  }
  box(g, oak, 0, 1.612, 2.012, 1.041, 0.73, 0.109)
  box(d, ink, 0, 1.639, 2.078, 0.832, 0.54, 0.045)
  box(d, teak, 0, 1.795, 2.924, 0.846, 0.095, 0.934)
  bar(d, chrome, [0, 1.223, 2.924], [0, 1.764, 2.924], 0.055)
  helm(d, 0.676, 1.253, 4.211)
  box(d, porcelain, 0.679, 1.455, 5.017, 0.7, 0.405, 0.72)
  skipper(d, 0.679, 1.682, 5.017, style.accent, 0xb66a40)
  for (const s of sides) {
    beam(d, chrome, [s * 1.479, 1.922, 5.194], [s * 1.391, 1.956, 5.86])
    beam(d, chrome, [s * 1.391, 1.956, 5.86], [s * 0.41, 1.956, 5.86])
    beam(d, chrome, [s * 0.41, 1.956, 5.86], [s * 0.41, 1.254, 5.86])
  }
  lifeBuoy(d, [-0.92, 1.694, 5.97])
  stencil(d, style.number, [0.989, 0.746, 6.052], [1, 0, 0], [0, 1, 0], 0.631, porcelain)
}

function rig(g, d) {
  const at = (h) => [0, h, mastZ]
  bar(g, cable, at(1.82), at(20.44), 0.102, 0.058, 10)
  beam(g, ink, boomRoot, boomEnd, 0.094)
  beam(d, cable, tack, head, 0.024)
  beam(d, cable, clew, [1.887, 1.37, 1.618], 0.023)
  beam(d, cable, boomEnd, [1.344, 1.37, 5.475], 0.023)
  for (const s of sides) {
    const rail = [1.91 * s, 1.306, -0.13]
    const lower = [1.644 * s, 7.91, mastZ],
      upper = [1.128 * s, 13.014, mastZ]
    beam(d, chrome, at(7.91), lower, 0.043)
    beam(d, chrome, at(13.014), upper, 0.034)
    for (const [a, b] of [
      [rail, lower],
      [lower, upper],
      [upper, at(18.662)],
      [rail, at(8.27)],
      [lower, at(13.198)],
    ]) {
      beam(d, cable, a, b, 0.016)
    }
  }
  // Narrow triangular wind vane and a masthead lamp.
  const flag = new T.BufferGeometry()
  flag.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 20.36, mastZ, 0, 19.99, mastZ, 0.595, 20.08, 0.608], 3),
  )
  flag.computeVertexNormals()
  part(g, flag, lifeOrange)
  bar(d, porcelain, at(20.416), at(20.578), 0.092, 0.088, 8)
}

function powerboat(g, d, style) {
  const { accent, sport } = style
  const top = sport ? 2.55 : 3.2
  // Wide sloping windscreen and a continuous fascia along the cabin sides.
  shell(
    g,
    porcelain,
    [
      [-5.77, 0.688, 1.538, 1.728],
      [-3.728, 1.532, 1.143, 1.896],
      [-1.91, 1.859, 1.183, 1.887],
      [1.844, 1.767, 1.175, 1.683],
      [3.47, 1.881, 1.173, 1.51],
    ],
    0.215,
  )
  if (sport) {
    shell(
      g,
      accent,
      [
        [-5.673, 0.647, 1.668, 1.748],
        [-3.75, 1.426, 1.797, 1.942],
        [-0.498, 1.753, 1.793, 1.976],
        [0.817, 1.646, 1.752, 1.872],
      ],
      0.27,
    )
    for (const s of sides) {
      shell(
        g,
        porcelain,
        [
          [-5.623, 0.069, 1.731, 1.758, 0.34 * s],
          [-3.817, 0.109, 1.911, 1.964, 0.383 * s],
          [-0.37, 0.143, 1.93, 1.994, 0.49 * s],
        ],
        0.16,
      )
    }
    shell(
      g,
      glass,
      [
        [-1.509, 1.642, 1.812, 1.977],
        [-0.037, 1.724, 1.77, top],
        [0.136, 1.695, 1.756, top],
      ],
      0.12,
    )
    beam(g, chrome, [-1.691, top, 0.044], [1.691, top, 0.044], 0.038)
    beam(d, ink, [0, 1.963, -1.575], [0, top, 0.044], 0.046)
    helm(d, 0.739, 1.355, 1.842)
    box(g, ink, 0, 1.762, 0.715, 3.19, 0.549, 1.416)
    box(d, 0x316f83, 0, 2.045, 0.768, 2.672, 0.076, 1.009)
    for (const side of sides) box(d, ink, side * 0.689, 2.094, 0.757, 0.857, 0.048, 0.639)
  } else {
    shell(
      g,
      ink,
      [
        [-4.298, 1.129, 1.536, 1.843],
        [-3.809, 1.498, 1.625, 1.996],
        [-2.086, 1.786, 1.596, top],
        [1.782, 1.721, 1.503, top - 0.044],
        [2.473, 1.599, 1.492, top - 0.34],
      ],
      0.119,
    )
    shell(
      g,
      glass,
      [
        [-4.127, 1.323, 1.73, 1.994],
        [-2.116, 1.817, 1.734, top - 0.01],
        [1.694, 1.766, 1.671, top - 0.136],
        [2.365, 1.623, 1.624, top - 0.33],
      ],
      0.105,
    )
    beam(d, chrome, [0, 1.991, -4.15], [0, top, -2.12], 0.058)
  }
  for (const s of sides) {
    if (sport) {
      shell(
        g,
        glass,
        [
          [-0.095, 0.09, 1.739, top, 1.636 * s],
          [1.085, 0.09, 1.547, 2.151, 1.722 * s],
          [2.318, 0.076, 1.505, 1.763, 1.765 * s],
        ],
        0.1,
      )
      beam(g, chrome, [s * 1.677, top, 0.04], [s * 1.768, 1.777, 2.344], 0.044)
      beam(d, ink, [s * 1.682, top, 0.06], [s * 1.573, 1.97, -1.5], 0.052)
      shell(g, accent, [
        [0.49, 0.074, 1.43, 1.529, 1.741 * s],
        [2.564, 0.18, 1.25, 1.847, 1.794 * s],
        [4.919, 0.096, 1.477, 1.761, 1.828 * s],
      ])
    } else {
      beam(d, chrome, [s * 1.287, 1.978, -4.129], [s * 1.727, top, -2.098], 0.059)
      beam(d, cable, [s * 0.053, 2.08, -3.997], [s * 0.392, 2.429, -3.39], 0.024)
      beam(d, cable, [s * 0.254, 2.333, -3.573], [s * 0.948, 2.561, -3.19], 0.022)
      for (const z of [-1.587, 0.038, 1.59]) {
        beam(d, porcelain, [s * 1.781, 1.688, z - 0.312], [s * 1.763, top, z + 0.316], 0.066)
      }
    }
    box(g, porcelain, s * 1.75, 1.511, 4.16, 0.392, 0.592, 3.212)
    box(d, accent, s * 1.754, 1.819, 4.159, 0.339, 0.06, 3.131)
    box(d, cushion, s * 1.309, 1.634, 4.519, 0.584, 0.323, 1.602)
    for (const z of [4.321, 4.789]) box(d, oak, s * 1.32, 1.804, z, 0.53, 0.02, 0.029)
    bar(d, ink, [s * 1.762, 1.771, -1.521], [s * 1.831, 2.083, -1.132], 0.082, 0.087, 8)
    box(d, chrome, s * 1.827, 2.127, -1.14, 0.211, 0.164, 0.36)
    beam(d, cable, [s * 1.444, 1.35, 5.857], [s * 1.41, 2.076, 5.857], 0.047)
    beam(d, chrome, [s * 1.41, 2.076, 5.857], [s * 0.496, 2.076, 5.857], 0.034)
    beam(d, chrome, [s * 0.496, 2.076, 5.857], [s * 0.496, 1.238, 5.857], 0.027)
  }
  if (sport) {
    // Two-tone, open-air racing cockpit.
    for (const s of sides) {
      beam(g, accent, [s * 1.738, 1.646, 2.664], [s * 1.62, 3.13, 1.288], 0.137)
      box(g, porcelain, s * 0.79, 1.646, 2.566, 0.923, 0.584, 0.894)
      box(g, accent, s * 0.79, 1.974, 2.949, 0.923, 0.858, 0.263).rotation.x = 0.315
      skipper(d, s * 0.79, 1.942, 2.546, s > 0 ? lifeOrange : porcelain, s > 0 ? 0x9e593d : 0xe4a16e)
    }
    beam(g, chrome, [-1.62, 3.13, 1.288], [1.62, 3.13, 1.288], 0.077)
    box(g, accent, 0, 1.805, 5.426, 3.09, 0.327, 0.466)
    box(d, porcelain, 0, 1.972, 5.425, 2.997, 0.058, 0.351)
  } else {
    shell(
      g,
      porcelain,
      [
        [-2.892, 1.438, top - 0.054, top + 0.019],
        [-2.124, 1.838, top - 0.095, top + 0.19],
        [1.653, 1.907, top - 0.103, top + 0.132],
        [2.933, 1.641, top - 0.235, top + 0.004],
      ],
      0.36,
    )
    shell(
      g,
      accent,
      [
        [-2.891, 1.456, top + 0.01, top + 0.096],
        [-2.149, 1.853, top + 0.137, top + 0.287],
        [1.671, 1.932, top + 0.107, top + 0.264],
        [2.987, 1.675, top - 0.053, top + 0.092],
      ],
      0.33,
    )
    box(g, porcelain, 0, 2.013, 2.486, 2.897, 1.598, 0.119)
    box(d, ink, 0, 2.084, 2.562, 0.955, 1.61, 0.049)
    box(d, glass, 0, 2.38, 2.611, 0.775, 0.843, 0.069)
    box(d, teak, 0, 1.491, 2.793, 1.413, 0.33, 0.592)
    for (const s of sides) {
      box(d, glass, s * 0.985, 2.38, 2.558, 0.788, 0.713, 0.062)
      box(d, ink, s * 0.789, top + 0.302, -1.139, 1.037, 0.091, 1.127)
      box(d, 0x458298, s * 0.789, top + 0.362, -1.139, 0.937, 0.046, 1.006)
      beam(d, chrome, [s * 1.484, top + 0.245, 1.007], [s * 1.214, top + 0.94, 1.137], 0.063)
      beam(d, chrome, [s * 0.933, top + 0.239, 1.274], [s * 0.932, top + 1.976, 1.646], 0.026)
    }
    beam(g, porcelain, [-1.224, top + 0.947, 1.137], [1.224, top + 0.947, 1.137], 0.084)
    bar(g, porcelain, [0, top + 0.937, 1.137], [0, top + 1.301, 1.137], 0.384, 0.286)
    bar(d, ink, [0, top + 0.984, 1.137], [0, top + 1.046, 1.137], 0.384, 0.378)
    skipper(d, -0.903, 1.804, 4.651, accent, 0xbb6e41)
    box(d, cushion, -0.854, 1.554, 4.669, 0.83, 0.43, 0.881)
    lifeBuoy(d, [0.921, 1.916, 2.681])
  }
  box(g, porcelain, 0, 1.712, -5.167, 1.289, 0.144, 1.112)
  box(d, glass, 0, 1.805, -5.19, 1.046, 0.069, 0.812).rotation.x = -0.086
  for (const s of sides) {
    beam(d, chrome, [0.592 * s, 1.846, -5.811], [0.631 * s, 1.921, -4.131])
    box(d, ink, s * 0.873, 0.743, 6.016, 0.633, 0.991, 0.573).rotation.x = -0.116
    box(d, accent, s * 0.873, 1.214, 6.028, 0.673, 0.184, 0.598)
  }
}

export function vesselModel(style, time) {
  const body = new T.Group(),
    fittings = new T.Group()
  hull(body, fittings, style)
  if (style.motor) powerboat(body, fittings, style)
  else {
    rig(body, fittings)
    deckhouse(body, fittings, style)
  }
  const boat = new T.Group()
  boat.add(paintwork(body, 'Hull'), paintwork(fittings, 'Deck fittings'))
  if (!style.motor) boat.add(regattaSails(style, time))
  return boat
}
