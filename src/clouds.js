import * as T from 'three'
import { randomStream, noise, smooth, heightAt } from './terrain.js'

// A small height field softens intersections with the slopes as clouds drift.
// One lookup per visible fragment avoids another terrain pass or a depth copy.
function cloudRelief() {
  const size = 512,
    step = 48
  const data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - size / 2) * step
      const z = (j + 0.5 - size / 2) * step
      data[j * size + i] = Math.min(255, Math.round(Math.max(0, heightAt(x, z)) / 10))
    }
  }
  const texture = new T.DataTexture(data, size, size, T.RedFormat)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return { relief: { value: texture }, reliefSpan: { value: size * step } }
}

// Bake a small 3D density field and the path length towards the sun once. Each
// moving cloud bank samples the volume from the pilot's actual viewing angle.
function cloudVolume(seed) {
  const w = 96,
    h = 40,
    d = 48
  const rng = randomStream(seed)
  const data = new Uint8Array(w * h * d * 2)
  const lobes = []
  for (let i = 0; i < 37; i++) {
    const x = (rng() - 0.5) * 0.82
    const rx = 0.053 + rng() * 0.112
    const ry = (0.076 + rng() * 0.305) * (1 - 2.8 * x * x)
    lobes.push([
      x,
      -0.265 + ry * 0.97 + rng() * 0.056,
      (rng() - 0.5) * 0.34,
      1 / (rx * rx),
      1 / (ry * ry),
      1 / (rx * rx * 3.3),
    ])
  }
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w - 0.5,
          v = y / h - 0.5,
          s = z / d - 0.5
        let dist = 2
        for (let i = 0; i < lobes.length; i++) {
          const p = lobes[i],
            a = u - p[0],
            b = v - p[1],
            c = s - p[2]
          dist = Math.min(dist, a * a * p[3] + b * b * p[4] + c * c * p[5])
        }
        if (dist > 1.75) continue
        const grain =
          noise((x + 0.35 * z) * 0.17, (y - 0.5 * z) * 0.21) * 0.22 +
          noise((x - 0.81 * y) * 0.42, (z + y) * 0.47) * 0.085 +
          noise((x + y * 0.26) * 0.85, (z - y * 0.25) * 0.83) * 0.048
        const edge = smooth(0.0, 0.067, 0.5 - Math.max(Math.abs(u), Math.abs(v), Math.abs(s)))
        const density = smooth(0.0, 0.54, 1.13 - Math.sqrt(dist) + grain) * edge
        data[2 * (x + w * (y + h * z))] = 255 * density
      }
  for (let z = 0; z < d; z++)
    for (let y = h - 1; y >= 0; y--)
      for (let x = 0; x < w; x++) {
        const index = 2 * (x + w * (y + h * z))
        if (!data[index]) continue
        let shade = 0
        for (let j = 1; j <= 14; j++) {
          const i = x - Math.round(0.67 * j),
            k = z - Math.round(0.35 * j)
          if (i < 0 || k < 0 || y + j >= h) break
          shade += data[2 * (i + w * (y + j + h * k))] / 255
        }
        data[index + 1] = 255 * (0.72 * Math.exp(-shade * 0.184) + (0.28 * y) / h)
      }
  const tex = new T.Data3DTexture(data, w, h, d)
  tex.format = T.RGFormat
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return tex
}

// A rolling cloud deck has height and parallax from both above and below.
// Gaps over the water and a short near fade preserve a pilot's sight lines.
function cloudDeck(scene, uniforms, detail) {
  const geometry = new T.PlaneGeometry(31500, 31500, 180, 180)
  geometry.rotateX(-Math.PI / 2)
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, grain: { value: detail } },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      uniform sampler2D grain;
      uniform float seconds;
      varying vec3 pos;
      void main(){
        pos=position;
        vec2 q=pos.xz*.0000049+seconds*vec2(.000038,.000019);
        pos.y=455.+texture2D(grain,q).r*156.+texture2D(grain,q*2.94).r*85.;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform sampler2D grain,relief;
      uniform vec4 climate;
      uniform float seconds,reliefSpan;
      varying vec3 pos;
      void main(){
        vec2 q=pos.xz*.0000049+seconds*vec2(.000038,.000019);
        float f=.51*texture2D(grain,q).r+.27*texture2D(grain,q*2.94).r
             +.136*texture2D(grain,q*6.2).r+.064*texture2D(grain,q*15.1).r+.02*texture2D(grain,q*41.).r;
        float rock=texture2D(relief,.5+pos.xz/reliefSpan).r*2550.;
        float range=length(pos-cameraPosition);
        float coverage=smoothstep(.155,.546,f)*smoothstep(0.,160.,pos.y-rock);
        coverage*=smoothstep(105.,680.,range)*(1.-smoothstep(7500.,14400.,range));
        vec3 tint=mix(vec3(.547,.678,.808),vec3(1.,.999,.985),smoothstep(.226,.69,f));
        tint*=mix(vec3(.671,.744,.835),vec3(1.),smoothstep(-100.,150.,cameraPosition.y-pos.y));
        gl_FragColor=vec4(tint,coverage*.979*climate.w);
        gl_FragColor=sRGBTransferEOTF(gl_FragColor);
        #include <colorspace_fragment>
      }`,
  })
  const deck = new T.Mesh(geometry, material)
  deck.name = 'Alpine cloud inversion'
  deck.frustumCulled = false
  scene.add(deck)
  return deck
}

export function cloudscape(scene, detail, light) {
  const rng = randomStream(34)
  const box = new T.BoxGeometry(1, 1, 1)
  const volumes = [cloudVolume(331), cloudVolume(718)]
  const uniforms = { ...light, seconds: { value: 0 }, sampleCount: { value: 22 }, ...cloudRelief() }
  const materials = volumes.map(
    (density) =>
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: { ...uniforms, density: { value: density } },
        vertexShader: `
      varying vec3 point;
      varying vec3 eye;
      varying vec3 worldRay;
      varying vec4 clipEnds;
      varying float veil;
      void main(){
        point=position;
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        vec4 p=modelMatrix*vec4(position,1.);
        worldRay=p.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*p;
        clipEnds=vec4(projectionMatrix[3].zw,gl_Position.zw);
        veil=1.-smoothstep(140.,240.,length(modelMatrix[1].xyz));
      }`,
        fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D density;
      uniform int sampleCount;
      uniform float seconds;
      uniform vec4 climate;
      uniform vec3 sunDir;
      uniform sampler2D relief;
      uniform float reliefSpan;
      varying vec3 point;
      varying vec3 eye;
      varying vec3 worldRay;
      varying vec4 clipEnds;
      varying float veil;
      void main(){
        vec3 ray=normalize(point-eye);
        vec3 nearT=(-.5-eye)/(ray+vec3(.000001));
        vec3 farT=(.5-eye)/(ray+vec3(.000001));
        vec3 first=min(nearT,farT);
        float start=max(0.,max(max(first.x,first.y),first.z));
        float span=length(eye-point);
        float stepSize=max(0.,(span-start)/float(sampleCount));
        vec3 p=eye+ray*(start+stepSize*.5)+.5;
        vec3 dl=ray*stepSize;
        float forward=max(0.,dot(normalize(worldRay),sunDir));
        float transmission=1.,depth=0.;
        vec3 light=vec3(0.);
        for(int i=0;i<sampleCount;i++){
          vec2 sampleCloud=texture(density,p+vec3(.003*sin(seconds*.054+p.z*5.),0.,0.)).rg;
          float alpha=min(.98,sampleCloud.r*stepSize*mix(19.,4.,veil));
          float sunlit=smoothstep(.12,.72,sampleCloud.g+.22*(p.y-.28));
          vec3 tint=mix(vec3(.577,.719,.86),vec3(1.035,1.016,.985),sunlit);
          tint+=pow(forward,11.)*vec3(.24,.159,.081)*(.5+sunlit);
          depth+=transmission*alpha*(start+stepSize*(float(i)+.5));
          light+=transmission*alpha*tint;
          transmission*=1.-alpha;
          if(transmission<.016)break;
          p+=dl;
        }
        float opacity=1.-transmission;
        if(opacity<.012)discard;
        // Depth-test the visible vapour, not the back wall of its bounding box.
        // Project both ends to support the lake's oblique reflection camera too.
        float fraction=depth/(opacity*span);
        vec3 vapour=cameraPosition+worldRay*fraction;
        float rock=texture2D(relief,.5+vapour.xz/reliefSpan).r*2550.;
        opacity*=smoothstep(15.,182.,vapour.y-rock);
        vec2 clip=mix(clipEnds.xy,clipEnds.zw,fraction);
        if(clip.x < -clip.y)discard;
        gl_FragDepth=.5+.5*clip.x/clip.y;
        float metres=length(worldRay)*fraction;
        vec3 result=light/(1.-transmission);
        result=mix(result,vec3(.759,.849,.937),smoothstep(2500.,11500.,metres)*.66);
        result*=vec3(1.)-climate.x*vec3(.025,.149,.18)-climate.y*vec3(.077,.367,.543)-climate.z*vec3(.34,.30,.24);
        gl_FragColor=vec4(result,opacity*mix(.985,.37,veil)*(1.-smoothstep(9300.,15800.,metres)));
        gl_FragColor=sRGBTransferEOTF(gl_FragColor);
        #include <colorspace_fragment>
      }`,
      }),
  )
  const banks = []
  function add(x, y, z, width, height, depth, rot = 0) {
    const cloud = new T.Mesh(box, materials[banks.length % 2])
    cloud.scale.set(width, height, depth)
    cloud.rotation.y = rot
    cloud.position.set(x, y, z)
    cloud.renderOrder = 1
    banks.push({ cloud, x, z })
    scene.add(cloud)
  }
  for (let i = 0; i < 29; i++) {
    const a = i * 2.39996,
      radius = 3100 + rng() * 5300
    if (Math.cos(a) < -0.67) continue
    add(
      Math.sin(a) * radius,
      820 + rng() * 1270,
      Math.cos(a) * radius,
      1200 + rng() * 2110,
      390 + rng() * 680,
      850 + rng() * 1500,
      a * 0.49,
    )
  }
  // Layered cumulus, lower clouds in the passes, and higher clouds visible in a loop.
  add(-4090, 1240, -5040, 3090, 885, 1660, 0.19)
  add(3600, 1280, -4840, 2960, 985, 1530, -0.26)
  add(1080, 1300, -6170, 1550, 328, 825, -0.13)
  add(-424, 1030, -6050, 1470, 255, 910, 0.18)
  add(-1490, 690, -3580, 1640, 247, 710)
  add(1890, 657, -3480, 1700, 270, 820)
  add(-1720, 1340, -1370, 1820, 540, 1630, 0.37)
  add(940, 1820, -890, 1580, 465, 1560)
  add(770, 1830, 1590, 3050, 720, 1650, 0.23)
  // Thin stratus follows selected saddles below the new snowline.
  add(-4450, 940, -9900, 3570, 152, 1370, 0.31)
  add(180, 806, -9100, 3260, 141, 1220, -0.46)
  add(2310, 1040, -10370, 2830, 172, 1100, 0.12)
  add(9530, 865, -1850, 3680, 185, 1430, 1.23)
  add(6940, 890, 7580, 3910, 158, 1440, 0.75)
  add(-1420, 996, 9840, 4370, 145, 1640, -0.37)
  add(-9650, 890, 1220, 4100, 161, 1370, 1.16)
  const blanket = cloudDeck(scene, uniforms, detail)
  return (t, samples = 22) => {
    uniforms.sampleCount.value = samples
    uniforms.seconds.value = t
    blanket.visible = light.climate.value.w > 0.001
    for (const { cloud, x, z } of banks) {
      cloud.position.x = x + Math.sin(t / 310) * cloud.scale.y * 0.97
      cloud.position.z = z + Math.sin(t / 437) * 246
    }
  }
}
