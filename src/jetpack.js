import { tile } from './finishes.js'
import { stencil } from './markings.js'
import { joint, patterns, cloth, dress } from './pilot-rig.js'
import * as T from 'three'
import { mount, box, bar, oval, shell, sides, batch } from './model-parts.js'
import {
  drive,
  halo,
  electric,
  ice,
  visor,
  sleeve,
  form,
  finish,
  textile,
  graphite,
  liner,
  rubber,
  gold,
  glove,
  boot,
  line,
  alloy,
} from './rider-parts.js'

const pearl = finish(0xe0e5e2, 0.28, 0.41),
  enamel = finish(0xadbcc5, 0.5, 0.36),
  sail = textile(0xd8d6cb),
  orange = finish(0xee591f, 0.29, 0.4),
  tape = textile(0xf55616),
  binding = textile(0x636c77)

// The trim is woven into each panel's own unwrapped pattern. A straight
// cylinder would disappear inside the folds as soon as the elbow bends.
const trims = new Map()
function trimmed(panel, style, stripes) {
  if (!trims.has(style)) {
    const { stations } = panel.userData.pattern
    const uv = panel.geometry.attributes.uv
    const units = uv.getY(uv.count - 1) / stations.at(-1)
    const size = 512,
      data = new Uint8Array(size * size * 4)
    const thread = sail.map.image
    const fabric = sail.clone()
    for (let y = 0; y < size; y++) {
      const t = ((y + 0.5) / size - 0.2) * 1.6
      const band = stripes.find(([a, b]) => a <= t && t < b)
      const tone = band ? band[2].color : sail.color
      const edge = band ? Math.min(t - band[0], band[1] - t) : 1
      for (let x = 0; x < size; x++) {
        const pixel = (y * size + x) * 4
        const textile = thread.data[4 * (((x * 4) % thread.width) + ((y * 3) % thread.height) * thread.width)]
        const seam = x % 256
        const stitch = (edge < 0.005 && x % 7 < 5) || (seam === 6 && y % 6 < 4)
        const val = stitch ? 1.38 : seam < 3 ? 0.69 : 1
        data[pixel] = Math.min(255, tone.r * textile * val)
        data[pixel + 1] = Math.min(255, tone.g * textile * val)
        data[pixel + 2] = Math.min(255, tone.b * textile * val)
        data[pixel + 3] = 255
      }
    }
    fabric.color.set(0xffffff)
    fabric.map = tile(data, size)
    fabric.map.repeat.set(0.5, 1 / (1.6 * units))
    fabric.map.offset.y = 0.2
    trims.set(style, fabric)
  }
  panel.material = trims.get(style)
}

function helmet(suit) {
  const head = joint(suit, 'JP-01 helmet', 0, 0.613, -0.083)
  head.name = 'JP-01 helmet'
  head.scale.set(0.849, 0.878, 0.89)
  form(
    head,
    pearl,
    [0, -0.178, 0],
    [0, 0.181, 0],
    [
      [0, 0.072, 0.092],
      [0.07, 0.117, 0.129],
      [0.16, 0.143, 0.158],
      [0.35, 0.164, 0.177],
      [0.58, 0.166, 0.178],
      [0.728, 0.153, 0.161],
      [0.844, 0.126, 0.133],
      [0.932, 0.086, 0.092],
      [0.981, 0.049, 0.055],
      [1, 0],
    ],
    32,
  )
  visor(head, true)
  // Thermally insulated rim and the two side latches of the sunshield.
  // The shell is deeper front-to-back. Follow the same elliptical cross
  // sections at the chin so the shell never breaks through the gasket.
  const gasket = (mat, lo, hi, w, d, x, z) =>
    form(
      head,
      mat,
      [0, lo, 0],
      [0, hi, 0],
      [
        [0, w - 0.012, d - 0.012],
        [0.08, w, d],
        [0.9, x, z],
        [1, x - 0.009, z - 0.009],
      ],
      36,
    )
  gasket(graphite, -0.158, -0.12, 0.127, 0.143, 0.152, 0.167)
  gasket(alloy, -0.128, -0.117, 0.151, 0.166, 0.154, 0.169)
  gasket(rubber, -0.158, -0.149, 0.124, 0.137, 0.135, 0.149)
  for (const s of sides) {
    const at = (x) => [s * x, -0.008, 0.015]
    for (const [m, x0, x1, r] of [
      [rubber, 0.146, 0.17, 0.07],
      [alloy, 0.17, 0.178, 0.06],
      [graphite, 0.178, 0.185, 0.052],
      [gold, 0.185, 0.19, 0.039],
      [graphite, 0.19, 0.194, 0.029],
      [enamel, 0.194, 0.196, 0.015],
    ])
      bar(head, m, at(x0), at(x1), r, r, 20)
    line(
      head,
      enamel,
      [
        [s * 0.155, -0.041, 0.055],
        [s * 0.155, 0.073, 0.009],
        [s * 0.105, 0.139, -0.002],
        [s * 0.053, 0.174, -0.011],
        [0, 0.182, -0.014],
      ],
      0.006,
    )
    line(
      head,
      enamel,
      [
        [s * 0.128, -0.031, 0.111],
        [s * 0.09, 0.047, 0.15],
        [s * 0.055, 0.108, 0.14],
        [s * 0.028, 0.146, 0.112],
      ],
      0.005,
    )
    const lamp = mount(head, new T.Group(), s * 0.124, 0.087, -0.093)
    lamp.rotation.y = -s * 0.43
    lamp.rotation.z = -s * 0.63
    shell(lamp, graphite, [
      [-0.036, 0.021, -0.013, 0.01],
      [0.026, 0.027, -0.019, 0.016],
    ])
    box(lamp, ice, 0, 0, -0.037, 0.031, 0.009, 0.006)
  }
  box(head, graphite, 0, -0.025, 0.175, 0.136, 0.064, 0.021)
  box(head, alloy, 0, -0.026, 0.187, 0.122, 0.046, 0.008)
  box(head, rubber, 0, -0.024, 0.193, 0.108, 0.034, 0.006)
  box(head, electric, 0, -0.024, 0.197, 0.071, 0.009, 0.005)
  return head
}

function torso(suit) {
  const a = [0, -0.188, 0.013],
    b = [0, 0.423, -0.049]
  form(
    suit,
    sail,
    a,
    b,
    [
      [0, 0],
      [0.046, 0.119, 0.107],
      [0.086, 0.169, 0.121],
      [0.18, 0.182, 0.139],
      [0.31, 0.158, 0.114],
    ],
    24,
  )
  form(
    suit,
    sail,
    a,
    b,
    [
      [0.13, 0.182, 0.142],
      [0.23, 0.184, 0.147],
      [0.278, 0.173, 0.139, 0, 0.007],
      [0.318, 0.186, 0.145, 0, 0.009],
      [0.34, 0.173, 0.135],
      [0.451, 0.174, 0.127],
      [0.49, 0.18, 0.137, 0, 0.01],
      [0.54, 0.178, 0.14, 0, 0.008],
      [0.691, 0.209, 0.151],
      [0.817, 0.223, 0.159],
      [0.904, 0.207, 0.141],
      [0.956, 0.171, 0.119],
      [1, 0.104, 0.104],
    ],
    24,
  )
  form(
    suit,
    graphite,
    a,
    b,
    [
      [0.34, 0.173, 0.131],
      [0.347, 0.187, 0.15],
      [0.43, 0.181, 0.149],
      [0.443, 0.167, 0.131],
    ],
    20,
  )
  box(suit, alloy, 0, 0.058, -0.17, 0.094, 0.052, 0.016)
  box(suit, rubber, 0, 0.059, -0.182, 0.062, 0.029, 0.014)
  form(
    suit,
    liner,
    [0, 0.372, -0.05],
    [0, 0.511, -0.061],
    [
      [0, 0.134],
      [0.23, 0.141],
      [0.49, 0.118],
      [0.79, 0.109],
      [1, 0.091],
    ],
    26,
  )
  for (let j = 0; j < 4; j++)
    bar(suit, binding, [0, 0.431 + j * 0.013, -0.053], [0, 0.436 + j * 0.013, -0.053], 0.122, 0.122, 26)
  bar(suit, graphite, [0, 0.387, -0.05], [0, 0.414, -0.053], 0.159, 0.142, 28)
  bar(suit, orange, [0, 0.415, -0.053], [0, 0.428, -0.054], 0.144, 0.14, 28)
  bar(suit, alloy, [0, 0.426, -0.054], [0, 0.439, -0.056], 0.139, 0.132, 28)
  for (const s of sides) {
    line(
      suit,
      binding,
      [
        [s * 0.155, 0.354, 0.117],
        [s * 0.148, 0.408, -0.047],
        [s * 0.127, 0.324, -0.177],
        [s * 0.12, 0.209, -0.158],
        [s * 0.124, 0.047, -0.107],
      ],
      0.025,
    )
    box(suit, graphite, s * 0.133, 0.274, -0.178, 0.058, 0.083, 0.024)
    box(suit, alloy, s * 0.133, 0.279, -0.194, 0.064, 0.024, 0.011)
    box(suit, orange, s * 0.133, 0.249, -0.193, 0.042, 0.013, 0.008)
    box(suit, binding, s * 0.16, 0.057, -0.087, 0.071, 0.082, 0.081)
    // Umbilical from each side of the chest, tucked close to the belt.
    line(
      suit,
      graphite,
      [
        [s * 0.082, 0.156, -0.218],
        [s * 0.127, 0.124, -0.238],
        [s * 0.203, 0.091, -0.129],
        [s * 0.198, 0.045, 0.069],
        [s * 0.175, 0.167, 0.198],
      ],
      0.014,
    )
    bar(suit, gold, [s * 0.082, 0.156, -0.186], [s * 0.082, 0.156, -0.226], 0.025, 0.023)
  }
  shell(suit, enamel, [
    [-0.22, 0.091, 0.178, 0.311],
    [-0.195, 0.113, 0.158, 0.328],
    [-0.151, 0.117, 0.151, 0.341],
  ])
  box(suit, graphite, 0, 0.254, -0.223, 0.164, 0.082, 0.014)
  box(suit, electric, -0.031, 0.26, -0.232, 0.077, 0.031, 0.005)
  for (let j = 0; j < 3; j++)
    box(suit, j === 1 ? orange : ice, 0.047, 0.237 + 0.017 * j, -0.232, 0.037, 0.008, 0.005)
  for (let j = 0; j < 5; j++) box(suit, rubber, -0.063 + 0.031 * j, 0.201, -0.222, 0.023, 0.016, 0.007)
}

function arm(suit, s) {
  const limb = joint(suit, 'Arm', s * 0.185, 0.328, -0.043)
  limb.name = s < 0 ? 'JP-01 left arm' : 'JP-01 right arm'
  const root = [0, 0, 0],
    elbow = [s * 0.096, -0.285, 0.044],
    wrist = [s * 0.106, -0.372, -0.218]
  // Raglan cut. The cloth slopes down from the collar, wraps the shoulder,
  // and gathers under the arm instead of ending in a spherical joint.
  const sleeveMesh = form(limb, sail, root, elbow, [
    [-0.275, 0.021, 0.038],
    [-0.187, 0.066, 0.079],
    [-0.061, 0.092, 0.103],
    [0.096, 0.099, 0.105],
    [0.253, 0.094, 0.093],
    [0.385, 0.086, 0.087],
    [0.494, 0.08, 0.086],
    [0.582, 0.086, 0.078, 0, 0.007],
    [0.692, 0.074, 0.079, 0, 0.006],
    [0.758, 0.079, 0.079, 0, 0.009],
    [0.84, 0.068, 0.069, 0, 0.01],
    [0.918, 0.074, 0.071, 0, 0.005],
    [1.021, 0.066, 0.065],
    [1.135, 0.045, 0.054],
    [1.18, 0.018],
  ])
  trimmed(sleeveMesh, 'arm', [
    [0.206, 0.262, binding],
    [0.269, 0.33, tape],
  ])
  const patch = mount(limb, new T.Group(), s * 0.132, -0.129, 0.01)
  patch.rotation.z = s * 0.283
  bar(patch, liner, [-0.006, 0, 0], [0.006, 0, 0], 0.041, 0.041, 22)
  bar(patch, alloy, [s * 0.006, 0, 0], [s * 0.008, 0, 0], 0.034, 0.034, 22)
  bar(patch, graphite, [s * 0.008, 0, 0], [s * 0.01, 0, 0], 0.03, 0.03, 22)
  // Embroidered rising sun, arcing over two peaks.
  const emblem = mount(patch, new T.Group(), s * 0.012, 0, 0)
  emblem.rotation.y = (s * Math.PI) / 2
  halo(emblem, tape, 0, -0.004, 0, 0.022, 0.0026, 0.18, 2.78)
  bar(emblem, orange, [0.007, 0.006, 0], [0.007, 0.006, 0.002], 0.007, 0.007, 12)
  line(
    emblem,
    sail,
    [
      [-0.022, -0.01, 0.002],
      [-0.009, 0.005, 0.002],
      [0.003, -0.007, 0.002],
      [0.012, -0.001, 0.002],
      [0.021, -0.011, 0.002],
    ],
    0.003,
    9,
  )
  box(emblem, pearl, 0, -0.016, 0.002, 0.018, 0.003, 0.002)
  // Stitched elbow reinforcement follows the bend into the gauntlet.
  form(limb, binding, root, elbow, [
    [0.791, 0.062],
    [0.857, 0.076],
    [0.94, 0.078],
    [1.048, 0.073],
    [1.153, 0.056],
    [1.231, 0.019],
  ])
  const hinge = joint(limb, 'JP-01 elbow ' + s, ...elbow)
  const sleeveFrame = mount(hinge, new T.Group(), ...elbow.map((v) => -v))
  form(sleeveFrame, sail, elbow, wrist, [
    [-0.159, 0.033],
    [-0.061, 0.065],
    [0.035, 0.073],
    [0.14, 0.077, 0.081, 0, 0.007],
    [0.212, 0.071],
    [0.29, 0.08, 0.075, 0, 0.008],
    [0.431, 0.074, 0.068],
    [0.56, 0.063, 0.065, 0, 0.008],
    [0.634, 0.068],
    [0.719, 0.059],
    [0.812, 0.055],
    [0.93, 0.046],
    [1.042, 0.041],
  ])
  trimmed(patterns(sleeveFrame)[0], 'cuff', [
    [0.742, 0.791, binding],
    [0.791, 0.841, tape],
    [0.841, 0.91, binding],
  ])
  sleeve(sleeveFrame, alloy, elbow, wrist, 0.887, 0.953, 0.056, 0.052)
  if (s < 0) {
    box(sleeveFrame, graphite, -0.116, -0.279, -0.117, 0.092, 0.038, 0.096).rotation.x = -0.302
    box(sleeveFrame, alloy, -0.116, -0.258, -0.117, 0.08, 0.01, 0.082).rotation.x = -0.302
    box(sleeveFrame, rubber, -0.116, -0.251, -0.117, 0.072, 0.006, 0.075).rotation.x = -0.302
    for (let i = 0; i < 3; i++)
      box(
        sleeveFrame,
        i === 0 ? orange : electric,
        -0.12,
        -0.244 + 0.005 * i,
        -0.135 + i * 0.018,
        0.051 - 0.011 * i,
        0.005,
        0.009,
      ).rotation.x = -0.302
  }
  const grip = [s * 0.117, -0.389, -0.27]
  const gloveRig = joint(sleeveFrame, 'JP-01 wrist ' + s, ...grip)
  gloveRig.rotation.z = s * 0.36
  bar(gloveRig, graphite, [-0.071, 0, 0], [0.071, 0, 0], 0.017)
  glove(gloveRig, s, [0, 0, 0], binding, liner, 1.05)
  bar(gloveRig, orange, [s * 0.065, 0, 0], [s * 0.075, 0, 0], 0.019)

  cloth(sleeveMesh, 'Pack sleeve ' + s, suit, limb, hinge, -0.138, 0.976)
  cloth(patterns(sleeveFrame)[0], 'Pack forearm ' + s, limb, hinge, gloveRig, 0, 1.037)
  return { arm: limb, hinge, gloveRig }
}

function leg(suit, s) {
  const thigh = joint(suit, 'JP-01 hip ' + s, s * 0.094, -0.083, 0.008)
  const hip = [0, 0, 0],
    knee = [s * 0.039, -0.422, -0.047]
  form(
    thigh,
    sail,
    hip,
    knee,
    [
      [-0.132, 0.048],
      [-0.011, 0.098, 0.108],
      [0.123, 0.102, 0.109],
      [0.155, 0.094, 0.101, 0, 0.007],
      [0.213, 0.104, 0.106, 0, 0.01],
      [0.357, 0.1, 0.101],
      [0.477, 0.091, 0.093],
      [0.569, 0.095, 0.097, 0, 0.009],
      [0.623, 0.084, 0.086, 0, 0.005],
      [0.698, 0.088, 0.094, 0, 0.007],
      [0.752, 0.077, 0.081, 0, 0.005],
      [0.802, 0.083, 0.089, 0, 0.006],
      [0.915, 0.073, 0.079],
      [1.029, 0.068, 0.068],
      [1.1, 0.049],
    ],
    22,
  )
  trimmed(patterns(thigh)[0], 'leg', [
    [0.19, 0.24, binding],
    [0.603, 0.64, binding],
  ])
  const pocket = mount(thigh, new T.Group(), s * 0.104, -0.181, -0.017)
  pocket.rotation.z = s * 0.096
  pocket.rotation.x = 0.128
  shell(
    pocket,
    binding,
    [
      [-0.084, 0.013, -0.056, 0.041],
      [-0.047, 0.034, -0.074, 0.069],
      [0.054, 0.034, -0.074, 0.069],
      [0.08, 0.018, -0.058, 0.048],
    ],
    0.35,
  )
  box(pocket, sail, s * 0.031, -0.009, 0, 0.018, 0.131, 0.124)
  box(pocket, binding, s * 0.044, 0.043, 0, 0.018, 0.042, 0.132)
  box(pocket, tape, s * 0.056, 0.019, 0, 0.009, 0.041, 0.029)
  for (const edge of [-1, 1]) {
    const seam = mount(pocket, new T.Group(), s * 0.042, -0.027, edge * 0.052)
    box(seam, binding, 0, 0, 0, 0.005, 0.084, 0.005)
    box(seam, alloy, 0, 0.024, 0, 0.009, 0.011, 0.011)
  }
  for (let i = 0; i < 3; i++)
    box(pocket, binding, s * 0.043, -0.023 - i * 0.009, 0.018, 0.005, 0.004, 0.037 - 0.006 * i)
  const shin = joint(thigh, 'Knee', ...knee)
  shin.name = s < 0 ? 'JP-01 left shin' : 'JP-01 right shin'
  const top = [0, 0, 0],
    ankle = [s * 0.002, -0.391, 0.066]
  form(shin, binding, top, ankle, [
    [-0.183, 0.022],
    [-0.119, 0.068],
    [-0.037, 0.078, 0.082],
    [0.061, 0.083, 0.08],
    [0.178, 0.079, 0.077],
    [0.242, 0.068, 0.065],
  ])
  form(shin, sail, top, ankle, [
    [0.108, 0.069],
    [0.171, 0.079, 0.083, 0, 0.009],
    [0.24, 0.077],
    [0.292, 0.085, 0.083, 0, 0.008],
    [0.374, 0.078],
    [0.421, 0.082],
    [0.513, 0.075, 0.077],
    [0.592, 0.073, 0.076, 0, 0.006],
    [0.681, 0.067],
    [0.733, 0.07, 0.069, 0, 0.01],
    [0.859, 0.059],
    [1, 0.053],
  ])
  shell(
    shin,
    liner,
    [
      [-0.106, 0.034, -0.063, 0.043],
      [-0.086, 0.063, -0.094, 0.072],
      [-0.044, 0.075, -0.087, 0.059],
    ],
    0.5,
  )
  shell(
    shin,
    enamel,
    [
      [-0.113, 0.036, -0.049, 0.028],
      [-0.095, 0.059, -0.079, 0.051],
      [-0.078, 0.062, -0.061, 0.039],
    ],
    0.52,
  )
  trimmed(patterns(shin)[1], 'calf', [
    [0.259, 0.311, binding],
    [0.328, 0.386, tape],
  ])
  form(shin, liner, top, ankle, [
    [0.69, 0.069],
    [0.753, 0.074],
    [0.83, 0.068],
    [0.93, 0.066],
    [1.06, 0.059],
  ])
  sleeve(shin, alloy, top, ankle, 0.858, 0.889, 0.07, 0.07)
  const shoe = boot(shin, s, ankle, rubber, binding, orange)
  shoe.scale.set(0.94, 1, 0.951)
  const foot = joint(shin, 'JP-01 ankle ' + s, ...ankle)
  foot.add(shoe)
  shoe.position.set(0, 0, 0)
  cloth(patterns(thigh)[0], 'Pack thigh ' + s, suit, thigh, shin, -0.068, 0.962)
  cloth(patterns(shin)[1], 'Pack calf ' + s, thigh, shin, foot, 0.068, 0.899)
  return { thigh, shin, shoe: foot }
}

function jetPod(rig, s) {
  const pod = mount(rig, new T.Group(), s * 0.292, 0.01, -0.021)
  pod.rotation.x = Math.PI / 2
  pod.name = s < 0 ? 'JP-01 left pod' : 'JP-01 right pod'
  const band = (tone, from, to, w, r = w) => bar(pod, tone, [0, 0, from], [0, 0, to], w, r, 20)
  band(graphite, -0.303, 0.282, 0.11, 0.097)
  band(alloy, -0.337, -0.277, 0.067, 0.115)
  band(pearl, -0.281, -0.216, 0.116, 0.124)
  band(orange, -0.211, -0.174, 0.122, 0.123)
  band(alloy, -0.174, -0.164, 0.123, 0.123)
  // Curved longitudinal ribs break up the polished outer shell.
  for (const angle of [0.72, 2.42, 3.86, 5.56]) {
    const x = Math.cos(angle),
      y = Math.sin(angle)
    bar(pod, alloy, [x * 0.122, y * 0.122, -0.163], [x * 0.117, y * 0.117, 0.046], 0.0035, 0.0035, 6)
    for (const z of [-0.14, 0.021])
      bar(pod, graphite, [x * 0.116, y * 0.116, z], [x * 0.126, y * 0.126, z], 0.007, 0.006, 8)
  }
  band(pearl, -0.17, 0.049, 0.122, 0.116)
  band(enamel, 0.053, 0.084, 0.117, 0.109)
  band(graphite, 0.086, 0.216, 0.101, 0.114)
  for (let i = 0; i < 4; i++)
    band(i === 1 ? electric : alloy, 0.1 + i * 0.026, 0.113 + i * 0.026, 0.114, 0.114)
  band(pearl, 0.209, 0.268, 0.116, 0.099)
  band(alloy, 0.224, 0.231, 0.116, 0.114)
  band(graphite, 0.246, 0.249, 0.107, 0.106)
  box(pod, graphite, 0, 0.119, -0.051, 0.046, 0.012, 0.146)
  box(pod, ice, 0, 0.126, -0.061, 0.011, 0.005, 0.093)
  box(pod, enamel, s * 0.118, 0, -0.053, 0.009, 0.055, 0.19)
  for (let i = 0; i < 3; i++) box(pod, graphite, s * 0.124, 0, -0.1 + i * 0.043, 0.006, 0.042, 0.026)
  const burn = drive(pod, 0.323, 0.094)
  return { pod, burn, s }
}

function backpack(suit) {
  const rig = mount(suit, new T.Group(), 0, 0.189, 0.224)
  rig.scale.set(0.931, 0.971, 0.972)
  const gauge = mount(rig, new T.Group(), 0, 0.012, 0.18)
  gauge.name = 'JP-01 power indicator'
  shell(
    rig,
    graphite,
    [
      [-0.161, 0.17, -0.223, 0.24],
      [-0.073, 0.219, -0.253, 0.262],
      [0.078, 0.213, -0.242, 0.234],
      [0.119, 0.172, -0.196, 0.201],
    ],
    0.41,
  )
  shell(
    rig,
    enamel,
    [
      [0.066, 0.213, -0.218, 0.239],
      [0.12, 0.186, -0.198, 0.218],
      [0.144, 0.163, -0.183, 0.189],
    ],
    0.35,
  )
  shell(
    rig,
    pearl,
    [
      [0.123, 0.182, -0.17, 0.209],
      [0.154, 0.157, -0.142, 0.177],
    ],
    0.36,
  )
  for (const s of sides) {
    line(
      rig,
      graphite,
      [
        [s * 0.087, 0.202, 0.096],
        [s * 0.128, 0.243, 0.086],
        [s * 0.224, 0.153, 0.034],
        [s * 0.286, 0.171, -0.021],
      ],
      0.025,
    )
    line(
      rig,
      orange,
      [
        [s * 0.139, -0.111, 0.122],
        [s * 0.17, -0.206, 0.086],
        [s * 0.23, -0.167, 0.061],
        [s * 0.253, -0.09, -0.011],
      ],
      0.015,
    )
    bar(rig, alloy, [s * 0.152, -0.122, -0.046], [s * 0.286, -0.131, 0.011], 0.046)
    for (let i = 0; i < 4; i++) box(rig, graphite, s * 0.143, 0.064 - i * 0.032, 0.155, 0.022, 0.014, 0.009)
    box(rig, orange, s * 0.103, 0.142, 0.15, 0.055, 0.024, 0.013)
    for (const y of [-0.107, 0.114])
      bar(rig, alloy, [s * 0.122, y, 0.151], [s * 0.122, y, 0.162], 0.009, 0.009, 8)
  }
  box(rig, graphite, 0, 0.151, 0.156, 0.132, 0.042, 0.011)
  stencil(rig, 'JP-01', [0, 0.151, 0.162], [1, 0, 0], [0, 1, 0], 0.097, 0xf2f6ee)
  for (let i = 0; i < 7; i++) box(rig, graphite, (i - 3) * 0.021, -0.124, 0.156, 0.013, 0.017, 0.01)
  bar(rig, rubber, [0, 0.012, 0.147], [0, 0.012, 0.173], 0.127, 0.122, 24)
  halo(rig, alloy, 0, 0.012, 0.173, 0.112, 0.008)
  const bars = []
  for (let i = 0; i < 8; i++) {
    halo(rig, graphite, 0, 0.012, 0.18, 0.088, 0.011, (i * Math.PI) / 4 + 0.049, 0.695)
    const segment = halo(
      gauge,
      i === 7 ? ice : electric,
      0,
      0,
      0.008,
      0.088,
      0.009,
      (i * Math.PI) / 4 + 0.049,
      0.695,
    )
    segment.name = 'JP-01 power segment'
    bars.push(segment)
  }
  bar(rig, graphite, [0, 0.012, 0.174], [0, 0.012, 0.195], 0.068, 0.058, 12)
  halo(rig, gold, 0, 0.012, 0.195, 0.052, 0.004)
  bar(rig, electric, [0, 0.012, 0.194], [0, 0.012, 0.2], 0.031, 0.03, 12)
  bar(rig, ice, [0, 0.012, 0.2], [0, 0.012, 0.203], 0.016, 0.016, 12)
  for (let i = 0; i < 6; i++) box(rig, graphite, -0.06 + 0.024 * i, -0.147, 0.145, 0.014, 0.047, 0.012)
  return { rig, bars }
}

export function pack(g) {
  const pelvis = joint(g, 'JP-01 pelvis')
  const suit = joint(pelvis, 'JP-01 spine')
  torso(suit)
  const head = helmet(suit),
    { rig, bars } = backpack(suit)
  const limbs = sides.map((s) => ({ ...jetPod(rig, s), ...leg(pelvis, s), ...arm(suit, s) }))
  const [seat, jacket, neck] = patterns(suit)
  cloth(seat, 'Pack pelvis', null, pelvis, suit, 0, 0.245)
  cloth(jacket, 'Pack chest', pelvis, suit, head, 0.338, 1.12)
  cloth(neck, 'Pack neck', null, suit, head, 0, 0.714)
  batch(g)
  dress(g)
  return (p, dt, t) => {
    const lean = p.grounded ? 0 : Math.min(1, p.speed / 36)
    const { aileron, elevator, rudder } = p.surfaces
    pelvis.rotation.x = -0.62 * lean
    const breathing = Math.sin(t * 2.19)
    head.position.y = 0.613 + 0.0032 * breathing
    head.rotation.x = 0.526 * lean + 0.014 * breathing
    head.rotation.y = -0.58 * aileron - 0.34 * rudder + 0.064 * Math.sin(t * 0.71)
    head.rotation.z = -0.13 * aileron
    pelvis.rotation.z = -0.056 * aileron
    suit.rotation.z = -0.035 * aileron
    suit.rotation.x = 0.017 * breathing - 0.045 * elevator + 0.016 * (1 - lean)
    suit.rotation.y = -0.072 * rudder + 0.038 * lean
    const lit = p.grounded ? 0 : 1 + Math.round(p.throttle * 7)
    for (let i = 0; i < bars.length; i++) bars[i].visible = i < lit
    for (const { pod, burn, s, thigh, shin, shoe, arm, hinge, gloveRig } of limbs) {
      thigh.rotation.x = p.grounded ? 0 : lean * (0.094 - s * 0.191) + 0.069 * elevator
      thigh.rotation.z = p.grounded ? 0 : s * (0.014 + lean * 0.047) - 0.069 * aileron
      shin.rotation.x = p.grounded
        ? 0
        : -0.092 - lean * (0.421 - s * (0.173 + 0.039 * Math.sin(t * 1.3))) + 0.19 * elevator
      shin.rotation.z = p.grounded ? 0 : s * 0.128 + 0.27 * aileron
      shoe.rotation.x = -lean * 0.42
      hinge.rotation.x =
        0.116 * lean - 0.135 * elevator + 0.104 * s * aileron + 0.018 * Math.sin(t * 1.76 + s)
      hinge.rotation.y = 0.105 * rudder - s * 0.066 * lean
      gloveRig.rotation.z = s * (0.36 + 0.073 * elevator) - 0.18 * aileron
      arm.position.y = 0.328 + 0.005 * breathing
      arm.rotation.z = s * (0.045 + 0.103 * lean) + 0.28 * aileron
      arm.rotation.x =
        (0.11 + s * 0.135) * lean - 0.22 * elevator - s * 0.17 * rudder + 0.021 * Math.sin(t * 1.4 + s)
      pod.rotation.x = Math.PI / 2 - 0.17 * lean - 0.2 * elevator
      pod.rotation.y = s * 0.139 - 0.29 * aileron
      burn(p, t, 0.18 * s * aileron)
    }
  }
}
