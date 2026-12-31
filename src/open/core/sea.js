// The shape of the coast: how far a point is from the sea, and how the land runs down into it. Used by the map and by the land beyond it.
import { SEA } from './mapData.js'
import { clamp, fbm, lerp, smoothstep } from './noise.js'

const FROM = SEA.shore[0][0], STEP = 8, COUNT = Math.ceil((SEA.shore.at(-1)[0] - FROM) / STEP) + 1, line = new Float32Array(COUNT), lean = new Float32Array(COUNT)
{
  // A smooth curve through the given points, then its slope, which turns a distance along z into the real distance.
  const p = SEA.shore, tangent = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]) })
  for (let k = 0, i = 0; k < COUNT; k++) {
    const x = FROM + k * STEP; while (i < p.length - 2 && p[i + 1][0] < x) i++
    const [x0, z0] = p[i], [x1, z1] = p[i + 1], l = x1 - x0, t = clamp((x - x0) / l, 0, 1), u = 1 - t, wild = smoothstep(80, 500, Math.max(SEA.beach[0] - x, x - SEA.beach[1]))
    line[k] = u * u * (1 + 2 * t) * z0 + t * t * (3 - 2 * t) * z1 + l * (t * u * u * tangent[i] - t * t * u * tangent[i + 1]) + fbm(x / 210 + 4, .5, 3) * 60 * wild
  }
  for (let k = 0; k < COUNT; k++) { const a = Math.max(0, k - 2), b = Math.min(COUNT - 1, k + 2), slope = (line[b] - line[a]) / ((b - a) * STEP); lean[k] = 1 / Math.hypot(1, slope) }
}
/** z of the waterline at x. */
export function shoreAt(x) { const f = clamp((x - FROM) / STEP, 0, COUNT - 1.001), k = Math.floor(f); return lerp(line[k], line[k + 1], f - k) }
/** Metres from the waterline: positive on land, negative out at sea. Good near the coast, rough far from it. */
export function inland(x, z) { const f = clamp((x - FROM) / STEP, 0, COUNT - 1.001), k = Math.floor(f), t = f - k; return (lerp(line[k], line[k + 1], t) - z) * lerp(lean[k], lean[k + 1], t) }
/** Width of the sand between the water and the grass. */
export const beachWidth = x => lerp(22, 62, smoothstep(SEA.beach[0] - 90, SEA.beach[0], x) * (1 - smoothstep(SEA.beach[1], SEA.beach[1] + 110, x)))
/** 0..1: how sandy the ground is. */
export function sandAt(x, z) { const d = inland(x, z); if (d > 90) return 0; const wide = beachWidth(x); return 1 - smoothstep(wide - 4, wide + 5, d + fbm(x / 23, z / 23, 2) * 9) }
/** The land h lowered to a beach and a sea bed. far: 0 on the map, growing to 1 beyond it, where high ranges need more room to come down. */
export function coast(x, z, h, far = 0) {
  const d = inland(x, z), reach = 250 + far * 2400
  if (d > reach) return h
  if (d < 0) return SEA.y - Math.min(20, -d * .055 + Math.max(0, -d - 40) * .06)
  const wide = beachWidth(x), low = SEA.y + Math.min(d, wide) * .072 + Math.max(0, d - wide) * .012 + fbm(x / 31, z / 31, 2) * .22 * smoothstep(0, 14, d)
  return lerp(low, h, smoothstep(wide, reach, d))
}
