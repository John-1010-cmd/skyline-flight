import { touchDevice, canFullscreen, fullscreen, fullscreenHint, isFullscreen } from './display.js'
import { attachInstallButtons } from './install.js'
import { levels } from './performance.js'
import { fleet } from './fleet.js'
import { skies } from './weather.js'
import { defaultMix } from './sound.js'

const store = 'skyline.preferences.v1'
const allowed = {
  kind: Object.keys(fleet),
  preset: Object.keys(skies),
  quality: ['auto', ...Object.keys(levels)],
  stick: ['floating', 'fixed'],
  sensitivity: ['normal', 'fine', 'fast'],
}
export function preferences(storage) {
  const opts = {}
  let data
  try {
    data = JSON.parse((storage ?? window.localStorage).getItem(store))
  } catch {
    /* Storage is optional. */
  }
  for (const [key, values] of Object.entries(allowed)) {
    opts[key] = values.includes(data?.[key]) ? data[key] : values[0]
  }
  for (const [key, fallback] of Object.entries(defaultMix)) {
    const v = data?.[key]
    opts[key] = Number.isInteger(v) && v >= 0 && v <= 100 ? v : fallback
  }
  opts.save = () => {
    try {
      ;(storage ?? window.localStorage).setItem(store, JSON.stringify(opts))
    } catch {
      /* Private sessions may be read-only. */
    }
  }
  return opts
}

export function deviceSettings(options, controls, changeQuality) {
  const el = (id) => document.getElementById(id)
  const choice = (key, title, labels) =>
    '<h3>' +
    title +
    '</h3><div class="choices">' +
    Object.entries(labels)
      .map(
        ([value, name]) =>
          '<button class="choice" data-option="' + key + '" data-value="' + value + '">' + name + '</button>',
      )
      .join('') +
    '</div>'
  const motion = controls.motion
  const fader = (key, label) =>
    `<label class="mix"><span>${label}</span>
      <input type="range" data-mix="${key}" min="0" max="100" value="${options[key]}" aria-label="${label}">
      <output>${options[key]}%</output></label>`
  function html() {
    const mixer =
      '<div class="mix-title"><h3>声音</h3><button id="listen" aria-pressed="false">试听</button></div>' +
      fader('music', '配乐 · 晨航') +
      fader('effects', '引擎与风声')
    return (
      '<h2 id="panelTitle">操控、画质与声音</h2><div class="device-grid"><div>' +
      choice('quality', '画面质量', { auto: '自动', smooth: '流畅', balanced: '均衡', high: '高清' }) +
      '<p>自动模式会根据帧率调整远景、云层和水面反射。</p>' +
      (touchDevice.matches
        ? choice('stick', '左手摇杆', { floating: '跟随落指', fixed: '固定位置' }) +
          choice('sensitivity', '操控灵敏度', { fine: '精细', normal: '标准', fast: '灵敏' })
        : mixer) +
      '</div><div>' +
      (touchDevice.matches ? mixer : '') +
      '<h3>显示与设备</h3><div class="options">' +
      (canFullscreen() || touchDevice.matches ? '<button class="secondary" id="fullscreen"></button>' : '') +
      (touchDevice.matches ? '<button class="secondary" id="tiltMode"></button>' : '') +
      '</div><p id="tiltInfo" role="status" hidden></p>' +
      '<h3>离线飞行</h3><p id="offlineInfo"></p><div class="options"><button id="installGame" class="secondary" hidden>安装到桌面</button><button class="secondary" id="applyUpdate" hidden>更新并重启</button></div>' +
      '</div></div><button class="primary" data-action="close">完成</button>'
    )
  }
  function bind() {
    for (const fader of el('panelBody').querySelectorAll('[data-mix]')) {
      fader.oninput = () => {
        options[fader.dataset.mix] = fader.valueAsNumber
        fader.nextElementSibling.value = fader.value + '%'
      }
      fader.onchange = () => options.save()
    }
    const items = el('panelBody').querySelectorAll('[data-option]')
    function refresh() {
      for (const node of items) {
        const active = options[node.dataset.option] === node.dataset.value
        node.classList.toggle('selected', active)
        node.setAttribute('aria-pressed', active)
      }
    }
    for (const node of items)
      node.onclick = () => {
        const { option, value } = node.dataset
        options[option] = value
        options.save()
        if (option === 'quality') changeQuality(value)
        refresh()
      }
    refresh()
    const full = el('fullscreen'),
      tilt = el('tiltMode'),
      info = el('tiltInfo')
    function note(text) {
      info.hidden = false
      info.textContent = text
    }
    if (full) {
      const sync = () => (full.textContent = isFullscreen() ? '退出全屏' : '进入全屏')
      sync()
      full.onclick = async () => {
        if (!(await fullscreen())) note(fullscreenHint())
        sync()
      }
    }
    if (tilt) {
      const sync = () => {
        tilt.textContent = motion.active ? '关闭体感' : '启用体感'
        tilt.setAttribute('aria-pressed', motion.active)
      }
      sync()
      tilt.onclick = async () => {
        if (motion.active) {
          motion.stop()
          note('已恢复摇杆驾驶。')
        } else {
          tilt.disabled = true
          const ok = await motion.enable()
          tilt.disabled = false
          if (!ok) note('没有获取方向传感器权限，请使用摇杆。')
          else {
            note('横握设备，开始驾驶时自动校准。操作摇杆可随时接管。')
            setTimeout(() => {
              if (motion.active && !motion.signal && tilt.isConnected) {
                motion.stop()
                note('暂未收到方向数据，已切回摇杆。')
                sync()
              }
            }, 2200)
          }
        }
        sync()
      }
    }
    attachInstallButtons()
  }
  return { html, bind }
}
