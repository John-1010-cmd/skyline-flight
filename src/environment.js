import * as T from 'three'
import { randomStream, eachFace, noise, smooth, heightAt } from './terrain.js'
import { lake } from './lake.js'
import { cloudscape } from './clouds.js'
import { clamp } from './flight.js'
import { daylight, mountainAir } from './atmosphere.js'
import { weather } from './weather.js'

const vertexShader = `
varying vec3 pos;
void main() {
  pos = (modelMatrix * vec4(position,1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
}`

function noiseMap() {
  const rng = randomStream(778)
  const tex = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rng() * 256),
    256,
    256,
    T.RedFormat,
  )
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

function makeSky(scene, detail, uniforms) {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { ...uniforms, detail: { value: detail }, time: { value: 0 } },
    vertexShader,
    fragmentShader: `
      uniform sampler2D detail;
      uniform float time;
      varying vec3 pos;
      ${daylight}
      float puff(vec2 st){return texture2D(detail,st).r;}
      float wind(vec2 st){
        mat2 twist=mat2(.82,-.58,.58,.82);
        float c=puff(st)*.49;
        st=twist*st*2.13;c+=puff(st)*.25;
        st=twist*st*2.08;c+=puff(st)*.15;
        st=twist*st*2.06;c+=puff(st)*.075;
        return c+.035*puff(st*2.);
      }
      void main() {
        vec3 d=normalize(pos-cameraPosition);
        float h=max(d.y,0.);
        vec3 sky=skyLight(d);
        vec2 uv=d.xz/max(.05,h+.096);
        vec2 st=uv*vec2(.011,.049)+time*vec2(-.000083,.00003);
        float w=wind(st+wind(st*.28)*.018);
        float wisps=(smoothstep(.47,.861,w)*.47+smoothstep(.56,.78,wind(st*.25))*.22)*smoothstep(.12,.31,h);
        sky=mix(sky,vec3(1.,.991,.98)-vec3(.05,.27,.45)*climate.y,wisps);
        sky+=(w-.5)*.34*climate.z*smoothstep(.025,.26,h);
        gl_FragColor=vec4(sky,1.);
        gl_FragColor=sRGBTransferEOTF(gl_FragColor);
        #include <colorspace_fragment>
      }`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(16000, 32, 24), mat)
  dome.renderOrder = -4
  dome.frustumCulled = false
  scene.add(dome)
  return (camera, t) => {
    dome.position.copy(camera.position)
    mat.uniforms.time.value = t
  }
}

// Bake slope, sun and snow coverage into each facet. A second fine colour
// layer breaks up the rock and grass surfaces during low passes.
function landscape(scene, detail, uniforms) {
  const paint = (hex) => new T.Color(hex)
  const grass = paint(0x95be58),
    fern = paint(0x559856),
    forest = paint(0x28674e)
  const stone = paint(0x77797b),
    ridge = paint(0x43556d),
    crag = paint(0xa99c83)
  const heath = paint(0x9d9b63)
  const sun = new T.Vector3(-0.75, 0.91, 0.27).normalize()
  const alpineSun = new T.Vector3(-0.68, 0.64, -0.41).normalize()
  const shade = paint(0x365f7d),
    base = new T.Color(),
    mineral = new T.Color()
  const normal = new T.Vector3(),
    edge = new T.Vector3()
  const rng = randomStream(723),
    regions = new Map()
  eachFace((a, b, c) => {
    const x = (a[0] + b[0] + c[0]) / 3,
      z = (a[2] + b[2] + c[2]) / 3,
      y = (a[1] + b[1] + c[1]) / 3
    const town = Math.abs(a[0] - c[0]) + Math.abs(a[2] - c[2]) < 10
    const distant = Math.max(Math.abs(x), Math.abs(z)) > 6528
    const span = town ? 240 : distant ? 4608 : 1536
    const key = (town ? 10000 : distant ? 20000 : 0) + Math.floor(x / span) * 100 + Math.floor(z / span)
    if (!regions.has(key)) regions.set(key, { v: [], c: [], climate: [] })
    const region = regions.get(key)
    normal
      .set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(edge.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
      .normalize()
    const slope = normal.y
    const alpine = smooth(275, 680, y)
    const light = normal.dot(sun) * (1 - alpine) + normal.dot(alpineSun) * alpine
    const large = noise(x * 0.003, z * 0.003),
      patches = noise(x * 0.011, z * 0.011)
    const local = large * 0.68 + patches * 0.32
    const woods = smooth(13, 220, y + local * 123)
    const treeLine = smooth(295, 606, y + local * 139)
    const cliff = (1 - smooth(0.48, 0.87, slope - local * 0.092)) * (0.38 + 0.62 * smooth(75, 228, y))
    const rock = Math.max(cliff, treeLine)
    base
      .copy(grass)
      .lerp(fern, smooth(-0.7, 0.67, local) * 0.68)
      .lerp(forest, woods * 0.84)
      .lerp(heath, smooth(235, 420, y) * 0.46)
    mineral
      .copy(crag)
      .lerp(stone, smooth(163, 645, y) * 0.75)
      .lerp(ridge, clamp(0.28 - local * 0.32 + (1 - slope) * 0.72, 0, 1))
    base.lerp(mineral, rock)
    // Directional occlusion in gullies gives the peaks a broad lit side and
    // a cool shadow side. This is evaluated once, never in the frame loop.
    let cover = 0
    if (y > 115) {
      for (const d of distant ? [340, 940] : [73, 205, 504]) {
        const higher = heightAt(x - d, z + d * 0.36) - y
        cover = Math.max(cover, smooth(0.38, 1.57, higher / d))
      }
      cover *= smooth(115, 310, y)
    }
    const ambient = smooth(-0.18, 0.89, light) * (1 - cover * 0.78)
    const relief =
      (0.42 + Math.max(0, light) * 0.89 + (rng() - 0.5) * (town ? 0.021 : 0.068)) * (1 - 0.24 * cover)
    base.multiplyScalar(relief)
    base.lerp(shade, (1 - ambient) * (0.07 + treeLine * 0.24))
    const line =
      709 + large * 115 + patches * 51 - normal.z * 68 + Math.max(0, 0.79 - slope) * 492 - cover * 92
    region.v.push(...a, ...b, ...c)
    // Normalized bytes keep the extra terrain attributes smaller than a
    // single RGB float buffer. Reconstruct the snow altitude in the shader.
    for (let j = 0; j < 3; j++) {
      region.c.push(Math.round(base.r * 255), Math.round(base.g * 255), Math.round(base.b * 255))
      region.climate.push(
        Math.round(rock * 255),
        Math.round(ambient * 255),
        Math.round(slope * 255),
        Math.round(line / 6),
      )
    }
  })
  const mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { grain: { value: detail } })
    shader.vertexShader =
      'attribute vec4 climate; varying vec4 alpine; varying vec3 ground;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n ground=position;alpine=climate;',
      )
    shader.fragmentShader =
      daylight +
      'uniform sampler2D grain; varying vec4 alpine; varying vec3 ground;\n' +
      shader.fragmentShader.replace('#include <fog_fragment>', mountainAir).replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      // Break the bedding along two nonparallel directions instead of wrapping
      // a horizontal texture over every cliff. All coordinates are world-locked.
      vec2 axis=mat2(.8,-.6,.6,.8)*ground.xz;
      float stone=alpine.x;
      vec2 seam=vec2(axis.x+ground.y*.32,axis.y-.47*ground.y);
      float drift=texture2D(grain,seam*.000033).r-.5;
      vec2 joint=vec2(axis.x-.38*axis.y,ground.y+axis.x*.29+axis.y*.21+drift*113.);
      float beds=texture2D(grain,joint*vec2(.000081,.00032)).r-.5;
      float grass=texture2D(grain,seam*.00047).r-.5;
      float chips=texture2D(grain,(seam+.43*joint)*.00127).r-.5;
      float sand=(1.-smoothstep(1.6,10.3,ground.y+drift*2.6))*smoothstep(.42,.91,alpine.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.776,.624,.328),sand*.92);
      float grainLight=mix(grass*.16+chips*.1,drift*.34+beds*.32+grass*.19+chips*.15,stone);
      float cloud=texture2D(grain,ground.xz*.000013).r;
      float farSlope=smoothstep(1900.,6700.,length(ground-cameraPosition));
      float outer=smoothstep(5900.,11300.,length(ground.xz));
      diffuseColor.rgb*=1.+grainLight*(1.-.85*farSlope)-.18*smoothstep(.47,.93,cloud);
      diffuseColor.rgb+=vec3(.008,.013,.018)*(1.-smoothstep(20.,160.,ground.y));
      // Dark, irregular belts of fir cover at the foot of the high ranges.
      float woodland=smoothstep(.34,.66,cloud+grass*.34+beds*.19)*smoothstep(.48,.85,alpine.z);
      woodland*=outer*(1.-smoothstep(320.,650.,ground.y+drift*250.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.033,.115,.087)*(.54+.53*alpine.y+grass*.32),woodland*.76);
      if(ground.y>378.) {
        // Snow collects in bowls and shaded chutes. Steep ribs shed most of it,
        // leaving exposed rock even above the main snow line.
        float flow=texture2D(grain,vec2(axis.x+.25*axis.y+drift*65.,axis.y*.48)*.000163).r-.5;
        float inSnow=ground.y-1530.*alpine.w+flow*143.+drift*161.+beds*64.+chips*19.;
        inSnow-=outer*(290.+(cloud-.5)*290.+alpine.y*61.);
        float hold=smoothstep(.29,.772,alpine.z+flow*.17+drift*.11-outer*.14);
        float cover=smoothstep(-41.,67.,inSnow)*hold;
        vec3 snow=mix(vec3(.248,.407,.622),vec3(1.,.959,.87),alpine.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,snow*(.998+drift*.105+chips*.05),cover);
      }`,
      )
  }
  for (const r of regions.values()) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(r.v, 3))
    geo.setAttribute('color', new T.Uint8BufferAttribute(r.c, 3, true))
    geo.setAttribute('climate', new T.Uint8BufferAttribute(r.climate, 4, true))
    scene.add(new T.Mesh(geo, mat))
  }
}

// The airport is the only detailed shadow caster. Keep the map fixed to the
// apron and reuse it between frames, including the lake reflection pass.
function airportSun(sun, renderer, mobile) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  sun.castShadow = true
  const shadow = sun.shadow
  shadow.autoUpdate = false
  const size = mobile ? 512 : 1024
  shadow.mapSize.set(size, size * 2)
  Object.assign(shadow.camera, { left: -137, right: 137, top: 327, bottom: -327, near: 20, far: 1000 })
  shadow.camera.up.set(0, 0, -1)
  shadow.camera.updateProjectionMatrix()
  shadow.bias = -0.00016
  shadow.normalBias = 0.11
  sun.target.position.set(-66, 19, 1220)
  sun.target.updateMatrixWorld()
  const previous = new T.Vector3()
  return () => {
    // weather() supplies a direction, not a world position.
    sun.position.normalize()
    if (previous.distanceToSquared(sun.position) > 0.00004) {
      previous.copy(sun.position)
      shadow.needsUpdate = true
    }
    sun.position.multiplyScalar(510).add(sun.target.position)
  }
}

export function environment(scene, renderer, mobile) {
  scene.background = new T.Color(0xb4ddf4)
  scene.fog = new T.FogExp2(0xaed4ef, 0.00019)
  const hemi = new T.HemisphereLight(0xfffbf2, 0x90b6d3, 1.85)
  scene.add(hemi)
  const sun = new T.DirectionalLight(0xfff1d8, 2.55)
  sun.position.set(-0.72, 1, 0.21)
  scene.add(sun)
  const detail = noiseMap()
  const light = weather(scene, sun, hemi)
  const updateShadows = airportSun(sun, renderer, mobile)
  const sky = makeSky(scene, detail, light.uniforms)
  landscape(scene, detail, light.uniforms)
  const clouds = cloudscape(scene, detail, light.uniforms)
  const water = lake(scene, detail, light.uniforms)
  return (renderer, camera, seconds, p, flying, preset = 'day', quality) => {
    light.update(preset, seconds)
    updateShadows()
    sky(camera, seconds)
    clouds(seconds, quality?.cloudSteps)
    water(renderer, camera, seconds, p, flying, quality)
  }
}
