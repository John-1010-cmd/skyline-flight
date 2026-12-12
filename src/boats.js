import * as T from 'three'
import { topsides, vesselModel } from './boat-models.js'
import { mastZ } from './sails.js'

const liveries = [
  { number: '09', accent: 0xff691f, body: 0x193957 },
  { number: '23', accent: 0x039e9e, body: 0xf4f0db },
  { number: '16', accent: 0xd83d3c, body: 0x123e59 },
  { motor: true, accent: 0xf9601c, body: 0x17537b },
  { motor: true, sport: true, accent: 0x0abdc9, body: 0x123656 },
]

// Keep the regatta clear of the central low pass and both launch tracks.
const moorings = [
  { x: -123, z: -388, scale: 0.77, yaw: 1.68, id: 0 },
  { x: 156, z: -582, scale: 1.2, yaw: -1.04, id: 1 },
  { x: 104, z: -543, scale: 0.8, yaw: 1.31, id: 2 },
  { x: -188, z: -894, scale: 1.1, yaw: -0.87, id: 2 },
  { x: -651, z: 27, scale: 1.1, yaw: 0.57, id: 1 },
  { x: 1305, z: 702, scale: 0.81, yaw: -0.45, id: 2 },
  { x: 306, z: 327, scale: 1.2, yaw: 0.22, id: 0 },
]

const circuits = [
  { id: 3, scale: 1, ox: 3, oz: -515, rx: 122, rz: 199, start: 2.84, rate: 0.086 },
  { id: 4, scale: 0.91, ox: -31, oz: -946, rx: 135, rz: 132, start: 0.67, rate: -0.09 },
]

function course(route, t, point) {
  const { ox, oz, rx, rz, start, rate } = route
  const a = start + t * rate,
    c = Math.cos(a),
    s = Math.sin(a)
  point.set(ox + rx * c, 0, oz + rz * s)
  return Math.atan2(rx * s * rate, -rz * c * rate)
}

const waterVertex = `
  varying vec2 st;
  varying float range;
  void main(){
    st=uv;
    vec4 p=modelMatrix*vec4(position,1.);
    range=length(cameraPosition-p.xyz);
    gl_Position=projectionMatrix*viewMatrix*p;
  }`

// A narrow waterline mesh follows the hull's own stations. The shading
// is horizontal even as the boat rolls. Only the foam and ripples move.
function waterMaterial(time, body) {
  return new T.ShaderMaterial({
    uniforms: { clock: time },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: waterVertex,
    fragmentShader: `
      varying vec2 st;
      varying float range;
      uniform float clock;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float chop(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        ${body}
        gl_FragColor.a*=1.-smoothstep(370.,960.,range);
        #include <colorspace_fragment>
      }`,
  })
}

const contact = `
  float x=abs(st.x),z=st.y;
  float ripple=chop(vec2(st.x*4.,z*26.-clock*1.58));
  float d=x-1.+.05*(ripple-.5);
  float shade=.54*(1.-smoothstep(.46,1.44,x));
  float ring=exp(-abs(d-.11)*14.)*(.13+.45*ripple);
  float crest=pow(.5+.5*cos(d*17.-clock*2.+ripple*1.6),3.)*(1.-smoothstep(.0,1.18,d));
  float foam=(ring+.19*crest)*smoothstep(-.31,.06,d);
  gl_FragColor=vec4(mix(vec3(.002,.046,.068),vec3(.59,.902,.887),smoothstep(.018,.35,foam)),
                   max(shade,foam)*smoothstep(.0,.09,z)*(1.-smoothstep(.83,1.,z)));`

function footprint(motor) {
  const pos = [],
    uv = [],
    ids = []
  for (let j = 0; j <= 32; j++) {
    const t = j / 32,
      z = t * 16 - 8
    const w = 0.916 * topsides(motor, Math.min(5.82, Math.max(-6.2, z)))
    for (const side of [-1, 1]) {
      pos.push(side * (w + 2.3), 0, z)
      uv.push((side * (w + 2.3)) / Math.max(0.51, w), t)
    }
    const k = 2 * j
    if (j) ids.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(ids)
  return geo
}

const wash = `
  float t=st.y,u=abs(st.x);
  float patches=chop(vec2(st.x*14.,t*39.-clock*2.7));
  float froth=chop(vec2(st.x*49.,t*97.-clock*5.2));
  float edge=u-.742+(patches-.51)*.097;
  float arms=exp(-abs(edge)*15.)+.27*exp(-abs(edge+.115)*35.);
  float crests=pow(.5+.5*cos(108.*t+19.*u-clock*6.+patches*2.),3.);
  float churn=chop(vec2(st.x*72.,t*249.-clock*8.));
  float jets=exp(-abs(u-.195)*8.)*(1.-smoothstep(.18,.44,t));
  float wash=exp(-u*u*6.)*(.31+.48*crests)+jets*(.28+churn);
  float bubbles=smoothstep(.14,.81,.55*patches+.45*froth);
  float strength=(arms*(.54+.46*crests)+wash*smoothstep(.104,.164,t))*(.29+.92*bubbles);
  strength+=smoothstep(.4,.83,churn)*smoothstep(.126,.17,t)*(1.-smoothstep(.183,.38,t))*exp(-u*u*4.);
  vec3 foam=mix(vec3(.193,.713,.79),vec3(.936,.98,1.),smoothstep(.02,.62,strength));
  gl_FragColor=vec4(foam,min(.94,strength)*smoothstep(0.,.046,t)*(1.-smoothstep(.105,1.,t)));`

// Sample the same analytic track at earlier times. The first few rows
// climb around the bow. The older wake bends along the arcs already sailed.
function sternWake(scene, material, route) {
  const count = 49
  const geometry = new T.PlaneGeometry(1, 1, 1, count - 1)
  const { position, uv } = geometry.attributes
  position.setUsage(T.DynamicDrawUsage)
  const point = new T.Vector3()
  for (let i = 0; i < count; i++) {
    uv.setXY(i * 2, -1, i / (count - 1))
    uv.setXY(i * 2 + 1, 1, i / (count - 1))
  }
  const wake = new T.Mesh(geometry, material)
  wake.renderOrder = 4
  wake.name = 'Launch wake'
  wake.frustumCulled = false
  scene.add(wake)
  return (time, distance) => {
    wake.visible = distance < 960
    if (!wake.visible) return
    for (let i = 0; i < count; i++) {
      const q = i / (count - 1)
      const age = Math.max(0, q - 0.15) * 6.7
      const heading = course(route, time - age, point)
      const c = Math.cos(heading),
        s = Math.sin(heading)
      const z = Math.min(5.53, -6.22 + q * 78.33)
      const width = 0.15 + Math.min(2.51, q * 33) + q * 13.7
      const x = point.x + z * s,
        back = point.z + z * c
      position.setXYZ(2 * i, x - width * c, 0.081, back + width * s)
      position.setXYZ(2 * i + 1, x + width * c, 0.081, back - width * s)
    }
    position.needsUpdate = true
  }
}

export function lakeTraffic(scene) {
  const time = { value: 0 }
  const fleet = liveries.map((style) => vesselModel(style, time))
  const shadows = [footprint(false), footprint(true)]
  const fringe = waterMaterial(time, contact),
    foam = waterMaterial(time, wash)
  const berths = []
  const vessels = []
  function add(location, phase) {
    const { id, scale } = location
    const route = liveries[id].motor ? location : null
    const boat = fleet[id].clone()
    const style = liveries[id]
    boat.name = route ? (style.sport ? 'Sport launch' : 'Cabin launch') : 'Sailing yacht'
    boat.scale.setScalar(scale)
    const trim = boat.getObjectByName('Deck fittings')
    const patch = new T.Mesh(shadows[route ? 1 : 0], fringe)
    patch.name = 'Hull ripples'
    patch.scale.setScalar(scale)
    patch.renderOrder = 3
    scene.add(boat, patch)
    const wake = route ? sternWake(scene, foam, route) : null
    const inverse = new T.Matrix4()
    const pose = (seconds, view) => {
      const t = seconds + phase
      const angle = route ? course(route, seconds, boat.position) : location.yaw + 0.038 * Math.sin(t * 0.31)
      const bob = route ? 0.089 : 0.056
      boat.position.y = scale * bob * Math.sin(t * (route ? 2.7 : 1.61))
      boat.rotation.set(
        route ? 0.035 + 0.013 * Math.cos(t * 2.38) : 0.012 * Math.cos(t * 1.21),
        angle,
        route ? 0.046 * Math.sin(t * 1.89) : -0.039 + 0.024 * Math.sin(t * 1.34),
        'YXZ',
      )
      const distance = view ? boat.position.distanceTo(view) : 0
      boat.visible = distance < 6000
      trim.visible = distance < (trim.visible ? 335 : 292) * scale
      patch.visible = distance < 550
      patch.position.set(boat.position.x, 0.045, boat.position.z)
      patch.rotation.y = angle
      if (wake) wake(seconds, distance)
      else {
        boat.updateMatrix()
        inverse.copy(boat.matrix).invert()
      }
    }
    if (!route) {
      const { x, z } = location
      boat.position.set(x, 0, z)
      berths.push({ x, z, inverse })
    }
    vessels.push(pose)
  }
  moorings.forEach(add)
  circuits.forEach((route) => add(route, route.start))
  function update(seconds, view) {
    time.value = seconds
    for (const move of vessels) move(seconds, view)
  }
  update(0)
  // Keep the existing solid moored hulls and masts. The local-space check
  // follows their heel and yaw without leaving a box behind in the water.
  const local = new T.Vector3()
  function contains(x, y, z) {
    if (y > 26) return false
    for (const berth of berths) {
      if (Math.abs(x - berth.x) > 10 || Math.abs(z - berth.z) > 10) continue
      local.set(x, y, z).applyMatrix4(berth.inverse)
      if (local.y <= 20.65 && Math.hypot(local.x, local.z - mastZ) < 0.54) return true
      const beam = topsides(false, local.z)
      if (beam > 0 && Math.abs(local.x) < beam + 0.25 && local.y < 1.5) return true
      if (local.z > -3.6 && local.z < 2.1 && Math.abs(local.x) < 1.47 && local.y < 2.24) return true
    }
    return false
  }
  return { update, contains }
}
