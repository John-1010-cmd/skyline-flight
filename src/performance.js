// All presets preserve the aircraft, near water displacement and collision scene.
export const levels = {
  smooth: {
    dpr: 1,
    pixels: 900000,
    reflection: 95000,
    interval: 0.17,
    cloudSteps: 10,
    trees: 0.55,
    lens: 0.52,
  },
  balanced: {
    dpr: 1.45,
    pixels: 1650000,
    reflection: 170000,
    interval: 0.125,
    cloudSteps: 16,
    trees: 0.78,
    lens: 0.64,
  },
  high: {
    dpr: 1.7,
    pixels: 2850000,
    reflection: 290000,
    interval: 0.092,
    cloudSteps: 22,
    trees: 1,
    lens: 0.72,
  },
}
export function autoQuality(mode, mobile) {
  // Two slow windows reduce detail. Recovery is deliberately more conservative.
  const order = ['smooth', 'balanced', 'high']
  let tier, scale, count, elapsed, slow, fast
  function set(value) {
    mode = value
    tier = mode === 'auto' ? (mobile ? 1 : 2) : order.indexOf(value)
    if (tier < 0) tier = 1
    scale = 1
    count = elapsed = slow = fast = 0
  }
  set(mode)
  return {
    set,
    get name() {
      return order[tier]
    },
    get profile() {
      return levels[order[tier]]
    },
    pixelRatio(width, height, dpr) {
      const { pixels, dpr: cap } = this.profile
      return Math.min(cap, dpr, Math.sqrt(pixels / (width * height))) * scale
    },
    frame(dt) {
      if (mode !== 'auto' || dt <= 0 || dt > 0.25) return false
      count++
      elapsed += dt
      if (elapsed < 1.5) return false
      const fps = count / elapsed
      elapsed = count = 0
      slow = fps < 29 ? slow + 1 : 0
      fast = fps > 52 ? fast + 1 : 0
      if (slow >= 2 && (tier > 0 || scale === 1)) {
        if (tier > 0) tier--
        else scale = 0.82
      } else if (fast >= 6 && (tier < 2 || scale < 1)) {
        if (scale < 1) scale = 1
        else tier++
      } else return false
      slow = fast = 0
      return true
    },
  }
}
