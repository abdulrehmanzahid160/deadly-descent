// Pure locomotion maths (no three.js), so node can test it.
// A gait is { speed, stride }: the ground speed its clip was captured at, and the metres covered by one full cycle.
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const approach = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt)
export const GAITS = ['walk', 'jog', 'run']

// Weights for idle + the three gaits at a ground speed. They always add up to 1.
export function gaitWeights(speed, gaits) {
  const v = Math.abs(speed), [walk, jog, run] = GAITS.map(name => gaits[name])
  const out = { idle: 0, walk: 0, jog: 0, run: 0 }
  if (v < walk.speed) {
    // Slow steps are shorter as well as less frequent: the idle share shortens the stride.
    const cadence = (.62 + .38 * v / walk.speed) * walk.speed / walk.stride
    out.walk = clamp(v / (walk.stride * cadence), 0, 1); out.idle = 1 - out.walk
  } else if (v < jog.speed) { out.jog = (v - walk.speed) / (jog.speed - walk.speed); out.walk = 1 - out.jog }
  else if (v < run.speed) { out.run = (v - jog.speed) / (run.speed - jog.speed); out.jog = 1 - out.run }
  else out.run = 1
  return out
}

// Metres of ground covered by one cycle of the blended pose. scale = this body's leg length / the captured actor's.
export const blendedStride = (weights, gaits, scale = 1) => GAITS.reduce((sum, name) => sum + weights[name] * gaits[name].stride, 0) * scale

// Cycles per second that keep the planted foot still on the ground. Negative when walking backwards.
export function cadence(speed, weights, gaits, scale = 1) {
  const stride = blendedStride(weights, gaits, scale)
  return stride < .05 ? 0 : clamp(speed / stride, -2.4, 2.4)
}

// Share of the turn-on-the-spot clip, and its playback rate, for a yaw speed in rad/s (positive = left).
export function turnInPlace(speed, turning, clipRate) {
  const weight = smooth(.25, .9, Math.abs(turning)) * (1 - smooth(.15, .7, Math.abs(speed)))
  return { weight, rate: clamp(Math.abs(turning) / clipRate, .6, 2.6) }
}
// Lean into a bend, in radians about the forward axis (positive = left).
export const lean = (speed, turning) => clamp(speed * turning * .024, -.15, .15)
