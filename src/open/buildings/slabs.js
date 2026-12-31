// Paved areas from the map (map.areas) and the paint on them: runways, taxiways, aprons, helipads.
import { fbm } from '../core/noise.js'
import { P, paint, lit, IRON } from './kit.js'

/** Large flat surface, split into cells with slightly different brightness so the texture never reads as a repeat. */
export function sheet(w, m, x0, z0, x1, z1, y, { step = 9, vary = .22, scale = 34 } = {}) {
  const nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step))
  const shade = (x, z) => { const p = w.world(x, 0, z); return 1 - vary * .5 + fbm(p.x / scale, p.z / scale, 3) * vary }
  w.noCast(() => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx, c = z0 + (z1 - z0) * j / nz, d = z0 + (z1 - z0) * (j + 1) / nz
      w.flat(m, a, c, b, d, y, { shade: [shade(a, d), shade(b, d), shade(b, c), shade(a, c)] })
    }
  })
}
const TINT = { paving: () => P.paving(0xb9b2a5), concrete: () => P.concrete(0xb4b3ad), asphalt: () => P.asphalt(0x5b5d60) }

/** Draws one map area. Where it overlaps an area drawn earlier, its edge is pulled back so nothing flickers. */
export function drawArea(w, area, earlier = [], { m = TINT[area.surface](), kerb, far = true, ...look } = {}) {
  let x0 = area.x - area.hx, x1 = area.x + area.hx, z0 = area.z - area.hz, z1 = area.z + area.hz
  for (const o of earlier) {
    const a = o.x - o.hx, b = o.x + o.hx, c = o.z - o.hz, d = o.z + o.hz
    if (a >= x1 || b <= x0 || c >= z1 || d <= z0) continue
    if (a <= x0 + .01 && b >= x1 - .01) { if (z0 < c) z1 = c; else z0 = d } else if (c <= z0 + .01 && d >= z1 - .01) { if (x0 < a) x1 = a; else x0 = b }
  }
  sheet(w, m, x0, z0, x1, z1, area.y, look)
  w.noCast(() => w.box(kerb || m, x0, area.y - .5, z0, x1, area.y, z1, 'tb', .8))
  if (far) w.farOnly(() => w.flat(m, x0, z0, x1, z1, area.y, { shade: .92 }))
  return { x0, x1, z0, z1, y: area.y }
}

/** Painted line from a to b. far: keep it in the distant view. */
export function line(w, ax, az, bx, bz, width, y, m = paint(), far = false) {
  const l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l * width / 2, nz = (bx - ax) / l * width / 2
  const draw = (k, up) => w.quad(k, [ax + nx, up, az + nz], [bx + nx, up, bz + nz], [bx - nx, up, bz - nz], [ax - nx, up, az - nz], { n: [0, 1, 0] })
  w.noCast(() => { draw(m, y); if (far) w.farOnly(() => draw(P.flat(0xdcdcd6, { rough: 1.6 }), y + .1)) })
}
export function ringMark(w, x, z, r, width, y, m = paint(), seg = 40) {
  w.noCast(() => { for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2, p = (t, q) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q], h = width / 2; w.quad(m, p(a, r + h), p(a, r - h), p(b, r - h), p(b, r + h), { n: [0, 1, 0] }) } })
}
/** Stroked runway digits in a 1 x 1 cell (y up). */
const DIGITS = {
  0: [[[0, 1], [1, 1]], [[.875, 1], [.875, 0]], [[1, 0], [0, 0]], [[.125, 0], [.125, 1]]],
  1: [[[.55, 1], [.55, 0]], [[.55, .98], [.2, .76]], [[.2, 0], [.9, 0]]],
  2: [[[.125, .78], [.125, 1]], [[0, 1], [1, 1]], [[.875, 1], [.875, .56]], [[.86, .6], [.14, .06]], [[0, 0], [1, 0]]],
  3: [[[0, 1], [1, 1]], [[.875, 1], [.875, 0]], [[.2, .5], [.9, .5]], [[0, 0], [1, 0]]],
  6: [[[.125, 1], [.125, 0]], [[.1, 1], [.95, 1]], [[0, 0], [1, 0]], [[.875, 0], [.875, .5]], [[.1, .5], [1, .5]]],
  7: [[[0, 1], [1, 1]], [[.87, 1], [.42, 0]]],
  8: [[[0, 1], [1, 1]], [[.875, 1], [.875, 0]], [[1, 0], [0, 0]], [[.125, 0], [.125, 1]], [[.1, .5], [.9, .5]]],
  9: [[[.875, 1], [.875, 0]], [[1, 1], [0, 1]], [[.125, 1], [.125, .5]], [[0, .5], [.9, .5]], [[.9, 0], [.05, 0]]],
}
/** Digits flat on the ground, read when looking along -z of the current frame. x, z: their centre. */
export function groundDigits(w, text, x, z, dw, dh, y, m = paint()) {
  const gap = dw * .45, total = text.length * dw + (text.length - 1) * gap, t = dw * .25
  ;[...text].forEach((ch, i) => {
    const left = x - total / 2 + i * (dw + gap)
    for (const [a, b] of DIGITS[ch]) line(w, left + a[0] * dw, z + dh / 2 - a[1] * dh, left + b[0] * dw, z + dh / 2 - b[1] * dh, Math.abs(b[1] - a[1]) < .01 ? t * 1.25 : t, y, m)
  })
}
/** H in a circle, with lights around it. */
export function helipad(w, x, z, r, y, { square = false } = {}) {
  const m = paint(0xf0efe8), yellow = paint(0xe2b324), up = y + .013
  ringMark(w, x, z, r - .9, .45, up, yellow)
  if (square) for (const s of [-1, 1]) { line(w, x - r, z + s * r, x + r, z + s * r, .2, up, m); line(w, x + s * r, z - r, x + s * r, z + r, .2, up, m) }
  const h = r * .36, q = r * .24
  line(w, x - q, z - h, x - q, z + h, .8, up, m); line(w, x + q, z - h, x + q, z + h, .8, up, m); line(w, x - q + .4, z, x + q - .4, z, .8, up, m)
  w.noCast(() => { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, px = x + Math.cos(a) * (r - .3), pz = z + Math.sin(a) * (r - .3); w.cyl(P.flat(0x6d7377), px, y, y + .05, pz, .13, .1, 8); w.cyl(lit(0x7dffb0, 5), px, y + .05, y + .075, pz, .07, .05, 6); w.glow(px, y + .14, pz, .9, 0x59ff9c) } })
}

/** Everything painted and lit on a runway lying east-west. numbers: [west end, east end]. */
export function runway(w, { x, z, length, width, y, numbers = ['09', '27'], lights = 60, bars = 4 }) {
  const L = length / 2, W = width / 2, white = paint(0xecebe4), up = y + .015, x0 = x - L, x1 = x + L
  for (const s of [-1, 1]) line(w, x0 + 2, z + s * (W - 1), x1 - 2, z + s * (W - 1), .7, up, white, true)
  const head = Math.min(46, length * .07), clear = head + 18
  for (let a = x0 + clear + 16; a + 30 < x1 - clear; a += 50) line(w, a, z, a + 30, z, .6, up, white, true)
  for (const [end, dir, text] of [[x0, 1, numbers[0]], [x1, -1, numbers[1]]]) {
    // Threshold bars, numbers, aiming point and touchdown marks, all seen by a pilot flying toward dir.
    for (let i = 0; i < bars; i++) for (const s of [-1, 1]) { const zz = z + s * (1.6 + (i + .5) * (W - 4) / bars); line(w, end + dir * 5, zz, end + dir * (5 + head * .5), zz, (W - 4) / bars * .56, up, white, true) }
    w.in(end + dir * (head * .5 + 14), 0, z, dir * Math.PI / 2, () => groundDigits(w, text, 0, 0, width * .1, width * .26 + 2, up, white))
    for (const s of [-1, 1]) {
      const a = end + dir * length * .2, zz = z + s * W * .42
      line(w, a, zz, a + dir * length * .036, zz, width * .13, up, white, true)
      for (let k = 1; k < 3; k++) for (let j = 0; j < 3 - k; j++) line(w, a + dir * (length * .036 + k * length * .067), z + s * (W * .38 + j * width * .06), a + dir * (length * .056 + k * length * .067), z + s * (W * .38 + j * width * .06), width * .034, up, white)
    }
    // Rubber left by landing wheels.
    const rubber = P.flat(0x232426, { set: 'marks', rough: 1.5 })
    w.noCast(() => { for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const a = end + dir * (length * .11 + k * length * .028), b = a + dir * length * .09, zz = z + s * (2.4 + (k % 3) * .45); w.flat(rubber, Math.min(a, b), zz - .2, Math.max(a, b), zz + .2, up - .006) } })
    for (let i = -5; i <= 5; i++) { const zz = z + i * (W - 1) / 5; w.noCast(() => w.block(P.flat(0x4c5256), end - dir * .8, y, zz, .22, .1, .22)); w.glow(end - dir * .8, y + .2, zz, 3, i % 2 ? 0x46ff7c : 0xff3b2e) }
  }
  for (let a = x0; a <= x1 + 1; a += lights) for (const s of [-1, 1]) {
    const zz = z + s * (W + .4), late = Math.min(a - x0, x1 - a) < length * .12
    w.noCast(() => { w.block(P.flat(0xc9c4a8), a, y, zz, .16, .16, .16); w.block(lit(0xfff2d0, 6), a, y + .16, zz, .11, .09, .11) }); w.glow(a, y + .26, zz, 3.2, late ? 0xffc25a : 0xfff0cf)
  }
}
/** Yellow taxi line through points [[x, z], ...] with rounded corners. */
export function taxiLine(w, points, y, r = 14, m = paint(0xe5b526)) {
  const out = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, la / 2, lc / 2)
    const s = [b[0] + (a[0] - b[0]) / la * q, b[1] + (a[1] - b[1]) / la * q], e = [b[0] + (c[0] - b[0]) / lc * q, b[1] + (c[1] - b[1]) / lc * q]
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]) }
  }
  out.push(points.at(-1))
  for (let i = 1; i < out.length; i++) line(w, ...out[i - 1], ...out[i], .28, y + .013, m)
}
export function edgeLights(w, points, y, color = 0x4d7dff) { w.noCast(() => { for (const [x, z] of points) { w.block(IRON, x, y, z, .12, .22, .12); w.block(lit(color, 6), x, y + .22, z, .09, .08, .09); w.glow(x, y + .3, z, 1.6, color) } }) }
