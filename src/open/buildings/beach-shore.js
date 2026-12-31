// What stands in the water at Port Amara: the pier with its wheel, the marina with yachts, and the breakwater with a small light.
import { AMARA, VILLA_JETTY } from '../core/mapData.js'
import { P, DARK, WARM, lit, glassMat, put, barRail } from './kit.js'
import { GLOW } from './mesh.js'
import { bench, streetLamp } from './props.js'
import { townLettering } from './town-garages.js'
import { WHITE } from './beach-house.js'

const DECK = P.deck(0xc4a179), TIMBER = P.beam(0x7d6147), RAIL = P.flat(0xf3f0e6)
/** Something one can walk on, level with or a step above what lies beside it. */
const walkway = (w, x0, z0, x1, z1, y0, y1) => { w.solid(x0, z0, x1, z1, y0, y1, 'pier', true).step = true }

function wheel(w, R = 8.4) {
  const steel = P.flat(0xf4f1e8), hub = R + 2.2, tones = [0xe0694a, 0x2f8f9a, 0xf2c14e, 0xd9567a]
  for (const s of [-1, 1]) for (const k of [-1, 1]) w.both(() => w.bar(steel, [k * 4.6, 0, s * 1.5], [0, hub, s * 1.1], .16, 6))
  w.bar(P.metal(0xb9bfc3), [0, hub, -1.4], [0, hub, 1.4], .3, 10); w.noCast(() => { for (const s of [-1, 1]) for (const k of [-1, 1]) w.box(P.concrete(0xcfc6b4), k * 4.6 - .5, 0, s * 1.5 - .5, k * 4.6 + .5, .4, s * 1.5 + .5, 'b') })
  const n = 14, p = (i, r, z) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r, hub + Math.sin(a) * r, z] }
  for (const s of [-.8, .8]) for (let i = 0; i < n; i++) { w.both(() => w.bar(steel, p(i, R, s), p(i + 1, R, s), .09, 5)); w.noCast(() => { w.bar(steel, p(i, R * .55, s), p(i + 1, R * .55, s), .05, 4); w.bar(steel, [0, hub, s], p(i, R, s), .05, 4) }) }
  for (let i = 0; i < n; i++) {
    const [x, y] = p(i, R, 0), tone = P.flat(tones[i % 4])
    w.bar(steel, p(i, R, -.8), p(i, R, .8), .06, 5); w.glow(x, y, -.95, 1.1, i % 2 ? 0xffd27a : 0x7fe3ee); w.glow(x, y, .95, 1.1, i % 2 ? 0xffd27a : 0x7fe3ee)
    w.both(() => { w.box(tone, x - .75, y - 1.9, -.65, x + .75, y - 1.15, .65, ''); w.box(tone, x - .85, y - .35, -.75, x + .85, y - .2, .75, '') }); w.noCast(() => { for (const a of [-.7, .64]) for (const b of [-.6, .54]) w.box(steel, x + a, y - 1.15, b, x + a + .06, y - .35, b + .06, 'bt') })
  }
  for (const k of [-1, 1]) w.solid(k * 4.6 - .6, -2.1, k * 4.6 + .6, 2.1, 0, 3, 'prop'); w.solid(-1.6, -1.2, 1.6, 1.2, 0, 2, 'prop')
  w.noCast(() => w.box(P.boards(0x2f8f9a), -1.6, 0, -1.2, 1.6, .35, 1.2, 'b'))
}

function pier(plan, w) {
  const { x, half, z0, z1, head } = AMARA.pier, Y = plan.map.pads.amara.y + .19, bed = z => plan.map.terrainAt(x, z) - Y, end = z1 + head - 2
  const zone = plan.zone('amara-pier', { x, z: (z0 + z1) / 2, near: 230, far: 4200 }), far = plan.zone('amara-pier-head', { x, z: end, near: 230, far: 4200 })
  w.at(zone, x, Y, 0, 0, () => {
    w.both(() => w.box(DECK, -half, -.3, z0, half, 0, z1, 'b')); w.noCast(() => { for (const s of [-1, 1]) w.box(TIMBER, s * half - .12, -.55, z0, s * half + .12, .02, z1, '') })
    for (let a = z0; a < z1; a += 23) walkway(w, -half, a, half, Math.min(z1, a + 23), -.36, 0)
    for (let z = z0 + 9; z < z1; z += 9) for (const s of [-1, 1]) { w.both(() => w.cyl(TIMBER, s * (half - .7), bed(z) - .5, -.3, z, .24, .22, 7, false)); w.noCast(() => w.bar(TIMBER, [s * (half - .7), -.7, z], [-s * (half - .7), Math.max(bed(z), -3.6), z], .09, 4)); if (bed(z) > -4.6) w.in(s * (half - .7), bed(z), z, 0, () => w.post(0, 0, .26, -bed(z) - .5)) }
    for (const s of [-1, 1]) { w.frame([0, 0, 1], [0, 1, 0], [-1, 0, 0], s * (half - .1), 0, z0 + 1.5, 0, () => barRail(w, 0, z1 - z0 - 1.5, 0, 0, { m: RAIL, gap: .34 })); w.solid(s * (half - .1) - .06, z0 + 1.5, s * (half - .1) + .06, z1 - 1, -.2, 1.1, 'rail'); w.farOnly(() => w.box(RAIL, s * half - .05, .9, z0, s * half + .05, 1.05, z1, '')) }
    for (let z = z0 + 8, i = 0; z < z1 - 4; z += 15, i++) for (const s of [-1, 1]) if (i % 2 === (s > 0 ? 0 : 1)) w.in(s * (half - .5), 0, z, 0, () => streetLamp(w, { h: 4.4, pool: 7 })); else w.in(s * (half - .75), 0, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, () => bench(w))
    // The arch at the entrance.
    for (const s of [-1, 1]) { w.both(() => w.box(WHITE, s * (half + .5) - .4, -1.4, z0 - .4, s * (half + .5) + .4, 5.2, z0 + .4, 'b')); w.solid(s * (half + .5) - .4, z0 - .4, s * (half + .5) + .4, z0 + .4, -1, 5.2, 'prop'); w.glow(s * (half + .5), 5.6, z0, 2, WARM) }
    w.both(() => w.box(P.plaster(0x2f8f9a), -half - .1, 4.3, z0 - .2, half + .1, 5.3, z0 + .2, '')); w.wall(half, z0 - .22, -half, z0 - .22, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, 'AMARA PIER', 5.05, 0, .1)))
  })
  w.at(far, x, Y, end, 0, () => {
    const ring = (q, y) => w.ring(0, y, 0, q, q, 24)
    w.both(() => { w.cap(DECK, ring(head, 0)); w.loft(TIMBER, [ring(head, -.6), ring(head, .01)]) }); w.noCast(() => w.cap(TIMBER, ring(head, -.58), true, .5))
    for (const [a, b] of [[head * .97, head * .38], [head * .72, head * .72], [head * .38, head * .97]]) walkway(w, -a, -b, a, b, -.6, 0)
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, px = Math.cos(a) * (head - 1.6), pz = Math.sin(a) * (head - 1.6); w.both(() => w.cyl(TIMBER, px, plan.map.terrainAt(x + px, end + pz) - Y - .5, -.5, pz, .28, .26, 7, false)) }
    const n = 24; for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2, q = head - .35, l = q * Math.PI / n; if (Math.sin(a) < -.94) continue; w.in(Math.cos(a) * q, 0, Math.sin(a) * q, a + Math.PI / 2, () => { w.solid(-l, -.06, l, .06, -.2, 1.1, 'rail'); w.wall(-l, 0, l, 0, len => barRail(w, 0, len, 0, 0, { m: RAIL, gap: .34 })) }) }
    w.in(0, 0, 4.5, 0, () => wheel(w))
    // Ice cream and tickets.
    for (const [s, name, tone] of [[-1, 'GELATO', 0xd9567a], [1, 'TICKETS', 0x2f8f9a]]) w.in(s * 9.6, 0, -3.4, s * -.5, () => {
      const m = P.boards(0xfbf7ef); w.both(() => { w.box(m, -1.6, 0, 0, 1.6, 2.7, 2.4); w.lathe(P.seam(tone), 0, 1.2, [[2.7, 2.7], [1.2, 3.4], [.04, 4.1]], 8) })
      w.wall(1.6, 0, -1.6, 0, len => { put(w, 'bakery', .4, 1.05, len - .4, 2.2, .03, { glow: 2, mode: GLOW.interior, crop: [.1, .1, .5, .9] }); w.box(P.beam(0xb98a5c), .3, .95, 0, len - .3, 1.03, .4, 'n'); w.box(P.flat(tone), .2, 2.28, 0, len - .2, 2.66, .06, 'n'); w.in(len / 2, 0, 0, 0, () => townLettering(w, name, 2.6, .07, .055)) }); w.glow(0, 2.2, -.6, 1.6, WARM); w.solid(-1.6, 0, 1.6, 2.4, 0, 3, 'prop')
    })
    for (const a of [.4, 1.1, 2.04, 2.74]) w.in(Math.cos(a) * 12.6, 0, Math.sin(a) * 12.6, a + Math.PI / 2 * 3, () => bench(w)); for (const s of [-1, 1]) w.in(s * 11.8, 0, 6, 0, () => streetLamp(w, { h: 4.6, pool: 9 }))
  })
}

/** Hull from the bow (-z) to the stern, waterline at y = 0. */
function hull(w, L, B, side, stripe, sheer = 1.5) {
  const at = [[-.5, .03, 1.28], [-.42, .34, 1.2], [-.28, .72, 1.12], [-.05, .97, 1.03], [.25, 1, 1], [.5, .9, 1]], ring = ([z, k, s]) => { const h = B / 2 * k, y = sheer * s, q = z * L; return [[-h, y, q], [-h * .9, y * .35, q + (z < -.3 ? .5 : 0)], [-h * .5, -.5, q + (z < -.3 ? 1 : 0)], [h * .5, -.5, q + (z < -.3 ? 1 : 0)], [h * .9, y * .35, q + (z < -.3 ? .5 : 0)], [h, y, q]] }
  w.both(() => w.loft(side, at.map(ring))); w.cap(side, ring(at.at(-1)).map(([x, y, z]) => [x, y, z]), false)
  w.noCast(() => { for (let i = 1; i < at.length; i++) { const [a, b] = [at[i - 1], at[i]].map(([z, k, s]) => [B / 2 * k, sheer * s, z * L]); w.quad(P.deck(0xc79f72), [-b[0] * .93, b[1] + .03, b[2]], [b[0] * .93, b[1] + .03, b[2]], [a[0] * .93, a[1] + .03, a[2]], [-a[0] * .93, a[1] + .03, a[2]], { n: [0, 1, 0] }); for (const s of [-1, 1]) { const p = [[s * b[0] * 1.005, b[1] * .62, b[2]], [s * a[0] * 1.005, a[1] * .62, a[2]], [s * a[0] * 1.01, a[1] * .74, a[2]], [s * b[0] * 1.01, b[1] * .74, b[2]]]; w.quad(stripe, ...(s > 0 ? p : [p[1], p[0], p[3], p[2]])) } } })
}
function motorYacht(w, L) {
  const B = L * .27, white = P.flat(0xf8f6f0, { rough: .4 }), glass = P.flat(0x16222b, { rough: .15 }), k = L / 16
  hull(w, L, B, white, P.flat(0x24384c), 1.35 * k + .3)
  const y = 1.35 * k + .3, box = (m, x, y0, z0, y1, z1, lean = 0) => { const a = [[-x, y0, z0], [x, y0, z0]], q = lean * (y1 - y0); w.both(() => w.quad(m, [x, y0, z0], [-x, y0, z0], [-x * .9, y1, z0 + q], [x * .9, y1, z0 + q])); w.both(() => { w.quad(m, [-x, y0, z1], [x, y0, z1], [x * .9, y1, z1], [-x * .9, y1, z1]); w.quad(m, [x, y0, z1], [x, y0, z0], [x * .9, y1, z0 + q], [x * .9, y1, z1]); w.quad(m, [-x, y0, z0], [-x, y0, z1], [-x * .9, y1, z1], [-x * .9, y1, z0 + q]); w.quad(m, [-x * .9, y1, z1], [x * .9, y1, z1], [x * .9, y1, z0 + q], [-x * .9, y1, z0 + q]) }); return a }
  box(white, B * .38, y, -L * .2, y + .5 * k, L * .28); box(glass, B * .37, y + .5 * k, -L * .17, y + 1.35 * k, L * .26, .7); box(white, B * .4, y + 1.35 * k, -L * .12, y + 1.55 * k, L * .36, .4)
  box(glass, B * .3, y + 1.55 * k, -L * .06, y + 2.1 * k, L * .12, .8); box(white, B * .34, y + 2.1 * k, -L * .02, y + 2.22 * k, L * .2)
  w.noCast(() => { w.bar(white, [0, y + 2.2 * k, L * .1], [0, y + 3.5 * k, L * .14], .06, 5); w.glow(0, y + 3.5 * k, L * .14, 1.2, 0xfff2d0); for (const s of [-1, 1]) { w.bar(P.metal(0xd3d8da), [s * B * .1, y * 1.24 + .7, -L * .47], [s * B * .44, y * 1.04 + .7, -L * .1], .025, 4); for (let i = 0; i < 4; i++) { const t = i / 3, x = s * (B * .1 + B * .34 * t), z = -L * .47 + L * .37 * t; w.bar(P.metal(0xd3d8da), [x, y * (1.24 - .2 * t), z], [x, y * (1.24 - .2 * t) + .7, z], .02, 4) } } w.box(P.fabric(0xe9e2d2), -B * .3, y + .04, L * .36, B * .3, y + .5, L * .44, 'b'); w.glow(0, y + 1 * k, L * .3, 1.6, WARM) })
  w.solid(-B / 2, -L * .46, B / 2, L / 2, -1, y + 2 * k, 'boat')
}
function sailBoat(w, L, tone) {
  const B = L * .29, white = P.flat(0xf8f6f0, { rough: .45 }), mast = P.metal(0xdfe2e2), H = Math.min(14, L * 1.25)
  hull(w, L, B, white, P.flat(tone), 1.05); w.both(() => w.box(white, -B * .27, 1.05, -L * .16, B * .27, 1.6, L * .16, 'b'))
  w.both(() => w.cyl(mast, 0, 1, H, -L * .08, .09, .05, 6)); w.bar(mast, [0, 2.4, -L * .08], [0, 2.3, L * .32], .06, 5); w.noCast(() => { w.bar(P.fabric(tone), [0, 2.62, -L * .06], [0, 2.5, L * .31], .19, 7); for (const p of [[0, 1.3, -L * .49], [0, 1.1, L * .49], [B * .47, 1.1, 0], [-B * .47, 1.1, 0]]) w.bar(DARK, p, [0, H - .2, -L * .08], .012, 3); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) w.box(P.flat(0x16222b), s * B * .272 - .01, 1.2, -L * .12 + i * L * .09, s * B * .272 + .01, 1.45, -L * .12 + i * L * .09 + .5, '') })
  w.solid(-B / 2, -L * .45, B / 2, L / 2, -1, 1.7, 'boat')
}

function marina(plan, w) {
  const { map } = plan, { x0, x1, z0, z1 } = AMARA.marina, sea = map.sea.y, Q = 2, zone = plan.zone('amara-marina', { x: (x0 + x1) / 2, z: 1645, near: 190, far: 4200 }), stone = P.ashlar(0xe0d6c2)
  w.at(zone, 0, sea, 0, 0, () => {
    w.both(() => { w.box(stone, x0, -4, z0, x1, Q - .02, z1, 'bt'); w.flat(P.paving(0xe4d9c3), x0, z0, x1, z1 - .5, Q) }); w.noCast(() => w.flat(stone, x0, z1 - .5, x1, z1, Q)); for (let x = x0; x < x1 - 1; x += 26) walkway(w, x, z0, x + 26, z1, -4, Q)
    // Boardwalk down from the promenade over the sand.
    const top = map.pads.amara.y + .19 - sea; for (let i = 0; i < 12; i++) { const a = 1551.6 + i * (z0 - 1551.6) / 12, b = 1551.6 + (i + 1) * (z0 - 1551.6) / 12, y = Math.max(map.terrainAt(-717, (a + b) / 2) - sea + .12, top - (top - Q) * (i + 1) / 12); w.box(DECK, -720, y - .3, a, -714, y, b + .02, 'b'); walkway(w, -720, a, -714, b, y - .6, y) }
    for (let i = 0; i < 6; i++) w.in(x0 + 9 + i * 22.4, Q, z0 + 14, Math.PI, () => i % 2 ? bench(w) : streetLamp(w, { h: 4.8, pool: 9 }))
    for (let x = x0 + 4; x < x1; x += 8) { w.noCast(() => { w.cyl(DARK, x, Q, Q + .5, z1 - .9, .16, .13, 8); w.cyl(DARK, x, Q + .42, Q + .52, z1 - .9, .22, .22, 8) }) }
  })
  const boats = [[14, 0], [11, 1], [12.5, 1], [15, 0], [10.5, 1], [13, 0]], tones = [0x24507e, 0xb5392c, 0x2f8f9a, 0x2a2d30, 0xd9a441]; let k = 0
  for (const x of [-770, -735, -700, -666]) {
    const len = 48, near = plan.zone(`amara-jetty-${x}`, { x, z: 1656, near: 150, far: 3000 })
    w.at(near, x, sea, 0, 0, () => {
      w.both(() => w.box(DECK, -1.3, .9, z1, 1.3, 1.45, z1 + len, 'b')); walkway(w, -1.3, z1, 1.3, z1 + len, .4, 1.45)
      for (let z = z1 + 5; z < z1 + len; z += 10.5) for (const s of [-1, 1]) { w.noCast(() => { w.cyl(P.flat(0xe9e7e1), s * 1.5, -4, 3, z, .16, .16, 7); w.box(lit(0xbfe9ff, 4), s * 1.1 - .08, 2.1, z + 2, s * 1.1 + .08, 2.25, z + 2.16, ''); w.box(WHITE, s * 1.1 - .1, 1.45, z + 1.98, s * 1.1 + .1, 2.1, z + 2.18, 'b') }); w.glow(s * 1.1, 2.2, z + 2.08, 1, 0xbfe9ff) }
    })
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      if ((k * 5 + i) % 7 === 3) { k++; continue }
      const [L, sail] = boats[k % boats.length], z = z1 + 6.5 + i * 11.6; k++
      w.at(near, x + s * (1.9 + L / 2), sea, z, s * Math.PI / 2, () => sail ? sailBoat(w, L, tones[k % 5]) : motorYacht(w, L))
    }
  }
  // The largest yacht lies alongside, outside the jetties.
  w.at(plan.zone('amara-yacht', { x: -800, z: 1668, near: 230, far: 4200 }), -800, sea, 1668, Math.PI, () => motorYacht(w, 31))
}

/** Stone wall that shelters the marina, with a path on top and a light at its end. */
function breakwater(plan, w, r) {
  const { map } = plan, sea = map.sea.y, path = [[-634, 1600], [-630, 1660], [-634, 1715], [-652, 1752], [-684, 1768]], top = 2.05, zone = plan.zone('amara-mole', { x: -645, z: 1690, near: 190, far: 4200 }), rock = P.plaster(0xb3a895, { scale: 1.8 }), slab = P.concrete(0xd3cab8)
  w.at(zone, 0, sea, 0, 0, () => {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], l = Math.hypot(bx - ax, bz - az), h = Math.atan2(bx - ax, -(bz - az))
      w.in((ax + bx) / 2, 0, (az + bz) / 2, h, () => {
        const e = l / 2 + .8, low = -7; w.both(() => { w.box(slab, -1.7, .6, -e, 1.7, top - .004 * i, e, 'b'); for (const s of [-1, 1]) { const p = [[s * 6.5, low, e], [s * 6.5, low, -e], [s * 1.6, 1.4, -e], [s * 1.6, 1.4, e]]; w.quad(rock, ...(s > 0 ? p : [p[1], p[0], p[3], p[2]])) } })
        walkway(w, -1.7, -e, 1.7, e, -2, top - .004 * i)
        for (const s of [-1, 1]) for (let z = -l / 2 + 1; z < l / 2; z += 2.7) { const q = 1 + r() * .7; w.noCast(() => { w.blob(rock, s * (2.5 + r() * .7), .9 + r() * .5, z + r(), [q, q * .8, q * .95], { seg: 6, rows: 4, jitter: .5, random: r, shade: .85 + r() * .25 }); w.blob(rock, s * (4 + r()), -.3 + r() * .4, z + r(), [q * 1.15, q * .8, q], { seg: 6, rows: 4, jitter: .5, random: r, shade: .7 + r() * .2 }) }) }
        for (const s of [-1, 1]) w.solid(s < 0 ? -5 : 1.9, -l / 2, s < 0 ? -1.9 : 5, l / 2, -4, 1.9, 'rock')
      })
    }
    const [ex, ez] = path.at(-1)
    w.in(ex - 1.5, top, ez + .5, 0, () => {
      w.both(() => { w.cyl(slab, 0, -7, 0, 0, 3.6, 3.2, 14); w.lathe(WHITE, 0, 0, [[1.25, 0], [1.1, 3.2]], 14); w.lathe(P.plaster(0xd9503a), 0, 0, [[1.1, 3.2], [.98, 5.4]], 14); w.lathe(WHITE, 0, 0, [[.98, 5.4], [.88, 7.4], [1.4, 7.6], [1.4, 7.8]], 14); w.lathe(P.plaster(0xd9503a), 0, 0, [[.95, 9.3], [.6, 9.9], [.05, 10.5]], 12) })
      w.noCast(() => { w.cap(slab, w.ring(0, 7.8, 0, 1.4, 1.4, 14)); w.cyl(lit(0xfff0c8, 7), 0, 7.8, 9.3, 0, .6, .6, 10, false); w.loft(glassMat(0x9fc0c8, .15), [w.ring(0, 7.8, 0, .88, .88, 10), w.ring(0, 9.3, 0, .9, .9, 10)]) }); w.glow(0, 8.6, 0, 9, 0xfff0c0, { blink: 1 }); w.post(0, 0, 1.3, 9, 'building')
      walkway(w, -2.6, -2.6, 2.6, 2.6, -4, .02)
    })
  })
}

/** The villa's own jetty, where the second speedboat lies. */
function villaJetty(plan, w) {
  const { x, z0, z1 } = VILLA_JETTY, sea = plan.map.sea.y
  w.at(plan.zone('villa-jetty', { x, z: (z0 + z1) / 2, near: 170, far: 3400 }), x, sea, 0, 0, () => {
    w.both(() => { w.box(DECK, -1.3, 1.12, z0, 1.3, 1.45, z1, 'b'); w.box(DECK, -2.6, 1.12, z1 - 4.2, -1.3, 1.45, z1, 'b') }); walkway(w, -1.3, z0, 1.3, z1, .3, 1.45); walkway(w, -2.6, z1 - 4.2, -1.3, z1, .3, 1.45)
    for (let z = z0 + 3; z < z1; z += 8) for (const s of [-1, 1]) w.noCast(() => { w.cyl(TIMBER, s * 1.18, -4, 1.12, z, .13, .13, 7); if (z > z0 + 12) w.cyl(P.flat(0xe9e7e1), s * 1.42, -4, 2.5, z, .11, .11, 7) })
    for (let z = z0 + 9; z < z1; z += 16) { w.noCast(() => { w.box(WHITE, -1.2, 1.45, z - .1, -1, 2.15, z + .1, 'b'); w.box(lit(0xffe2b0, 4), -1.18, 2.15, z - .08, -1.02, 2.3, z + .08, '') }); w.glow(-1.1, 2.25, z, 1.1, 0xffe2b0) }
    w.in(-2, 1.45, z1 - 2.1, Math.PI / 2, () => bench(w))
  })
}

export function buildShore(plan, w, r) { pier(plan, w); marina(plan, w); breakwater(plan, w, r); villaJetty(plan, w) }
