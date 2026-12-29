export function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (x, z) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth value noise in -1..1. */
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const top = hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u
  const bottom = hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u
  return (top * (1 - v) + bottom * v) * 2 - 1
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = .5, total = 0
  // Each octave is rotated as well as scaled, which hides the noise lattice.
  for (let i = 0; i < octaves; i++) { sum += noise2(x, z) * amp; total += amp; const r = x * 1.62 - z * 1.22 + 17.1; z = x * 1.22 + z * 1.62 - 9.7; x = r; amp *= .5 }
  return sum / total
}
export function ridged(x, z, octaves = 4) {
  let sum = 0, amp = .5, total = 0
  for (let i = 0; i < octaves; i++) { sum += (1 - Math.abs(noise2(x, z))) ** 2 * amp; total += amp; const r = x * 1.7 - z * 1.27 + 5.3; z = x * 1.27 + z * 1.7 + 11.9; x = r; amp *= .5 }
  return sum / total
}
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** Wrap an angle to -PI..PI. */
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a))
