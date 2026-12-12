import { mkdir, writeFile } from 'node:fs/promises'
import * as T from 'three'
import { makeVehicle } from '../src/vehicles.js'

// Export the true rest pose, before displacement, with the exact bind weights.
// The modelling step is optional at build/run time. See README for rebaking.
globalThis.SKYLINE_EXPORT_PATTERNS = true
const collection = {}
for (const kind of ['pack', 'bike']) {
  const { plane } = makeVehicle(new T.Group(), kind)
  plane.updateMatrixWorld(true)
  const skeleton = plane.children.find((o) => o.isSkinnedMesh).skeleton
  const bones = skeleton.bones.map((b) => {
    let parent = b.parent
    while (parent && !parent.isBone) parent = parent.parent
    return {
      name: b.name,
      parent: skeleton.bones.indexOf(parent),
      position: b.getWorldPosition(new T.Vector3()).toArray(),
    }
  })
  const panels = [],
    fixtures = []
  const send = (attr) => Array.from(attr.array, (x) => Math.round(x * 1e6) / 1e6)
  plane.traverseVisible((node) => {
    if (!node.isMesh || node.material.transparent || node.parent.name === 'VX-03 landing pads') return
    const g = node.geometry.clone().applyMatrix4(node.matrixWorld)
    const v = g.attributes
    const o = {
      name: node.name,
      position: send(v.position),
      color: node.material.color.toArray(),
      metallic: node.material.metalness ?? 0,
      roughness: node.material.roughness ?? 0.6,
    }
    if (node.isSkinnedMesh)
      panels.push({
        ...o,
        ...node.userData.pattern,
        normal: send(v.normal),
        joints: send(v.skinIndex),
        weights: send(v.skinWeight),
      })
    else {
      let parent = node.parent
      while (parent && !parent.isBone) parent = parent.parent
      fixtures.push({
        ...o,
        index: g.index ? Array.from(g.index.array) : null,
        bone: skeleton.bones.indexOf(parent),
      })
    }
  })
  collection[kind] = { bones, panels, fixtures }
}
await mkdir('dist/art', { recursive: true })
await writeFile('dist/art/patterns.json', JSON.stringify(collection))
