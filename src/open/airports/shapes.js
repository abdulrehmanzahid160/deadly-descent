// Shapes the shared kit does not have: smooth curved sheets, wings, solid letters, wheels, extruded side views, fences.
// Everything is written through the Writer from buildings/mesh.js.
import { mat } from '../buildings/mesh.js'
import { P } from '../buildings/kit.js'

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = v => { const l = Math.hypot(...v); return l < 1e-9 ? null : v.map(k => k / l) }

/** Smooth surface through f(u, v) -> [x, y, z] with u, v in 0..1. It faces du x dv (flip turns it round).
 *  wrap: u closes on itself. uv(u, v, p) -> [s, t]; by default the texture runs in metres. shade: number or (u, v) -> number. */
export function sheet(w, m, nu, nv, f, { uv, shade = 1, flip = false, wrap = false } = {}) {
  if (w.far && m.set !== 'solid') return
  const g = w.geo(m.set), first = g.v, k = nu + 1, pts = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(f(i / nu, j / nv))
  const at = (i, j) => pts[j * k + i], along = [0], across = [0], mj = nv >> 1, mi = nu >> 1
  if (!uv) {
    for (let i = 1; i <= nu; i++) along.push(along[i - 1] + Math.hypot(...sub(at(i, mj), at(i - 1, mj))))
    for (let j = 1; j <= nv; j++) across.push(across[j - 1] + Math.hypot(...sub(at(mi, j), at(mi, j - 1))))
  }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i, j), a = i ? i - 1 : wrap ? nu - 1 : 0, b = i < nu ? i + 1 : wrap ? 1 : nu
    let du = sub(at(b, j), at(a, j)); const dv = sub(at(i, Math.min(nv, j + 1)), at(i, Math.max(0, j - 1)))
    // At a collapsed end (a nose tip) borrow the direction of the neighbouring row.
    if (Math.hypot(...du) < 1e-6) { const o = j ? j - 1 : 1; du = sub(at(b, o), at(a, o)) }
    let n = unit(cross(du, dv)) || [0, 1, 0]
    if (flip) n = n.map(q => -q)
    const [s, t] = uv ? uv(i / nu, j / nv, p) : [along[i] / m.scale, across[j] / m.scale]
    w.point(g, m, p, n, s, t, typeof shade === 'number' ? shade : shade(i / nu, j / nv))
  }
  const list = w.casts ? g.cast : g.rest
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = first + j * k + i, b = a + 1, c = a + k, d = c + 1
    if (flip) list.push(a, d, b, a, c, d); else list.push(a, b, d, a, d, c)
  }
}

/** Smooth curve through a table [[x, ...values], ...] (monotone cubic, so it never overshoots). Returns x -> [values]. */
export function curve(table) {
  const n = table.length, cols = table[0].length - 1, slopes = []
  const d = (i, c) => (table[i + 1][c] - table[i][c]) / (table[i + 1][0] - table[i][0])
  for (let i = 0; i < n; i++) slopes.push(Array.from({ length: cols }, (_, k) => {
    const c = k + 1; if (!i) return d(0, c); if (i === n - 1) return d(n - 2, c)
    const a = d(i - 1, c), b = d(i, c); return a * b <= 0 ? 0 : 2 * a * b / (a + b)
  }))
  return x => {
    let i = 0; while (i < n - 2 && x > table[i + 1][0]) i++
    const x0 = table[i][0], h = table[i + 1][0] - x0, t = Math.min(1, Math.max(0, (x - x0) / h)), t2 = t * t, t3 = t2 * t
    return slopes[i].map((s, k) => (2 * t3 - 3 * t2 + 1) * table[i][k + 1] + (t3 - 2 * t2 + t) * h * s + (3 * t2 - 2 * t3) * table[i + 1][k + 1] + (t3 - t2) * h * slopes[i + 1][k])
  }
}

// Half an aerofoil: distance from the leading edge and half thickness, both as a share of the chord.
const FOIL = [[1, .004], [.82, .028], [.55, .056], [.3, .062], [.12, .046], [.03, .024], [0, 0]]
/** Wing, fin or tailplane. stations: [{ p: [x, y, z] leading edge, chord, thick }]; up: thickness direction. */
export function wing(w, m, stations, up, { uv } = {}) {
  const ring = []
  for (const [t, h] of FOIL) ring.push([t, h]); for (let i = FOIL.length - 2; i >= 0; i--) ring.push([FOIL[i][0], -FOIL[i][1] * .72])
  const n = ring.length - 1, last = stations.length - 1, a = stations[0].p, b = stations[last].p
  // The sheet must face outwards whichever way the wing runs.
  const flip = cross(up, sub(b, a))[2] < 0
  const f = (i, s) => { const r = ring[Math.round(i * n)], q = stations[Math.round(s * last)], k = r[1] * q.chord * (q.thick || 1), e = q.up || up; return [q.p[0] + e[0] * k, q.p[1] + e[1] * k, q.p[2] + e[2] * k + r[0] * q.chord] }
  sheet(w, m, n, last, f, { uv, flip })
  w.cap(m, ring.slice(0, n).map((_, i) => f(i / n, 1)), flip)
}

/** Wheel standing at y = 0 with its axle along x. */
export function wheel(w, x, z, r, width, hub = P.metal(0xaab0b4), y = r) {
  const ring = (dx, k, seg = 14) => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2; return [x + dx, y + Math.cos(a) * r * k, z + Math.sin(a) * r * k] })
  const h = width / 2, tyre = P.flat(0x17191b, { rough: 1.5 })
  w.loft(tyre, [ring(-h, .62), ring(-h, .93), ring(-h * .7, 1), ring(h * .7, 1), ring(h, .93), ring(h, .62)])
  w.cap(hub, ring(h * .7, .64), false); w.cap(hub, ring(-h * .7, .64), true)
}

/** Side view extruded across x. outline: [[z, y], ...] from the nose (-z) over the top to the back and along the bottom, convex. */
export function profile(w, m, outline, x0, x1, { sides = true, shade = 1 } = {}) {
  for (let i = 0; i < outline.length; i++) { const p = outline[i], q = outline[(i + 1) % outline.length]; w.quad(m, [x1, p[1], p[0]], [x0, p[1], p[0]], [x0, q[1], q[0]], [x1, q[1], q[0]], { shade }) }
  if (sides) { w.cap(m, outline.map(([z, y]) => [x1, y, z]), false, shade); w.cap(m, outline.map(([z, y]) => [x0, y, z]), true, shade) }
}

/** Chain-link fence along a line, with posts and a rail. solid: also a thin collider. */
export function fence(w, x0, z0, x1, z1, h, { step = 3.6, color = 0x9aa3a6, solid = true, startPost = true, endPost = true } = {}) {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / step)), post = P.flat(color)
  w.wall(x0, z0, x1, z1, () => {
    w.pane(mat('wire', 0, 0xb4bcbe, { scale: .11 }), 0, .05, l, h, 0)
    w.noCast(() => { w.box(post, 0, h - .03, -.025, l, h + .02, .025, 'ew'); for (let i = startPost ? 0 : 1; i < n + Number(endPost); i++) { const x = l * i / n; w.box(post, x - .03, 0, -.03, x + .03, h + (h > 2 ? .22 : .04), .03) } })
    if (solid) w.solid(0, -.08, l, .08, 0, h, 'rail')
  })
}

// ---- solid letters ----
// Strokes in a box one unit high: lines [x0, y0, x1, y1] and rings { x, y, rx, ry, from, to } in quarter turns.
const GLYPHS = {
  A: [.78, [[.09, 0, .39, 1], [.39, 1, .69, 0], [.2, .3, .58, .3]]], E: [.58, [[.09, 0, .09, 1], [.09, .92, .56, .92], [.09, .5, .5, .5], [.09, .08, .56, .08]]], I: [.18, [[.09, 0, .09, 1]]],
  L: [.55, [[.09, 0, .09, 1], [.09, .08, .54, .08]]], N: [.76, [[.09, 0, .09, 1], [.12, 1, .64, 0], [.67, 0, .67, 1]]], O: [.9, [{ x: .45, y: .5, rx: .45, ry: .51, from: 0, to: 4 }]],
  R: [.68, [[.09, 0, .09, 1], [.09, .92, .36, .92], [.09, .42, .36, .42], { x: .36, y: .67, rx: .29, ry: .33, from: -1, to: 1 }, [.33, .4, .58, 0]]], T: [.64, [[.32, 0, .32, .92], [0, .92, .64, .92]]],
  V: [.76, [[.08, 1, .38, 0], [.38, 0, .68, 1]]], Y: [.72, [[.08, 1, .36, .44], [.36, .44, .64, 1], [.36, 0, .36, .46]]], ' ': [.34, []],
}
const GAP = .17
export const letterWidth = (str, h) => [...str].reduce((s, c) => s + GLYPHS[c][0] + GAP, -GAP) * h
/** Writes standing letters in a wall frame, centred on x with their feet at y; depth runs out of the wall. */
export function letters(w, str, x, y, h, { front, side, depth = .22, back = true }) {
  const t = .165 / 2
  let at = x - letterWidth(str, h) / 2
  const slab = (a, b, c, d) => { // Corners counter-clockwise seen from the front.
    const p = [a, b, c, d].map(([u, v]) => [at + u * h, y + v * h])
    const area = p.reduce((s, q, i) => { const r = p[(i + 1) % 4]; return s + q[0] * r[1] - r[0] * q[1] }, 0); if (area < 0) p.reverse()
    w.quad(front, ...p.map(q => [...q, depth]))
    if (back) w.quad(side, ...[...p].reverse().map(q => [...q, 0]))
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4]; w.quad(side, [...q, 0], [...r, 0], [...r, depth], [...q, depth]) }
  }
  for (const c of str) {
    const [width, strokes] = GLYPHS[c]
    for (const s of strokes) {
      if (Array.isArray(s)) {
        const [x0, y0, x1, y1] = s, dx = x1 - x0, dy = y1 - y0
        // Slanted strokes are cut level, so their feet stand flat.
        if (Math.abs(dy) > Math.abs(dx) * .3) { const e = t * Math.hypot(dx, dy) / Math.abs(dy); slab([x0 - e, y0], [x0 + e, y0], [x1 + e, y1], [x1 - e, y1]) } else slab([x0, y0 - t], [x1, y1 - t], [x1, y1 + t], [x0, y0 + t])
      } else {
        const n = (s.to - s.from) * 5, p = (i, k) => { const a = (s.from + (s.to - s.from) * i / n) * Math.PI / 2; return [s.x + Math.cos(a) * (s.rx - k), s.y + Math.sin(a) * (s.ry - k)] }
        for (let i = 0; i < n; i++) slab(p(i, 2 * t), p(i, 0), p(i + 1, 0), p(i + 1, 2 * t))
      }
    }
    at += (width + GAP) * h
  }
}
