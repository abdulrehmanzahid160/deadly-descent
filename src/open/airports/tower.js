// The control tower: a round glass base, a slim shaft with slots of light, and a glazed cab at the top.
import { P, DARK, STEEL, WHITE, lit, glassMat, put, barRail } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { inside } from '../buildings/luxury.js'

/** A control tower. drop: how many metres shorter than the 36 m of the big one (up to 11). The cab floor lies at 26.2 - drop. */
export function tower(w, drop = 0) {
  const T = y => y <= 4.6 ? y : y >= 20 ? y - drop : 4.6 + (y - 4.6) * (15.4 - drop) / 15.4, slots = Math.round(9 * (16.8 - drop) / 16.8)
  const white = P.plaster(0xe4e4df), dark = P.flat(0x2b343a, { rough: .9 }), lamp = P.flat(0x7a7364, { glow: 8, mode: GLOW.window, rough: .3 })
  // Round base with a glazed entrance.
  w.both(() => { w.cyl(dark, 0, 0, 4.2, 0, 6.5, 6.5, 24, false); w.cyl(WHITE, 0, 4.2, 4.7, 0, 6.8, 6.8, 24) })
  w.noCast(() => { for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * Math.PI * 2; w.in(0, 0, 0, a, () => { w.box(STEEL, -.05, 0, -6.62, .05, 4.2, -6.44, 'sbt'); if (i % 3) w.wall(.62, -6.5, -.62, -6.5, l => w.pane(lamp, 0, .9, l, 3.3, .02)) }) } })
  w.both(() => w.lathe(white, 0, 0, [[3.3, 4.6], [2.75, T(9)], [2.55, T(15)], [2.6, T(20)], [3.1, T(23)], [4.6, T(25.2)], [5.5, T(25.8)]], 24))
  // Four slots of light run up the shaft.
  for (let i = 0; i < 4; i++) w.in(0, 0, 0, i * Math.PI / 2 + Math.PI / 4, () => { w.box(dark, -.42, 4.7, -3.14, .42, 4.7 + slots * 1.85, -2, 'sb'); w.noCast(() => { for (let k = 0; k < slots; k++) w.wall(.32, -3.15, -.32, -3.15, l => w.pane(P.flat(0x7a7364, { glow: 8, mode: GLOW.window, rough: ((k * 37 + i * 23) % 60) / 60 * 1.3 + .05 }), 0, 5 + k * 1.82, l, 6.74 + k * 1.82, .02)) }) })
  w.in(0, -drop, 0, 0, () => {
    // Gallery and cab.
    w.both(() => w.cyl(WHITE, 0, 25.8, 26.1, 0, 6.6, 6.6, 24)); w.noCast(() => w.cap(WHITE, w.ring(0, 25.8, 0, 6.6, 6.6, 24), true, .7))
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2; w.wall(Math.cos(b) * 6.45, Math.sin(b) * 6.45, Math.cos(a) * 6.45, Math.sin(a) * 6.45, l => barRail(w, 0, l, 26.1, 0, { gap: .4 })) }
    w.cyl(dark, 0, 26.1, 27, 0, 4.7, 4.85, 12, false)
    const low = w.ring(0, 27, 0, 4.85, 4.85, 12), high = w.ring(0, 30.4, 0, 5.75, 5.75, 12)
    for (let i = 0; i < 12; i++) {
      const j = (i + 1) % 12; w.quad(glassMat(0x4f7a80, .22), low[i], low[j], high[j], high[i]); w.noCast(() => w.bar(dark, low[i], high[i], .07, 5))
      // Consoles below the windows, seen from outside as a ring of screens.
      w.in(0, 27.1, 0, (i + .5) / 12 * Math.PI * 2, () => w.noCast(() => { w.box(DARK, -.9, -.9, -4.3, .9, 0, -3.5, ''); if (i % 2) w.wall(-.55, -3.9, .55, -3.9, () => put(w, 'screen', 0, .02, 1.1, .55, 0, { glow: 3, mode: GLOW.interior })) }))
    }
    w.noCast(() => { w.cap(inside(P.fabric, 0x55606a, .4), w.ring(0, 26.2, 0, 4.7, 4.7, 12)); w.cap(inside(P.flat, 0x4b4e50, .3), w.ring(0, 30.35, 0, 5.7, 5.7, 12), true); w.cyl(inside(P.beam, 0x8b6240, .5), 0, 26.2, 30.3, 0, .9, .9, 12, false); for (let i = 0; i < 6; i++) { const a = i * 1.05; w.cyl(lit(0xffd9a0, 5, GLOW.interior), Math.cos(a) * 2.6, 30.3, 30.34, Math.sin(a) * 2.6, .16, .16, 8, false) } })
    w.farOnly(() => w.loft(P.flat(0x3c5a62), [low, high]))
    w.both(() => w.lathe(dark, 0, 0, [[5.75, 30.4], [6.7, 30.55], [6.7, 30.95], [5.2, 31.3], [.01, 31.6]], 24))
    w.cyl(WHITE, 0, 31.4, 32.6, 0, 1.3, 1.2, 14)
    w.noCast(() => { for (const [x, z, h] of [[2.6, 1, 35.6], [-2.4, -1.4, 34.6], [.3, 0, 36]]) w.bar(STEEL, [x, 31, z], [x, h, z], .04, 5); w.cyl(lit(0xff3b2c, 6), .3, 36, 36.25, 0, .12, .09, 8); w.glow(.3, 36.2, 0, 3.2, 0xff3524, { blink: 1 }); w.lathe(lit(0xeafff2, 5), -.5, .4, [[.35, 32.6], [.38, 33], [.05, 33.25]], 10); w.glow(-.5, 32.95, .4, 7, 0xd6ffe6, { blink: 2 }) })
  })
  w.solid(-5.5, -5.5, 5.5, 5.5, 0, 4.7); w.post(0, 0, 6.6, 4.7, 'building'); w.solid(-2.9, -2.9, 2.9, 2.9, 4, 26 - drop); w.solid(-5.2, -5.2, 5.2, 5.2, 25.2 - drop, 31.5 - drop, 'building', true)
}
