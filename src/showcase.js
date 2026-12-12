import * as T from 'three'
import { fleet, types } from './fleet.js'
import { previewPose } from './cinema.js'

// Render every thumbnail from the playable model with the existing WebGL context.
// The five cached stills do not need an extra camera pass during flight.
export function fleetCards(renderer, airframes, model, container, select) {
  const studio = new T.Scene()
  const key = new T.DirectionalLight(0xfff6dc, 2.55)
  key.position.set(5, 9, -3)
  studio.add(key, new T.HemisphereLight(0xf2f9ff, 0x9dafc8, 2.1), airframes)
  const width = 288,
    height = 144
  const target = new T.WebGLRenderTarget(width, height, { samples: 4 })
  target.texture.colorSpace = T.SRGBColorSpace
  const source = new Uint8Array(width * height * 4)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d'),
    image = ctx.createImageData(width, height)
  const bg = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha()
  const current = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.setClearColor(0x000000, 0)
  function capture(camera) {
    renderer.render(studio, camera)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, source)
    for (let y = 0; y < height; y++) {
      const stride = 4 * width
      image.data.set(source.subarray(y * stride, (y + 1) * stride), (height - y - 1) * stride)
    }
    ctx.putImageData(image, 0, 0)
  }
  // Width and target in model space. Leave room for the backpack's boots
  // and the bike's exhaust even at the small card size.
  const framing = {
    sport: [11.65, 0, 0],
    bike: [4.43, 0.087, 0.273],
    pack: [3.78, -0.06, 0],
    heli: [14.31, 0.41, 0.81],
    jet: [20.88, 0.44, 0.853],
  }
  for (const kind of types) {
    const p = previewPose(kind)
    p.y = 0
    const { plane, shadow } = model(p, 1, 0, false, -200)
    const [w, y, z] = framing[kind]
    const camera = new T.OrthographicCamera(-w / 2, w / 2, w / 4, -w / 4, 0.01, 100)
    camera.position.set(20, kind === 'jet' ? 11 : 7, kind === 'pack' ? -21 : -11)
    camera.lookAt(0, y, z)
    // Pre-filter the riders' shared reflection map before drawing their first
    // multisampled card. A nested environment pass can restore a stale buffer.
    if (kind === 'pack') renderer.compile(studio, camera)
    capture(camera)
    const b = document.createElement('button')
    b.className = 'fleet-item'
    b.dataset.kind = kind
    b.setAttribute('aria-label', fleet[kind].name)
    b.innerHTML =
      '<img alt="" src="' +
      canvas.toDataURL() +
      '"><span><b>' +
      fleet[kind].name +
      '</b><small>' +
      fleet[kind].code +
      '</small></span>'
    b.onclick = () => select(kind)
    container.appendChild(b)
    // Bake a soft overhead silhouette once. The SX-07 already has its own shadow.
    if (shadow) {
      const half = fleet[kind].boom * 0.47
      const top = new T.OrthographicCamera(-half, half, half, -half, 0.01, 100)
      top.position.set(0, 20, 0)
      top.up.set(0, 0, -1)
      top.lookAt(0, 0, 0)
      // Hot gas and the translucent rotor disc don't cast solid silhouettes.
      const effects = []
      plane.traverseVisible((node) => {
        if (node.isMesh && node.material.transparent) effects.push(node)
      })
      for (const effect of effects) effect.visible = false
      capture(top)
      for (const effect of effects) effect.visible = true
      const mask = document.createElement('canvas')
      mask.width = mask.height = 192
      const brush = mask.getContext('2d')
      brush.filter = 'blur(2.6px)'
      brush.drawImage(canvas, 0, 0, 192, 192)
      brush.filter = 'none'
      brush.globalCompositeOperation = 'source-in'
      brush.fillStyle = '#fff'
      brush.fillRect(0, 0, 192, 192)
      shadow.material.map = new T.CanvasTexture(mask)
    }
  }
  renderer.setRenderTarget(current)
  renderer.setClearColor(bg, alpha)
  target.dispose()
  studio.remove(airframes)
}
