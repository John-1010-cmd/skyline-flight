import * as T from 'three'
import { attitude } from './aerobatics.js'
import { makeAirplane } from './airplane.js'
import { profile } from './fleet.js'
import { runway, damp } from './flight.js'

import { mount, part } from './model-parts.js'
import { jet } from './jet.js'
import { pack } from './jetpack.js'
import { bike } from './hoverbike.js'
import { helicopter } from './helicopter.js'

const builders = { pack, bike, heli: helicopter, jet }
export function makeVehicle(parent, kind) {
  const plane = mount(parent, new T.Group())
  plane.name = kind
  const animate = builders[kind](plane),
    wingPos = [new T.Vector3(), new T.Vector3()]
  const shadow = part(
    parent,
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ color: 0x07182b, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  return {
    plane,
    shadow,
    wingPos,
    update(p, dt, t, first, floor) {
      const f = profile(p)
      plane.position.set(p.x, p.y, p.z)
      plane.visible = !first
      attitude(p, plane.quaternion)
      animate(p, dt, t)
      plane.updateMatrixWorld()
      for (let i = 0; i < 2; i++)
        wingPos[i].set((i ? 1 : -1) * f.reach, 0, kind === 'jet' ? 3.15 : 0).applyMatrix4(plane.matrixWorld)
      const height = p.y - floor
      shadow.visible = !!shadow.material.map && height > 0 && height < 40
      if (shadow.visible) {
        const span = f.boom * 0.94
        shadow.scale.set(
          span * (1 - 0.69 * Math.sin(p.bank) ** 2),
          span * (1 - 0.59 * Math.sin(p.pitch) ** 2),
          1,
        )
        shadow.material.opacity = 0.425 * (1 - height / 40)
        shadow.position.set(p.x + 0.58 * height, floor + 0.15, p.z - 0.38 * height)
        shadow.rotation.z = -p.heading
      }
    },
  }
}
export function hangar(scene, loadShadow) {
  const models = new Map()
  let current
  return (p, dt, t, first, floor) => {
    if (current?.kind !== p.kind) {
      if (current) current.root.visible = false
      if (!models.has(p.kind)) {
        const root = mount(scene, new T.Group())
        const model = p.kind === 'sport' ? makeAirplane(root) : makeVehicle(root, p.kind)
        if (model.shadow && loadShadow) model.shadow.material.map = loadShadow(p.kind)
        // Lazy models are created after portraitLens has assigned the foreground layer.
        root.traverse((node) => node.layers.enable(2))
        models.set(p.kind, { kind: p.kind, root, model })
      }
      current = models.get(p.kind)
      current.root.visible = true
    }
    current.model.update(p, dt, t, first, floor)
    return current.model
  }
}
