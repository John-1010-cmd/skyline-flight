import * as T from 'three'
import { bar, mount, part } from './model-parts.js'
import { finish } from './finishes.js'

// A unit volume, integrated from the entry face to the exit face. A rear
// camera sees the hot column end-on, a side camera sees its full length.
const volume = new T.BoxGeometry(2, 2, 1).translate(0, 0, 0.5)
const vertexShader = `
  varying vec3 entry;
  varying vec3 direction;
  void main(){
    entry=position;
    mat4 eye=inverse(modelViewMatrix);
    direction=isOrthographic?-eye[2].xyz:position-eye[3].xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
const fragmentShader = `
  uniform float seconds, throttle, phase;
  varying vec3 entry;
  varying vec3 direction;
  float saturate01(float v){ return clamp(v,0.,1.); }
  void main(){
    vec3 ray=normalize(direction+vec3(.000001));
    vec3 toFace=(mix(vec3(-1.,-1.,0.),vec3(1.),step(vec3(0.),ray))-entry)/ray;
    float path=max(0.,min(toFace.x,min(toFace.y,toFace.z)));
    vec3 stepRay=ray*(path/20.);
    vec3 p=entry+stepRay*.5;
    float shell=0., jet=0., core=0., diamonds=0.;
    float pulse=seconds*33.+phase;
    for(int i=0;i<20;i++){
      float z=p.z;
      float wave=sin(24.*z-2.*phase+seconds*2.);
      vec2 drift=vec2(sin(16.*z-pulse*.31),cos(24.*z-pulse*.42));
      vec2 q=p.xy+z*z*drift*.087;
      float turbulence=sin(62.*z+8.*q.x-pulse)*sin(q.y*15.+z*43.-pulse*.67);
      float radius=(.542+.083*wave+.034*turbulence)*(1.-.72*pow(z,1.5));
      float r=length(q)/radius;
      float fade=1.-smoothstep(.28,1.,z+.057*turbulence);
      float diamond=pow(max(0.,cos(z*24.-.12*pulse*.12)),4.);
      shell+=exp(-1.33*r*r)*fade;
      jet+=exp(-2.7*r*r)*fade*(.78+.22*turbulence);
      core+=exp(-6.*r*r)*(1.-smoothstep(.06,.8,z));
      diamonds+=exp(-4.*r*r)*diamond*fade;
      p+=stepRay;
    }
    float d=path*.05;
    float boost=smoothstep(.5,1.,throttle);
    float alpha=1.-exp(-d*(shell*1.45+jet*7.4+core*8.));
    if(alpha<.003)discard;
    vec3 col=mix(vec3(.111,.032,1.),vec3(.011,.248,1.28),saturate01(jet*d*4.65));
    vec3 amber=vec3(1.59,.187,.012);
    col=mix(col,amber,boost*saturate01(jet*d*4.24));
    col+=vec3(.26,.63,.87)*diamonds*d*7.9;
    col+=mix(vec3(.86,1.42,1.4),vec3(1.8,1.02,.48),boost)*core*d*3.96;
    gl_FragColor=vec4(col,alpha);
    #include <colorspace_fragment>
  }`

const lip = finish(0x858484, 0.86, 0.39),
  burnt = finish(0x574b46, 0.89, 0.43),
  carbon = finish(0x202733, 0.7, 0.54)
export function twinFlame(pod, side) {
  const exit = mount(pod, new T.Group(), 0, -0.01, 6.53)
  const at = (z) => [0, 0, z]
  bar(exit, carbon, at(-0.46), at(0.048), 0.633, 0.56, 40)
  bar(exit, burnt, at(-0.44), at(-0.326), 0.637, 0.628, 40)
  bar(exit, lip, at(-0.319), at(-0.262), 0.633, 0.621, 40)
  for (let j = 0; j < 20; j++) {
    const a = (j * Math.PI) / 10
    const p = (r, z) => [r * Math.cos(a), r * Math.sin(a), z]
    const corners = [
      [-0.087, 0.615, -0.267],
      [0.087, 0.615, -0.267],
      [0.081, 0.563, 0.056],
      [0.048, 0.558, 0.1],
      [-0.075, 0.562, 0.055],
    ]
    const face = new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute(corners.flat(), 3),
    )
    face.setIndex([0, 2, 1, 0, 4, 2, 4, 3, 2])
    face.computeVertexNormals()
    part(exit, face.rotateZ(a), j % 3 === 0 ? burnt : lip)
    bar(exit, carbon, p(0.628, -0.314), p(0.575, 0.041), 0.017, 0.013, 6)
  }
  bar(exit, carbon, at(0.047), at(0.061), 0.546, 0.542, 36)
  const glow = new T.MeshBasicMaterial({ color: 0xfff6cf })
  bar(exit, glow, at(0.061), at(0.068), 0.492, 0.496, 36)
  const material = new T.ShaderMaterial({
    uniforms: { seconds: { value: 0 }, throttle: { value: 0.6 }, phase: { value: side * 1.17 } },
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader,
  })
  const fire = part(exit, volume, material, 0, 0, 0.068)
  fire.name = side < 0 ? 'FX-09 left plume' : 'FX-09 right plume'
  fire.renderOrder = 3
  return (p, t) => {
    const power = p.throttle
    fire.visible = power > 0.016
    const radius = 0.845 + power * 0.192
    const flutter = 1 + 0.032 * Math.sin(27 * t + side * 2) + 0.022 * Math.sin(43 * t - 0.74 * side)
    fire.scale.set(radius, radius, (0.46 + 4.21 * power + 3.55 * power * power) * flutter)
    glow.color.setRGB(
      0.008 + 0.36 * power + power ** 4,
      0.019 + 1.15 * power,
      0.04 + 1.85 * power - 0.96 * power ** 4,
    )
    material.uniforms.seconds.value = t
    material.uniforms.throttle.value = power
  }
}
