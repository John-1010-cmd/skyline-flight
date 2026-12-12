import { Vector3, Quaternion } from 'three'
import { attitude } from './aerobatics.js'
import { profile } from './fleet.js'
import { heightAt } from './terrain.js'
import {
  airspaceRadius,
  returnWarningRadius,
  clamp,
  distance,
  bearing,
  angle,
  gates,
  runway,
  timecode,
  waterClearance,
} from './flight.js'

export const el = (id) => document.getElementById(id)
const rad = Math.PI / 180
const nearest = (n) => Math.round(n).toString()
const metres = (n) => (n < 1000 ? nearest(n) + ' m' : (n / 1000).toFixed(2) + ' km')
const set = (id, val) => {
  const node = el(id)
  if (node.textContent !== val) node.textContent = val
}
const svgTag = (name, attrs) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attrs)) s.setAttribute(key, value)
  return s
}

function gauge(id, color, limit) {
  const layer = el(id).querySelector('.scale')
  const point = (v, r) => [
    70 + Math.sin((-131 + 262 * v) * rad) * r,
    70 - Math.cos((-131 + 262 * v) * rad) * r,
  ]
  const [x, y] = point(0, 60),
    [u, v] = point(1, 60)
  const d = 'M' + x + ' ' + y + ' A60 60 0 1 1 ' + u + ' ' + v
  const arc = svgTag('path', {
    d,
    fill: 'none',
    stroke: color,
    'stroke-width': 4,
    'stroke-linecap': 'round',
    pathLength: 100,
  })
  layer.append(svgTag('path', { d, fill: 'none', stroke: '#ffffff35', 'stroke-width': 3 }), arc)
  for (let i = 0; i <= 40; i++) {
    const [x1, y1] = point(i / 40, 54),
      [x2, y2] = point(i / 40, i % 5 === 0 ? 46 : 50)
    layer.append(
      svgTag('line', {
        x1,
        y1,
        x2,
        y2,
        stroke: '#fff',
        'stroke-width': i % 5 === 0 ? 2 : 1,
        opacity: i % 5 === 0 ? 1 : 0.62,
      }),
    )
  }
  const pointer = svgTag('path', { d: 'M65 10h10l-5 11Z', fill: color })
  layer.append(pointer)
  let last = -1
  return (value, range = limit) => {
    const fraction = clamp(value / range, 0, 1)
    if (last === fraction) return
    last = fraction
    arc.setAttribute('stroke-dasharray', fraction * 100 + ' 110')
    pointer.setAttribute('transform', 'rotate(' + (-131 + 262 * fraction) + ' 70 70)')
  }
}

function canvas2d(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.translate(w / 2, h / 2)
  return { ctx, w, h }
}

const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
function compass(p) {
  const degrees = (p.heading / rad + 360) % 360
  set('heading', String(Math.round(degrees) % 360).padStart(3, '0') + '°')
  const { ctx, w } = canvas2d(el('tape'))
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.font = 'bold 14px Bahnschrift, Arial, sans-serif'
  ctx.shadowColor = '#123b5799'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 1
  const scale = w / 103
  for (let a = Math.ceil((degrees - 53) / 5) * 5; a <= degrees + 53; a += 5) {
    const x = (a - degrees) * scale
    const major = a % 45 === 0,
      h = major ? 14 : a % 15 === 0 ? 10 : 6
    ctx.globalAlpha = major ? 1 : 0.84
    if (major) ctx.fillText(directions[(a / 45 + 8) % 8], x, -4)
    ctx.fillRect(x - (major ? 1 : 0.75), 17 - h, major ? 2 : 1.5, h)
  }
}

const chartWidth = 2330
const gridStep = 400
const chartExtent = Math.ceil((airspaceRadius + chartWidth / 2) / gridStep) * gridStep
// Upper elevation and chart RGB for water, shore, forest, rock and snow.
const contours = [
  [-24, 21, 64, 86],
  [0, 33, 87, 102],
  [14, 155, 174, 132],
  [60, 84, 132, 100],
  [130, 68, 113, 90],
  [240, 59, 100, 85],
  [400, 55, 90, 84],
  [610, 76, 100, 105],
  [850, 103, 126, 139],
  [1180, 142, 165, 174],
  [Infinity, 187, 204, 206],
]

function chart() {
  const base = document.createElement('canvas')
  const size = 1280,
    pixel = (2 * chartExtent) / size
  base.width = base.height = size
  const ctx = base.getContext('2d'),
    data = ctx.createImageData(size, size)
  // A single scan line is enough for north-west hill shading across the chart.
  const north = new Float32Array(size)
  for (let y = 0; y < size; y++) {
    let west = 0
    for (let x = 0; x < size; x++) {
      const alt = heightAt((x + 0.5) * pixel - chartExtent, (y + 0.5) * pixel - chartExtent)
      let band = 0
      while (alt >= contours[band][0]) band++
      const light = alt > 14 && x && y ? clamp(((alt * 2 - west - north[x]) * 12) / pixel, -25, 23) : 0
      const amount = light + (alt > 0 && alt % (alt < 300 ? 55 : 150) < 5 ? 11 : 0)
      const k = (x + y * size) * 4
      for (let i = 0; i < 3; i++) data.data[k + i] = contours[band][i + 1] + amount
      data.data[k + 3] = 255
      west = north[x] = alt
    }
  }
  ctx.putImageData(data, 0, 0)
  return base
}

export function mapRenderer() {
  const texture = chart()
  return (p, course) => {
    const { ctx: c, w } = canvas2d(el('map'))
    const r = w / 2,
      scale = w / chartWidth
    c.fillStyle = '#174560'
    c.fillRect(-r, -r, w, w)
    c.rotate(-p.heading)
    c.save()
    c.scale(scale, scale)
    c.translate(-p.x, -p.z)
    c.drawImage(texture, -chartExtent, -chartExtent, chartExtent * 2, chartExtent * 2)
    c.strokeStyle = '#eaf9ff21'
    c.lineWidth = 0.7 / scale
    c.beginPath()
    const gridX = Math.round(p.x / gridStep) * gridStep,
      gridZ = Math.round(p.z / gridStep) * gridStep
    const reach = Math.ceil(chartWidth / 2 / gridStep + 0.5) * gridStep
    for (let i = -reach; i <= reach; i += gridStep) {
      c.moveTo(gridX + i, gridZ - reach)
      c.lineTo(gridX + i, gridZ + reach)
      c.moveTo(gridX - reach, gridZ + i)
      c.lineTo(gridX + reach, gridZ + i)
    }
    c.stroke()
    if (Math.hypot(p.x, p.z) > airspaceRadius - chartWidth / 2) {
      c.beginPath()
      c.arc(0, 0, airspaceRadius, 0, 2 * Math.PI)
      c.strokeStyle = '#ffbb61'
      c.lineWidth = 1.8 / scale
      c.setLineDash([6 / scale, 3 / scale])
      c.stroke()
      c.setLineDash([])
      c.rect(-chartExtent, -chartExtent, chartExtent * 2, chartExtent * 2)
      c.fillStyle = '#f387391f'
      c.fill('evenodd')
    }

    c.fillStyle = '#dee9e7'
    c.fillRect(-34, runway.start, 68, runway.end - runway.start)
    c.fillStyle = '#435365'
    c.fillRect(-19, runway.start + 6, 38, runway.end - runway.start - 12)
    c.strokeStyle = '#b8c1ae'
    c.lineWidth = 26
    c.beginPath()
    c.moveTo(-460, -1410)
    c.lineTo(480, -1410)
    c.stroke()
    if (course && p.next < gates.length) {
      c.beginPath()
      c.strokeStyle = '#fff7d2'
      c.lineWidth = 1.8 / scale
      c.setLineDash([4 / scale, 4 / scale])
      c.moveTo(p.x, p.z)
      for (const g of gates.slice(p.next)) c.lineTo(g.x, g.z)
      c.stroke()
      c.setLineDash([])
      gates.forEach((g, i) => {
        if (i < p.next) return
        c.beginPath()
        c.arc(g.x, g.z, (i === p.next ? 5.4 : 3.5) / scale, 0, Math.PI * 2)
        c.fillStyle = '#ff982c'
        c.fill()
        c.strokeStyle = '#fff9d8'
        c.lineWidth = 1.5 / scale
        c.stroke()
      })
    }
    c.restore()
    for (let i = 0; i < 36; i++) {
      c.fillStyle = i % 9 === 0 ? '#f6ffff' : '#ffffff86'
      c.fillRect(-0.7, -r + 2, 1.4, i % 9 === 0 ? 5.2 : 2.5)
      c.rotate(Math.PI / 18)
    }
    c.save()
    c.translate(0, -r + 16)
    c.rotate(p.heading)
    c.font = 'bold 12px Arial'
    c.fillStyle = 'white'
    c.shadowColor = '#012535'
    c.shadowBlur = 4
    c.textAlign = 'center'
    c.fillText('N', 0, 3)
    c.restore()
    c.rotate(p.heading)
    c.fillStyle = '#fff'
    c.shadowBlur = 5
    c.shadowColor = '#002138'
    c.scale(w / 160, w / 160)
    c.beginPath()
    c.moveTo(0, -14)
    c.lineTo(2, -11)
    c.lineTo(2.5, -4)
    c.lineTo(12, 3)
    c.lineTo(12, 5)
    c.lineTo(2.4, 2)
    c.lineTo(1.6, 8)
    c.lineTo(5, 11)
    c.lineTo(5, 13)
    c.lineTo(0, 11.5)
    c.lineTo(-5, 13)
    c.lineTo(-5, 11)
    c.lineTo(-1.6, 8)
    c.lineTo(-2.4, 2)
    c.lineTo(-12, 5)
    c.lineTo(-12, 3)
    c.lineTo(-2.5, -4)
    c.lineTo(-2, -11)
    c.closePath()
    c.fill()
  }
}

const pt = new Vector3(),
  body = new Quaternion()
function targetMarker(p, camera, target, first, touch) {
  const label = el('marker'),
    edge = el('direction')
  label.hidden = true
  edge.hidden = true
  if (!target) return
  const dist = distance(p, target)
  const w = innerWidth,
    h = innerHeight
  pt.set(target.x, target.y + target.r * 1.08, target.z).project(camera)
  const x = w * (pt.x + 1) * 0.5,
    y = h * (1 - pt.y) * 0.5 - 12
  const minY = Math.abs(x - w / 2) < 110 ? (p.orientation?.trick ? 188 : h < 540 ? 94 : 132) : 70
  if (pt.z < 1 && x > 64 && x < w - 64 && y > minY && y < h - 90 && dist > target.r * 1.3) {
    label.hidden = false
    label.style.left = x + 'px'
    label.style.top = y + 'px'
    set('range', metres(dist))
  } else {
    pt.set(target.x, target.y, target.z).project(camera)
    if (pt.z < 1 && Math.abs(pt.x) < 0.95 && Math.abs(pt.y) < 0.95) return
    edge.hidden = false
    const diff = angle(bearing(p, target) - p.heading)
    const radians = pt.z > 1 ? (diff > 0 ? 0 : Math.PI) : Math.atan2(-pt.y, pt.x)
    const margin = touch ? Math.min(0.32, 186 / w) : 0.12
    edge.style.left = w * (0.5 + (0.5 - margin) * Math.cos(radians)) + 'px'
    edge.style.top = h * ((first ? 0.5 : 0.47) + 0.27 * Math.sin(radians)) + 'px'
    el('arrow').style.transform = 'rotate(' + radians + 'rad)'
    set('edgeRange', metres(dist))
  }
}

export function createHud() {
  const speed = gauge('speedDial', '#ff9a32', 280),
    altitude = gauge('altDial', '#69e2ff', 650)
  let map
  const coarse = matchMedia('(any-pointer: coarse)')
  el('progress').innerHTML = '<i></i>'.repeat(gates.length)
  el('powerBar').innerHTML = '<i></i>'.repeat(20)
  let last = '',
    lastMap = '',
    lastCompass = ''
  return (p, camera, mode, first, phase) => {
    const course = mode === 'course',
      landing = mode === 'landing'
    const kph = Math.round(p.speed * 3.6),
      height = Math.round(p.y),
      power = Math.round(p.throttle * 100)
    const status = [p.kind, kph, height, power, p.next, mode, landing ? Math.round(p.vertical * 10) : 0].join(
      '/',
    )
    if (last !== status) {
      last = status
      speed(kph, Math.ceil((profile(p).top * 3.6) / 40) * 40)
      altitude(height, 2400)
      set('speed', String(kph))
      set('altitude', String(height))
      set('power', power + '%')
      set('routeName', course ? '海湾穿越' : landing ? '降落练习' : '自由飞行')
      set(
        'count',
        course
          ? p.next + ' / ' + gates.length
          : landing
            ? '升降率　' + p.vertical.toFixed(1) + ' m/s'
            : '自由探索',
      )
      el('progress').hidden = !course
      for (const [i, node] of Array.from(el('powerBar').children).entries())
        node.classList.toggle('on', i < Math.round(power / 5))
      for (const [i, node] of Array.from(el('progress').children).entries())
        node.classList.toggle('on', i < p.next)
    }
    set('clock', timecode(p.elapsed))
    const heading = nearest(p.heading * 1600) + '/' + innerWidth
    if (lastCompass !== heading) {
      compass(p)
      lastCompass = heading
    }
    const frame = [course, nearest(p.x / 3), nearest(p.z / 3), p.next, heading, innerHeight].join('/')
    if (frame !== lastMap && el('radar').clientWidth) {
      map ??= mapRenderer()
      map(p, course)
      lastMap = frame
    }
    const marker = course && gates[p.next]
    targetMarker(p, camera, marker, first, coarse.matches)
    el('reticle').hidden = p.grounded || (phase === 'ready' && !first)
    if (!el('reticle').hidden) {
      const path = Math.cos(p.pitch) * 350
      pt.set(
        p.x + Math.sin(p.heading) * path,
        p.y + Math.sin(p.pitch) * 350,
        p.z - Math.cos(p.heading) * path,
      ).project(camera)
      el('reticle').hidden = pt.z > 1 || Math.abs(pt.x) > 1 || Math.abs(pt.y) > 1
      el('reticle').style.top = 50 - pt.y * 50 + '%'
      el('reticle').style.left = 50 + pt.x * 50 + '%'
      // In the nose view the wing symbol shows actual roll against a stable horizon.
      if (first)
        pt.set(1, 0, 0).applyQuaternion(attitude(p, body)).transformDirection(camera.matrixWorldInverse)
      el('reticle').firstElementChild.style.transform = first
        ? 'rotate(' + Math.atan2(-pt.y, pt.x) + 'rad)'
        : ''
    }
    const angles = el('attitude')
    angles.hidden = p.grounded || phase !== 'flying'
    const degrees = (v) => (v >= 0.5 * rad ? '+' : '') + Math.round(v / rad) + '°'
    if (!angles.hidden) {
      set('angles', '俯仰 ' + degrees(p.pitch) + '　 横滚 ' + degrees(p.bank))
      const gap = waterClearance(p, heightAt)
      const clearance = el('clearance')
      clearance.hidden = gap === null
      if (gap !== null) {
        clearance.classList.toggle('low', gap <= 2)
        set('waterGap', '离水 ' + gap.toFixed(1) + ' m')
      }
    }
    const prompt = el('prompt')
    let text = ''
    const touch = coarse.matches
    if (profile(p).lift && p.grounded && phase !== 'ready')
      text = touch ? '上推摇杆起飞 · 滑动油门前进' : '按 ↑ 垂直起飞 · W 前进'
    else if (profile(p).lift && p.speed < 0.2 && !p.grounded)
      text = touch ? '悬停 · 摇杆升降 · 油门前进' : '悬停 · ↑ ↓ 升降 · W 前进'
    else if (p.grounded && phase !== 'ready')
      text =
        kph < (p.kind === 'jet' ? 123 : 94)
          ? touch
            ? '上推油门加速至 ' + (p.kind === 'jet' ? 123 : 94) + ' km/h'
            : '按住 W 加速至 ' + (p.kind === 'jet' ? 123 : 94) + ' km/h'
          : touch
            ? '上推摇杆抬头起飞'
            : '按住 ↑ 抬头起飞'
    else if (p.stalled) text = touch ? '接近失速 · 上推油门' : '接近失速 · 按住 W 增加油门'
    else if (landing && phase === 'flying' && p.elapsed < 5) text = '沿下滑道进场 · 轻推微调'
    else if (Math.hypot(p.x, p.z) > returnWarningRadius) text = '接近空域边界，请返航'
    else if (p.y >= 2395) text = '已达高度上限，请下降'
    prompt.hidden = !text
    prompt.classList.toggle('warn', p.stalled || Math.hypot(p.x, p.z) > returnWarningRadius || p.y >= 2395)
    set('prompt', text)
  }
}
