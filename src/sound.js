import { rotorLoad, rotorRate } from './rotor.js'

// All sound is synthesized locally. The audio graph is created on a user gesture.
export function createSound() {
  let ctx,
    master,
    engine,
    wind,
    pulse,
    air,
    beat,
    beatDepth,
    enabled = true
  function start() {
    if (!enabled || !window.AudioContext) return
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume()
      return
    }
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 195
    // Modulate the engine bus, leaving the wind and course chimes independent.
    const motor = ctx.createGain()
    low.connect(motor).connect(master)
    beat = ctx.createOscillator()
    beatDepth = ctx.createGain()
    beatDepth.gain.value = 0
    beat.connect(beatDepth).connect(motor.gain)
    beat.start()
    engine = ctx.createOscillator()
    engine.type = 'sawtooth'
    engine.connect(low)
    engine.start()
    pulse = ctx.createOscillator()
    pulse.type = 'sine'
    pulse.connect(low)
    pulse.start()
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    wind = ctx.createBiquadFilter()
    wind.type = 'lowpass'
    air = ctx.createGain()
    source.connect(wind).connect(air).connect(master)
    source.start()
  }
  function update(p, playing) {
    if (!ctx) return
    const t = ctx.currentTime
    master.gain.setTargetAtTime(playing && enabled ? 0.047 : 0, t, 0.095)
    const rotor = p.kind === 'heli'
    const load = rotor ? rotorLoad(p) : 0
    if (rotor) beat.frequency.setTargetAtTime((rotorRate(p, load) * 4) / (2 * Math.PI), t, 0.05)
    beatDepth.gain.setTargetAtTime(rotor ? 0.23 + load * 0.53 : 0, t, 0.045)
    const turbine = p.kind === 'jet' || p.kind === 'bike' || p.kind === 'pack'
    const hz = rotor ? 19 + 14 * load : turbine ? 65 + p.throttle * 83 : 29 + p.throttle * 28 + p.speed * 0.19
    engine.frequency.setTargetAtTime(hz, t, rotor ? 0.07 : 0.18)
    pulse.frequency.setTargetAtTime(hz * (rotor ? 3.94 : 2.024), t, rotor ? 0.07 : 0.19)
    wind.frequency.setTargetAtTime((turbine ? 1150 : 380) + p.speed * 15 + load * 410, t, 0.15)
    air.gain.setTargetAtTime(Math.min(1.85, (turbine ? 0.55 : 0.19) + p.speed * 0.022 + load * 0.51), t, 0.12)
  }
  function chime(success) {
    if (!ctx || !enabled) return
    const notes = success ? [523, 659, 784, 1046] : [659, 988]
    notes.forEach((hz, i) => {
      const t = ctx.currentTime + i * 0.105
      const o = ctx.createOscillator(),
        g = ctx.createGain()
      o.frequency.value = hz
      g.gain.setValueAtTime(0.00001, t)
      g.gain.exponentialRampToValueAtTime(0.067, t + 0.025)
      g.gain.exponentialRampToValueAtTime(0.00001, t + 0.46)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.5)
    })
  }
  return {
    start,
    update,
    chime,
    toggle() {
      enabled = !enabled
      if (enabled) start()
      return enabled
    },
  }
}
