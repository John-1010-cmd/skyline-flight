import { rotorLoad, rotorRate } from './rotor.js'
import { createMusic } from './music.js'

export const defaultMix = { music: 60, effects: 35 }

export function windMix(speed, load = 0) {
  // No wind at idle. Limit the hiss at jet speed, even at full effect volume.
  const flow = Math.min(1, Math.max(0, speed / 85))
  return { hz: 245 + flow * 470 + load * 85, gain: flow * (0.38 + 0.09 * load) }
}

// Keep some feedback at idle without a constant, full-volume drone on the runway.
export function engineMix(p) {
  return p.grounded ? 0.22 + 0.78 * Math.max(p.throttle, Math.min(1, p.speed / 28)) : 1
}

// All sound is synthesized locally. The audio graph is created on a user gesture.
export function createSound(mix = defaultMix) {
  let ctx,
    master,
    motorBus,
    musicBus,
    schedule,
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
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {})
      return
    }
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    motorBus = ctx.createGain()
    musicBus = ctx.createGain()
    motorBus.gain.value = musicBus.gain.value = 0
    motorBus.connect(master)
    musicBus.connect(master)
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 165
    low.Q.value = 0.48
    // Modulate the engine bus, leaving the wind and course chimes independent.
    const motor = ctx.createGain()
    low.connect(motor).connect(motorBus)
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
    wind.Q.value = 0.45
    air = ctx.createGain()
    air.gain.value = 0
    source.connect(wind).connect(air).connect(motorBus)
    source.start()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  }
  let lastMusic = 0,
    lastMotor = 0
  function update(p, playEngine, playMusic = playEngine) {
    if (!ctx) return
    const t = ctx.currentTime
    const music = playMusic && enabled ? mix.music / 100 : 0
    const motor = playEngine && enabled ? (0.046 * engineMix(p) * mix.effects) / 100 : 0
    const starting = !lastMotor && motor > 0
    if (music !== lastMusic) {
      musicBus.gain.setTargetAtTime(music, t, music ? 0.18 : 0.06)
      lastMusic = music
    }
    if (music) {
      schedule ??= createMusic(ctx, musicBus)
      schedule()
    }
    if (motor !== lastMotor) {
      motorBus.gain.setTargetAtTime(motor, t, 0.07)
      lastMotor = motor
    }
    if (!motor) return
    const rotor = p.kind === 'heli'
    const load = rotor ? rotorLoad(p) : 0
    function tune(param, value, lag) {
      if (starting) param.setValueAtTime(value, t)
      else param.setTargetAtTime(value, t, lag)
    }
    if (rotor) tune(beat.frequency, (rotorRate(p, load) * 4) / (2 * Math.PI), 0.05)
    beatDepth.gain.setTargetAtTime(rotor ? 0.23 + load * 0.53 : 0, t, 0.045)
    const turbine = p.kind === 'jet' || p.kind === 'bike' || p.kind === 'pack'
    const hz = rotor ? 19 + 14 * load : turbine ? 65 + p.throttle * 83 : 29 + p.throttle * 28 + p.speed * 0.19
    tune(engine.frequency, hz, rotor ? 0.07 : 0.18)
    tune(pulse.frequency, hz * (rotor ? 3.94 : 2.024), rotor ? 0.07 : 0.19)
    const breeze = windMix(p.speed, load)
    tune(wind.frequency, breeze.hz, 0.3)
    air.gain.setTargetAtTime(breeze.gain, t, 0.24)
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
      g.gain.exponentialRampToValueAtTime(0.049, t + 0.025)
      g.gain.exponentialRampToValueAtTime(0.00001, t + 0.46)
      o.connect(g).connect(master)
      o.start(t)
      o.stop(t + 0.5)
    })
  }
  return {
    start,
    update,
    chime,
    get enabled() {
      return enabled
    },
    toggle() {
      enabled = !enabled
      if (enabled) start()
      if (ctx) master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.018)
      return enabled
    },
  }
}
