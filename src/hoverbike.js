import { enamel, polished } from './finishes.js'
import { stencil } from './markings.js'
import { joint, patterns, cloth, dress } from './pilot-rig.js'
import { fitted, jacket, leathers, racePlate, sleevePrint } from './racing-suit.js'
import * as T from 'three'
import { mount, box, bar, shell, sides, batch } from './model-parts.js'
import {
  halo,
  finish,
  textile,
  light,
  form,
  glove,
  boot,
  exhaust,
  visor,
  sleeve,
  graphite,
  rubber,
  alloy,
  gold,
  liner,
  ice,
  electric,
  line,
} from './rider-parts.js'
import { damp, runway, onRunway } from './flight.js'

const cobalt = finish(0x193c63, 0.71, 0.28),
  silver = finish(0xbdd0d6, 0.81, 0.225),
  petrol = finish(0x128796, 0.7, 0.245),
  leather = textile(0x354252),
  magenta = light(0xff246f),
  smoked = polished(0x2d5166, 0.832, 0.149)

function raceHelmet(lean) {
  const head = joint(lean, 'VX-03 helmet', 0, 0.458, -0.556)
  head.name = 'VX-03 helmet'
  head.scale.set(0.881, 0.881, 0.897)
  // A cut-away chin opening, deep brow and tapered shell over the nape.
  form(
    head,
    graphite,
    [0, -0.128, 0],
    [0, 0.154, 0],
    [
      [0, 0.052, 0.082, -0.037],
      [0.04, 0.092, 0.126, -0.031],
      [0.15, 0.119, 0.152, -0.012],
      [0.27, 0.13, 0.156, 0.003],
      [0.47, 0.134, 0.158, 0.011],
      [0.64, 0.13, 0.155, 0.018],
      [0.74, 0.124, 0.146, 0.019],
      [0.833, 0.108, 0.127, 0.019],
      [0.914, 0.084, 0.1, 0.017],
      [0.976, 0.046, 0.061, 0.01],
      [1, 0, 0, 0.008],
    ],
    36,
  )
  visor(head, false)
  shell(
    head,
    cobalt,
    [
      [-0.197, 0.045, -0.114, -0.075],
      [-0.16, 0.089, -0.126, -0.068],
      [-0.086, 0.125, -0.109, -0.056],
      [-0.021, 0.134, -0.09, -0.037],
      [0.044, 0.131, -0.071, -0.019],
      [0.134, 0.074, -0.033, -0.022],
    ],
    0.49,
  )
  shell(
    head,
    rubber,
    [
      [-0.201, 0.03, -0.107, -0.088],
      [-0.181, 0.062, -0.115, -0.085],
      [-0.105, 0.11, -0.096, -0.076],
    ],
    0.4,
  )
  for (let i = 0; i < 3; i++)
    box(head, alloy, 0, -0.092 - i * 0.005, -0.202, 0.039 - i * 0.005, 0.0017, 0.003)
  shell(
    head,
    petrol,
    [
      [0.04, 0.118, 0.047, 0.073],
      [0.126, 0.091, 0.031, 0.067],
      [0.184, 0.067, 0.048, 0.06],
    ],
    0.68,
  )
  shell(
    head,
    graphite,
    [
      [0.066, 0.115, 0.038, 0.056],
      [0.142, 0.1, 0.02, 0.041],
      [0.19, 0.066, 0.038, 0.05],
    ],
    0.57,
  )
  for (const s of sides) {
    shell(
      head,
      cobalt,
      [
        [-0.103, 0.008, 0.079, 0.098, s * 0.076],
        [-0.014, 0.022, 0.135, 0.153, s * 0.038],
        [0.069, 0.022, 0.131, 0.146, s * 0.035],
        [0.142, 0.017, 0.081, 0.096, s * 0.049],
        [0.169, 0.006, 0.062, 0.069, s * 0.05],
      ],
      0.69,
    )
    line(
      head,
      silver,
      [
        [s * 0.081, 0.081, -0.093],
        [s * 0.068, 0.128, -0.029],
        [s * 0.069, 0.134, 0.031],
        [s * 0.078, 0.103, 0.099],
        [s * 0.073, 0.054, 0.155],
      ],
      0.0033,
      16,
    )
    shell(head, petrol, [
      [-0.125, 0.004, -0.09, -0.087, s * 0.111],
      [-0.068, 0.008, -0.081, -0.069, s * 0.127],
      [0.027, 0.005, -0.052, -0.042, s * 0.132],
      [0.118, 0.003, -0.027, -0.026, s * 0.097],
    ])
    const at = (x) => [x * s, -0.003, -0.008]
    for (const [m, x, y, r] of [
      [rubber, 0.126, 0.139, 0.039],
      [alloy, 0.139, 0.142, 0.032],
      [graphite, 0.142, 0.146, 0.028],
      [gold, 0.146, 0.147, 0.011],
    ])
      bar(head, m, at(x), at(y), r, r, 18)
  }
  box(head, rubber, 0, 0.008, 0.168, 0.103, 0.036, 0.01)
  box(head, magenta, 0, 0.009, 0.175, 0.072, 0.008, 0.005)
  return head
}

// Bind sleeves between moving shoulders and fixed control grips.
function raceArm(g, s, lean) {
  const shoulder = new T.Vector3(s * 0.175, 0.308, -0.36)
  const grip = new T.Vector3(s * 0.306, 0.352, -0.687)
  const a = new T.Vector3(),
    elbow = new T.Vector3(),
    axis = new T.Vector3()
  const normal = new T.Vector3(),
    depth = new T.Vector3(),
    pull = new T.Vector3()
  const orientation = new T.Matrix4()
  const humerus = 0.291,
    reach = 0.326
  const upper = joint(g, 'Upper arm'),
    fore = joint(g, 'Forearm')
  upper.name = 'VX-03 upper ' + s
  fore.name = 'VX-03 forearm ' + s
  const start = [0, 0, 0],
    end = [0, 1, 0]
  fitted(
    upper,
    sleevePrint,
    start,
    end,
    [
      [-0.327, 0.006],
      [-0.25, 0.049, 0.057],
      [-0.148, 0.073, 0.077],
      [0.025, 0.082, 0.089],
      [0.18, 0.078, 0.083],
      [0.37, 0.064, 0.072],
      [0.53, 0.066, 0.072],
      [0.68, 0.06, 0.064],
      [0.77, 0.057, 0.061],
      [0.87, 0.055, 0.057],
      [0.986, 0.054, 0.057],
      [1.094, 0.044, 0.043],
      [1.17, 0.012],
    ],
    humerus,
  )
  form(
    fore,
    leather,
    start,
    end,
    [
      [-0.129, 0.008],
      [-0.102, 0.036],
      [-0.01, 0.055, 0.058],
      [0.156, 0.06, 0.062],
      [0.315, 0.061, 0.06],
      [0.425, 0.054],
      [0.597, 0.048],
      [0.802, 0.039],
      [0.93, 0.037],
      [1, 0.032],
    ],
    20,
    reach,
  )
  form(fore, graphite, start, end, [
    [0.372, 0.05],
    [0.379, 0.064],
    [0.415, 0.065],
    [0.57, 0.056],
    [0.75, 0.048],
    [0.774, 0.047],
    [0.78, 0.041],
  ])
  bar(fore, petrol, [0, 0.44, 0], [0, 0.482, 0], 0.064, 0.062, 20)
  bar(fore, leather, [0, 0.751, 0], [0, 0.828, 0], 0.049, 0.046)
  bar(fore, alloy, [0, 0.752, 0], [0, 0.769, 0], 0.05, 0.05)
  shell(fore, rubber, [
    [0.036, 0.029, 0.463, 0.694],
    [0.053, 0.026, 0.436, 0.61],
    [0.063, 0.019, 0.453, 0.545],
  ])
  bar(g, rubber, [s * 0.236, 0.352, -0.687], [s * 0.366, 0.352, -0.687], 0.019)
  bar(g, alloy, [s * 0.361, 0.352, -0.687], [s * 0.377, 0.352, -0.687], 0.019, 0.015)
  const hand = joint(g, 'VX-03 hand ' + s, ...grip.toArray())
  glove(hand, s, [0, 0, 0], graphite, leather, 0.968).name = 'VX-03 glove ' + s
  cloth(patterns(upper)[0], 'Racer sleeve ' + s, lean, upper, fore, -0.138, 1)
  cloth(patterns(fore)[0], 'Racer forearm ' + s, upper, fore, hand, 0, 0.95)
  function bind(mesh, start, end) {
    axis.subVectors(end, start)
    mesh.position.copy(start)
    mesh.scale.y = axis.length()
    axis.normalize()
    depth.crossVectors(normal, axis)
    mesh.quaternion.setFromRotationMatrix(orientation.makeBasis(normal, axis, depth))
  }
  return (lean) => {
    a.copy(shoulder).applyQuaternion(lean.quaternion).add(lean.position).add(lean.parent.position)
    // Solve the triangle in its own bending plane, with an outward bias.
    // The glove and shoulder stay attached through a full lean in either direction.
    axis.subVectors(grip, a)
    const distance = axis.length()
    axis.normalize()
    pull.set(s * 0.47, -0.88, 0.36)
    normal.crossVectors(pull, axis).normalize()
    pull.crossVectors(axis, normal)
    const along = (humerus ** 2 - reach ** 2 + distance ** 2) / (2 * distance)
    const bend = Math.sqrt(Math.max(0, humerus ** 2 - along ** 2))
    elbow.copy(a).addScaledVector(axis, along).addScaledVector(pull, bend)
    bind(upper, a, elbow)
    bind(fore, elbow, grip)
  }
}

function racer(g) {
  const pelvis = joint(g, 'VX-03 pelvis', 0, 0.221, 0.128)
  const lean = joint(pelvis, 'VX-03 spine')
  const legs = []
  lean.name = 'VX-03 rider'
  const hips = [0, 0, 0],
    neck = [0, 0.382, -0.453]
  fitted(lean, jacket, hips, neck, [
    [-0.153, 0.042, 0.046],
    [-0.09, 0.148, 0.118],
    [0.036, 0.176, 0.14],
    [0.125, 0.171, 0.136, 0.005],
    [0.242, 0.155, 0.123, 0.008],
    [0.374, 0.139, 0.107, 0.018],
    [0.516, 0.148, 0.111, 0.024],
    [0.666, 0.175, 0.127, 0.023],
    [0.794, 0.204, 0.123, 0.02],
    [0.867, 0.211, 0.113, 0.016],
    [0.923, 0.163, 0.098, 0.008],
    [0.984, 0.096, 0.085],
    [1.058, 0.07, 0.075],
  ])
  form(
    lean,
    liner,
    [0, 0.319, -0.387],
    [0, 0.44, -0.533],
    [
      [0, 0.102],
      [0.34, 0.083],
      [0.42, 0.085],
      [0.59, 0.072],
      [0.822, 0.074],
      [1, 0.068],
    ],
  )
  bar(lean, rubber, [0, 0.355, -0.42], [0, 0.378, -0.448], 0.101, 0.091, 28)
  const back = mount(lean, new T.Group())
  back.rotation.x = -0.87
  // A continuous padded race hump follows the thoracic curve.
  fitted(
    back,
    racePlate,
    [0, 0.21, 0.107],
    [0, 0.53, 0.117],
    [
      [0, 0.032, 0.029],
      [0.124, 0.059, 0.038],
      [0.29, 0.089, 0.051],
      [0.49, 0.109, 0.067],
      [0.71, 0.114, 0.074],
      [0.856, 0.096, 0.069],
      [0.932, 0.079, 0.058],
      [1, 0.044, 0.022],
    ],
  )
  form(
    lean,
    rubber,
    hips,
    neck,
    [
      [0.125, 0.163, 0.12],
      [0.128, 0.179, 0.149, 0.004],
      [0.19, 0.173, 0.144, 0.005],
      [0.196, 0.167, 0.123],
    ],
    26,
  )
  for (const s of sides) {
    box(back, graphite, s * 0.142, 0.097, 0.083, 0.051, 0.048, 0.025).rotation.y = s * 0.78
    line(
      back,
      leather,
      [
        [s * 0.103, 0.184, 0.096],
        [s * 0.112, 0.302, 0.103],
        [s * 0.134, 0.419, 0.109],
        [s * 0.164, 0.489, 0.087],
      ],
      0.006,
    )
    const hip = [s * 0.107, 0.223, 0.14],
      knee = [s * 0.216, -0.062, -0.225],
      ankle = [s * 0.228, -0.309, 0.148]
    const femur = joint(pelvis, 'VX-03 hip ' + s, ...hip.map((v, i) => v - pelvis.position.getComponent(i)))
    const shin = joint(femur, 'VX-03 knee ' + s, ...knee.map((v, i) => v - hip[i]))
    const foot = joint(shin, 'VX-03 ankle ' + s, ...ankle.map((v, i) => v - knee[i]))
    legs.push({ s, femur, shin })
    const pants = fitted(g, leathers, hip, knee, [
      [-0.186, 0.021],
      [-0.132, 0.065, 0.059],
      [-0.055, 0.088, 0.084],
      [0.067, 0.099, 0.111],
      [0.254, 0.104, 0.119],
      [0.386, 0.101, 0.113],
      [0.525, 0.097, 0.101],
      [0.686, 0.085, 0.096],
      [0.847, 0.074, 0.083],
      [0.936, 0.073, 0.077],
      [1.016, 0.071, 0.07],
      [1.081, 0.059, 0.053],
      [1.136, 0.028, 0.031],
      [1.15, 0.008],
    ])
    const calf = form(g, liner, knee, ankle, [
      [-0.144, 0.02],
      [-0.09, 0.061],
      [0, 0.071],
      [0.18, 0.072, 0.076],
      [0.32, 0.072, 0.08, 0.007],
      [0.443, 0.067, 0.071, 0.007],
      [0.568, 0.061, 0.06],
      [0.808, 0.046],
      [1.04, 0.046],
    ])
    shell(
      g,
      graphite,
      [
        [-0.319, 0.025, -0.095, -0.047, s * 0.224],
        [-0.302, 0.052, -0.12, -0.022, s * 0.23],
        [-0.263, 0.071, -0.155, 0.003, s * 0.243],
        [-0.206, 0.055, -0.166, -0.024, s * 0.25],
        [-0.174, 0.022, -0.121, -0.085, s * 0.256],
      ],
      0.64,
    )
    shell(
      g,
      petrol,
      [
        [-0.308, 0.013, -0.082, -0.055, s * 0.27],
        [-0.274, 0.019, -0.084, -0.04, s * 0.302],
        [-0.213, 0.006, -0.098, -0.084, s * 0.304],
      ],
      0.5,
    )
    for (let i = 0; i < 3; i++)
      sleeve(
        g,
        leather,
        knee,
        ankle,
        0.404 + i * 0.055,
        0.439 + i * 0.055,
        0.079 - i * 0.004,
        0.075 - i * 0.004,
      )
    form(g, graphite, knee, ankle, [
      [0.529, 0.057],
      [0.546, 0.072],
      [0.701, 0.065],
      [0.849, 0.056],
      [0.957, 0.054],
      [1.035, 0.048],
    ])
    sleeve(g, petrol, knee, ankle, 0.576, 0.616, 0.073, 0.07)
    sleeve(g, alloy, knee, ankle, 0.621, 0.638, 0.07, 0.069)
    cloth(pants, 'Racer thigh ' + s, lean, femur, shin, -0.058, 0.94)
    cloth(calf, 'Racer calf ' + s, femur, shin, foot, 0, 0.842)
    const shoe = boot(g, s, ankle, rubber, leather, magenta)
    shoe.rotation.x = -0.24
    line(
      shoe,
      silver,
      [
        [s * 0.061, -0.077, -0.127],
        [s * 0.061, -0.041, -0.085],
        [s * 0.064, -0.015, -0.009],
        [s * 0.063, -0.027, 0.044],
      ],
      0.004,
    )
    bar(shoe, graphite, [s * 0.061, -0.028, 0.002], [s * 0.074, -0.028, 0.002], 0.028, 0.027, 12)
    bar(shoe, alloy, [s * 0.074, -0.028, 0.002], [s * 0.077, -0.028, 0.002], 0.016, 0.016, 12)
    bar(g, alloy, [s * 0.124, -0.462, 0.117], [s * 0.297, -0.462, 0.117], 0.017)
    bar(g, graphite, [s * 0.127, -0.462, 0.117], [s * 0.139, -0.131, 0.21], 0.023)
    box(g, graphite, s * 0.222, -0.469, 0.111, 0.155, 0.022, 0.107)
  }
  const head = raceHelmet(lean),
    arms = sides.map((s) => raceArm(g, s, lean))
  const [torso, collar] = patterns(lean)
  cloth(torso, 'Racer chest', pelvis, lean, head, 0.164, 1.117)
  cloth(collar, 'Racer neck', lean, head, null, 0.46)
  cloth(patterns(back)[0], 'Racer spine', pelvis, lean, null, -0.075)
  return (p) => {
    const { aileron, rudder } = p.surfaces
    lean.rotation.z = -aileron * 0.415
    lean.rotation.x = 0.051 - p.throttle * 0.233
    lean.rotation.y = -aileron * 0.102
    head.rotation.y = -aileron * 0.59 - rudder * 0.31
    head.rotation.x = -0.056 - 0.56 * lean.rotation.x
    head.rotation.z = -0.51 * lean.rotation.z
    for (const pose of arms) pose(lean)
    for (const { s, femur, shin } of legs) {
      femur.rotation.y = -0.048 * aileron
      femur.rotation.z = -0.039 * aileron + s * 0.012 * (1 - p.throttle)
      shin.rotation.y = 0.099 * aileron
      shin.rotation.z = 0.055 * aileron
    }
  }
}

// Just the narrow dorsal spine is continuous. The fairing, pilot cradle
// and aft foils bridge the gaps on their own exposed spars.
// The nose rails meet two recessed circular hubs. The return paths stay
// open between the saddle and the outboard drives, even from underneath.
function fairings(g) {
  const coat = enamel(0x245b77, 0.62, 0.385)
  const dash = mount(g, new T.Group(), 0, 0.302, -0.649)
  dash.rotation.x = -0.53
  box(dash, rubber, 0, 0, 0, 0.155, 0.061, 0.012)
  const leds = []
  for (let i = 0; i < 9; i++) {
    box(dash, petrol, (i - 4) * 0.015, 0.009, 0.006, 0.011, 0.013, 0.003)
    const led = box(dash, i > 6 ? magenta : electric, (i - 4) * 0.015, 0.009, 0.009, 0.011, 0.013, 0.003)
    led.name = 'VX-03 tachometer ' + i
    leds.push(led)
  }
  box(dash, ice, -0.031, -0.011, 0.008, 0.068, 0.004, 0.003)
  box(dash, electric, 0.044, -0.011, 0.008, 0.036, 0.004, 0.003)
  shell(
    g,
    graphite,
    [
      [-1.405, 0.018, 0.16, 0.176],
      [-1.085, 0.042, 0.214, 0.271],
      [-0.86, 0.037, 0.297, 0.342],
      [-0.778, 0.012, 0.326, 0.363],
    ],
    0.47,
  )
  shell(
    g,
    coat,
    [
      [-1.622, 0.014, 0.105, 0.119],
      [-1.374, 0.04, 0.152, 0.195],
      [-1.119, 0.026, 0.221, 0.268],
      [-0.987, 0.006, 0.275, 0.303],
    ],
    0.4,
  )
  shell(
    g,
    graphite,
    [
      [0.49, 0.09, 0.24, 0.284],
      [0.647, 0.077, 0.268, 0.305],
      [0.937, 0.052, 0.284, 0.32],
      [1.219, 0.012, 0.299, 0.33],
    ],
    0.5,
  )
  for (let i = 0; i < 6; i++) {
    box(g, alloy, 0, 0.307 + i * 0.003, 0.676 + i * 0.048, 0.12 - 0.01 * i, 0.01, 0.021).rotation.x = 0.27
  }
  shell(
    g,
    coat,
    [
      [-1.404, 0.026, 0.027, 0.081],
      [-1.092, 0.09, -0.048, 0.068],
      [-0.831, 0.149, -0.115, 0.031],
      [-0.64, 0.127, -0.118, 0.008],
      [-0.372, 0.079, -0.098, -0.011],
      [-0.161, 0.051, -0.068, -0.032],
    ],
    0.53,
  )
  for (const s of sides) {
    const path = (tone, waypoints, r) =>
      line(
        g,
        tone,
        waypoints.map(([x, y, z]) => [x * s, y, z]),
        r,
        14,
      )
    // Narrow specular edges trace the windscreen and split the two colours of the cowling.
    path(
      alloy,
      [
        [0.045, 0.176, -1.341],
        [0.127, 0.205, -1.081],
        [0.143, 0.292, -0.803],
        [0.1, 0.35, -0.687],
      ],
      0.006,
    )
    path(
      cobalt,
      [
        [0.025, 0.148, -1.462],
        [0.112, 0.17, -1.304],
        [0.165, 0.203, -1.078],
        [0.174, 0.245, -0.824],
        [0.107, 0.18, -0.503],
      ],
      0.013,
    )
    path(
      ice,
      [
        [0.032, 0.166, -1.497],
        [0.066, 0.177, -1.398],
        [0.082, 0.183, -1.342],
      ],
      0.004,
    )
    shell(
      g,
      coat,
      [
        [-0.977, 0.011, 0.049, 0.119, 0.209 * s],
        [-0.81, 0.062, 0.069, 0.217, 0.195 * s],
        [-0.586, 0.074, 0.027, 0.173, 0.167 * s],
        [-0.387, 0.049, 0.039, 0.119, 0.12 * s],
        [-0.267, 0.012, 0.082, 0.091, 0.112 * s],
      ],
      0.39,
    )
    path(
      silver,
      [
        [0.26, 0.156, -0.879],
        [0.246, 0.194, -0.768],
        [0.21, 0.165, -0.581],
        [0.132, 0.114, -0.33],
      ],
      0.0085,
    )
    path(
      electric,
      [
        [0.24, 0.083, -0.624],
        [0.226, 0.072, -0.568],
        [0.16, 0.081, -0.4],
      ],
      0.004,
    )
    const at = (x) => [s * x, 0.001, -0.797]
    for (const [m, a, b, r, t] of [
      [graphite, 0.108, 0.235, 0.128, 0.135],
      [alloy, 0.233, 0.254, 0.134, 0.123],
      [rubber, 0.254, 0.263, 0.116, 0.114],
      [cobalt, 0.259, 0.27, 0.069, 0.063],
      [gold, 0.27, 0.279, 0.038, 0.034],
      [graphite, 0.279, 0.283, 0.023, 0.022],
    ]) {
      bar(g, m, at(a), at(b), r, t, 32)
    }
    halo(g, petrol, ...at(0.263), 0.106, 0.0075).rotation.y = (s * Math.PI) / 2
    for (let i = 0; i < 3; i++) {
      halo(g, electric, ...at(0.27), 0.106, 0.0049, 0.095 + (i * 2 * Math.PI) / 3, 1.72).rotation.y =
        (s * Math.PI) / 2
    }
    for (let i = 0; i < 16; i++) {
      const pt = (r, k, x) => [s * x, 0.001 + r * Math.sin(k), -0.797 + r * Math.cos(k)]
      const a = (i * Math.PI) / 8
      bar(g, alloy, pt(0.073, a, 0.265), pt(0.092, a + 0.14, 0.268), 0.0037, 0.0055, 5)
      if (i % 2 === 0) bar(g, graphite, pt(0.125, a, 0.246), pt(0.125, a, 0.255), 0.006, 0.0055, 6)
    }
    // A flush number plate on the sloping rail, with tapered inlaid slash.
    shell(
      g,
      graphite,
      [
        [-1.502, 0.004, 0.077, 0.108, 0.206 * s],
        [-1.377, 0.014, 0.073, 0.138, 0.23 * s],
        [-1.099, 0.013, 0.111, 0.176, 0.287 * s],
        [-1.018, 0.004, 0.155, 0.182, 0.3 * s],
      ],
      0.21,
    )
    stencil(g, 'VX-03', [0.274 * s, 0.126, -1.237], [-0.205, -s * 0.136, -s], [0, 1, -0.136], 0.193, 0xd5f6f8)
    for (let i = 0; i < 3; i++)
      bar(
        g,
        silver,
        [0.24 * s, 0.119 - i * 0.007, -0.574 + i * 0.032],
        [0.226 * s, 0.16 - i * 0.007, -0.61 + i * 0.032],
        0.0055,
        0.004,
        6,
      )
    path(
      graphite,
      [
        [0.195, -0.038, -0.73],
        [0.185, -0.084, -0.63],
        [0.145, -0.134, -0.34],
        [0.11, -0.128, 0.193],
      ],
      0.014,
    )
    path(
      gold,
      [
        [0.166, -0.078, -0.71],
        [0.157, -0.098, -0.6],
        [0.128, -0.122, -0.36],
        [0.111, -0.128, -0.23],
      ],
      0.006,
    )
    path(
      petrol,
      [
        [0.148, 0.019, 0.168],
        [0.151, 0.064, 0.277],
        [0.214, 0.072, 0.397],
        [0.373, -0.013, 0.562],
        [0.462, -0.061, 0.665],
      ],
      0.013,
    )
    path(
      alloy,
      [
        [0.13, 0.096, 0.427],
        [0.157, 0.143, 0.586],
        [0.13, 0.173, 0.772],
        [0.056, 0.223, 1.117],
      ],
      0.009,
    )
    // A ribbed shock links the tail to each independent floating foil.
    const a = new T.Vector3(s * 0.137, 0.151, 0.861),
      b = new T.Vector3(s * 0.459, -0.039, 0.719)
    const interp = (t) => a.clone().lerp(b, t).toArray()
    bar(g, graphite, interp(0.05), interp(0.46), 0.043, 0.038)
    bar(g, alloy, interp(0.46), interp(1), 0.033, 0.024)
    for (let i = 0; i < 6; i++)
      bar(g, i === 0 ? gold : alloy, interp(0.08 + 0.063 * i), interp(0.106 + 0.063 * i), 0.046, 0.045)
    bar(g, graphite, [0.403 * s, -0.063, 0.63], [0.503 * s, -0.063, 0.63], 0.06, 0.049, 16)
    bar(g, gold, [0.493 * s, -0.063, 0.63], [0.515 * s, -0.063, 0.63], 0.027, 0.022, 12)
  }
  return (throttle) => {
    for (let i = 0; i < leds.length; i++) leds[i].visible = throttle * leds.length > i
  }
}

function chassis(g) {
  shell(
    g,
    graphite,
    [
      [-1.612, 0.037, 0.058, 0.12],
      [-1.204, 0.136, 0.008, 0.163],
      [-0.789, 0.174, -0.057, 0.215],
      [-0.329, 0.149, -0.071, 0.146],
      [-0.047, 0.126, -0.058, 0.136],
      [0.405, 0.114, 0.053, 0.179],
      [0.918, 0.068, 0.138, 0.239],
      [1.212, 0.038, 0.221, 0.244],
    ],
    0.55,
  )
  shell(
    g,
    silver,
    [
      [-1.677, 0.042, 0.073, 0.103],
      [-1.267, 0.134, 0.092, 0.186],
      [-0.82, 0.177, 0.146, 0.294],
      [-0.518, 0.113, 0.127, 0.198],
      [-0.228, 0.078, 0.104, 0.13],
    ],
    0.53,
  )
  shell(
    g,
    smoked,
    [
      [-1.34, 0.053, 0.156, 0.201],
      [-1.088, 0.126, 0.163, 0.263],
      [-0.795, 0.143, 0.234, 0.359],
      [-0.687, 0.098, 0.302, 0.374],
    ],
    0.54,
  )
  shell(
    g,
    rubber,
    [
      [-0.21, 0.077, 0.097, 0.137],
      [0.088, 0.14, 0.093, 0.155],
      [0.245, 0.152, 0.113, 0.179],
      [0.411, 0.119, 0.159, 0.267],
    ],
    0.51,
  )
  shell(
    g,
    cobalt,
    [
      [0.238, 0.09, 0.061, 0.141],
      [0.449, 0.169, 0.103, 0.263],
      [0.674, 0.146, 0.161, 0.295],
      [1.135, 0.068, 0.238, 0.31],
      [1.248, 0.013, 0.285, 0.307],
    ],
    0.37,
  )
  shell(
    g,
    silver,
    [
      [0.392, 0.104, 0.191, 0.264],
      [0.511, 0.122, 0.241, 0.279],
      [0.812, 0.071, 0.253, 0.309],
      [1.211, 0.023, 0.283, 0.32],
    ],
    0.55,
  )
  for (const s of sides) {
    // Long blade-shaped nose with a floating lamp and an exposed return edge.
    const front = mount(g, new T.Group())
    front.scale.x = s
    shell(
      front,
      cobalt,
      [
        [-1.773, 0.016, 0.019, 0.06, 0.161],
        [-1.402, 0.052, -0.003, 0.118, 0.182],
        [-1.028, 0.076, 0.003, 0.178, 0.226],
        [-0.762, 0.043, 0.062, 0.135, 0.204],
        [-0.545, 0.016, 0.081, 0.117, 0.134],
      ],
      0.45,
    )
    shell(
      front,
      petrol,
      [
        [-1.717, 0.009, 0.068, 0.081, 0.176],
        [-1.351, 0.043, 0.095, 0.153, 0.194],
        [-0.969, 0.059, 0.144, 0.209, 0.242],
        [-0.757, 0.014, 0.183, 0.207, 0.224],
      ],
      0.37,
    )
    line(
      front,
      ice,
      [
        [0.177, 0.052, -1.741],
        [0.238, 0.065, -1.368],
        [0.295, 0.114, -1.095],
        [0.308, 0.169, -0.983],
      ],
      0.012,
    )
    line(
      front,
      electric,
      [
        [0.196, 0.032, -1.625],
        [0.263, 0.046, -1.257],
        [0.304, 0.093, -1.025],
      ],
      0.009,
    )
    bar(front, graphite, [0.102, 0.065, -1.292], [0.218, 0.037, -1.138], 0.037, 0.046, 8)
    bar(front, alloy, [0.111, 0.161, -0.69], [0.241, 0.134, -0.944], 0.024, 0.016, 8)
    // Split control yoke, fork crowns and compact instrument pod.
    bar(g, graphite, [s * 0.053, 0.187, -0.696], [s * 0.219, 0.349, -0.676], 0.029, 0.023)
    bar(g, alloy, [s * 0.197, 0.335, -0.677], [s * 0.289, 0.353, -0.69], 0.018)
    bar(g, gold, [s * 0.193, 0.326, -0.677], [s * 0.214, 0.345, -0.677], 0.027)
    line(
      g,
      graphite,
      [
        [s * 0.36, 0.34, -0.69],
        [s * 0.329, 0.302, -0.715],
        [s * 0.23, 0.243, -0.68],
        [s * 0.164, 0.237, -0.673],
        [s * 0.127, 0.259, -0.687],
      ],
      0.008,
    )
    bar(g, alloy, [s * 0.113, 0.244, -0.689], [s * 0.135, 0.266, -0.686], 0.03, 0.028)
    line(
      g,
      alloy,
      [
        [s * 0.232, 0.355, -0.69],
        [s * 0.249, 0.358, -0.74],
        [s * 0.316, 0.365, -0.756],
        [s * 0.361, 0.366, -0.762],
      ],
      0.007,
    )
    line(
      g,
      graphite,
      [
        [s * 0.117, 0.035, -0.611],
        [s * 0.12, -0.121, -0.373],
        [s * 0.119, -0.172, -0.022],
        [s * 0.109, -0.053, 0.36],
        [s * 0.095, 0.125, 0.568],
      ],
      0.026,
    )
    line(
      g,
      alloy,
      [
        [s * 0.149, -0.018, -0.581],
        [s * 0.145, 0.033, -0.169],
        [s * 0.152, 0.061, 0.122],
        [s * 0.105, 0.151, 0.468],
      ],
      0.017,
    )
    line(
      g,
      magenta,
      [
        [s * 0.155, 0.192, 0.481],
        [s * 0.137, 0.209, 0.692],
        [s * 0.062, 0.271, 1.162],
        [0, 0.27, 1.243],
      ],
      0.013,
    )
    line(
      g,
      electric,
      [
        [s * 0.144, 0.249, 0.679],
        [s * 0.121, 0.269, 0.818],
        [s * 0.071, 0.29, 1.116],
      ],
      0.007,
    )
    bar(g, graphite, [s * 0.096, 0.039, 0.281], [s * 0.497, -0.071, 0.637], 0.043, 0.024, 8)
    bar(g, alloy, [s * 0.117, -0.11, 0.144], [s * 0.461, -0.066, 0.526], 0.013)
    bar(g, gold, [s * 0.207, -0.093, 0.243], [s * 0.351, -0.079, 0.405], 0.023)
    bar(g, cobalt, [s * 0.074, 0.161, 0.884], [s * 0.498, -0.059, 0.707], 0.033, 0.022, 8)
  }
  box(g, graphite, 0, 0.29, -0.677, 0.177, 0.095, 0.045).rotation.x = -0.53
  box(g, magenta, 0, 0.269, 1.222, 0.092, 0.031, 0.016)
}

// Flat vectoring slots, each on a slim, swept carrier. The foil pivots
// around the spar, carrying the illuminated lip and the entire flame with it.
function foil(g, s) {
  const pod = mount(g, new T.Group(), s * 0.471, -0.065, 0.611)
  pod.name = s < 0 ? 'VX-03 left fan' : 'VX-03 right fan'
  const blade = mount(pod, new T.Group())
  blade.scale.x = s
  shell(
    blade,
    graphite,
    [
      [-0.523, 0.014, 0.042, 0.068, -0.045],
      [-0.248, 0.058, -0.012, 0.071, -0.019],
      [0.028, 0.089, -0.048, 0.047],
      [0.43, 0.138, -0.095, 0.027, 0.041],
      [0.575, 0.155, -0.107, 0.019, 0.066],
    ],
    0.49,
  )
  shell(
    blade,
    silver,
    [
      [-0.501, 0.009, 0.067, 0.078, -0.039],
      [-0.169, 0.063, 0.043, 0.092, -0.011],
      [0.138, 0.094, 0.024, 0.083, 0.036],
      [0.487, 0.121, 0.001, 0.056, 0.124],
      [0.714, 0.026, 0.09, 0.117, 0.257],
    ],
    0.46,
  )
  shell(
    blade,
    petrol,
    [
      [-0.143, 0.014, 0.065, 0.084, 0.039],
      [0.176, 0.038, 0.057, 0.091, 0.103],
      [0.455, 0.037, 0.03, 0.068, 0.204],
      [0.691, 0.008, 0.104, 0.12, 0.273],
    ],
    0.45,
  )
  shell(
    blade,
    cobalt,
    [
      [0.005, 0.011, 0.017, 0.038, 0.066],
      [0.344, 0.048, -0.034, 0.037, 0.176],
      [0.655, 0.039, 0.064, 0.112, 0.283],
      [0.793, 0.008, 0.162, 0.177, 0.317],
    ],
    0.5,
  )
  line(
    blade,
    electric,
    [
      [0.016, 0.071, -0.388],
      [0.078, 0.067, -0.031],
      [0.163, 0.043, 0.225],
      [0.23, 0.043, 0.458],
      [0.315, 0.175, 0.792],
    ],
    0.012,
  )
  line(
    blade,
    magenta,
    [
      [0.108, -0.039, 0.102],
      [0.212, -0.071, 0.457],
      [0.248, -0.011, 0.575],
      [0.315, 0.154, 0.771],
    ],
    0.009,
  )
  for (let i = 0; i < 3; i++)
    bar(
      blade,
      graphite,
      [-0.036 + i * 0.018, 0.079 - i * 0.006, 0.091 + i * 0.072],
      [0.052 + i * 0.019, 0.087 - i * 0.005, 0.139 + i * 0.072],
      0.009,
    )
  const exit = mount(pod, new T.Group(), s * 0.063, -0.042, 0.562)
  exit.rotation.z = s * 0.19
  shell(
    exit,
    alloy,
    [
      [-0.107, 0.141, -0.072, 0.067],
      [0.024, 0.166, -0.065, 0.061],
      [0.047, 0.141, -0.052, 0.048],
    ],
    0.43,
  )
  shell(
    exit,
    rubber,
    [
      [0.037, 0.15, -0.059, 0.054],
      [0.062, 0.143, -0.049, 0.043],
    ],
    0.49,
  )
  shell(
    exit,
    ice,
    [
      [0.063, 0.132, -0.034, 0.033],
      [0.076, 0.127, -0.027, 0.026],
    ],
    0.52,
  )
  shell(
    blade,
    graphite,
    [
      [0.078, 0.021, 0.034, 0.067, 0.027],
      [0.282, 0.06, 0.011, 0.07, 0.066],
      [0.498, 0.082, 0.003, 0.053, 0.102],
      [0.569, 0.025, 0.026, 0.073, 0.176],
    ],
    0.32,
  )
  for (let i = 0; i < 6; i++) {
    const z = 0.266 + i * 0.045,
      x = 0.061 + i * 0.011,
      y = 0.073 - i * 0.0038
    bar(blade, i === 0 ? gold : alloy, [x - 0.05, y, z], [x + 0.057, y, z + 0.037], 0.009, 0.0075, 6)
    box(exit, graphite, (i - 2.5) * 0.044, 0, 0.076, 0.006, 0.052, 0.014)
  }
  line(
    blade,
    graphite,
    [
      [0.004, 0.076, -0.278],
      [0.044, 0.078, -0.125],
      [0.093, 0.085, 0.118],
      [0.141, 0.072, 0.281],
    ],
    0.006,
  )
  line(
    blade,
    cobalt,
    [
      [0.104, -0.018, 0.337],
      [0.181, -0.008, 0.493],
      [0.241, 0.048, 0.63],
      [0.303, 0.128, 0.744],
    ],
    0.017,
  )
  const burn = exhaust(exit, [0, 0, 0.074], 0.129, 0.051, 1.22, s)
  return (p, t) => {
    const { aileron, elevator } = p.surfaces
    pod.rotation.x = 0.165 * elevator - 0.211 * s * aileron
    pod.rotation.z = s * 0.163 + 0.39 * aileron
    exit.rotation.x = 0.178 + 0.29 * (1 - p.throttle)
    burn(p, t, 0.18 * s * aileron)
  }
}

export function bike(g) {
  chassis(g)
  const dash = fairings(g)
  const pose = racer(g)
  const drives = sides.map((s) => foil(g, s))
  const gear = mount(g, new T.Group())
  gear.name = 'VX-03 landing pads'
  for (const s of sides) {
    for (const z of [-0.402, 0.295])
      bar(gear, graphite, [s * 0.099, -0.073, z], [s * 0.273, -0.611, z + 0.098], 0.021)
    bar(gear, rubber, [s * 0.273, -0.618, -0.434], [s * 0.273, -0.618, 0.467], 0.032)
    bar(gear, alloy, [s * 0.273, -0.618, -0.434], [s * 0.273, -0.573, -0.57], 0.031, 0.017)
  }
  batch(g)
  pose({ surfaces: { aileron: 0, rudder: 0 }, throttle: 0.65 })
  dress(g)
  return (p, dt, t) => {
    pose(p)
    dash(p.throttle)
    const deployed = p.speed < 6 || (onRunway(p.x, p.z) && p.y < runway.y + 5)
    gear.scale.y = p.grounded ? 1 : damp(gear.scale.y, deployed ? 1 : 0.06, 11, dt)
    gear.visible = gear.scale.y > 0.092
    for (const animate of drives) animate(p, t)
  }
}
