import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { makeVehicle } from '../src/vehicles.js'
import { attitude } from '../src/aerobatics.js'
import { types } from '../src/fleet.js'
import { filmCamera, previewPose, showcasePose } from '../src/cinema.js'
import { turntablePose, inspectionZoom } from '../src/turntable.js'
import { carvings } from '../src/sculpt-data.js'

for (const kind of ['pack', 'bike']) {
  test(kind + ' 的雕刻数据与蒙皮顶点一一对应，衣袖随骨骼变形', () => {
    const p = previewPose(kind)
    const model = makeVehicle(new Group(), kind)
    const panels = model.plane.children.filter((n) => n.isSkinnedMesh)
    assert.equal(panels.length, 11)
    const { skeleton } = panels[0]
    assert.equal(skeleton.bones.length, 15)
    for (const panel of panels) {
      assert.equal(panel.skeleton, skeleton)
      const { position, skinWeight, skinIndex, uv } = panel.geometry.attributes
      const offsets = Buffer.from(carvings[panel.name], 'base64')
      assert.equal(offsets.length, position.count)
      assert.ok(offsets.some((d) => d !== 128))
      assert.equal(uv.count, position.count)
      assert.equal(skinWeight.count, position.count)
      assert.ok(panel.material.normalMap.image.width >= 1024 && panel.material.roughnessMap)
      let overlap = 0
      for (let i = 0; i < position.count; i++) {
        const w = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i)
        assert.ok(Math.abs(w - 1) < 1e-6)
        for (let j = 0; j < 3; j++) {
          assert.ok(skinIndex.getComponent(i, j) < skeleton.bones.length)
          assert.ok(skinWeight.getComponent(i, j) >= 0)
        }
        if (skinWeight.getX(i) > 0.05 && skinWeight.getX(i) < 0.95) overlap++
      }
      assert.ok(overlap > 0, panel.name)
    }
    model.update(p, 1, 0.3, false, 0)
    const sleeve = panels.find((o) => o.name.endsWith('sleeve 1'))
    const middle = Math.floor(sleeve.geometry.attributes.position.count / 2)
    const before = sleeve.getVertexPosition(middle, new Vector3())
    p.throttle = 0.95
    Object.assign(p.surfaces, { aileron: 0.71, elevator: 0.32 })
    model.update(p, 1, 0.6, false, 0)
    const displacement = before.distanceTo(sleeve.getVertexPosition(middle, new Vector3()))
    assert.ok(displacement > 0.01 && displacement < 0.22)
  })
}

test('VX-03 压弯时肩膀贴合躯干，手腕仍在握把上，仪表随油门变化', () => {
  const p = previewPose('bike'),
    model = makeVehicle(new Group(), 'bike')
  const find = (name) => model.plane.getObjectByName('VX-03 ' + name)
  const torso = find('rider'),
    local = (x) => new Vector3(...x).applyMatrix4(model.plane.matrixWorld)
  for (const roll of [-0.6, 0, 0.6]) {
    p.surfaces.aileron = roll
    p.throttle = roll < 0 ? 0.1 : 1
    model.update(p, 1, 2, false, 0)
    assert.equal(find('tachometer 8').visible, roll >= 0)
    for (const s of [-1, 1]) {
      const shoulder = new Vector3(s * 0.175, 0.308, -0.36).applyMatrix4(torso.matrixWorld)
      assert.ok(shoulder.distanceTo(find('upper ' + s).getWorldPosition(new Vector3())) < 1e-6)
      const grip = local([s * 0.306, 0.352, -0.687])
      assert.ok(grip.distanceTo(find('hand ' + s).getWorldPosition(new Vector3())) < 1e-6)
    }
  }
})

test('FX-09 两束体积尾焰在收油后熄灭，加速时独立脉动并随油门延伸', () => {
  const p = previewPose('jet'),
    model = makeVehicle(new Group(), 'jet')
  const flames = ['left', 'right'].map((k) => model.plane.getObjectByName('FX-09 ' + k + ' plume'))
  p.throttle = 0
  model.update(p, 1, 0, false, 0)
  assert.ok(flames.every((f) => !f.visible))
  p.throttle = 0.36
  model.update(p, 0.016, 0.5, false, 0)
  const lengths = flames.map((f) => f.scale.z)
  p.throttle = 1
  model.update(p, 0.016, 1, false, 0)
  for (const [i, fire] of flames.entries()) {
    assert.ok(fire.visible && fire.material.isShaderMaterial && !fire.material.depthWrite)
    assert.equal(fire.material.uniforms.throttle.value, 1)
    assert.equal(fire.material.uniforms.seconds.value, 1)
    assert.ok(fire.scale.z > 7.6 && fire.scale.z > lengths[i] * 2.6)
  }
  assert.notEqual(flames[0].material.uniforms.phase.value, flames[1].material.uniforms.phase.value)
})

test('H-62 机身迷彩有完整的表面贴图，旋翼拖影随负载和接地状态变化', () => {
  const p = previewPose('heli'),
    model = makeVehicle(new Group(), 'heli')
  const coat = model.plane.getObjectByName('H-62 camouflage')
  for (const layer of ['map', 'normalMap', 'roughnessMap', 'metalnessMap'])
    assert.equal(coat.material[layer].image.width, 1024)
  assert.equal(coat.geometry.attributes.uv.count, coat.geometry.attributes.position.count)
  const trail = model.plane.getObjectByName('H-62 blade trails')
  model.update(p, 0.1, 0.4, false, 0)
  const { angle, load } = trail.material.uniforms
  const old = [angle.value, load.value]
  p.surfaces.collective = 0.9
  model.update(p, 0.1, 0.5, false, 0)
  assert.ok(trail.visible && angle.value !== old[0] && load.value > old[1])
  p.grounded = true
  model.update(p, 0.1, 0.6, false, 0)
  assert.ok(!trail.visible)
})

test('全机型展台可连续绕转整周，复位后还原选机镜头和原始姿态', () => {
  for (const kind of types) {
    const p = previewPose(kind),
      pose = turntablePose(),
      cam = new PerspectiveCamera(53, 16 / 9, 0.1, 25000)
    showcasePose(p, 3)
    filmCamera(cam, p, 'home', 3, 0.016)
    const original = cam.projectionMatrix.clone()
    const heading = attitude(p, new Quaternion())
    pose.reset(true, inspectionZoom(kind, cam.aspect))
    pose.turn(0.25, 0)
    pose.frame(cam, p, 0.016)
    assert.ok(Math.abs(heading.angleTo(p.orientation.body) - Math.PI / 2) < 1e-6)
    pose.turn(0.75, 0)
    pose.frame(cam, p, 0.016)
    assert.ok(heading.angleTo(p.orientation.body) < 1e-6)
    const center = new Vector3(p.x, p.y, p.z).project(cam)
    assert.ok(Math.abs(center.x) < 0.001 && Math.abs(center.y) < 0.1)
    pose.state.spin = true
    pose.frame(cam, p, 1)
    assert.ok(heading.angleTo(p.orientation.body) > 0.4)
    pose.turn(-1.25, 0.25)
    assert.equal(pose.state.spin, false)
    pose.reset()
    filmCamera(cam, p, 'home', 3, 0.016)
    pose.frame(cam, p, 0.016)
    assert.equal(p.orientation, null)
    assert.ok(cam.projectionMatrix.equals(original))
  }
})

test('展台以指针为中心缩放，限制拖移范围并清除残留偏移', () => {
  const pose = turntablePose()
  pose.zoom(2, 0.125, -0.1)
  assert.equal(pose.state.x, -0.125)
  assert.equal(pose.state.y, 0.1)
  pose.zoom(100)
  assert.equal(pose.state.zoom, 4.5)
  pose.pan(-100, 100)
  assert.ok(pose.state.x > -2 && pose.state.y < 2)
  pose.zoom(0.001)
  assert.equal(pose.state.zoom, 0.72)
  assert.ok(pose.state.x === 0 && pose.state.y === 0)
  pose.reset()
  assert.ok(!pose.state.active && !pose.state.expanded)
  assert.ok(inspectionZoom('pack', 0.5) > inspectionZoom('pack', 2))
})
