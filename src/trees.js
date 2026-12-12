import * as T from 'three'
import { randomStream } from './terrain.js'

// Heights are normalized. Both levels use the same species silhouette and palette.
const species = [
  { name: 'Spruce', low: 0x104636, high: 0x549752, bark: 0x674932, radius: 0.244 },
  { name: 'Silver fir', low: 0x123f40, high: 0x5f9881, bark: 0x745541, radius: 0.195 },
  { name: 'Oak', low: 0x346139, high: 0xa0bd43, bark: 0x65442b, radius: 0.38 },
  { name: 'Birch', low: 0x637d31, high: 0xebc64c, bark: 0xc0ac8b, radius: 0.301 },
]
const tau = Math.PI * 2
const ico = new T.IcosahedronGeometry(1, 0).attributes.position
const point = (x, y, z) => new T.Vector3(x, y, z)

export function treeGeometry(kind, detail = true) {
  const def = species[kind],
    random = randomStream(6741 + kind * 227)
  const low = new T.Color(def.low),
    high = new T.Color(def.high),
    bark = new T.Color(def.bark)
  const positions = [],
    colors = []
  function triangle(a, b, c, shade) {
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z)
      colors.push(shade.r, shade.g, shade.b)
    }
  }
  const foliage = (amount, gain = 1) =>
    low
      .clone()
      .lerp(high, T.MathUtils.clamp(amount, 0, 1))
      .multiplyScalar(gain)
  // Tapered timber and forks have their own colour independent of the leaves.
  function stem(a, b, r0, r1, n) {
    const q = new T.Quaternion().setFromUnitVectors(point(0, 1, 0), b.clone().sub(a).normalize())
    const tip = (c, r, i) =>
      point(r * Math.sin((i * tau) / n), 0, r * Math.cos((i * tau) / n))
        .applyQuaternion(q)
        .add(c)
    for (let i = 0; i < n; i++) {
      const shade = bark.clone().multiplyScalar(0.72 + 0.36 * random())
      const p = tip(a, r0, i),
        u = tip(a, r0, i + 1),
        v = tip(b, r1, i + 1),
        w = tip(b, r1, i)
      triangle(p, u, v, shade)
      triangle(p, v, w, shade)
    }
  }
  const conifer = kind < 2
  const lean = kind === 1 ? -0.034 : 0.021
  stem(
    point(0, -0.13, 0),
    point(lean, conifer ? 0.81 : 0.68, 0),
    conifer ? 0.033 : 0.042,
    0.012,
    detail ? 6 : 4,
  )
  if (conifer) {
    // Alternating drooping branch tips make a lobed skirt on each whorl.
    const layers = detail ? (kind === 0 ? 6 : 7) : 3
    for (let j = 0; j < layers; j++) {
      const f = j / (layers - 1),
        y = 0.145 + f * (detail ? 0.635 : 0.521)
      const top = j === layers - 1 ? 1 : Math.min(0.978, y + (detail ? 0.36 : 0.485) - f * 0.113)
      const r = def.radius * (1 - 0.65 * f),
        n = detail ? (j < 3 ? 16 : 12) : 7
      const rim = [],
        twist = j * 1.773
      const apex = point(lean * top, top, 0),
        heart = point(lean * y, y + 0.027, 0)
      for (let i = 0; i < n; i++) {
        const a = twist + (tau * i) / n,
          tip = !detail || i % 2 === 0
        const radius = r * (tip ? 0.9 + 0.21 * random() : 0.49 + 0.26 * random())
        const dy = tip ? -0.062 * random() : 0.04 + 0.065 * random()
        rim.push(point(lean * y + radius * Math.sin(a), y + dy, radius * Math.cos(a)))
      }
      for (let i = 0; i < n; i++) {
        const a = rim[i],
          b = rim[(i + 1) % n]
        triangle(a, b, apex, foliage(0.097 + f * 0.79, 0.77 + 0.36 * random()))
        if (detail) triangle(b, a, heart, foliage(f * 0.46, 0.65))
      }
    }
  } else {
    // Overlapping, irregular leaf clusters. Perturbation depends on position,
    // not face index, so adjacent facets of a crown meet without cracks.
    function cluster(x, y, z, rx, ry, rz, tone, phase) {
      const pts = []
      for (let i = 0; i < ico.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(ico, i)
        const warp = 1 + 0.095 * Math.sin(phase + 6 * v.x + 9 * v.y - 4 * v.z)
        pts.push(point(x + rx * v.x * warp, y + ry * v.y * warp, z + rz * v.z * warp))
        if (pts.length === 3) {
          const h = ((pts[0].y + pts[1].y + pts[2].y) / 3 - y) / ry
          triangle(pts[0], pts[1], pts[2], foliage(tone + 0.27 * h, 0.86 + 0.23 * random()))
          pts.length = 0
        }
      }
    }
    const r = def.radius
    if (detail) {
      const lobes = kind === 2 ? 6 : 5
      for (let i = 0; i < lobes; i++) {
        const a = i * 2.4 + kind
        const offset = r * (0.44 + 0.22 * random())
        const x = offset * Math.sin(a),
          z = offset * Math.cos(a)
        const y = 0.436 + i * 0.037 + random() * 0.091
        stem(point(0.007, 0.19 + i * 0.035, 0), point(x, y, z), 0.019, 0.009, 3)
        cluster(x, y, z, r * 0.589, kind === 2 ? 0.226 : 0.258, r * 0.535, 0.25 + i * 0.067, a)
      }
      cluster(lean, 0.747, 0, r * 0.739, 0.267, r * 0.718, 0.735, 3.17)
    } else {
      cluster(0, 0.568, 0, r * 1.1, 0.344, r, 0.453, 2.1)
      cluster(lean, 0.766, 0, r * 0.74, 0.26, r * 0.72, 0.76, 3.17)
    }
  }
  const g = new T.BufferGeometry()
  g.name = def.name + (detail ? ' · near' : ' · far')
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

export function treeLibrary() {
  const time = { value: 0 }
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.breezeTime = time
    shader.vertexShader =
      'uniform float breezeTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 trunk=instanceMatrix[3].xz;
      float bend=max(position.y-.18,0.);
      float breeze=sin(dot(trunk,vec2(.063,.11))+breezeTime*1.34)
        +.39*sin(dot(trunk,vec2(.17,-.088))+breezeTime*2.07);
      transformed.xz+=bend*bend*breeze*vec2(.023,.014);
    `,
      )
  }
  const models = species.map((_, k) => ({ near: treeGeometry(k, true), far: treeGeometry(k, false) }))
  const cells = []
  function populate(scene, groves, cx, cz) {
    const meshes = []
    for (const [kind, instances] of groves.entries()) {
      if (!instances.length) continue
      const lod = models[kind]
      const mesh = new T.InstancedMesh(lod.near, mat, instances.length)
      mesh.name = species[kind].name
      instances.forEach(([matrix, tint], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, tint)
      })
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius += 4
      scene.add(mesh)
      meshes.push({ mesh, lod })
    }
    cells.push({ meshes, cx, cz, near: true })
  }
  function update(dt, view, range = 1) {
    time.value += dt
    if (!view) return
    for (const group of cells) {
      const dx = Math.max(0, Math.abs(view.x - group.cx) - tile / 2)
      const dz = Math.max(0, Math.abs(view.z - group.cz) - tile / 2)
      const distance = dx * dx + dz * dz + (view.y * 0.67) ** 2
      const near = distance < ((group.near ? 550 : 455) * range) ** 2
      const visible = range === 1 || distance < (5200 * range + (group.visible ? 200 : 0)) ** 2
      if (visible !== group.visible) {
        group.visible = visible
        for (const { mesh } of group.meshes) mesh.visible = visible
      }
      if (near === group.near) continue
      group.near = near
      for (const { mesh, lod } of group.meshes) mesh.geometry = near ? lod.near : lod.far
    }
  }
  return { populate, update }
}

export const tile = 640
