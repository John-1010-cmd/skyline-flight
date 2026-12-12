import * as T from 'three'

export const skies = {
  day: '晴空',
  dawn: '日出',
  dusk: '夕阳',
  grey: '阴天',
  sea: '云海',
  cycle: '时光流转',
}
const sequence = ['dawn', 'day', 'sea', 'grey', 'dusk']
const weights = {
  day: new T.Vector4(0, 0, 0, 0),
  dawn: new T.Vector4(1, 0, 0, 0),
  dusk: new T.Vector4(0, 1, 0, 0),
  grey: new T.Vector4(0, 0, 1, 0),
  sea: new T.Vector4(0, 0, 0, 1),
}
export function weatherAt(name, seconds, out = new T.Vector4()) {
  if (name !== 'cycle') return out.copy(weights[name] || weights.day)
  const phase = seconds / 24,
    i = Math.floor(phase) % sequence.length
  return out.lerpVectors(
    weights[sequence[i]],
    weights[sequence[(i + 1) % sequence.length]],
    T.MathUtils.smoothstep(phase % 1, 0.36, 1),
  )
}
export function weather(scene, sun, hemi) {
  const state = new T.Vector4(0, 0, 0, 0),
    target = state.clone(),
    direction = new T.Vector3()
  const uniforms = { climate: { value: state }, sunDir: { value: direction } }
  const skyBlue = new T.Color(0xfffbf2),
    fogBlue = new T.Color(0xaed4ef),
    rose = new T.Color(0xffcbc0),
    cool = new T.Color(0xc0cfe1),
    amber = new T.Color(0xff9250),
    midday = new T.Color(0xfff1d8)
  let last,
    mode,
    started = 0
  return {
    uniforms,
    update(name, t) {
      if (mode !== name) {
        mode = name
        started = t
      }
      const dt = last === undefined ? 0 : Math.max(0, t - last)
      weatherAt(name, t - started, target)
      state.lerp(target, last === undefined ? 1 : 1 - Math.exp(-dt * 2.4))
      last = t
      const { x: a, y: b, z: c, w: d } = state
      direction.set(-0.38 + 0.86 * a - 0.27 * b, 0.305 - 0.2 * a - 0.207 * b, -1).normalize()
      sun.color.copy(midday).lerp(rose, a).lerp(amber, b).lerp(cool, c)
      sun.position.set(-0.72 + 0.96 * a, 0.99 - 0.58 * (a + b), 0.21 - 0.69 * (a + b))
      sun.intensity = 2.55 * (1 - 0.68 * c - 0.32 * d)
      hemi.color
        .copy(skyBlue)
        .lerp(rose, 0.34 * a)
        .lerp(cool, c + 0.5 * b)
      hemi.intensity = 1.85 - 0.45 * (a + b) - 0.2 * c
      scene.fog.color
        .copy(fogBlue)
        .lerp(rose, 0.64 * (a + b))
        .lerp(cool, c)
      scene.fog.density = 0.00019 + c * 0.00011 + d * 0.000045
    },
  }
}
