import * as T from 'three'
import { heightAt, smooth } from './terrain.js'
import { contactShadows } from './contact.js'

const habitats = [
  [-635, -545],
  [666, -809],
  [1049, -38],
]
export function inGlade(x, z) {
  return habitats.some(([cx, cz]) => Math.abs(x - cx) < 18 && Math.abs(z - cz) < 7)
}
const brown = 0xb16a35,
  cream = 0xffedca,
  hoof = 0x3e2b23
const bone = new T.SphereGeometry(1, 8, 6)
const material = new T.MeshLambertMaterial({ flatShading: true })
function blob(parent, color, x, y, z, w, h, d, tilt = 0) {
  const obj = new T.Mesh(bone, material)
  obj.position.set(x, y, z)
  obj.rotation.z = tilt
  obj.scale.set(w, h, d)
  obj.userData.tone = color
  parent.add(obj)
  return obj
}
// One instance buffer for all articulated parts. Distant or inactive groups cost no draw calls.
export function wildlife(scene) {
  const capacity = 340
  // Use screen-door transparency for the brief entry/exit, so passing deer
  // keep their hooves on the ground and opaque parts still occlude each other.
  const geometry = bone.clone()
  const coverage = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  coverage.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('coverage', coverage)
  const fur = material.clone()
  fur.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float coverage; varying float presence;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n presence=coverage;')
    shader.fragmentShader =
      'varying float presence;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        'if(presence<1. && presence<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;',
      )
  }
  const pieces = new T.InstancedMesh(geometry, fur, capacity)
  pieces.name = 'Wildlife · meadow and lake'
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage)
  pieces.frustumCulled = false
  pieces.count = 0
  scene.add(pieces)
  const shadows = contactShadows(scene, habitats.length * 3)
  const color = new T.Color()
  function submit(root, opacity) {
    if (opacity <= 0) return
    root.updateMatrixWorld()
    root.traverse((o) => {
      if (!o.isMesh) return
      pieces.setMatrixAt(pieces.count, o.matrixWorld)
      coverage.setX(pieces.count, opacity)
      pieces.setColorAt(pieces.count++, color.set(o.userData.tone))
    })
  }
  const groups = []
  function deer(site, i) {
    const body = new T.Group(),
      head = new T.Group(),
      legs = []
    const fur = i === 0 ? 0x90522e : brown
    blob(body, fur, 0, 0.899, 0, 0.709, 0.322, 0.267)
    blob(body, cream, -0.536, 0.992, 0, 0.158, 0.211, 0.205)
    blob(body, cream, -0.681, 1.079, 0, 0.16, 0.083, 0.078, 0.38)
    head.position.set(0.424, 1.016, 0)
    body.add(head)
    blob(head, fur, 0.171, 0.236, 0, 0.167, 0.422, 0.162, -0.52)
    blob(head, fur, 0.398, 0.559, 0, 0.251, 0.163, 0.148, -0.133)
    blob(head, cream, 0.548, 0.488, 0, 0.148, 0.099, 0.101, -0.215)
    blob(head, hoof, 0.671, 0.491, 0, 0.055, 0.045, 0.081)
    for (const s of [-1, 1]) {
      blob(head, hoof, 0.466, 0.603, 0.137 * s, 0.031, 0.034, 0.019)
      blob(head, fur, 0.238, 0.709, 0.121 * s, 0.064, 0.164, 0.05, 0.81)
      if (i === 0) {
        blob(head, hoof, 0.364, 0.87, 0.11 * s, 0.021, 0.244, 0.021, 0.31)
        blob(head, hoof, 0.408, 0.92, 0.11 * s, 0.016, 0.127, 0.017, -0.69)
        blob(head, hoof, 0.268, 1.017, 0.11 * s, 0.014, 0.091, 0.011, 0.92)
      }
      for (const side of [-1, 1]) {
        const hip = new T.Group()
        hip.position.set(side * 0.441, 0.83, s * 0.15)
        body.add(hip)
        blob(hip, fur, 0, -0.144, 0, 0.104, 0.282, 0.097)
        blob(hip, fur, -0.022, -0.545, 0, 0.052, 0.257, 0.044, -0.08)
        blob(hip, hoof, -0.026, -0.796, 0, 0.067, 0.058, 0.053)
        legs.push({ hip, sign: s * side })
      }
    }
    const [cx, cz] = habitats[site]
    return (t, view) => {
      const u = (t + site * 21 + 9) % 79
      if (u > 34 || Math.hypot(view.x - cx, view.z - cz) > 500) return
      const x = cx + (u - 17) * 0.57 - i * 2.42,
        z = cz + Math.sin(t * 0.26 + i) * 1.55 + i * 0.92
      const ground = heightAt(x, z)
      const reach = Math.hypot(view.x - x, view.y - ground, view.z - z)
      const grazing = reach > 55 ? smooth(0.18, 0.83, Math.sin(0.56 * t + i * 1.57)) : 0
      const size = i === 0 ? 1.12 : i === 1 ? 0.97 : 0.73
      const yaw = -0.35 * Math.cos(t * 0.26 + i),
        cs = Math.cos(yaw),
        sn = Math.sin(yaw)
      const rise = heightAt(x + 0.5 * cs, z - 0.5 * sn) - heightAt(x - 0.5 * cs, z + 0.5 * sn)
      const cross = heightAt(x + 0.5 * sn, z + 0.5 * cs) - heightAt(x - 0.5 * sn, z - 0.5 * cs)
      body.position.set(x, ground, z)
      body.rotation.set(-Math.atan(cross), yaw, Math.atan(rise), 'YXZ')
      body.scale.setScalar(size)
      const fade = smooth(0, 3, u) * smooth(0, 3, 34 - u)
      if (fade > 0.01)
        shadows.place(x, ground, z, cs, sn, size * 1.19 * fade, size * 0.54 * fade, rise, cross)
      head.rotation.z = -1.74 * grazing + 0.067 * Math.sin(t * 2 + i)
      head.rotation.y = 0.34 * Math.sin(0.72 * t + i)
      for (const { hip, sign } of legs) hip.rotation.z = sign * 0.29 * Math.sin(t * 4 + i)
      submit(body, fade)
    }
  }
  for (let site = 0; site < habitats.length; site++) for (let i = 0; i < 3; i++) groups.push(deer(site, i))

  function bird(i, eagle, low = false) {
    const root = new T.Group()
    const feathers = eagle ? 0x593517 : 0xf3f5eb
    blob(root, feathers, 0, 0, 0, 0.322, 0.094, 0.116)
    blob(root, 0xfbf4df, 0.216, 0.119, 0, 0.115, 0.099, 0.091)
    blob(root, 0xff9531, 0.34, 0.114, 0, 0.091, 0.032, 0.032)
    blob(root, feathers, -0.281, 0.033, 0, 0.182, 0.044, 0.143, -0.15)
    const wings = [-1, 1].map((s) => {
      const arm = new T.Group(),
        tip = new T.Group()
      root.add(arm)
      arm.add(tip)
      tip.position.z = 0.488 * s
      blob(arm, feathers, 0.015, 0, 0.295 * s, 0.17, 0.053, 0.337)
      blob(tip, feathers, -0.025, 0.004, 0.159 * s, 0.127, 0.032, 0.249)
      const end = blob(tip, 0x2c3943, -0.105, 0, 0.344 * s, 0.101, 0.02, 0.225)
      end.rotation.y = -0.37 * s
      return { arm, tip, s }
    })
    return (t, view) => {
      // Stagger the two lake crossings independently of the camera altitude.
      const u = eagle ? (t + 15) % 83 : (t + (low ? 18 : 5)) % 58
      if (u > (eagle ? 39 : 27)) return
      const x = eagle ? 1940 + 124 * Math.cos(u * 0.207 + i) : (u - 13) * 15 - i * 3.48
      const z = eagle
        ? -6420 + 93 * Math.sin(u * 0.207 + i)
        : (low ? -339 : -436) + (i % 2 ? 1 : -1) * (i + 1) * 3.57 + Math.sin(t * 0.431) * 9
      const y = (eagle ? 1540 : low ? 10 : 202) + Math.sin(t * 0.632 + i) * 1.54 + i * 0.84
      if (Math.hypot(view.x - x, view.z - z, view.y - y) > 670) return
      const flap =
        (eagle ? 0.09 : 0.57) * Math.sin(4.6 * t + i * 1.57) * smooth(-0.93, 0.16, Math.sin(t * 0.83 + i))
      const fade = Math.min(1, u * 0.55, ((eagle ? 39 : 27) - u) * 0.6)
      root.position.set(x, y, z)
      root.scale.setScalar(eagle ? 1.65 : 0.91 + i * 0.029)
      root.rotation.set(
        eagle ? -0.41 : -0.11 * Math.sin(t + i),
        eagle ? -u * 0.207 - i - Math.PI / 2 : -0.07,
        0.052 * Math.cos(t + i),
        'YXZ',
      )
      for (const { arm, tip, s } of wings) {
        arm.rotation.x = -s * (0.19 + flap)
        tip.rotation.x = s * (0.327 + flap * 0.3 + 0.19 * Math.sin(4.6 * t + i * 1.57 + 0.53))
      }
      submit(root, fade)
    }
  }
  for (let i = 0; i < 7; i++) groups.push(bird(i, false), bird(i, false, true))
  for (let i = 0; i < 2; i++) groups.push(bird(i, true))
  return (t, view) => {
    pieces.count = 0
    shadows.reset()
    if (view) for (const animate of groups) animate(t, view)
    shadows.finish()
    pieces.visible = pieces.count > 0
    if (pieces.visible) {
      coverage.needsUpdate = true
      pieces.instanceMatrix.needsUpdate = true
      pieces.instanceColor.needsUpdate = true
    }
  }
}
