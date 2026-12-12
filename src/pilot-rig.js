import * as T from 'three'
import { finishUVs } from './finishes.js'
import { carvings } from './sculpt-data.js'
import { shadeAssembly } from './costume-shading.js'

// Hard components stay on the joint that carries them. The clothes cross
// the joints, with an overlap centred on each anatomical landmark.
export function joint(parent, label, x = 0, y = 0, z = 0) {
  const node = new T.Bone()
  node.name = label
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

export function patterns(node) {
  return node.children.filter((child) => child.userData.pattern)
}

export function cloth(mesh, label, previous, current, next, low = 0, high = 1) {
  mesh.name = label
  mesh.userData.sewing = { previous, current, next, low, high }
}

function contour(mesh) {
  const { position, normal } = mesh.geometry.attributes
  const { columns } = mesh.userData.pattern
  const data = carvings[mesh.name]
  if (!data || globalThis.SKYLINE_EXPORT_PATTERNS) return
  const raw = atob(data)
  if (raw.length !== position.count) throw new Error('Rebake costume panel ' + mesh.name)
  const p = new T.Vector3(),
    n = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    p.addScaledVector(n, (raw.charCodeAt(i) - 128) * 0.0001)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  mesh.geometry.computeVertexNormals()
  for (let i = 0; i < position.count; i += columns) {
    const end = i + columns - 1
    n.fromBufferAttribute(normal, i).add(p.fromBufferAttribute(normal, end)).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    normal.setXYZ(end, n.x, n.y, n.z)
  }
}

export function dress(root) {
  const bones = [],
    panels = []
  root.updateMatrixWorld(true)
  root.traverse((node) => {
    if (node.isBone) bones.push(node)
    if (node.userData.sewing) {
      contour(node)
      panels.push(node)
    }
  })
  finishUVs(root, 0.96)
  shadeAssembly(root)
  const skeleton = new T.Skeleton(bones)
  for (const panel of panels) {
    const { previous, current, next, low, high } = panel.userData.sewing
    const { columns, stations } = panel.userData.pattern
    const geo = panel.geometry
    const count = geo.attributes.position.count
    const index = new Uint16Array(count * 4),
      weight = new Float32Array(count * 4)
    const indices = [current, previous || current, next || current].map((node) => bones.indexOf(node))
    if (indices.some((i) => i < 0)) throw new Error('Unbound garment ' + panel.name)
    for (let i = 0; i < count; i++) {
      const u = stations[Math.floor(i / columns)]
      const a = previous ? 1 - T.MathUtils.smoothstep(u, low - 0.21, low + 0.21) : 0
      const b = next ? T.MathUtils.smoothstep(u, high - 0.2, high + 0.2) : 0
      index.set(indices, 4 * i)
      weight[4 * i] = 1 - a - b
      weight[4 * i + 1] = a
      weight[4 * i + 2] = b
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(index, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4))
    // Bake each panel's rest transform once. Animated bones, not the part's
    // old rigid transform, now move it in the pilot's shared bind space.
    geo.applyMatrix4(panel.matrixWorld)
    const mesh = new T.SkinnedMesh(geo, panel.material)
    mesh.name = panel.name
    mesh.userData.pattern = panel.userData.pattern
    mesh.bind(skeleton, new T.Matrix4())
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.5)
    panel.removeFromParent()
    root.add(mesh)
  }
}
