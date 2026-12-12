import * as T from 'three'

// The earthworks, bridge and traffic share the same road coordinates.
export const road = { z: -1410, surface: 75.125, portal: 512, turnaround: 630 }
const { z, surface, portal, turnaround } = road
const xAxis = new T.Vector3(1, 0, 0)

export function approaches({ box, line, rock }) {
  const concrete = 0x9a978d,
    limestone = 0xe6d7b9,
    granite = 0x736f68
  for (const side of [-1, 1]) {
    const block = (s, y, t, w, h, d, paint, r) => box(side * s, surface + y, z + t, w, h, d, paint, r)
    // Continue the deck into the cut and through the hill. The far end of
    // the road and the traffic turnaround are both buried under solid terrain.
    const end = turnaround + 12
    block((535 + end) / 2, -2.5, 0, end - 535, 5, 28, 0x313640)
    for (let j = 0; j < 9; j++) {
      const shade = new T.Color(0x666d76).multiplyScalar((1 - j / 9) ** 2 * 0.88 + 0.045)
      block(portal + 2 + 4 * j, 0.05, 0, 4.02, 0.09, 25, shade.getHex())
    }
    block(portal + 37, 9.9, 0, 1.1, 21, 29, 0x080e19)
    // Splayed wing walls, buttresses and a stepped crown blended into the hillside.
    for (const sign of [-1, 1]) {
      block(468, -3.3, sign * 17, 22, 10, 6, granite)
      block(468, 2, sign * 17, 23, 1.4, 7, limestone)
      for (let j = 0; j < 7; j++) {
        const h = 3.8 + j * 2.12
        block(482 + j * 4, h / 2 - 3, sign * (24 - j * 0.98), 5.5, h + 5, 4.8, concrete)
        block(482 + j * 4, h - 0.43, sign * (24 - j * 0.98), 5.8, 1, 5.35, limestone)
      }
      block(portal + 10, 7, sign * 21, 24, 22, 10.5, granite)
      block(portal + 17, 3.1, sign * 16.4, 38, 7.8, 4.9, 0x42444a)
      block(portal - 1, 3.1, sign * 16.8, 4.5, 7.7, 5.4, concrete)
      block(portal - 1, 6.55, sign * 17.2, 5, 0.96, 6.5, limestone)
      block(portal - 1, 1, sign * 17, 5.6, 2.1, 6, granite)
      block(portal + 18, 0.56, sign * 13.25, 39, 0.95, 1.1, concrete)
      for (let j = 0; j < 5; j++) {
        block(portal + 2 + 6 * j, 5, sign * 13.8, 2.2, 0.58, 0.36, 0xffca69)
        block(portal + 1 + 6 * j, 0.15, sign * 10.8, 5, 0.05, 0.45, 0xd0b789)
      }
      for (let j = 0; j < 7; j++) {
        const d = portal + 9 + j * 6.5
        const r = 8.7 + Math.sin(j * 3.2 + side + sign) * 2.6
        rock(side * d, surface + 11 + j * 1.86, z + sign * (27 + Math.sin(j * 2.88) * 3), r)
      }
    }
    // A full-depth, vaulted lining with a separate segmented masonry surround.
    for (let i = 0; i < 19; i++) {
      const a = ((i - 9) * Math.PI) / 19
      const slab = (distance, length, inner, outer, tone) => {
        const mid = (inner + outer) / 2
        block(
          distance,
          6.5 + mid * Math.cos(a),
          mid * Math.sin(a),
          length,
          outer - inner,
          2 * outer * Math.tan(Math.PI / 38) + 0.04,
          tone,
          new T.Quaternion().setFromAxisAngle(xAxis, a),
        )
      }
      slab(portal + 28, 55, 13.96, 18.4, 0x3c4145)
      slab(portal + 0.5, 3.8, 14, 19.25, i % 2 ? 0xbcb6a3 : 0xb2ad9b)
      slab(portal - 0.35, 3.2, 18.65, 19.8, limestone)
      slab(portal - 1.25, 1.32, 13.95, 14.62, granite)
      slab(portal + 27, 44, 18, 19.45, concrete)
    }
    for (let j = 0; j < 9; j++) {
      const t = (j - 4) * 5.7
      const archTop = 6.5 + Math.sqrt(Math.max(0, 14.3 ** 2 - Math.max(0, Math.abs(t) - 8) ** 2))
      rock(side * (portal + 23 + (j % 3) * 5), surface + archTop + 9.6, z + t, 8.2 + Math.cos(j) * 2)
      rock(side * (portal + 40 + (j % 2) * 4), surface + archTop + 11, z + t, 10.5)
    }
    block(portal - 2, 24.25, 0, 2, 4.8, 3.7, limestone)
    // Lane indications face the approaching traffic.
    block(portal - 1.1, 14, 0, 0.86, 0.5, 25.5, 0x303d4b)
    for (const lane of [-8, -3, 3, 8]) {
      const incoming = side * lane > 0
      block(portal - 1.5, 13.7, lane, 0.6, 2.65, 3.2, 0x192630)
      const pt = (y, t) => [side * (portal - 1.91), surface + y, z + lane + t]
      if (incoming) {
        line(pt(14.63, 0), pt(13.05, 0), 0.19, 0x52ffac)
        for (const s of [-1, 1]) line(pt(13.09, 0), pt(13.95, s * 0.83), 0.2, 0x52ffac)
      } else for (const s of [-1, 1]) line(pt(12.95, -s * 0.75), pt(14.48, s * 0.75), 0.2, 0xff5c3d)
    }
    for (const t of [-5.55, 5.55])
      for (let x = 4; x < portal; x += 14) block(x, 0.1, t, 6, 0.05, 0.27, 0xf5f3db)
  }
}

export function traffic(scene) {
  const colors = [0xcd3924, 0xffbf45, 0xfff0d8, 0x1d7298, 0xe5f1f4, 0x283d55]
  const cars = []
  for (const [lane, count, speed] of [
    [3, 6, 21],
    [-3, 6, 22],
    [8, 7, 16],
    [-8, 7, 15],
  ]) {
    for (let i = 0; i < count; i++) {
      const direction = Math.sign(lane)
      const phase = ((i + 0.53 + 0.19 * Math.cos(i * 17 + lane)) * 2 * turnaround) / count
      const paint = colors[(i * 7 + Math.abs(lane) + Number(lane > 0)) % colors.length]
      const van = (i + lane) % 5 === 0
      // Positions are local to each car. Shared wheels, bumpers and lamps are batched with the body.
      const parts = [
        [0, 1.02, 0, 6.15, 1.21, 2.7, paint],
        [
          van ? -0.73 : -0.4,
          van ? 2.26 : 2.04,
          0,
          van ? 4.5 : 3.7,
          van ? 1.66 : 0.95,
          2.35,
          van ? paint : 0x24445c,
        ],
        [
          van ? 1.91 : -0.43,
          van ? 1.98 : 2.58,
          0,
          van ? 1.12 : 3.24,
          van ? 0.89 : 0.2,
          2.24,
          van ? 0x34556d : paint,
        ],
      ]
      for (const s of [-1, 1]) {
        parts.push(
          [s * 1.9, 0.49, 0, 0.98, 0.94, 2.84, 0x24313c],
          [3.11, 1.15, s * 0.84, 0.09, 0.42, 0.75, 0xfff2be],
          [-3.12, 1.14, s * 0.88, 0.12, 0.53, 0.64, 0xfa4527],
        )
      }
      cars.push({ direction, phase, lane, speed, parts })
    }
  }
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    cars.length * cars[0].parts.length,
  )
  mesh.name = 'Bridge traffic'
  mesh.frustumCulled = false
  const m = new T.Matrix4(),
    tone = new T.Color()
  scene.add(mesh)
  const move = (time) => {
    let k = 0
    for (const { direction, phase, lane, speed, parts } of cars) {
      const x = direction * (((time * speed + phase) % (turnaround * 2)) - turnaround)
      const shade = Math.max(0.055, 1 - Math.max(0, Math.abs(x) - portal + 1) / 21)
      for (const [a, b, c, w, h, d, paint] of parts) {
        mesh.setMatrixAt(k, m.makeScale(w, h, d).setPosition(x + direction * a, surface + b, z + lane + c))
        mesh.setColorAt(k++, tone.set(paint).multiplyScalar(shade))
      }
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
  move(0)
  return move
}
