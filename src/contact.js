import * as T from 'three'

// A soft contact patch on the local tangent plane. One draw for a whole group.
export function contactShadows(scene, capacity) {
  const geometry = new T.CircleGeometry(1, 16)
  const rgba = []
  for (let i = 0; i < geometry.attributes.position.count; i++) rgba.push(1, 1, 1, i === 0 ? 0.47 : 0)
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgba, 4))
  const mesh = new T.InstancedMesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0x102434,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    capacity,
  )
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  const matrix = new T.Matrix4()
  return {
    reset() {
      mesh.count = 0
      mesh.visible = false
    },
    place(x, y, z, cs, sn, along, across, rise, sideRise = 0) {
      matrix.set(
        cs * along,
        sn * across,
        0,
        x,
        rise * along,
        sideRise * across,
        1,
        y + 0.021,
        -sn * along,
        cs * across,
        0,
        z,
        0,
        0,
        0,
        1,
      )
      mesh.setMatrixAt(mesh.count++, matrix)
    },
    finish() {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    },
  }
}
