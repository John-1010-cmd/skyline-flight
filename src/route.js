import * as T from 'three'
import { gates, clamp } from './flight.js'

function gateModel(gate) {
  const group = new T.Group()
  group.position.set(gate.x, gate.y, gate.z)
  group.rotation.y = -gate.heading
  group.scale.setScalar(gate.r)
  const material = (color, opacity = 1) =>
    new T.MeshBasicMaterial({
      color,
      opacity,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    })
  const orange = material(0xff8212),
    white = material(0xfffdf1),
    yellow = material(0xffdb55)
  function tube(r, t, m, offset = 0, len = Math.PI * 2, z = 0) {
    const geo = new T.TorusGeometry(r, t, 7, Math.max(6, Math.ceil((96 * len) / 6.28)), len)
    const mesh = new T.Mesh(geo, m)
    mesh.rotation.z = offset
    mesh.position.z = z
    mesh.renderOrder = 3 + (m === white ? 2 : m === yellow ? 1 : 0)
    group.add(mesh)
  }
  tube(1, 0.046, orange)
  tube(0.962, 0.012, yellow, 0, Math.PI * 2, 0.032)
  tube(1.043, 0.007, yellow)
  for (let i = 0; i < 12; i++) tube(1, 0.047, white, ((i - 0.13) * Math.PI) / 6, 0.136, 0.003)
  const glow = new T.Mesh(
    new T.PlaneGeometry(2.6, 2.6),
    new T.ShaderMaterial({
      uniforms: { intensity: { value: 1 } },
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying vec2 point;
    void main(){ point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 point;
    uniform float intensity;
    void main(){
      float r=length(point);
      float a=exp(-abs(r-1.)*17.)*.6 + (1.-smoothstep(.0,.96,r))*.088;
      gl_FragColor=vec4(1.,.59,.12,a*intensity);
    }`,
    }),
  )
  glow.renderOrder = 2
  group.add(glow)
  return { group, orange, white, yellow, glow }
}

export function route(scene) {
  const rings = gates.map(gateModel)
  rings.forEach((r) => scene.add(r.group))
  const sparks = new T.Group()
  scene.add(sparks)
  const sparkMat = new T.MeshBasicMaterial({ color: 0xffdd60, transparent: true, side: T.DoubleSide })
  const shard = new T.PlaneGeometry(1.1, 3.8)
  for (let i = 0; i < 48; i++) {
    const m = new T.Mesh(shard, sparkMat)
    sparks.add(m)
  }
  let flash = -1
  return (p, active, t, pass = false) => {
    if (pass) {
      flash = t
      const g = gates[p.next - 1]
      sparks.position.set(g.x, g.y, g.z)
      sparks.rotation.y = -g.heading
    }
    const age = t - flash
    sparks.visible = flash >= 0 && age < 1
    if (sparks.visible) {
      sparkMat.opacity = 1 - age
      sparks.children.forEach((m, i) => {
        const a = i * 2.4,
          r = 6 + (age * 36 + 6) * (1 + Math.sin(i * 0.43) * 0.4)
        m.position.set(r * Math.cos(a), r * Math.sin(a) - age * 6, -age * 50 - 15)
        m.rotation.set(a + age * 4, age * 6, a)
      })
    }
    rings.forEach((ring, i) => {
      const ahead = i - p.next
      ring.group.visible = active && ahead >= 0 && ahead < 3
      if (!ring.group.visible) return
      const opacity = [1, 0.82, 0.53][ahead]
      ring.orange.opacity = opacity
      ring.yellow.opacity = opacity
      ring.white.opacity = opacity
      ring.glow.material.uniforms.intensity.value = ahead === 0 ? 1.05 + Math.sin(t * 2.8) * 0.23 : 0.42
    })
  }
}

// Short world-space ribbons keep the curve of a turn instead of swinging with the camera.
export function trails(scene) {
  const count = 46
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { alpha: { value: 0.25 } },
    vertexShader: `varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float alpha;
    void main(){float k=1.-abs(vUv.x*2.-1.);gl_FragColor=vec4(.92,.98,1.,k*alpha*(1.-vUv.y));}`,
  })
  const ribbons = [-1, 1].map((side) => {
    const geo = new T.BufferGeometry(),
      idx = [],
      uv = []
    const pos = new T.BufferAttribute(new Float32Array(count * 6), 3)
    for (let i = 0; i < count; i++) {
      const j = i * 2
      if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
      uv.push(0, i / (count - 1), 1, i / (count - 1))
    }
    geo.setIndex(idx)
    geo.setAttribute('position', pos)
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    const mesh = new T.Mesh(geo, material)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { side, mesh, pos, history: [] }
  })
  const cross = new T.Vector3(),
    dir = new T.Vector3(),
    eye = new T.Vector3()
  let sinceSample = 0
  return (p, tips, dt, ready, hidden, camera) => {
    sinceSample += dt
    const sample = sinceSample > 0.013
    if (sample) sinceSample = 0
    material.uniforms.alpha.value = clamp(
      p.orientation?.trick ? 0.78 : 0.24 + Math.abs(p.bank) * 0.37,
      0.18,
      0.65,
    )
    ribbons.forEach(({ side, mesh, pos, history }, index) => {
      mesh.visible = !hidden && !p.grounded && p.speed > 25
      const tip = tips[index]
      if (ready || !history.length || tip.distanceTo(history[0]) > 20) {
        history.length = 0
        for (let i = 0; i < count; i++)
          history.push(new T.Vector3(tip.x + side * i * 0.013, tip.y - 0.006 * i, tip.z + i * 0.42))
      } else if (sample) history.unshift(history.pop().copy(tip))
      for (let i = 0; i < count; i++) {
        const h = i === 0 ? tip : history[i],
          r = 0.022 + 0.005 * i
        dir.subVectors(history[Math.min(count - 1, i + 1)], i < 2 ? tip : history[i - 1])
        eye.subVectors(camera.position, h)
        cross
          .crossVectors(dir, eye)
          .normalize()
          .multiplyScalar(r * (p.orientation?.trick ? 2.5 : 1))
        pos.setXYZ(i * 2, h.x - cross.x, h.y - cross.y, h.z - cross.z)
        pos.setXYZ(i * 2 + 1, h.x + cross.x, h.y + cross.y, h.z + cross.z)
      }
      pos.needsUpdate = true
    })
  }
}
