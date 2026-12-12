// Flight envelopes for a recreational arcade sim. Dimensions and speeds use metres and seconds.
export const fleet = {
  sport: {
    name: '特技飞机',
    code: 'SX-07',
    top: 70,
    idle: 13,
    stall: 23,
    response: 0.38,
    agility: 1,
    reach: 5.95,
    gear: 1.32,
    boom: 15.9,
    eye: 1.08,
  },
  pack: {
    name: '喷气背包',
    code: 'JP-01',
    top: 43,
    idle: 0,
    stall: 0,
    response: 1.45,
    agility: 1.14,
    reach: 0.49,
    gear: 1.04,
    boom: 4.25,
    eye: 0.62,
    lift: 7,
  },
  bike: {
    name: '喷气摩托',
    code: 'VX-03',
    top: 86,
    idle: 0,
    stall: 0,
    response: 0.83,
    agility: 1.08,
    reach: 0.95,
    gear: 0.65,
    boom: 5.95,
    eye: 0.81,
    lift: 5,
  },
  heli: {
    name: '直升机',
    code: 'H-62',
    top: 62,
    idle: 0,
    stall: 0,
    response: 0.78,
    agility: 0.96,
    controlRise: 17,
    airBrake: 1.78,
    reach: 5.44,
    gear: 1.52,
    boom: 17.8,
    eye: 0.55,
    lift: 10,
  },
  jet: {
    name: '战斗机',
    code: 'FX-09',
    top: 146,
    idle: 16,
    stall: 31,
    response: 0.31,
    agility: 0.88,
    reach: 7.16,
    gear: 1.56,
    boom: 21.8,
    eye: 0.85,
  },
}
export const types = Object.keys(fleet)
export const profile = (p) => fleet[p.kind] ?? fleet.sport

export function equip(p, kind) {
  p.kind = kind
  const f = profile(p)
  if (p.grounded) p.y += f.gear - fleet.sport.gear
  else if (kind !== 'sport') p.speed = f.idle + (f.top - f.idle) * p.throttle
  return p
}
