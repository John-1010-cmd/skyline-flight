import { Euler, Quaternion } from 'three'
import { clamp } from './flight.js'
import { fleet, types } from './fleet.js'

const tau = 2 * Math.PI

// Only the home preview receives this orientation. The background stays on
// its original heading so a drag can turn the model without spinning the lake.
export function turntablePose() {
  const rotation = new Euler(),
    offset = new Quaternion()
  const orientation = { body: new Quaternion() }
  const state = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, spin: false, active: false, expanded: false }
  function reset(expanded = false, magnification = 1.28) {
    Object.assign(state, {
      yaw: 0,
      pitch: 0,
      zoom: expanded ? magnification : 1,
      x: 0,
      y: 0,
      spin: false,
      active: expanded,
      expanded,
    })
  }
  function turn(dx, dy) {
    state.active = true
    state.spin = false
    state.yaw = (state.yaw + tau * dx) % tau
    state.pitch = clamp(state.pitch + Math.PI * dy, -1.74, 1.32)
  }
  function pan(dx, dy) {
    const limit = Math.max(0, (state.zoom - 0.84) * 0.47)
    state.x = clamp(state.x + dx, -limit, limit)
    state.y = clamp(state.y + dy, -limit, limit)
  }
  function zoom(factor, ax = 0, ay = 0) {
    state.active = state.expanded = true
    const target = clamp(state.zoom * factor, 0.72, 4.5)
    const gain = target / state.zoom - 1
    state.zoom = target
    pan(gain * (state.x - ax), gain * (state.y - ay))
  }
  function frame(camera, p, dt) {
    if (!state.active) {
      p.orientation = null
      return
    }
    if (state.spin) state.yaw = (state.yaw + dt * 0.414) % tau
    const { pitch, yaw, x, y, zoom, expanded } = state
    // Fold tilt into the camera's local X axis and yaw around the model's Y.
    const q = orientation.body
    q.setFromEuler(rotation.set(p.pitch, -p.heading + yaw, -p.bank, 'YXZ'))
    offset.setFromEuler(rotation.set(pitch, 0, 0))
    offset.premultiply(camera.quaternion)
    offset.multiply(rotationInverse.copy(camera.quaternion).invert())
    q.premultiply(offset)
    p.orientation = orientation
    if (expanded) {
      const a = camera.aspect
      camera.setViewOffset(
        a * zoom,
        zoom,
        ((zoom - 1) * 0.5 - x) * a,
        (zoom - 1) * 0.5 - y + (p.kind === 'pack' ? 0.047 : 0.015),
        a,
        1,
      )
    }
  }
  const rotationInverse = new Quaternion()
  return { state, turn, zoom, pan, reset, frame }
}

// Frame each type using its swept envelope. The upright suit has much
// more room on a narrow screen than a rotor or a long fixed wing.
export function inspectionZoom(kind, aspect) {
  if (aspect < 0.91) {
    if (kind === 'pack') return 1.42
    if (kind === 'bike') return 1.26
    return 1.14
  }
  if (kind === 'pack') return clamp(2.12 / aspect, 1.19, 2.15)
  if (kind === 'bike') return 1.5
  if (kind === 'heli') return 1.25
  return 1.28
}

export function modelViewer(select, launch) {
  const el = (id) => document.getElementById(id)
  const home = el('showcase'),
    stage = el('modelStage')
  const pose = turntablePose()
  const { state } = pose
  const pointers = new Map()
  const defaultZoom = () =>
    inspectionZoom(kind, innerWidth / innerHeight) *
    (innerHeight <= 420 && matchMedia('(any-pointer: coarse)').matches ? 0.9 : 1)
  let kind,
    panMode = false,
    pausedAt,
    fitted
  function sync() {
    home.classList.toggle('inspecting', state.expanded)
    stage.classList.toggle('panning', panMode)
    el('modelZoom').textContent = Math.round(state.zoom * 100) + '%'
    el('modelMinus').disabled = state.zoom <= 0.721
    el('modelPlus').disabled = state.zoom >= 4.499
    el('modelSpin').setAttribute('aria-pressed', state.spin)
    el('modelPan').setAttribute('aria-pressed', panMode)
    el('modelOpen').setAttribute('aria-expanded', state.expanded)
    el('modelName').textContent = fleet[kind].name
    el('modelCode').textContent = fleet[kind].code
  }
  function release() {
    for (const id of pointers.keys()) if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id)
    pointers.clear()
    stage.classList.remove('holding')
  }
  function reset(expanded = false) {
    release()
    panMode = false
    pausedAt = undefined
    fitted = defaultZoom()
    pose.reset(expanded, fitted)
    sync()
  }
  function open() {
    if (!state.expanded) {
      fitted = defaultZoom()
      pose.zoom(fitted)
    }
    sync()
  }
  function close() {
    reset()
    el('modelOpen').focus({ preventScroll: true })
  }
  function magnify(gain, x = innerWidth / 2, y = innerHeight / 2) {
    const anchored = state.expanded
    pose.zoom(gain, anchored ? x / innerWidth - 0.5 : 0, anchored ? y / innerHeight - 0.5 : 0)
    sync()
  }
  function spin() {
    open()
    state.spin = !state.spin
    panMode = false
    sync()
  }
  const change = (step) => select(types[(types.indexOf(kind) + step + types.length) % types.length])
  el('modelOpen').onclick = () => {
    open()
    el('modelSpin').focus({ preventScroll: true })
  }
  el('modelExit').onclick = close
  el('modelReset').onclick = () => reset(true)
  el('modelSpin').onclick = spin
  el('modelPan').onclick = () => {
    panMode = !panMode
    state.spin = false
    sync()
  }
  el('modelPlus').onclick = () => magnify(1.23)
  el('modelMinus').onclick = () => magnify(1 / 1.23)
  el('modelPrev').onclick = () => change(-1)
  el('modelNext').onclick = () => change(1)
  el('modelFly').onclick = launch
  stage.ondblclick = (e) => {
    if (!state.expanded) open()
    else if (state.zoom > defaultZoom() + 0.01) reset(true)
    else magnify(1.78, e.clientX, e.clientY)
  }
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)
      magnify(Math.exp(-clamp(pixels * (e.ctrlKey ? 0.009 : 0.00175), -0.32, 0.32)), e.clientX, e.clientY)
    },
    { passive: false },
  )
  stage.oncontextmenu = (e) => e.preventDefault()
  const pair = () => {
    const [a, b] = pointers.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(4, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  stage.onpointerdown = (e) => {
    if (pointers.size >= 2) return
    if (e.button === 2 && !state.expanded) open()
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try {
      stage.setPointerCapture(e.pointerId)
    } catch (error) {
      // The OS can end a contact while the main thread is rendering.
      if (error.name !== 'NotFoundError') throw error
    }
    stage.classList.add('holding')
    state.spin = false
    sync()
  }
  stage.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const before = pointers.size === 2 ? pair() : null
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    if (before) {
      const after = pair()
      magnify(after.d / before.d, before.x, before.y)
      pose.pan((after.x - before.x) / innerWidth, (after.y - before.y) / innerHeight)
    } else if (panMode || e.buttons === 2 || (state.expanded && e.shiftKey)) {
      pose.pan(dx / innerWidth, dy / innerHeight)
    } else pose.turn(dx / Math.min(stage.clientWidth, innerHeight * 1.3), dy / stage.clientHeight)
  }
  stage.onpointerup =
    stage.onpointercancel =
    stage.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId)
        if (!pointers.size) stage.classList.remove('holding')
      }
  window.addEventListener('blur', release)
  window.addEventListener('resize', () => {
    if (!state.expanded || state.x !== 0 || state.y !== 0) return
    if (Math.abs(state.zoom - fitted) < 0.001) {
      fitted = defaultZoom()
      state.zoom = fitted
      sync()
    }
  })
  function key(code) {
    if (code === 'Escape' && state.active) {
      if (state.expanded) close()
      else reset()
      return true
    }
    if (code === 'KeyI') {
      if (state.expanded) close()
      else open()
      return true
    }
    if (code === 'Equal' || code === 'NumpadAdd') {
      magnify(1.23)
      return true
    }
    if (code === 'Minus' || code === 'NumpadSubtract') {
      magnify(1 / 1.23)
      return true
    }
    if (!state.expanded) return false
    if (code === 'Digit0' || code === 'Numpad0') reset(true)
    else if (code === 'KeyR') spin()
    else if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) {
      pose.turn(
        code === 'KeyA' ? -0.03 : code === 'KeyD' ? 0.03 : 0,
        code === 'KeyW' ? -0.035 : code === 'KeyS' ? 0.035 : 0,
      )
      sync()
    } else return false
    return true
  }
  return {
    frame: pose.frame,
    key,
    reset,
    release,
    select(id) {
      kind = id
      const running = state.spin
      reset(state.expanded)
      state.spin = running
      sync()
    },
    time(t) {
      if (!state.active) pausedAt = undefined
      else if (pausedAt === undefined) pausedAt = t
      return pausedAt ?? t
    },
    expanded: () => state.expanded,
  }
}
