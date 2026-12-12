// 晨航 · Morning Departure. Original score in D major, 76 bpm.
// Each bar has a bass note, three string voices and a piano line on an eighth-note grid.
// A dash lets the preceding note ring. The return uses a different accompaniment.
const score = [
  [38, 54, 57, 64, 'A4 - D5 - - E5 F#5 -'],
  [37, 52, 57, 61, '- E5 - - C#5 - A4 -'],
  [35, 50, 54, 57, 'B4 - - D5 - - A4 -'],
  [31, 47, 54, 57, '- - - - - - - -'],
  [30, 50, 57, 62, 'F#4 - A4 - D5 - - A4'],
  [28, 47, 54, 55, 'B4 - - A4 G4 - - -'],
  [31, 47, 50, 57, '- D4 G4 - A4 - B4 -'],
  [33, 52, 57, 62, 'A4 - - - - - - -'],

  [35, 50, 54, 61, 'D5 - - E5 F#5 - - A5'],
  [33, 49, 52, 57, 'E5 - - - - C#5 B4 -'],
  [31, 47, 50, 54, 'B4 - D5 - - A4 - -'],
  [38, 54, 57, 64, '- - F#4 - - - - A4'],
  [31, 47, 50, 57, 'G4 - D5 - - - E5 -'],
  [33, 49, 52, 59, 'C#5 - - A4 - - E4 -'],
  [35, 50, 54, 57, 'F#4 - B4 - A4 - - -'],
  [37, 52, 57, 61, '- - - - - A4 B4 C#5'],

  [38, 54, 57, 64, 'D5 - - A5 - F#5 E5 -'],
  [33, 52, 57, 61, '- C#5 - - E5 - - -'],
  [31, 50, 54, 59, 'D5 - B4 - - D5 - E5'],
  [30, 50, 57, 62, 'F#5 - - - - - A4 -'],
  [28, 47, 50, 55, 'B4 - - G4 D5 - E5 -'],
  [30, 49, 52, 57, 'C#5 - - A4 - - - F#4'],
  [31, 47, 50, 57, 'G4 - A4 - B4 - - D5'],
  [33, 52, 57, 61, 'E5 - - - - - - -'],

  [35, 50, 54, 57, 'D5 - - B4 - - F#4 -'],
  [30, 49, 52, 57, 'A4 - - - - - - -'],
  [31, 47, 50, 54, 'B4 - A4 - - G4 - -'],
  [33, 52, 57, 62, 'E4 - - - - - - A4'],
  [38, 54, 57, 64, 'F#4 - A4 - - D5 - -'],
  [28, 47, 50, 55, '- - B4 - A4 - - -'],
  [31, 47, 50, 57, 'G4 - - - D4 - - -'],
  [33, 52, 57, 62, '- - - - - - - -'],
]
const beat = 60 / 76
const bar = 4 * beat
const pitches = { D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, C: 0 }
const midi = (name) => (Number(name.slice(-1)) + 1) * 12 + pitches[name[0]] + Number(name.includes('#'))

export function phrase(index) {
  const i = index % score.length
  const [root, low, mid, high, line] = score[i]
  const notes = []
  function add(string, pitch, offset, gain, seconds, pan) {
    notes.push({ string, pitch, at: (offset * beat) / 2, gain, seconds, pan })
  }
  const swell = 0.8 + 0.2 * Math.sin((i * Math.PI) / 32)
  add(true, root, 0, 0.068 * swell, bar + 1.2, 0)
  for (const [j, voice] of [low, mid, high].entries())
    add(true, voice, j * 0.19, (j === 0 ? 0.038 : 0.031) * swell, bar + 1.5, (j - 1) * 0.46)
  const returning = Math.floor(index / score.length) % 2
  add(false, root + 12, 0, 0.065, 3.6, -0.21)
  if (i % 4 !== 3 || returning) {
    add(false, returning ? mid : low, 1.05, 0.038, 2.7, -0.32)
    add(false, returning ? high : mid, 3.06, 0.045, 2.9, 0.34)
    if (i >= 8 && i < 24) add(false, high, 5.08, 0.035, 2.4, -0.22)
    if (returning) add(false, mid + 12, 6.92, 0.03, 2.35, 0.28)
  }
  line.split(' ').forEach((name, j) => {
    if (name !== '-') add(false, midi(name), j + (j % 2 ? 0.044 : 0), j % 2 ? 0.094 : 0.118, 3.9, 0.1)
  })
  return notes
}

// Add a damped sinusoid with a two-sample recurrence. Only two reusable, mono
// instrument samples are synthesized, regardless of the length of a flight.
function partial(buffer, hz, level, decay) {
  const data = buffer.getChannelData(0)
  const phase = (2 * Math.PI * hz) / buffer.sampleRate
  const r = Math.exp(-decay / buffer.sampleRate)
  const a = 2 * Math.cos(phase) * r,
    b = r * r
  let last = -level * Math.sin(phase),
    value = 0
  for (let i = 0; i < data.length; i++) {
    data[i] += value
    const next = a * value - b * last
    last = value
    value = next
  }
}

function instruments(ctx) {
  const rate = 24000
  const felt = ctx.createBuffer(1, rate * 5, rate)
  // Slight inharmonicity and paired strings, with faster decay in the upper partials.
  const amplitudes = [0.6, 0.235, 0.103, 0.066, 0.035, 0.045, 0.019, 0.012, 0.009]
  amplitudes.forEach((v, i) => {
    const n = i + 1
    const hz = 220 * n * Math.sqrt(1 + 0.00012 * n * n)
    partial(felt, hz, v * 0.64, 0.92 + 0.15 * n)
    partial(felt, hz * 1.0019, v * 0.36, 0.85 + 0.16 * n)
    partial(felt, hz * 0.998, v * 0.35, 9 + 0.5 * n)
  })
  // Frequencies are integer cycles over six seconds for a seamless sustained bow.
  const strings = ctx.createBuffer(1, rate * 6, rate)
  for (let n = 1; n <= 8; n++) {
    const amp = 0.36 / Math.pow(n, 1.85)
    for (const detune of [-4, 0, 3]) partial(strings, n * (220 + detune / 6), amp, 0)
  }
  return { felt, strings }
}

export function createMusic(ctx, destination) {
  const { felt, strings } = instruments(ctx)
  const delay = ctx.createDelay(1)
  delay.delayTime.value = beat * 0.75
  const echo = ctx.createGain()
  echo.gain.value = 0.23
  const soft = ctx.createBiquadFilter()
  soft.frequency.value = 1650
  delay.connect(soft).connect(echo)
  echo.connect(destination)
  echo.connect(delay)
  const left = ctx.createStereoPanner(),
    right = ctx.createStereoPanner()
  left.pan.value = -0.55
  right.pan.value = 0.55
  for (const pan of [left, right]) pan.connect(destination)
  function play(note, start) {
    const { string, pitch, gain, seconds, pan } = note
    const src = ctx.createBufferSource()
    src.buffer = string ? strings : felt
    src.loop = string
    src.playbackRate.value = 2 ** ((pitch - 57) / 12)
    const volume = ctx.createGain()
    const end = start + seconds
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(gain, start + (string ? 1.28 : 0.013))
    volume.gain.setValueAtTime(gain, end - (string ? 1.84 : 0.65))
    volume.gain.linearRampToValueAtTime(0, end)
    src.connect(volume)
    volume.connect(pan < 0 ? left : pan > 0.2 ? right : destination)
    if (!string) volume.connect(delay)
    src.start(start)
    src.stop(end + 0.025)
  }
  let next = 0,
    index = 0
  // Schedule entire bars on the audio clock. Long frames never bunch up overdue notes.
  return () => {
    const now = ctx.currentTime
    if (next < now) next = now + 0.035
    if (next > now + 0.8) return
    for (const note of phrase(index++)) play(note, next + note.at)
    next += bar
  }
}
