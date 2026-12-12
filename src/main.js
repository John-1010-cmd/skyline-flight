import { flightControls } from './controls.js'
import { preferences, deviceSettings } from './preferences.js'
import { landscapeGate, touchDevice, fullscreen, fullscreenHint } from './display.js'
import { autoQuality } from './performance.js'
import { modelViewer } from './turntable.js'
import { portraitLens } from './portrait-lens.js'
import * as T from 'three'
import { environment } from './environment.js'
import { scenery } from './scenery.js'
import { heightAt } from './terrain.js'
import { hangar } from './vehicles.js'
import { fleet, types, equip } from './fleet.js'
import { fleetCards, shadowMap } from './showcase.js'
import { skies } from './weather.js'
import { angles, filmCamera, previewPose, scenes, showcasePose, shotLength, tourPose } from './cinema.js'
import { aircraft, advance, approach, clamp, gates, mountainPass, recover, skim, timecode } from './flight.js'
import { route, trails } from './route.js'
import { createHud, el } from './hud.js'
import { createSound } from './sound.js'
import { startTrick, tricks, trickProgress } from './aerobatics.js'
import { flightCamera } from './camera.js'

const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(53, 1, 0.32, 19500)
let renderer
try {
  renderer = new T.WebGLRenderer({
    canvas: el('view'),
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
} catch (error) {
  el('loading').querySelector('span').textContent = '浏览器无法启动 WebGL 2，请开启硬件加速后重载。'
  throw error
}
const sky = environment(scene, renderer, touchDevice.matches),
  details = scenery(scene)
// Reflect only the physical world. Navigation rings, the player and HUD are excluded.
scene.traverse((object) => object.layers.enable(1))
const airframes = new T.Group()
const model = hangar(airframes, shadowMap)
fleetCards(el('fleetList'), selectAircraft)
scene.add(airframes)
const options = preferences()
const rings = route(scene),
  vapor = trails(scene),
  hud = createHud(),
  audio = createSound(options)
const portrait = portraitLens(scene)
const keys = new Set(),
  taps = new Set()
const quality = autoQuality(options.quality, touchDevice.matches)
const touch = flightControls(options, () => {
  if (view >= 2) {
    view = 0
    el('camera').classList.remove('active')
    el('camera').dataset.hint = angles[0] + ' · 切换视角 C'
    resize()
  }
})
const settings = deviceSettings(options, touch, (value) => {
  quality.set(value)
  resize()
})
let mode = 'course',
  departure = 'ground',
  first = false
let kind = options.kind,
  preset = options.preset,
  screen = 'home',
  returnTo = 'home',
  view = 0,
  tourView = 0,
  tourTime = 0,
  preview = previewPose(kind),
  choiceKind,
  choiceSky,
  lastShot = -1
let plane = aircraft(),
  phase = 'ready',
  panel = '',
  time = 0,
  passed = false
let toastTimer = 0,
  lastFocus,
  choiceMode,
  choiceDeparture
let last = 0,
  frozen = false,
  audition = false,
  background = false
function syncAudio() {
  const active = !background && !document.hidden && !landscapeGate.matches
  const previewing = panel === 'device' && audition
  const flying = screen === 'flight' && phase === 'flying' && !panel
  const music = flying || previewing || (screen === 'tour' && !panel)
  audio.update(previewing ? preview : plane, active && (flying || previewing), active && music)
}
function resize() {
  if (landscapeGate.matches) return
  frozen = false
  el('game').dataset.quality = quality.name
  const w = innerWidth,
    h = innerHeight
  camera.aspect = w / h
  camera.clearViewOffset()
  camera.zoom = 1
  camera.fov = (first && screen === 'flight') || (screen === 'tour' && tourView === 2) ? 76 : 53
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(quality.pixelRatio(w, h, devicePixelRatio || 1))
  renderer.setSize(w, h, false)
}
resize()
window.addEventListener('resize', resize)
el('homeBrand').appendChild(document.querySelector('.top-left .brand').cloneNode(true))
const viewer = modelViewer(selectAircraft, launch)
selectAircraft(kind)
function selectAircraft(id) {
  if (options.kind !== id) {
    options.kind = id
    options.save()
  }
  kind = id
  viewer.select(id)
  preview = previewPose(id)
  for (const b of el('fleetList').children) b.setAttribute('aria-pressed', String(b.dataset.kind === id))
  el('fleetCount').textContent = String(types.indexOf(id) + 1).padStart(2, '0') + ' / 05'
}
function chooseSky(name) {
  if (options.preset !== name) {
    options.preset = name
    options.save()
  }
  preset = name
  el('weatherHome').querySelector('span').textContent = skies[name]
  el('filmSky').querySelector('span').textContent = skies[name]
  el('filmSky').setAttribute('aria-label', '切换天气，当前为' + skies[name])
  for (const b of el('skyOptions').children) b.setAttribute('aria-pressed', String(b.dataset.sky === name))
  hideSkies()
}
function hideSkies() {
  el('skyOptions').hidden = true
  el('weatherHome').setAttribute('aria-expanded', 'false')
}
function nextSky() {
  const list = Object.keys(skies)
  chooseSky(list[(list.indexOf(preset) + 1) % list.length])
  if (screen === 'flight') toast('天气 · ' + skies[preset])
}
for (const [id, label] of Object.entries(skies)) {
  const b = document.createElement('button')
  b.dataset.sky = id
  b.innerHTML = label + '<svg class="icon"><use href="#i-check"/></svg>'
  b.onclick = () => chooseSky(id)
  el('skyOptions').appendChild(b)
}
chooseSky(preset)
el('weatherHome').onclick = () => {
  const options = el('skyOptions')
  if (!options.hidden) return hideSkies()
  const box = el('weatherHome').getBoundingClientRect()
  options.hidden = false
  el('weatherHome').setAttribute('aria-expanded', 'true')
  options.style.left = Math.min(box.left, innerWidth - options.offsetWidth - 10) + 'px'
  options.style.top = box.bottom + 8 + 'px'
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#weatherHome,#skyOptions')) hideSkies()
})
function changeScreen(next) {
  viewer.reset()
  clearInput()
  hideSkies()
  toast('')
  el('game').classList.remove('clean-view')
  el('game').dataset.screen = screen = next
  el('cut').hidden = true
  document.activeElement?.blur()
  resize()
  syncAudio()
}
function launch() {
  changeScreen('flight')
  reset()
  begin()
}
function toggleTour() {
  audio.start()
  if (screen === 'tour') {
    changeScreen(returnTo)
    return
  }
  returnTo = screen
  tourTime = 0
  tourView = 0
  lastShot = -1
  el('filmView').querySelector('span').textContent = '自动运镜'
  preview = previewPose(kind)
  changeScreen('tour')
}
el('launch').onclick = launch
el('watch').onclick = el('filmExit').onclick = toggleTour
el('filmView').onclick = changeCamera
el('filmSky').onclick = nextSky
el('configHome').onclick = () => showPanel('mode')
el('helpHome').onclick = () => showPanel('help')
el('deviceHome').onclick = () => showPanel('device')
el('fullHome').onclick = el('fullFlight').onclick = async () => {
  clearInput()
  if (!(await fullscreen()) && !panel) showPanel('fullscreen')
}
for (const id of ['help', 'helpHome']) {
  if (touchDevice.matches) el(id).querySelector('use').setAttribute('href', '#i-touch')
}
function clearInput() {
  keys.clear()
  taps.clear()
  touch.clear()
}
function setPhase(value) {
  phase = value
  el('game').dataset.state = phase
  el('start').hidden = phase !== 'ready'
  el('start').querySelector('span').textContent = plane.grounded
    ? '准备起飞'
    : plane.next
      ? '继续飞行'
      : '开始飞行'
  syncAudio()
}
function toast(text, kind = '', duration = 1900) {
  clearTimeout(toastTimer)
  const box = el('toast')
  box.hidden = !text
  box.className = kind
  box.textContent = text
  if (text)
    toastTimer = setTimeout(() => {
      box.hidden = true
    }, duration)
}
const departures = {
  air: (id) => equip(aircraft(), id),
  ground: (id) => equip(aircraft(true), id),
  lake: skim,
  mountain: (id) => equip(mountainPass(), id),
}
const freeDepartures = ['lake', 'mountain']
function reset() {
  clearInput()
  toast('')
  el('game').classList.remove('clean-view')
  plane = mode === 'landing' ? approach(kind) : departures[departure](kind)
  passed = false
  setPhase('ready')
}
function begin() {
  if (phase !== 'ready') return
  document.activeElement?.blur()
  audio.start()
  setPhase('flying')
}
function retry() {
  closePanel(true)
  if (mode === 'course' && plane.next > 0 && plane.next < gates.length) {
    plane = equip(recover(plane.next, plane.elapsed), kind)
    setPhase('ready')
    toast('已返回第 ' + plane.next + ' 个航环')
  } else reset()
}
function changeCamera() {
  if (screen === 'tour') {
    tourView = (tourView + 1) % (angles.length + 1)
    el('filmView').querySelector('span').textContent = tourView ? angles[tourView - 1] : '自动运镜'
    resize()
    return
  }
  touch.camera.clear()
  view = (view + 1) % angles.length
  first = view === 1
  resize()
  el('camera').classList.toggle('active', view !== 0)
  el('camera').dataset.hint = angles[view] + ' · 切换视角 C'
  toast(angles[view] + '视角')
}
function toggleSound() {
  const enabled = audio.toggle()
  const label = enabled ? '关闭声音' : '开启声音'
  for (const b of [el('sound'), el('filmSound')]) {
    b.querySelector('use').setAttribute('href', enabled ? '#i-volume' : '#i-mute')
    b.setAttribute('aria-label', label)
    b.dataset.hint = label + ' M'
  }
  el('filmSound').title = label + ' M'
  syncAudio()
  if (!panel && screen === 'flight') toast(enabled ? '声音已开启' : '声音已关闭')
}

const icon = (id) => '<svg class="icon"><use href="#i-' + id + '"/></svg>'
const button = (text, action, name, primary = false) =>
  '<button class="' +
  (primary ? 'primary' : 'secondary') +
  '" data-action="' +
  action +
  '">' +
  (name ? icon(name) : '') +
  text +
  '</button>'
const title = (text) => '<h2 id="panelTitle">' + text + '</h2>'
const guide = (name, ...items) =>
  '<div class="guide"><span>' +
  name +
  '</span><span>' +
  items.map((k) => '<kbd>' + k + '</kbd>').join('') +
  '</span></div>'
const errors = {
  obstacle: '飞机碰到了障碍物。请保持安全高度，留意桥塔、树木和建筑。',
  water: '飞机触水了。靠近水面时轻轻抬头，留出爬升的空间。',
  terrain: '飞机碰到了地面。提前爬升，避开前方的山坡。',
  get overrun() {
    return fleet[kind].lift
      ? '滑出了跑道。接地后及时刹车，再向上操纵即可起飞。'
      : '飞机滑出了跑道。保持对正中线，速度达到 ' + (kind === 'jet' ? 123 : 94) + ' km/h 后抬头。'
  },
  get hard() {
    return fleet[kind].lift
      ? '着陆过重。对准跑道，减速至悬停后再缓慢下降。'
      : '着陆过重。对准跑道，将空速降到 ' +
          (kind === 'jet' ? 120 : 95) +
          '–145 km/h，接地前轻轻抬头，减小下降率。'
  },
  boundary: '你已经飞出海湾空域。可以从上一个航环重新出发。',
}
let previousPanel = ''
function showPanel(type, reason = '') {
  viewer.release()
  hideSkies()
  el('game').classList.remove('clean-view')
  if (!panel) lastFocus = document.activeElement
  previousPanel = panel
  audition = false
  panel = type
  clearInput()
  toast('')
  syncAudio()
  const choice = (name, label, active) =>
    '<button class="choice' +
    (active ? ' selected' : '') +
    '" aria-pressed="' +
    active +
    '" data-action="' +
    name +
    '">' +
    label +
    '</button>'
  const course = mode === 'course'
  const restart = button('重新开始', 'restart', 'reload')
  let html = ''
  if (type === 'fullscreen') {
    html = title('全屏显示') + '<p>' + fullscreenHint() + '</p>' + button('知道了', 'close', 'check', true)
  } else if (type === 'device') {
    html = settings.html()
  } else if (type === 'help' && touchDevice.matches) {
    html = viewer.expanded()
      ? title('查看机型') +
        '<p>单指拖动旋转，双指捏合缩放。两指一起拖动可以平移画面。点复位键恢复默认取景。</p>'
      : title('横屏驾驶') +
        '<div class="touch-guide">' +
        guide('俯仰和滚转', '左手摇杆') +
        guide('油门', '上下滑动右侧滑杆') +
        guide('悬停转向', '左右轻推摇杆') +
        guide('空中特技', '持续横推或上推摇杆') +
        guide('环视', '单指拖动，松手回正') +
        guide('镜头缩放', '双指捏合，双击复位') +
        '</div><p>固定翼上推油门加速，特技飞机到 94 km/h、战斗机到 123 km/h 后上推摇杆。接地后将油门拉到底刹车。</p><p>背包、摩托和直升机上推摇杆起飞。油门拉到底减速悬停，停稳后上下推杆升降，左右推杆转向。可在齿轮设置里开启体感驾驶。</p>'
    html += button('知道了', 'close', 'check', true)
  } else if (type === 'help' && viewer.expanded()) {
    html =
      title('展台操作') +
      guide('左右旋转', 'A', 'D') +
      guide('俯视 / 仰视', 'W', 'S') +
      guide('放大 / 缩小', '+', '−') +
      guide('自动旋转或停止', 'R') +
      guide('恢复取景', '0') +
      guide('切换机型', '←', '→') +
      guide('返回选机', 'Esc', 'I') +
      '<p>拖动模型旋转，滚动滚轮或双指捏合缩放。按住鼠标右键拖动或双指移动可以平移取景。</p>' +
      button('知道了', 'close', 'check', true)
  } else if (type === 'help') {
    html =
      title('飞行操作') +
      (screen === 'home' ? guide('进入模型展台', 'I') : '') +
      guide('抬头 / 低头', '↑', '↓') +
      guide('左滚转 / 右滚转', '←', '→', 'A', 'D') +
      guide('加油门 / 减油门', 'W', 'S') +
      guide('向左 / 向右微调航向', 'Q', 'E') +
      guide('一键左滚 / 右滚 / 内筋斗', 'Z', 'X', 'L') +
      guide('追尾 / 机头 / 侧向 / 环绕', 'C') +
      guide('切换天气 / 观赏巡航', 'T', 'O') +
      guide('开启或关闭声音', 'M') +
      guide('隐藏 / 显示飞行界面', 'V') +
      guide('返回上一航环或起点', 'R') +
      guide('暂停 / 继续', 'Esc') +
      guide('开始 / 地面刹车', 'Space') +
      '<p>按住方向键可连续滚转或翻筋斗。松杆保持姿态。按 Z、X 或 L 做一圈特技，推杆可随时接管。</p><p>特技飞机和战斗机在跑道加速至 94 和 123 km/h 后按 ↑ 抬头。背包、摩托和直升机按 ↑ 垂直起飞，空中按空格减速悬停，悬停时用 ↑ ↓ 升降、Q E 转向。</p>' +
      button('知道了', 'close', 'check', true)
  } else if (type === 'mode') {
    choiceMode = mode
    choiceDeparture = departure
    choiceKind = kind
    choiceSky = preset
    html =
      title('飞行设置') +
      '<div class="mode-grid"><div><h3>飞行模式</h3><div class="choices">' +
      choice('course', '海湾穿越', course) +
      choice('free', '自由飞行', mode === 'free') +
      choice('landing', '降落练习', mode === 'landing') +
      '</div>' +
      '<p id="description"></p><div id="spawnOptions"><h3>出发位置</h3><div class="choices">' +
      choice('ground', '跑道起飞', departure === 'ground') +
      choice('air', '空中出发', departure === 'air') +
      choice('lake', '贴湖出发', departure === 'lake') +
      choice('mountain', '雪山出发', departure === 'mountain') +
      '</div></div>' +
      '</div><div><h3>飞行器</h3><div class="fleet-choices">' +
      types.map((id) => choice('fly-' + id, fleet[id].name, id === kind)).join('') +
      '</div>' +
      '<p id="vehicleTip" class="fleet-desc"></p><h3>天气与时段</h3><div class="sky-choices">' +
      Object.entries(skies)
        .map(([id, name]) => choice('sky-' + id, name, id === preset))
        .join('') +
      '</div></div></div>' +
      (screen !== 'flight' || (phase === 'ready' && plane.next === 0)
        ? ''
        : '<p class="restart-note">更换机型、模式或出发位置会重新开始飞行。</p>') +
      button('应用设置', 'apply', 'check', true)
  } else if (type === 'pause') {
    html =
      title(phase === 'ready' ? '飞行菜单' : '已暂停') +
      '<p>' +
      (course
        ? '海湾穿越 · 已穿过 ' + plane.next + ' / ' + gates.length + ' 个航环'
        : mode === 'landing'
          ? '降落练习'
          : '自由飞行') +
      '　' +
      timecode(plane.elapsed) +
      '</p>' +
      button(phase === 'ready' ? '返回准备' : '继续飞行', 'close', 'play', true) +
      button('飞行设置', 'mode', 'aim') +
      button('操控、画质与声音', 'device', 'gear') +
      (touchDevice.matches && phase === 'flying' ? button('隐藏仪表', 'clean', 'camera') : '') +
      button('观赏巡航', 'tour', 'film') +
      button('操作说明', 'help', 'keys') +
      (phase === 'flying' ? restart : '') +
      button('返回首页', 'home', 'plane')
  } else if (type === 'crash') {
    html =
      title('飞行中断') +
      '<p>' +
      errors[reason] +
      '</p>' +
      button(course && plane.next ? '从上一航环重试' : '返回起点', 'retry', 'reload', true) +
      (course && plane.next ? restart : '') +
      button('飞行设置', 'mode', 'aim')
  } else if (type === 'finish') {
    html =
      title('海湾穿越完成') +
      '<p>全部 ' +
      gates.length +
      ' 个航环已通过，用时 ' +
      timecode(plane.elapsed) +
      '。可以继续自由飞行，尝试在小地图上的直跑道降落。</p>' +
      button('继续自由飞行', 'continue', 'plane', true) +
      restart
  } else {
    html =
      title('平稳着陆') +
      '<p>本次飞行用时 ' +
      timecode(plane.elapsed) +
      '，接地空速 ' +
      Math.round(plane.speed * 3.6) +
      ' km/h。</p>' +
      (mode === 'landing'
        ? button('再次练习', 'restart', 'reload', true) + button('继续自由飞行', 'continue', 'plane')
        : button('滑行并再次起飞', 'close', 'plane', true) + restart)
  }
  el('panel').dataset.panel = type
  el('panelBody').innerHTML = html
  if (type === 'device') {
    settings.bind()
    const listen = el('listen')
    if (!audio.enabled) listen.textContent = '取消静音并试听'
    listen.onclick = () => {
      if (!audio.enabled) toggleSound()
      audio.start()
      audition = !audition
      listen.textContent = audition ? '停止试听' : '试听'
      listen.setAttribute('aria-pressed', audition)
      syncAudio()
    }
  }
  el('close').hidden = ['finish', 'crash'].includes(type)
  el('veil').hidden = false
  el('panel').scrollTop = 0
  if (type === 'mode') updateChoices()
  el('panel').querySelector('.primary')?.focus({ preventScroll: true })
}
function updateChoices() {
  for (const node of el('panelBody').querySelectorAll('.fleet-choices button,.sky-choices button')) {
    const id = node.dataset.action
    const active = id === 'sky-' + choiceSky || id === 'fly-' + choiceKind
    node.classList.toggle('selected', active)
    node.setAttribute('aria-pressed', String(active))
  }
  const mobile = touchDevice.matches
  el('vehicleTip').textContent = fleet[choiceKind].lift
    ? mobile
      ? '上推摇杆垂直起飞，油门拉到底减速悬停，停稳后上下推杆升降。'
      : '支持垂直起降。空格减速悬停，低速时用 ↑ ↓ 升降。'
    : '跑道加速至 ' +
      (choiceKind === 'jet' ? 123 : 94) +
      (mobile ? ' km/h 后上推摇杆。' : ' km/h 后按 ↑ 抬头。')
  for (const key of ['course', 'free', 'landing', ...Object.keys(departures)]) {
    const node = el('panelBody').querySelector('[data-action="' + key + '"]')
    const active = key === choiceDeparture || key === choiceMode
    if (freeDepartures.includes(key)) node.hidden = choiceMode !== 'free'
    node.classList.toggle('selected', active)
    node.setAttribute('aria-pressed', String(active))
  }
  el('spawnOptions').hidden = choiceMode === 'landing'
  const shortcuts = mobile ? '' : '按 V 隐藏或显示仪表，按 C 切换视角。'
  el('description').textContent = {
    course: '按顺序穿过 8 个金色航环，完成计时挑战。',
    free:
      choiceDeparture === 'mountain'
        ? '从海拔 1530 米向西飞，沿山脊穿过云间垭口。' + shortcuts
        : '掠过湖面寻找鸥群，沿林间空地观察鹿群，或飞往雪山寻找山鹰。' + shortcuts,
    landing: '从跑道前方 800 米沿下滑道进场。微调姿态，保持对正跑道。',
  }[choiceMode]
}
function closePanel(force = false) {
  audition = false
  if (!force && ['crash', 'finish'].includes(panel)) return
  if (!force && ['mode', 'help', 'device'].includes(panel) && previousPanel) {
    const old = previousPanel
    panel = ''
    if (old === 'crash') showPanel('crash', crashReason)
    else showPanel(old)
    return
  }
  panel = ''
  last = 0
  previousPanel = ''
  el('veil').hidden = true
  clearInput()
  if (phase === 'ready' && lastFocus?.isConnected && lastFocus !== document.body)
    lastFocus.focus({ preventScroll: true })
  if (screen === 'flight' && phase === 'flying') audio.start()
  syncAudio()
}
el('panelBody').addEventListener('click', (event) => {
  const action = event.target.closest('button')?.dataset.action
  if (!action) return
  if (action.startsWith('fly-') || action.startsWith('sky-')) {
    if (action.startsWith('fly-')) choiceKind = action.slice(4)
    else choiceSky = action.slice(4)
    updateChoices()
    return
  }
  if (action === 'clean') {
    closePanel(true)
    el('game').classList.add('clean-view')
    return
  }
  if (action === 'home') {
    closePanel(true)
    view = 0
    first = false
    el('camera').classList.remove('active')
    el('camera').dataset.hint = '切换视角 C'
    changeScreen('home')
    selectAircraft(kind)
    reset()
    return
  }
  if (action === 'tour') {
    closePanel(true)
    toggleTour()
    return
  }
  if (action === 'close') closePanel()
  if (action === 'restart') {
    closePanel(true)
    reset()
  }
  if (action === 'retry') retry()
  if (action === 'continue') {
    mode = 'free'
    closePanel(true)
    setPhase('flying')
  }
  if (['mode', 'help', 'device'].includes(action)) showPanel(action)
  if (['course', 'free', 'landing'].includes(action) || Object.hasOwn(departures, action)) {
    if (Object.hasOwn(departures, action)) choiceDeparture = action
    else {
      choiceMode = action
      if (choiceMode !== 'free' && freeDepartures.includes(choiceDeparture)) choiceDeparture = 'ground'
    }
    updateChoices()
  }
  if (action === 'apply') {
    const restart =
      screen !== 'flight' ||
      previousPanel === 'crash' ||
      mode !== choiceMode ||
      departure !== choiceDeparture ||
      kind !== choiceKind
    mode = choiceMode
    departure = choiceDeparture
    selectAircraft(choiceKind)
    chooseSky(choiceSky)
    closePanel(true)
    if (restart) {
      changeScreen('flight')
      reset()
    }
  }
})
el('veil').addEventListener('click', (event) => {
  if (event.target === el('veil')) closePanel()
})
el('close').onclick = () => closePanel()
el('mission').onclick = () => showPanel('mode')
el('start').onclick = begin
el('camera').onclick = changeCamera
el('sound').onclick = el('filmSound').onclick = toggleSound
el('help').onclick = () => showPanel('help')
el('pause').onclick = () => showPanel('pause')

function stuntAction(code) {
  if (panel) return
  if (plane.grounded) {
    toast('起飞后即可做特技')
    return
  }
  if (startTrick(plane, code)) {
    toast('')
    if (phase === 'ready') begin()
  } else if (plane.speed < 25) toast('空速不足 · 加速至 90 km/h', 'warn')
}
for (const b of el('maneuvers').children) b.onclick = () => stuntAction(b.dataset.stunt)
let stuntState = ''
function updateStuntHud() {
  const task = plane.orientation?.trick
  const state = [task?.label, plane.grounded].join('/')
  if (stuntState !== state) {
    stuntState = state
    el('stunts').hidden = plane.grounded
    el('trick').hidden = !task
    for (const b of el('maneuvers').children) b.disabled = !!task
  }
  if (task) {
    const angle = Math.floor(trickProgress(task.elapsed / task.duration) * 360)
    el('trick').textContent = task.label + '　' + angle + '°'
  }
}

const controls = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
]
// Virtual keyboards and remote desktops may supply the key without a physical scan code.
function keyId({ code, key }) {
  if (code && code !== 'Unidentified') return code
  if (key === ' ') return 'Space'
  return /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : key
}
window.addEventListener('keydown', (event) => {
  if (landscapeGate.matches || event.ctrlKey || event.metaKey || event.altKey) return
  const code = keyId(event)
  if (!el('skyOptions').hidden && code === 'Escape') {
    hideSkies()
    el('weatherHome').focus()
    return
  }
  if (!el('skyOptions').hidden && (code === 'ArrowDown' || code === 'ArrowUp')) {
    event.preventDefault()
    const options = Array.from(el('skyOptions').children)
    const i = options.indexOf(document.activeElement)
    options[
      i < 0
        ? code === 'ArrowDown'
          ? 0
          : options.length - 1
        : (i + (code === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    ].focus()
    return
  }
  if (panel) {
    if (code === 'KeyR' && panel === 'crash') {
      retry()
      event.preventDefault()
      return
    }
    if (code === 'Tab') {
      const items = [...el('panel').querySelectorAll('button, input')].filter((b) => b.offsetWidth > 0)
      const index = items.indexOf(document.activeElement)
      items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus()
      event.preventDefault()
    }
    if (
      code === 'Escape' ||
      (code === 'KeyP' && panel === 'pause') ||
      (code === 'KeyH' && panel === 'help')
    ) {
      if (!event.repeat) closePanel()
      event.preventDefault()
    }
    return
  }
  if (code === 'KeyT' || code === 'KeyO') {
    if (!event.repeat) code === 'KeyT' ? nextSky() : toggleTour()
    return
  }
  if (screen === 'home') {
    if (
      (!event.repeat || ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Equal', 'Minus'].includes(code)) &&
      viewer.key(code)
    ) {
      event.preventDefault()
      return
    }
    if (event.repeat) return
    if (code === 'KeyH') showPanel('help')
    if (
      code === 'Space' &&
      (!(document.activeElement instanceof HTMLButtonElement) || document.activeElement.closest('#fleetList'))
    ) {
      event.preventDefault()
      launch()
    }
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const next = (types.indexOf(kind) + (code === 'ArrowLeft' ? -1 : 1) + types.length) % types.length
      selectAircraft(types[next])
      if (document.activeElement.closest('#fleetList')) el('fleetList').children[next].focus()
    }
    return
  }
  if (screen === 'tour') {
    if (event.repeat) return
    if (code === 'KeyM') toggleSound()
    if (code === 'Escape') toggleTour()
    if (code === 'KeyC') changeCamera()
    if (code === 'KeyV') el('game').classList.toggle('clean-view')
    return
  }
  if (controls.includes(code) || code === 'Space') {
    event.preventDefault()
    if (event.repeat) return
    if (phase === 'ready') {
      begin()
      if (code === 'Space') return
    }
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
    keys.add(code)
    taps.add(code)
    return
  }
  if (event.repeat) return
  if (code === 'Escape' || code === 'KeyP') showPanel('pause')
  if (code === 'KeyH') showPanel('help')
  if (code === 'KeyR') retry()
  if (code === 'KeyC') changeCamera()
  if (code === 'KeyM') toggleSound()
  if (code === 'KeyV') {
    toast('')
    el('game').classList.toggle('clean-view')
  }
  if (tricks[code]) stuntAction(code)
})
// A click or tap always brings back the controls, even without a keyboard.
el('game').addEventListener('pointerdown', () => el('game').classList.remove('clean-view'))
window.addEventListener('keyup', (e) => keys.delete(keyId(e)))
function suspend() {
  viewer.release()
  hideSkies()
  clearInput()
  last = 0
  if (screen === 'flight' && !panel && phase === 'flying') showPanel('pause')
  if (audition) {
    audition = false
    el('listen').textContent = '试听'
    el('listen').setAttribute('aria-pressed', false)
  }
  audio.update(plane, false)
}
window.addEventListener('blur', () => {
  background = true
  suspend()
})
window.addEventListener('focus', () => {
  background = false
  syncAudio()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
  else {
    background = false
    syncAudio()
  }
})

landscapeGate.addEventListener('change', () => {
  if (landscapeGate.matches) suspend()
  else {
    last = 0
    resize()
  }
})
window.screen.orientation?.addEventListener?.('change', () => touch.motion.reset())
window.addEventListener('pagehide', suspend)

function input() {
  // A quick tap can start and finish between render frames.
  const stick = touch.read(plane)
  const held = (...codes) => Number(codes.some((c) => keys.has(c) || taps.has(c)))
  return {
    turn: clamp(held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA') + stick.x, -1, 1),
    pitch: clamp(held('ArrowUp') - held('ArrowDown') + stick.y, -1, 1),
    yaw: clamp(held('KeyE') - held('KeyQ') + stick.yaw, -1, 1),
    throttle: stick.target,
    power: held('KeyW') - held('KeyS'),
    brake: Boolean(stick.brake || held('Space') || (plane.grounded && held('KeyS') && plane.throttle === 0)),
  }
}

let crashReason = ''
function simulate(dt) {
  const commands = input()
  taps.clear()
  while (dt > 0 && !panel) {
    const step = Math.min(dt, 1 / 90)
    dt -= step
    const event =
      advance(plane, commands, step, heightAt, mode === 'course') || (details.hit(plane) && 'obstacle')
    if (event === 'pass' || event === 'finish') {
      passed = true
      audio.chime(event === 'finish')
      if (event === 'finish') showPanel('finish')
      else toast('穿环成功　' + plane.next + ' / ' + gates.length, 'good', 1350)
    } else if (event === 'landed') {
      audio.chime(true)
      showPanel('landed')
    } else if (event) {
      crashReason = event
      showPanel('crash', event)
    }
  }
}

const positionCamera = flightCamera(camera)

function draw(now) {
  if (landscapeGate.matches || document.hidden) {
    last = 0
    requestAnimationFrame(draw)
    return
  }
  if (panel && frozen) {
    if (audition) syncAudio()
    last = now
    requestAnimationFrame(draw)
    return
  }
  frozen = Boolean(panel)
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0.016
  last = now
  if (!panel) {
    time += dt
    if (screen === 'flight' && phase === 'flying') simulate(dt)
  }
  const tick = panel ? 0 : dt
  const flight = screen === 'flight',
    tour = screen === 'tour'
  const p = flight ? plane : preview
  const lens = flight ? view : tour ? tourView - 1 : -1
  const stageTime = screen === 'home' ? viewer.time(time) : time
  if (screen === 'home') showcasePose(p, stageTime)
  let shotChanged = false
  if (tour) {
    tourTime += tick
    const shot = tourPose(p, tourTime)
    if (lastShot !== shot) {
      shotChanged = true
      el('shotId').textContent = '0' + (shot + 1) + ' / 0' + scenes.length
      el('shotName').textContent = scenes[shot].name
      lastShot = shot
    }
    const fade = 1 - Math.min(1, (shotLength - (tourTime % shotLength)) * 2.1, (tourTime % shotLength) * 2.1)
    el('cut').hidden = fade <= 0
    el('cut').style.opacity = String(fade)
  }
  const floor = Math.max(0, heightAt(p.x, p.z))
  let focusDistance = 0
  if (lens === 0 || lens === 1)
    positionCamera(p, lens === 1, tick, shotChanged, flight ? touch.camera.frame(tick) : null)
  else
    focusDistance = filmCamera(
      camera,
      p,
      screen === 'home' ? 'home' : lens === 2 ? 'side' : lens === 3 ? 'orbit' : 'auto',
      tour ? tourTime : stageTime,
      shotChanged ? undefined : tick,
      screen === 'home' && touchDevice.matches && !viewer.expanded() && innerHeight < 520,
    )
  if (screen === 'home') {
    viewer.frame(camera, p, tick)
    if (viewer.expanded() && !focusDistance)
      focusDistance = Math.hypot(camera.position.x - p.x, camera.position.y - p.y, camera.position.z - p.z)
  }
  details.update(tick, camera.position, quality.profile)
  sky(renderer, camera, time, p, tour || (flight && phase === 'flying' && !panel), preset, quality.profile)
  const { wingPos: tips } = model(p, tick, time, lens === 1, floor)
  rings(p, flight && mode === 'course', time, passed)
  passed = false
  vapor(
    p,
    tips,
    tick,
    flight && phase === 'ready',
    screen === 'home' || lens === 1 || (p.kind !== 'sport' && p.kind !== 'jet'),
    camera,
  )
  if (flight) {
    hud(p, camera, mode, first, phase)
    updateStuntHud()
    if (touchDevice.matches) touch.paint(p)
  }
  if (flight || tour) syncAudio()

  if (focusDistance) portrait(renderer, camera, focusDistance, quality.profile.lens)
  else renderer.render(scene, camera)
  if (!el('loading').hidden) el('loading').hidden = true
  if ((!flight || phase === 'flying') && !panel) {
    if (quality.frame(dt)) resize()
  }
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
