// Share a normalized load and blade passage rate between the H-62's visuals,
// sound and wash. Hovering still needs power even at zero forward throttle.
export function rotorLoad(p) {
  if (p.grounded) return p.throttle * 0.22
  const { collective = 0, surge = 0, aileron, elevator, rudder } = p.surfaces
  return Math.min(
    1,
    0.4 +
      0.19 * p.throttle +
      0.29 * collective +
      0.21 * Math.abs(surge) +
      0.31 * Math.abs(aileron) +
      0.24 * Math.abs(elevator) +
      0.17 * Math.abs(rudder),
  )
}

export const rotorRate = (p, load) => (p.grounded ? 4 + 10 * p.throttle : 22 + load * 10)
