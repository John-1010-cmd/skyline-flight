import { clamp } from './flight.js'

// The stick can reach full deflection at every sensitivity. A soft centre
// keeps a resting thumb or a noisy sensor from cancelling an aerobatic trick.
export function deflection(x, y, sensitivity = 'normal', dead = 0.1) {
  const d = Math.hypot(x, y)
  if (d <= dead) return { x: 0, y: 0 }
  const curve = sensitivity === 'fine' ? 1.65 : sensitivity === 'fast' ? 0.8 : 1.15
  const magnitude = Math.pow((Math.min(1, d) - dead) / (1 - dead), curve)
  return { x: (x / d) * magnitude, y: (y / d) * magnitude }
}

export function inclination(beta, gamma, angle) {
  const rad = Math.PI / 180,
    b = beta * rad,
    g = gamma * rad,
    a = angle * rad
  // Project gravity onto the display axes, including reverse landscape.
  const x = Math.cos(b) * Math.sin(g),
    y = Math.sin(b),
    z = Math.cos(b) * Math.cos(g)
  return { roll: x * Math.cos(a) + y * Math.sin(a), pitch: Math.atan2(y * Math.cos(a) - x * Math.sin(a), z) }
}

function motionInput() {
  let active = false,
    baseline,
    sample,
    last = 0
  function read(e) {
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
    const angle = window.screen.orientation?.angle ?? window.orientation ?? 0
    const next = inclination(e.beta, e.gamma, angle)
    if (!baseline || baseline.angle !== angle) {
      baseline = { ...next, angle }
      sample = undefined
    }
    const d = next.pitch - baseline.pitch
    const x = (next.roll - baseline.roll) / 0.48
    const y = Math.atan2(Math.sin(d), Math.cos(d)) / 0.46
    sample = { x: (sample?.x ?? 0) * 0.6 + x * 0.4, y: (sample?.y ?? 0) * 0.6 + y * 0.4 }
    last = performance.now()
  }
  function reset() {
    baseline = sample = undefined
  }
  function stop() {
    window.removeEventListener('deviceorientation', read)
    active = false
    reset()
  }
  async function enable() {
    const sensor = window.DeviceOrientationEvent
    if (!sensor || !window.isSecureContext) return false
    try {
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') return false
    } catch {
      return false
    }
    active = true
    reset()
    window.addEventListener('deviceorientation', read)
    return true
  }
  return {
    enable,
    stop,
    reset,
    get active() {
      return active
    },
    get signal() {
      return !!sample && performance.now() - last < 600
    },
    axes(sensitivity) {
      return this.signal ? deflection(sample.x, sample.y, sensitivity, 0.13) : { x: 0, y: 0 }
    },
  }
}

function capture(element, start, move, release) {
  let owner = null
  const clear = () => {
    if (owner === null) return
    const id = owner
    owner = null
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
    release()
  }
  element.onpointerdown = (e) => {
    if (owner !== null || e.button !== 0) return
    e.preventDefault()
    try {
      element.setPointerCapture(e.pointerId)
    } catch {
      return
    }
    owner = e.pointerId
    start(e)
  }
  element.onpointermove = (e) => {
    if (owner === e.pointerId) move(e)
  }
  element.onpointerup =
    element.onlostpointercapture =
    element.onpointercancel =
      (e) => {
        if (owner === e.pointerId) clear()
      }
  return clear
}

export function flightControls(options, onLook) {
  const el = (id) => document.getElementById(id)
  const pad = el('pad'),
    stick = el('stick'),
    handle = stick.firstElementChild
  const motion = motionInput(),
    controls = new Set(),
    taps = new Set()
  let centre,
    axis,
    throttle = null,
    activeSlider = false,
    slot
  function steer(e) {
    const x = (e.clientX - centre.x) / centre.r,
      y = (centre.y - e.clientY) / centre.r
    const scale = centre.r / Math.max(1, Math.hypot(x, y))
    handle.style.transform = 'translate(' + x * scale + 'px,' + -y * scale + 'px)'
    axis = deflection(x, y, options.sensitivity)
  }
  const cancel = [
    capture(
      pad,
      (e) => {
        const box = stick.getBoundingClientRect(),
          bounds = pad.getBoundingClientRect()
        const x = box.left + box.width / 2,
          y = box.top + box.height / 2
        const floating = options.stick === 'floating'
        centre = {
          x: floating ? clamp(e.clientX, bounds.left + box.width * 0.41, bounds.right - box.width * 0.41) : x,
          y: floating
            ? clamp(e.clientY, bounds.top + box.height * 0.41, bounds.bottom - box.height * 0.41)
            : y,
          r: box.width * 0.34,
        }
        stick.style.transform = 'translate(' + (centre.x - x) + 'px,' + (centre.y - y) + 'px)'
        stick.classList.add('held')
        motion.reset()
        steer(e)
      },
      steer,
      () => {
        centre = axis = null
        handle.style.transform = stick.style.transform = ''
        stick.classList.remove('held')
        motion.reset()
      },
    ),
  ]
  for (const b of el('pedals').children) {
    const name = b.dataset.hold
    cancel.push(
      capture(
        b,
        () => {
          controls.add(name)
          taps.add(name)
          b.classList.add('held')
        },
        () => {},
        () => {
          controls.delete(name)
          b.classList.remove('held')
        },
      ),
    )
  }
  const range = el('thrust'),
    lever = el('lever')
  function slide(e) {
    throttle = clamp(Math.round(((slot.bottom - e.clientY) * 100) / slot.height), 0, 100) / 100
    display(throttle)
  }
  cancel.push(
    capture(
      range,
      (e) => {
        slot = lever.querySelector('.lever-slot').getBoundingClientRect()
        activeSlider = true
        lever.classList.add('held')
        slide(e)
      },
      slide,
      () => {
        activeSlider = false
        lever.classList.remove('held')
      },
    ),
  )
  range.oninput = () => {
    if (!activeSlider) throttle = range.valueAsNumber / 100
  }
  let shown = -1
  function display(v) {
    const value = Math.round(v * 100)
    if (value !== shown) {
      el('leverValue').textContent = value + '%'
      lever.style.setProperty('--thrust', value + '%')
      shown = value
    }
    if (range.valueAsNumber !== value) range.valueAsNumber = value
  }
  const camera = touchLook(el('look'), onLook)
  return {
    motion,
    camera,
    clear() {
      cancel.forEach((release) => release())
      controls.clear()
      taps.clear()
      throttle = null
      motion.reset()
      camera.clear()
    },
    paint(p, lift) {
      if (!activeSlider || controls.has('brake') || throttle === null) display(p.throttle)
      const b = el('brake')
      const label = p.grounded ? '刹车' : lift ? '悬停' : '收油'
      if (b.textContent !== label) b.textContent = label
    },
    read(p) {
      const held = (k) => controls.has(k) || taps.has(k)
      const brake = held('brake'),
        yaw = Number(held('right')) - Number(held('left'))
      const stick = axis || (p.orientation?.trick ? { x: 0, y: 0 } : motion.axes(options.sensitivity))
      const target = brake ? 0 : throttle
      if (!activeSlider || brake) throttle = null
      taps.clear()
      return { ...stick, yaw, brake, target }
    },
  }
}

function touchLook(element, onLook) {
  const fingers = new Map()
  const state = { yaw: 0, pitch: 0, zoom: 1 }
  const span = () => {
    const [a, b] = fingers.values()
    return Math.max(8, Math.hypot(a.x - b.x, a.y - b.y))
  }
  let lastTap = 0
  element.onpointerdown = (e) => {
    if (fingers.size >= 2) return
    try {
      element.setPointerCapture(e.pointerId)
    } catch {
      return
    }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size === 2) lastTap = 0
    else {
      if (e.timeStamp - lastTap < 300 && lastTap) state.zoom = 1
      lastTap = e.timeStamp
    }
  }
  element.onpointermove = (e) => {
    const item = fingers.get(e.pointerId)
    if (!item) return
    const dx = e.clientX - item.x,
      dy = e.clientY - item.y
    if (!dx && !dy) return
    const before = fingers.size === 2 ? span() : 0
    item.x = e.clientX
    item.y = e.clientY
    lastTap = 0
    onLook()
    if (before) state.zoom = clamp((state.zoom * span()) / before, 0.78, 1.58)
    else {
      state.yaw += (dx * 6) / innerWidth
      state.pitch = clamp(state.pitch + (dy * 2.4) / innerHeight, -0.85, 0.85)
    }
  }
  element.onpointerup =
    element.onpointercancel =
    element.onlostpointercapture =
      (e) => fingers.delete(e.pointerId)
  return {
    frame(dt) {
      if (!fingers.size) {
        const fade = Math.exp(-9 * dt)
        state.yaw *= fade
        state.pitch *= fade
        if (Math.abs(state.yaw) + Math.abs(state.pitch) < 0.001) state.yaw = state.pitch = 0
      }
      return state
    },
    clear() {
      for (const id of fingers.keys()) if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
      fingers.clear()
      lastTap = state.yaw = state.pitch = 0
      state.zoom = 1
    },
  }
}
