// Parked aircraft: a small jet airliner in two liveries and a high-wing light aircraft. Object frame: nose to -z, y = 0 on the ground.
import { P, lit } from '../buildings/kit.js'
import { mat, GLOW } from '../buildings/mesh.js'
import { sheet, curve, wing, wheel } from './shapes.js'
import { BODY, FIN, LIVERIES, pictureMat, pictureRect } from './pictures.js'

const GLASS = P.flat(0x0c1116, { rough: .12 }), DARK = P.flat(0x22272b), LEG = P.metal(0xc4c9cc)
/** Makes a body from a table of [distance from the nose, top, bottom, half width]; point(d, a) with a from +x over the top. */
function hull(table, y0, zNose) {
  const at = curve(table)
  const point = (d, a, out = 0) => { const [top, low, half] = at(d), c = Math.cos(a), s = Math.sin(a), r = (top - low) / 2; return [c * (half + out), y0 + (top + low) / 2 + s * (r + out), zNose + d] }
  /** Angle at which the right side reaches a height. */
  const angle = (d, y) => { const [top, low] = at(d); return Math.asin(Math.max(-1, Math.min(1, (y - (top + low) / 2) / ((top - low) / 2)))) }
  return { at, point, angle }
}
/** A patch lying on a hull: corners as [d, angle] from bottom front, bottom back, top back, top front. side: 1 right, -1 left. */
function patch(w, m, body, c, side, { nu = 3, nv = 3, out = .012, uv } = {}) {
  const f = (u, v) => {
    const k = i => (c[0][i] * (1 - u) + c[1][i] * u) * (1 - v) + (c[3][i] * (1 - u) + c[2][i] * u) * v, p = body.point(k(0), k(1), out)
    return [p[0] * side, p[1], p[2]]
  }
  // On the right side the nose is on the right hand, so u runs to the left.
  sheet(w, m, nu, nv, f, { flip: side > 0, uv: uv || ((u, v) => [u, v]) })
}
/** Small oval window. */
function porthole(w, m, body, d, y, side, rw = .115, rh = .175) {
  const ring = Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * Math.PI * 2, dd = d + Math.cos(a) * rw * 1.06, p = body.point(dd, body.angle(dd, y + Math.sin(a) * rh * 1.06), .012); return [p[0] * side, p[1], p[2]] })
  w.cap(m, ring, side > 0)
}

const L = BODY.length, AXIS = 3.55, Z0 = -L / 2
const JET = hull([
  [0, -.4, -.44, .02], [.12, -.18, -.66, .27], [.5, .06, -.95, .6], [1.1, .34, -1.2, .92], [1.7, .62, -1.38, 1.15], [2.6, 1.25, -1.56, 1.4], [3.4, 1.55, -1.68, 1.57], [4.6, 1.72, -1.75, 1.7], [6, 1.75, -1.75, 1.75],
  [21.5, 1.75, -1.75, 1.75], [24, 1.75, -1.5, 1.68], [27, 1.72, -.86, 1.4], [30, 1.62, -.08, .98], [32.4, 1.46, .5, .55], [33.7, 1.3, .86, .24], [34, 1.22, .98, .1],
], AXIS, Z0)
const NODES = [0, .05, .12, .28, .5, .8, 1.1, 1.4, 1.7, 2.1, 2.6, 3, 3.4, 4, 4.6, 6, 10, 14, 18, 21.5, 22.8, 24, 25.5, 27, 28.5, 30, 31.3, 32.4, 33.2, 33.7, 34]
/** Where things are on the airliner, for boarding bridges, stairs and tests. */
export const AIRLINER = { length: L, span: 30.6, nose: Z0, door: { x: -1.72, z: Z0 + 5.13, y: AXIS - .66 }, height: 11.4 }

export function airliner(w, { livery = 0, seed = 1 } = {}) {
  const look = LIVERIES[livery], uv = pictureRect(`body${livery}`).uv, skin = pictureMat(`body${livery}`, { glow: 1 }), grey = P.flat(0xc3c8cb, { rough: .6, glow: .1 }), white = P.flat(0xeef0f1, { rough: .5, glow: .1 })
  const paint = (u, v, p) => [uv[0] + (uv[2] - uv[0]) * (p[2] - Z0) / L, uv[1] + (uv[3] - uv[1]) * (p[1] - AXIS - BODY.y0) / (BODY.y1 - BODY.y0)]
  const jet = (nu, nodes, m, opt) => sheet(w, m, nu, nodes.length - 1, (u, v) => JET.point(nodes[Math.round(v * (nodes.length - 1))], u * Math.PI * 2), { wrap: true, ...opt })
  w.casts = true
  jet(28, NODES, skin, { uv: paint })
  // The far stand-in: a plain tube with wings.
  w.farOnly(() => jet(8, [0, .5, 1.7, 4.6, 21.5, 27, 31.3, 34], white))

  const D = d => Z0 + d, wingY = AXIS - 1.02
  for (const side of [-1, 1]) {
    const at = (x, y, d) => [x * side, y, D(d)]
    const main = [{ p: at(1.2, wingY, 11.7), chord: 6.1, thick: 1.15 }, { p: at(5, wingY + .36, 13.95), chord: 3.75 }, { p: at(10, wingY + .92, 16.6), chord: 2.5 }, { p: at(14.1, wingY + 1.5, 18.75), chord: 1.55 }]
    const lean = (a, b) => [a * side, b, 0]
    const tip = [{ ...main[3], up: lean(0, 1) }, { p: at(14.75, wingY + 1.72, 19.2), chord: 1.38, up: lean(-.5, .87) }, { p: at(15.1, wingY + 2.3, 19.75), chord: 1.12, up: lean(-.92, .38) }, { p: at(15.3, wingY + 3.5, 20.6), chord: .62, up: lean(-1, .1) }]
    w.both(() => { wing(w, grey, main, [0, 1, 0]) }); wing(w, P.flat(look.winglet, { rough: .5, glow: .1 }), tip, [0, 1, 0])
    w.noCast(() => {
      // Flap track fairings and the line between wing and flaps.
      for (const [x, d, y] of [[3.3, 17.2, .02], [6.6, 17.9, .32], [9.4, 18.6, .7]]) w.loft(grey, [0, .5, 1.5, 2.3].map((t, i) => { const r = [.02, .16, .15, .02][i]; return ringZ(x * side, wingY + y - .1, D(d - .9 + t), r, r * 1.4, 7) }))
    })
    engine(w, 4.95 * side, wingY - .78, D(10.6), P.flat(look.engine, { rough: .5, glow: .1 }), side)
    const tail = [{ p: at(.5, AXIS + .78, 28.9), chord: 3.3 }, { p: at(5.6, AXIS + 1.25, 32.35), chord: 1.35 }]
    w.both(() => wing(w, grey, tail, [0, 1, 0]))
    // Main gear.
    w.noCast(() => { w.bar(LEG, [2.5 * side, .5, D(17.1)], [2.6 * side, wingY + .1, D(16.9)], .11, 7); w.bar(LEG, [2.5 * side, .75, D(17.1)], [1.4 * side, wingY - .25, D(16.8)], .06, 5); w.box(white, 2.95 * side - .03, .9, D(16.65), 2.95 * side + .03, wingY + .05, D(17.5), '') })
    for (const x of [2.24, 2.78]) wheel(w, x * side, D(17.1), .53, .34)
    wheel(w, .2 * side, D(4.4), .36, .2)
    detail(w, side, livery, seed)
  }
  // Belly fairing over the wing root and gear bay.
  const belly = curve([[0, .1, -1.55], [1.4, 1.5, -1.95], [3, 1.98, -2.12], [6.4, 1.98, -2.12], [8.4, 1.4, -1.92], [10, .1, -1.5]])
  sheet(w, P.flat(look.belly, { rough: .5, glow: .1 }), 10, 10, (u, v) => { const [half, low] = belly(v * 10), a = Math.PI * (1 + u); return [Math.cos(a) * half, AXIS - .95 + Math.sin(a) * (-.95 - low), D(10.6 + v * 10)] })
  // Fin, painted from the picture.
  const fin = [{ p: [0, AXIS + 1.5, D(25.4)], chord: 6.6, thick: .7 }, { p: [0, AXIS + 2.5, D(27.1)], chord: 4.9, thick: .9 }, { p: [0, AXIS + 7.6, D(31.2)], chord: 2.35, thick: .9 }], r = pictureRect(`fin${livery}`).uv
  wing(w, pictureMat(`fin${livery}`, { glow: .8 }), fin, [1, 0, 0], { uv: (_, v, p) => [r[0] + (r[2] - r[0]) * (p[2] - Z0 - FIN.d0) / (FIN.d1 - FIN.d0), r[1] + (r[3] - r[1]) * (p[1] - AXIS - FIN.y0) / (FIN.y1 - FIN.y0)] })
  w.farOnly(() => wing(w, P.flat(parseInt(look.main.slice(1), 16)), fin, [1, 0, 0]))
  w.noCast(() => {
    w.bar(LEG, [0, .36, D(4.4)], [0, AXIS - 1.5, D(4.2)], .09, 7); w.bar(LEG, [0, 1.1, D(4.35)], [0, AXIS - 1.55, D(3.2)], .045, 5)
    for (const x of [-.34, .34]) w.box(white, x - .02, 1.25, D(3.5), x + .02, AXIS - 1.55, D(4.9), '')
    w.box(lit(0xfff3da, 3), -.1, 1.2, D(4.12), .1, 1.4, D(4.14), 's')
    w.cyl(DARK, 0, AXIS + 1.7, AXIS + 2, D(8.5), .05, .03, 5); w.box(white, -.03, AXIS + 1.7, D(12), .03, AXIS + 2.05, D(12.5), '')
    w.cap(DARK, ringZ(0, AXIS + 1.1, D(34.003), .085, .1, 10))
  })
  // Body, wings, engines, tail: separate boxes, so a small aircraft can pass under a wing tip.
  w.solid(-1.75, D(0), 1.75, D(27), 1.5, AXIS + 1.75, 'building'); w.solid(-1.2, D(27), 1.2, D(34), 2.8, AXIS + 1.7, 'building')
  for (const s of [-1, 1]) {
    w.solid(1.7 * s, D(12.5), 5.6 * s, D(17.8), 1.9, wingY + .7, 'building'); w.solid(5.6 * s, D(14.5), 10 * s, D(18.6), wingY + .25, wingY + 1.1, 'building'); w.solid(10 * s, D(16.8), 15.3 * s, D(20.6), wingY + .85, wingY + 2.2, 'building')
    w.solid(3.85 * s, D(10.7), 6.05 * s, D(14.6), .3, wingY + .4, 'building'); w.solid(2 * s, D(16.5), 3 * s, D(17.7), 0, 2.4, 'building'); w.solid(.4 * s, D(29), 5.6 * s, D(33.7), AXIS + .6, AXIS + 1.4, 'building')
  }
  w.solid(-.4, D(3.6), .4, D(4.9), 0, 2, 'building'); w.solid(-.35, D(26), .35, D(33.6), AXIS + 1.5, AXIS + 7.6, 'building')
}
const ringZ = (x, y, z, rx, ry, seg) => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry, z] })

function detail(w, side, livery, seed) {
  w.noCast(() => {
    const deg = Math.PI / 180, A = (d, y) => [d, JET.angle(d, y)]
    // Flight deck: a front pane, a corner pane and a small rear one.
    patch(w, GLASS, JET, [[1.66, 86 * deg], [1.74, 50 * deg], [2.5, 56 * deg], [2.42, 86.5 * deg]], side, { nu: 4, nv: 3 })
    patch(w, GLASS, JET, [[1.8, 47 * deg], A(2.5, .42), A(2.86, .98), [2.56, 53 * deg]], side, { nu: 4, nv: 3 }); patch(w, GLASS, JET, [A(2.58, .42), A(3.2, .46), A(3.12, .94), A(2.94, .98)], side)
    const glass = i => mat('solid', 0, 0x10161c, { glow: 3.2, mode: GLOW.window, rough: ((seed * 37 + i * 29 + (side > 0 ? 13 : 0)) % 100) / 100 * 1.5 + .12 })
    for (let i = 0; i < 27; i++) porthole(w, glass(i), JET, 6.5 + i * .72, .34, side)
    // Airline name, reading forwards on both sides.
    const r = pictureRect(`title${livery}`).uv, d0 = livery ? 7 : 6.7, d1 = livery ? 12.1 : 12.4, y0 = .62, y1 = livery ? 1.55 : 1.5
    patch(w, pictureMat(`title${livery}`, { glow: 1 }), JET, [A(d0, y0), A(d1, y0), A(d1, y1), A(d0, y1)], side, { nu: 2, nv: 5, out: .006, uv: (u, v) => [side > 0 ? r[2] + (r[0] - r[2]) * u : r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v] })
  })
}
/** Turbofan under a wing: cowl, lip, fan with blades, core. */
export function engine(w, x, y, z, m, side = 0) {
  const lip = P.metal(0xd6dadc), R = seg => pts => pts.map(([r, d]) => ringZ(x, y, z + d, r, r, seg)), out = R(20)
  w.loft(m, out([[1.03, .22], [1.1, .7], [1.12, 1.3], [1.04, 2.5], [.86, 3.5]])); w.farOnly(() => w.loft(m, R(8)([[1.03, .22], [1.12, 1.3], [.86, 3.5]])))
  w.noCast(() => {
    w.loft(lip, out([[.86, .1], [.9, .02], [.96, 0], [1.03, .22]])); w.loft(P.flat(0x8b9296), out([[.84, .9], [.84, .4], [.86, .1]]), { shade: .7 })
    w.cap(P.flat(0x0b0d0f), ringZ(x, y, z + .92, .84, .84, 20), true)
    const blade = P.metal(0x7d858b)
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, b = a + .26, c = Math.cos, s = Math.sin; w.quad(blade, [x + c(a) * .24, y + s(a) * .24, z + .8], [x + c(b) * .26, y + s(b) * .26, z + .9], [x + c(b + .12) * .83, y + s(b + .12) * .83, z + .9], [x + c(a + .06) * .83, y + s(a + .06) * .83, z + .72], { n: [c(a) * .3, s(a) * .3, -.9] }) }
    w.loft(DARK, out([[.002, .42], [.14, .56], [.25, .85]].reverse()).reverse())
    w.loft(P.flat(0x565d62), out([[.8, 3.35], [.62, 3.3], [.52, 3.9], [.4, 4.2]])); w.loft(DARK, out([[.3, 4.05], [.17, 4.4], [.01, 4.75]])); w.cap(P.flat(0x14171a), ringZ(x, y, z + 4.1, .41, .41, 14))
  })
  // Pylon (left off when the engine stands in a workshop).
  if (!side) return
  const px = x - side * .02
  w.box(P.flat(0xc3c8cb, { rough: .6 }), px - .14, y + .75, z + 1.5, px + .14, y + 1.42, z + 5, 'b')
}

const LIGHT = hull([
  [0, .1, -.3, .24], [.08, .2, -.42, .4], [.6, .3, -.5, .5], [1.45, .36, -.56, .55], [2.1, .84, -.58, .57], [2.6, 1.04, -.58, .58], [3.7, 1.02, -.55, .56], [4.7, .74, -.4, .42], [6.2, .46, -.14, .2], [7.6, .34, .04, .07], [7.8, .32, .1, .03],
], 1.22, -3.1)
/** Four-seat high-wing aircraft, 11 m span. */
export function lightAircraft(w, { colour = 0xb3282d } = {}) {
  const white = P.flat(0xf1f2f0, { rough: .5 }), trim = P.flat(colour, { rough: .5 }), nodes = [0, .08, .3, .6, 1.45, 1.75, 2.1, 2.35, 2.6, 3.7, 4.2, 4.7, 5.4, 6.2, 7, 7.6, 7.8], z = d => -3.1 + d, deg = Math.PI / 180
  w.casts = true
  sheet(w, white, 18, nodes.length - 1, (u, v) => LIGHT.point(nodes[Math.round(v * (nodes.length - 1))], u * Math.PI * 2), { wrap: true })
  for (const s of [-1, 1]) {
    wing(w, white, [{ p: [0, 2.24, z(2)], chord: 1.62 }, { p: [3 * s, 2.3, z(2)], chord: 1.62 }, { p: [5.4 * s, 2.36, z(2.18)], chord: 1.14 }], [0, 1, 0]); wing(w, trim, [{ p: [5.4 * s, 2.36, z(2.18)], chord: 1.14 }, { p: [5.55 * s, 2.4, z(2.4)], chord: .72 }], [0, 1, 0])
    wing(w, white, [{ p: [0, 1.52, z(6.75)], chord: 1.05 }, { p: [1.7 * s, 1.52, z(6.95)], chord: .74 }], [0, 1, 0])
    wheel(w, 1.12 * s, z(2.95), .24, .16)
    w.noCast(() => {
      w.bar(white, [.5 * s, .78, z(2.6)], [2.9 * s, 2.2, z(2.75)], .035, 5); w.bar(LEG, [.45 * s, .72, z(2.9)], [1.1 * s, .26, z(2.95)], .04, 5); w.lathe(trim, 1.12 * s, z(2.95), [[.13, .5], [.09, .56], [.01, .58]], 8)
      patch(w, GLASS, LIGHT, [[1.5, 89 * deg], [1.62, 38 * deg], [2.2, 44 * deg], [2.42, 89 * deg]], s, { nu: 4 })
      const y = d => LIGHT.angle(d, .3), t = d => LIGHT.angle(d, .84); patch(w, GLASS, LIGHT, [[1.9, y(1.9)], [2.85, y(2.85)], [2.85, t(2.85)], [2.3, t(2.3)]], s); patch(w, GLASS, LIGHT, [[2.95, y(2.95)], [3.95, y(3.95)], [3.7, t(3.7)], [2.95, t(2.95)]], s)
      const b = (d, h) => [d, LIGHT.angle(d, h)]; patch(w, trim, LIGHT, [b(.12, -.22), b(6.8, .1), b(6.8, .22), b(.12, .02)], s, { nu: 14, nv: 1, out: .008 })
    })
  }
  wing(w, trim, [{ p: [0, 1.5, z(5.9)], chord: 1.75, thick: .6 }, { p: [0, 1.85, z(6.5)], chord: 1.25, thick: .8 }, { p: [0, 2.75, z(7.15)], chord: .7, thick: .8 }], [1, 0, 0]); wheel(w, 0, z(.75), .2, .14)
  w.noCast(() => {
    w.bar(LEG, [0, .2, z(.75)], [0, .8, z(.8)], .035, 5); w.loft(trim, [[.02, -.34], [.13, -.2], [.17, .02]].map(([r, d]) => ringZ(0, 1.12, z(d), r, r, 10)))
    for (const s of [-1, 1]) w.quad(P.flat(0x1c1f21), [.07 * s + .05, 1.12, z(-.12)], [.07 * s - .05, 1.12, z(-.1)], [-.03, 1.12 + s * .92, z(-.1)], [.03, 1.12 + s * .92, z(-.12)], { n: [0, 0, -1] })
    for (const x of [-.36, .16]) w.box(DARK, x, 1.02, z(.02), x + .2, 1.18, z(.03), 'b')
  })
  w.solid(-.6, z(-.2), .6, z(7.8), 0, 2.2, 'building'); w.solid(-5.5, z(2), 5.5, z(3.7), 2.05, 2.5, 'building'); w.solid(-1.2, z(2.6), 1.2, z(3.3), 0, 1, 'building')
}
