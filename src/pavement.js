import * as T from 'three'
import { runway } from './flight.js'
import { randomStream } from './terrain.js'
import { tile } from './finishes.js'

// Coordinates on the two painted maps are in metres, +Z down the image.
// The tiled relief stays sharp under the chase camera without an airport-sized normal map.
function aggregate() {
  const n = 256,
    random = randomStream(310)
  const bytes = new Uint8Array(n * n * 4)
  for (let i = 0; i < bytes.length; i += 4) {
    const v = random() + random() - 1
    bytes[i] = 128 + v * 127
    bytes[i + 1] = 204 + 49 * v
    bytes[i + 3] = 255
  }
  return tile(bytes, n)
}

function pavement(scene, name, x, z, w, d, draw, regions) {
  let material
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = d > 800 ? 4096 : 2048
    const c = canvas.getContext('2d')
    c.scale(canvas.width / w, canvas.height / d)
    c.translate(-x, -z)
    draw(c)
    const paint = new T.CanvasTexture(canvas)
    paint.colorSpace = T.SRGBColorSpace
    paint.anisotropy = 8
    const grit = aggregate()
    grit.repeat.set(w / 9, d / 9)
    material = new T.MeshStandardMaterial({
      map: paint,
      roughnessMap: grit,
      bumpMap: grit,
      bumpScale: 0.014,
      roughness: 1,
    })
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float stone = texture2D(roughnessMap, vRoughnessMapUv).r;
        float mottling = texture2D(roughnessMap, vRoughnessMapUv * .12).r;
        diffuseColor.rgb *= .51 + .66 * stone + .32 * mottling;`,
      )
    }
  } else material = new T.MeshStandardMaterial()
  const vertices = [],
    uv = [],
    indices = []
  for (const [left, top, right, bottom] of regions ?? [[x, z, x + w, z + d]]) {
    const i = vertices.length / 3
    for (const a of [left, right])
      for (const b of [top, bottom]) {
        vertices.push(a, runway.y + 0.065, b)
        uv.push((a - x) / w, 1 - (b - z) / d)
      }
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.userData.pavement = true
  scene.add(mesh)
}

function asphalt(c) {
  const { start, end, width } = runway
  const rng = randomStream(10021)
  c.fillStyle = '#48505a'
  c.fillRect(-width / 2, start, width, end - start)
  // Paver passes, sealed joints and local repairs.
  for (let x = -33; x < 33; x += 6) {
    c.fillStyle = 'rgba(0,10,22,' + rng() * 0.11 + ')'
    c.fillRect(x, start, 6, end - start)
    c.fillStyle = '#171e2766'
    c.fillRect(x, start, 0.065, end - start)
    for (let i = 0; i < 45; i++) {
      c.fillStyle = rng() < 0.5 ? '#11171b18' : '#b0b5be0d'
      c.fillRect(x, start + rng() * 1000, 6, 1 + 16 * rng())
    }
  }
  for (let i = 0; i < 5500; i++) {
    c.fillStyle = rng() < 0.55 ? '#141a2510' : '#eeeeee08'
    c.fillRect(rng() * 66 - 33, start + rng() * 1000, rng() * 0.43, rng() * 46)
  }
  for (let i = 0; i < 180; i++) {
    let x = rng() * 65 - 33,
      z = start + rng() * 1000
    c.beginPath()
    c.moveTo(x, z)
    for (let j = 0; j < 9; j++) c.lineTo((x += rng() * 0.6), (z += rng() - 0.35))
    c.lineWidth = 0.038 + rng() * 0.062
    c.strokeStyle = '#171d2577'
    c.stroke()
  }
  const white = '#eceae0'
  c.fillStyle = white
  for (let z = start + 151; z < end - 149; z += 34) c.fillRect(-0.52, z, 1.04, 17)
  for (const s of [-1, 1]) {
    c.fillStyle = '#272e37'
    c.fillRect(s < 0 ? -33 : 30.6, start, 2.4, end - start)
    c.fillStyle = white
    c.fillRect(s * 30 - 0.32, start, 0.64, end - start)
    c.save()
    c.translate(0, s === 1 ? end : start)
    if (s < 0) c.rotate(Math.PI)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) c.fillRect(side * (4 + i * 3.5) - 1.1, -38, 2.2, 28)
      c.fillRect(side * 14 - 2.9, -213, 5.8, 38)
      for (let j = 0; j < 3; j++) c.fillRect(side * (11 + j * 2.8) - 0.8, -145, 1.6, 23)
      for (let j = 0; j < 2; j++) c.fillRect(side * (11 + j * 2.8) - 0.8, -286, 1.6, 23)
    }
    c.save()
    c.scale(0.41, 1)
    c.textAlign = 'center'
    c.font = '900 32px Arial, sans-serif'
    c.fillText(s === 1 ? '36' : '18', 0, -98)
    c.restore()
    // Paired touchdown tracks fade out along the roll instead of repeating as a tile.
    for (let i = 0; i < 220; i++) {
      const offset = (rng() - 0.5) * 7,
        gap = 1.2 + rng() * 2.6
      const z = -76 - rng() ** 1.16 * 265,
        length = 6 + rng() ** 2 * 139
      const trail = c.createLinearGradient(0, z, 0, z - length)
      trail.addColorStop(0, '#12141a00')
      trail.addColorStop(0.05, '#11131850')
      trail.addColorStop(0.28, '#10121824')
      trail.addColorStop(1, '#13151800')
      c.fillStyle = trail
      for (const x of [offset - gap, offset + gap]) c.fillRect(x, z, 0.07 + rng() * 0.29, -length)
    }
    c.restore()
  }
  for (let i = 0; i < 55000; i++) {
    c.fillStyle = '#34373935'
    c.fillRect(rng() * 66 - 33, start + rng() * 1000, rng() * 0.15, rng() * 0.72)
  }
  for (const z of exits) {
    c.fillStyle = '#484f57'
    c.fillRect(-33, z - 12, 4, 24)
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(-34, z)
      c.bezierCurveTo(-8, z, 0, z + 9 * side, 0, z + 42 * side)
      stripe(c)
    }
  }
}

function stripe(c) {
  c.strokeStyle = '#473f2e'
  c.lineWidth = 0.52
  c.stroke()
  c.strokeStyle = '#ffbd35'
  c.lineWidth = 0.29
  c.stroke()
}

const exits = [963, 1480]
function apron(c) {
  const rng = randomStream(493)
  c.fillStyle = '#656d72'
  c.fillRect(-150, 920, 117, 600)
  for (let x = -150; x < -33; x += 7)
    for (let z = 920; z < 1520; z += 7) {
      const v = 137 + Math.floor(17 * rng())
      c.fillStyle = 'rgb(' + v + ',' + (v + 3) + ',' + (v + 2) + ')'
      c.fillRect(x + 0.04, z + 0.07, 6.92, 6.86)
    }
  c.beginPath()
  for (const z of exits) {
    c.moveTo(-32, z)
    c.lineTo(-48, z)
    c.quadraticCurveTo(-62, z, -62, z + (z < 1000 ? 15 : -15))
  }
  c.moveTo(-62, 978)
  c.lineTo(-62, 1465)
  for (const z of [1030, 1130, 1245, 1448]) {
    c.moveTo(-62, z - 13)
    c.quadraticCurveTo(-62, z, -74, z)
    c.lineTo(-100, z)
  }
  stripe(c)
  for (const z of exits) {
    c.fillStyle = '#f4bb47'
    for (const x of [-47, -46.4]) {
      c.fillRect(x, z - 12, 0.22, 24)
      for (let i = -11; i < 12; i += 2) c.fillRect(x + 1.35, z + i, 0.25, 1.15)
    }
  }
  // Painted ramp boundaries and soft occlusion against the buildings.
  c.strokeStyle = '#b2442f'
  c.lineWidth = 0.26
  for (const [x, z, w, d] of [
    [-104, 1448, 52, 65],
    [-104, 1030, 55, 68],
    [-104, 1130, 55, 68],
    [-104, 1245, 46, 105],
    [-85, 1358, 25, 25],
  ]) {
    c.strokeRect(x - w / 2, z - d / 2 - 6, w + 8, d + 12)
    c.fillStyle = '#222a3360'
    c.shadowColor = '#10203599'
    c.shadowBlur = 18
    c.fillRect(x - w / 2, z - d / 2, w, d)
    c.shadowBlur = 0
  }
}

export function layPavement(scene) {
  const { width, start, end } = runway
  pavement(scene, 'Runway 36 / 18', -width / 2, start, width, end - start, asphalt)
  pavement(scene, 'Alpine Bay apron', -150, 920, 117, 600, apron, [
    [-150, 920, -50, 1520],
    ...exits.map((z) => [-50, z - 12, -33, z + 12]),
  ])
  // Continue the tower shadow across the grass between the apron and the strip.
  const verge = new T.Mesh(
    new T.PlaneGeometry(17, 600),
    new T.ShadowMaterial({ color: 0x0f2841, opacity: 0.4, depthWrite: false }),
  )
  verge.userData.pavement = true
  verge.rotation.x = -Math.PI / 2
  verge.position.set(-41.5, runway.y + 0.028, 1220)
  scene.add(verge)
}
