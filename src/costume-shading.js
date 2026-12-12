import { BufferAttribute, Matrix3, Vector3 } from 'three'

// Local ambient occlusion for assemblies and clothing. Bake it once, in a neutral
// pose, so it travels with the fabric and doesn't require screen-space passes.
// A small 3D grid records surface coverage. Sampling the blurred coverage
// just outside each vertex shades folds, collar seams and overlapping layers.
export function shadeAssembly(root, scale = 44, strength = 1) {
  root.updateMatrixWorld(true)
  const size = 104,
    row = size * size,
    center = size / 2
  const field = new Float32Array(size * row)
  const point = new Vector3(),
    normal = new Vector3(),
    transform = new Matrix3()
  const meshes = []
  root.traverse((node) => {
    if (!node.isMesh || !node.material.isMeshStandardMaterial || node.material.transparent) return
    const geometry = node.geometry
    const pos = geometry.attributes.position
    const coords = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld).multiplyScalar(scale).addScalar(center)
      point.toArray(coords, 3 * i)
    }
    const idx = geometry.index?.array
    const count = idx?.length ?? pos.count
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (idx ? idx[i] : i),
        b = 3 * (idx ? idx[i + 1] : i + 1),
        c = 3 * (idx ? idx[i + 2] : i + 2)
      const x = coords[a],
        y = coords[a + 1],
        z = coords[a + 2]
      const dx = coords[b] - x,
        dy = coords[b + 1] - y,
        dz = coords[b + 2] - z
      const ex = coords[c] - x,
        ey = coords[c + 1] - y,
        ez = coords[c + 2] - z
      const n =
        Math.ceil(
          Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz), Math.abs(ex), Math.abs(ey), Math.abs(ez)) * 1.35,
        ) || 1
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          const px = Math.round(x + (dx * j + ex * k) / n),
            py = Math.round(y + (dy * j + ey * k) / n),
            pz = Math.round(z + (dz * j + ez * k) / n)
          if (px > 0 && px < size - 1 && py > 0 && py < size - 1 && pz > 0 && pz < size - 1)
            field[px + py * size + pz * row] = 1
        }
    }
    meshes.push({ node, coords })
  })
  // Two short separable filters avoid stair steps at grazing angles.
  const temp = new Float32Array(field.length)
  for (const d of [1, size, row]) {
    for (let i = d; i < field.length - d; i++) temp[i] = 0.25 * (field[i - d] + 2 * field[i] + field[i + d])
    for (let i = d; i < field.length - d; i++) field[i] = 0.25 * (temp[i - d] + 2 * temp[i] + temp[i + d])
  }
  function sample(x, y, z) {
    const i = Math.trunc(x),
      j = Math.trunc(y),
      k = Math.trunc(z)
    if (i < 0 || j < 0 || k < 0 || i >= size - 1 || j >= size - 1 || k >= size - 1) return 0
    const a = x - i,
      b = y - j,
      c = z - k,
      id = i + j * size + k * row
    const along = (p) => field[p] * (1 - a) + field[p + 1] * a
    return (
      ((1 - b) * along(id) + b * along(id + size)) * (1 - c) +
      ((1 - b) * along(id + row) + b * along(id + row + size)) * c
    )
  }
  for (const { node, coords } of meshes) {
    // Primitive geometry can be shared with other parts of the fleet.
    if (node.geometry.index || node.geometry.type !== 'BufferGeometry') node.geometry = node.geometry.clone()
    const normals = node.geometry.attributes.normal,
      colors = new Uint8Array(coords.length)
    transform.getNormalMatrix(node.matrixWorld)
    for (let i = 0; i < normals.count; i++) {
      normal.fromBufferAttribute(normals, i).applyNormalMatrix(transform)
      const x = coords[i * 3],
        y = coords[i * 3 + 1],
        z = coords[i * 3 + 2]
      const near = sample(x + normal.x * 1.95, y + normal.y * 1.95, z + normal.z * 1.95)
      const far = sample(x + normal.x * 3.78, y + normal.y * 3.78, z + normal.z * 3.78)
      const occlusion = strength * Math.min(0.82, Math.max(0, (near - 0.094) * 1.36 + far * 0.84))
      colors[3 * i] = 255 * (1 - occlusion)
      colors[3 * i + 1] = 255 * (1 - 0.967 * occlusion)
      colors[3 * i + 2] = 255 * (1 - 0.9 * occlusion)
    }
    node.geometry.setAttribute('color', new BufferAttribute(colors, 3, true))
    node.material.vertexColors = true
  }
}
