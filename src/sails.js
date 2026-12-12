import * as T from 'three'

// One atlas per colourway. Both sails use metres in the vertical direction
// and a fractional chord across the cloth, so the seams stay on the panels.
function sailcloth({ accent, number }) {
  const w = 384,
    h = 2 * w
  const rgba = new Uint8Array(h * h * 4)
  const navy = 0x102f50,
    white = 0xfffbec,
    thread = 0xb1c1bf
  // Stencil the race number onto the curved main. Its width is corrected
  // for the taper towards the head so the strokes stay parallel.
  const digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]
  function bib(x, y) {
    if (x < 0 || x > 2 || y < 0 || y > 1) return false
    const mask = digits[number[Math.floor(x)]]
    const t = (x % 1) - y * 0.16
    if (t < 0 || t > 0.73) return false
    if (y > 0.902) return mask & 1
    if (y < 0.098) return mask & 8
    if (t < 0.16) return mask & (y > 0.5 ? 32 : 16)
    if (t > 0.57) return mask & (y > 0.5 ? 2 : 4)
    return Math.abs(y - 0.5) < 0.049 && mask & 64
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < h; i++) {
      const u = ((i % w) + 0.5) / w,
        v = (j + 0.5) / h,
        jib = i >= w
      const seam = v * (jib ? 9 : 11)
      const curve = v + (jib ? -0.19 : 0.168) * u * (1 - v) + 0.035 * Math.sin(u * 3) * (1 - v)
      let tone = white
      if (jib) {
        tone =
          curve < 0.012
            ? navy
            : curve < 0.046
              ? white
              : curve < 0.42
                ? accent
                : curve < 0.451
                  ? white
                  : curve < 0.49
                    ? navy
                    : white
        if (u < 0.062) tone = accent
      } else {
        tone =
          curve < 0.197 ? navy : curve < 0.217 ? white : curve < 0.277 ? accent : curve < 0.296 ? navy : white
        if (v > 0.858) tone = v > 0.89 ? navy : accent
        if (bib((u - 0.492) * (1 - v) * 6 + 1, (v - 0.416) * 10.2)) tone = navy
        // A small two-peak Alpine Bay pennant above the racing numerals.
        const q = (u - 0.48) * (1 - v)
        if (v > 0.58 && v < 0.66 - Math.abs(q + 0.035) * 0.83) tone = navy
        if (v > 0.58 && v < 0.637 - Math.abs(q - 0.046) * 0.83) tone = accent
        if (v > 0.58 && v < 0.614 - Math.abs(q + 0.034) * 0.92) tone = white
      }
      if (u < 0.012 || u > 0.986 || v < 0.008) tone = navy
      else if (u < 0.026 || u > 0.972) tone = thread
      const edge = seam % 1
      const f =
        (edge < 0.014 ? 0.78 : edge < 0.03 ? 0.933 : 1) *
        (0.984 + 0.015 * Math.cos(edge * Math.PI * 2)) *
        (i % 113 === 0 ? 0.88 : 1)
      const k = (j * h + i) * 4
      rgba[k] = (tone >> 16) * f
      rgba[k + 1] = ((tone >> 8) & 255) * f
      rgba[k + 2] = (tone & 255) * f
      rgba[k + 3] = 255
    }
  const tex = new T.DataTexture(rgba, h, h)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Boat local coordinates have the bow at -Z. Forestay, mast and boom share
// these attachment points with the cloth. The foot and luff stay pinned.
export const mastZ = -0.75
export const tack = [0, 1.82, -6.13],
  clew = [1.48, 3.26, -1.21]
export const boomEnd = [1.85, 3.83, 5.38],
  boomRoot = [0, 3.48, mastZ + 0.12]
export const head = [0, 17.25, mastZ],
  peak = [0, 19.97, mastZ + 0.12]

function canvas() {
  const positions = [],
    uv = [],
    triangles = [],
    gust = []
  const rows = 26,
    cols = 12
  for (const jib of [false, true]) {
    const a = jib ? tack : boomRoot,
      b = jib ? clew : boomEnd,
      c = jib ? head : peak
    for (let j = 0; j <= rows; j++) {
      const v = j / rows
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          k = positions.length / 3
        const at = (n) => (a[n] + (b[n] - a[n]) * u) * (1 - v) + c[n] * v
        const bow = Math.sin(Math.PI * u) * (1 - v) * (0.72 + 0.22 * Math.sin(v * Math.PI))
        const x = at(0) + bow * (jib ? 1.08 : 1) * Math.min(1, v * 9)
        const y = at(1) + (jib ? 0 : 0.115)
        const z = at(2) + (jib ? 0 : 0.35) * u * Math.sin(v * Math.PI)
        positions.push(x, y, z)
        uv.push((+jib + 0.003 + 0.994 * u) * 0.5, v)
        gust.push((bow * 0.13 + u * u * 0.155 * v) * (1 - v) * Math.min(1, v * 9))
        if (i && j) {
          triangles.push(k - cols - 2, k - 1, k - cols - 1)
          if (j !== rows) triangles.push(k - 1, k, k - cols - 1)
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('gust', new T.Float32BufferAttribute(gust, 1))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  return geo
}

const cloth = canvas()
export function regattaSails(style, time) {
  const mat = new T.MeshPhongMaterial({
    map: sailcloth(style),
    side: T.DoubleSide,
    shininess: 8,
    specular: 0x111519,
    emissive: 0x181817,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windClock = time
    // Print the bib on both faces without reversing the diagonal stripes.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      // Preserve continuous UV derivatives for the mip level at the edge of the print.
      vec2 sailUV=vMapUv;
      vec2 gradX=dFdx(vMapUv), gradY=dFdy(vMapUv);
      if(gl_FrontFacing && sailUV.x>.05 && sailUV.x<.44 && sailUV.y>.39 && sailUV.y<.533){
        sailUV.x=.492048-sailUV.x;
        gradX.x=-gradX.x;
        gradY.x=-gradY.x;
      }
      diffuseColor*=textureGrad(map,sailUV,gradX,gradY);
    `,
    )
    shader.vertexShader =
      'attribute float gust; uniform float windClock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=windClock*2.47 + position.y*.86 + modelMatrix[3].x*.18;
      transformed.x+=gust*(sin(phase)+.35*sin(phase*2.56-position.z*3.));
      `,
      )
  }
  const mesh = new T.Mesh(cloth, mat)
  mesh.name = 'Regatta sails ' + style.number
  return mesh
}
