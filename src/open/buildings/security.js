// The fixed part of the security: watchtowers, checkpoints, armoured vehicles, close-range guns, sandbags, cameras and fences.
// What moves (soldiers, barriers, searchlights) is in government/security.js. Object frames: front faces -z.
import { SITES } from '../government/security-sites.js'
import { fence, profile, wheel } from '../airports/shapes.js'
import { DARK, P, STEEL, WARM, glassMat, lit } from './kit.js'
import { lightPool } from './props.js'

export const TOWER = { floor: 5.36, half: 1.4, lamp: 8.5 } // Where the soldier stands, and the height of the searchlight.
export const BAR = { high: .98, post: .42 } // Height of a barrier, and how far its post stands outside the free road.
const GREEN = P.metal(0x4b5745), OLIVE = P.metal(0x5b6350), BLACK = P.metal(0x272c29), GREY = P.concrete(0xa9a8a2), SAND = P.fabric(0xb09d78), WHITE = P.flat(0xe9ebea, { rough: .7 }), RED = P.flat(0xb5281f), GUN = P.metal(0x33383a)

function watchtower(w) {
  const { floor: f, half: h } = TOWER, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], top = f + 2.6
  w.both(() => {
    for (const [x, z] of corners) w.bar(OLIVE, [x * 1.38, -.12, z * 1.38], [x * (h - .12), f, z * (h - .12)], .085, 6)
    w.box(BLACK, -h - .1, f - .16, -h - .1, h + .1, f, h + .1, '')
    w.box(GREEN, -h, f, -h, h, f + 1.05, -h + .07, ''); w.box(GREEN, -h, f, -h + .07, -h + .07, f + 1.05, h, ''); w.box(GREEN, h - .07, f, -h + .07, h, f + 1.05, h, ''); w.box(GREEN, -h + .07, f, h - .07, .1, f + 1.05, h, '')
    for (const [x, z] of corners) w.block(BLACK, x * (h - .06), f + 1.05, z * (h - .06), .12, 1.55, .12, 'tb')
    w.box(BLACK, -h - .4, top, -h - .4, h + .4, top + .1, h + .4, ''); w.lathe(GREEN, 0, 0, [[2.5, top + .1], [.3, top + .62], [.02, top + .66]], 4)
  })
  w.noCast(() => {
    for (const [x, z] of corners) w.block(GREY, x * 1.38, -.3, z * 1.38, .6, .42, .6)
    // Cross braces on all four sides.
    const leg = (i, y) => { const [x, z] = corners[i % 4], k = 1.38 - .1 * y / f; return [x * k, y, z * k] }
    for (let i = 0; i < 4; i++) for (const [a, b] of [[.3, 2.7], [2.7, 5.05]]) { w.bar(OLIVE, leg(i, a), leg(i + 1, b), .032, 4); w.bar(OLIVE, leg(i + 1, a), leg(i, b), .032, 4); w.bar(OLIVE, leg(i, b), leg(i + 1, b), .04, 4) }
    // Ladder up to the gap in the back wall.
    for (const x of [.42, .98]) w.bar(STEEL, [x, 0, h + .42], [x, f + 1.05, h + .1], .028, 5)
    for (let i = 1; i < 18; i++) { const y = i * .33, z = h + .42 - .32 * y / (f + 1.05); w.bar(STEEL, [.42, y, z], [.98, y, z], .017, 4) }
    w.box(BLACK, -h - .03, f + 1.05, -h - .03, h + .03, f + 1.1, -h + .1, ''); for (const s of [-1, 1]) w.box(BLACK, s * (h - .03) - .06, f + 1.05, -h + .1, s * (h - .03) + .06, f + 1.1, h, '')
    w.box(lit(0xffd9a0, 4), -.3, top - .03, -.3, .3, top, .3, 't'); w.glow(0, top - .2, 0, 1.2, WARM); lightPool(w, 0, 0, 5, WARM, .07)
    w.cyl(BLACK, 0, top + .62, top + 1.6, 0, .025, .015, 5); w.glow(0, top + 1.65, 0, 1.1, 0xff4030, { blink: 1 })
  })
  w.solid(-1.55, -1.55, 1.55, 1.82, -.12, f - .16, 'prop') // Legs, cross braces and ladder below the cabin.
  w.solid(-h - .1, -h - .1, h + .1, h + .1, f - .16, f, 'prop', true)
  w.solid(-h, -h, h, -h + .07, f, f + 1.05, 'prop')
  w.solid(-h, -h + .07, -h + .07, h, f, f + 1.05, 'prop')
  w.solid(h - .07, -h + .07, h, h, f, f + 1.05, 'prop')
  w.solid(-h + .07, h - .07, .1, h, f, f + 1.05, 'prop')
  w.solid(-h - .4, -h - .4, h + .4, h + .4, top, top + .1, 'prop', true)
}

/** A guard hut with glass on all sides. The door is on the right. */
function booth(w) {
  const a = .95, b = .85, wall = P.flat(0xdedfd8, { rough: .9 })
  w.both(() => { w.box(GREY, -a - .1, -.5, -b - .1, a + .1, .12, b + .1, 'b'); w.box(wall, -a, .12, -b, a, 1.05, b, 'b'); w.box(DARK, -a - .22, 2.45, -b - .22, a + .22, 2.62, b + .22, '') })
  w.farOnly(() => w.box(P.flat(0x33424a), -a, 1.05, -b, a, 2.45, b, 'bt'))
  w.noCast(() => {
    for (const x of [-a, a - .08]) for (const z of [-b, b - .08]) w.box(DARK, x, 1.05, z, x + .08, 2.45, z + .08, 'tb')
    const g = glassMat(0x86a2a8, .16); w.pane(g, -a + .08, 1.05, a - .08, 2.45, b - .03); w.wall(a - .08, -b + .03, -a + .08, -b + .03, l => w.pane(g, 0, 1.05, l, 2.45)); w.wall(a - .03, b - .08, a - .03, -b + .08, l => w.pane(g, 0, 1.05, l, 2.45)); w.wall(-a + .03, -b + .08, -a + .03, b - .08, l => w.pane(g, 0, 1.05, l, 2.45))
    w.box(P.beam(0x7a6248), -a + .08, .98, -b + .08, a - .08, 1.07, -b + .5, ''); w.box(lit(0x9fd2ff, 3), -.5, 1.12, -b + .34, .1, 1.45, -b + .38, ''); w.box(lit(0xffe2b4, 4), -.4, 2.42, -.3, .4, 2.45, .3, 't')
    w.box(P.flat(0x1f3862), -a - .012, .62, -b - .012, a + .012, .8, b + .012, 'tb'); w.glow(0, 2.2, 0, 1.6, WARM); lightPool(w, 0, 0, 6, WARM, .07)
  })
  w.solid(-a, -b, a, b, 0, 2.6, 'prop')
}

/** Concrete barrier block, two metres long, with a striped top. */
function block(w) {
  w.both(() => profile(w, GREY, [[-.3, 0], [-.3, .18], [-.14, .42], [-.1, .86], [.1, .86], [.14, .42], [.3, .18], [.3, 0]].map(([z, y]) => [z, y ? y : -.3]), -.98, .98))
  w.noCast(() => { for (let i = 0; i < 4; i++) w.box(i % 2 ? WHITE : RED, -.98 + i * .49, .8, -.106, -.49 + i * .49, .872, .106, 'b') })
  w.solid(-1, -.3, 1, .3, 0, .9, 'rail')
}

function stopSign(w) {
  w.cyl(STEEL, 0, 0, 2.7, 0, .035, .035, 6)
  w.noCast(() => { const ring = r => Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * Math.PI * 2; return [Math.cos(a) * r, 2.35 + Math.sin(a) * r, .05] }); w.cap(WHITE, ring(.4)); w.cap(RED, ring(.36).map(([x, y]) => [x, y, .056])); w.cap(STEEL, ring(.4).map(([x, y]) => [x, y, .045]), true) })
}

/** What stands beside a road that is watched. Frame: driving in goes towards -z, the bar lies along x at z = 0. */
function checkpoint(w, { width, side = 1, walls = [0, 0], kind, gap = 0, slim = false }, ground) {
  const h = width / 2, on = (x, z, fn, yaw = 0) => w.in(x, ground(x, z), z, yaw, fn)
  if (kind === 'bollards') return
  // The post that carries the bar, and the rest for its tip; a wide road has two bars that meet.
  const wide = width > 8.6
  for (const s of [-1, 1]) {
    const x = s * (h + BAR.post), carries = wide || s === (side || 1)
    on(x, 0, () => { w.both(() => w.box(carries ? P.flat(0xd8a51e) : STEEL, -.16, -.2, -.2, .16, carries ? 1.12 : .92, .2, 'b')); w.noCast(() => { if (carries) { w.box(DARK, -.18, 1.12, -.22, .18, 1.17, .22, ''); w.box(lit(0xff4a30, 5), -.07, 1.17, -.07, .07, 1.27, .07, 'b') } }); w.post(0, 0, .22, 1.2) })
    for (let i = 0; i < walls[s < 0 ? 0 : 1]; i++) on(s * (h + (side === s ? 3.95 + gap : 1.9) + i * 2.9), 0, () => block(w))
  }
  if (side) { on(side * (h + 1.75 + gap), slim ? 0 : 1.9, () => booth(w), side > 0 ? 0 : Math.PI) }
  on(-(side || 1) * (h + .5), slim || gap ? .9 : 3.6, () => { w.noCast(() => stopSign(w)); w.post(0, 0, .06, 2.7) })
  w.noCast(() => lightPool(w, 0, 0, 8, WARM, ground(0, 0) + .1))
}

/** Hull with slanted sides: sections from the nose to the back, each [z, bottom y, middle y, top y, half width at the bottom, in the middle, at the top]. */
function hull(w, m, sections) {
  const rings = sections.map(([z, y0, y1, y2, a, b, c]) => [[a, y0, z], [b, y1, z], [c, y2, z], [-c, y2, z], [-b, y1, z], [-a, y0, z]])
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 6; k++) { const p = rings[i - 1], q = rings[i], n = (k + 1) % 6; w.quad(m, p[k], p[n], q[n], q[k], { shade: k === 5 ? .7 : 1 }) }
  w.cap(m, rings[0], true); w.cap(m, rings.at(-1), false)
}
/** Eight-wheel armoured carrier, 7.2 m long, with a small turret. */
function carrier(w) {
  w.both(() => {
    hull(w, GREEN, [[-3.6, .95, 1.2, 1.32, .8, .95, .9], [-2.7, .5, 1.25, 1.95, .95, 1.36, 1.05], [-1.9, .5, 1.3, 2.18, .95, 1.4, 1.08], [3.2, .5, 1.3, 2.22, .95, 1.4, 1.1], [3.6, .75, 1.3, 2.05, .95, 1.36, 1.05]])
    for (const z of [-2.35, -.95, .75, 2.15]) for (const s of [-1, 1]) wheel(w, s * 1.18, z, .56, .4, BLACK)
    w.lathe(OLIVE, 0, -.5, [[.82, 2.16], [.8, 2.5], [.6, 2.72], [.02, 2.74]], 10)
  })
  w.noCast(() => {
    w.bar(GUN, [0, 2.48, -1.2], [0, 2.52, -3], .045, 7); w.bar(GUN, [0, 2.5, -2.75], [0, 2.53, -3.08], .065, 7); w.block(GUN, .42, 2.66, -.3, .24, .22, .34); w.cyl(OLIVE, .5, 2.2, 2.32, 1.5, .36, .34, 12); w.cyl(OLIVE, -.5, 2.2, 2.32, 1.5, .36, .34, 12); w.cyl(OLIVE, -.55, 1.98, 2.24, -1.85, .32, .3, 12)
    for (const s of [-1, 1]) {
      w.block(BLACK, s * .82, 1.36, -3.3, .3, .2, .22); w.block(lit(0xfff0cc, 2), s * .82, 1.4, -3.42, .22, .12, .04); w.box(BLACK, s * 1.36 - .05, 1.24, -2.7, s * 1.36 + .09, 1.3, 3.3, ''); w.box(OLIVE, s * 1.27 - .07, 1.42, 1.2, s * 1.27 + .07, 1.78, 2.7, ''); w.block(lit(0xff3a28, 1.5), s * 1.1, 1.2, 3.62, .2, .12, .04)
    }
    w.box(BLACK, -.62, .85, 3.58, .62, 1.9, 3.64, 's'); w.box(OLIVE, -.58, .9, 3.6, .58, 1.86, 3.67, ''); w.cyl(BLACK, -.9, 2.1, 4.3, 2.8, .015, .008, 4)
    for (const x of [-.4, .1]) w.box(glassMat(0x2d3a3c, .6), x, 1.78, -2.62, x + .3, 1.92, -2.56, '')
  })
  w.solid(-1.42, -3.65, 1.42, 3.7, 0, 2.7, 'guard')
}
/** Light armoured car with four big wheels. */
function scout(w) {
  w.both(() => {
    hull(w, OLIVE, [[-2.45, .72, 1, 1.12, .8, .95, .88], [-1.5, .55, 1.05, 1.28, .85, 1.06, .95], [-1.12, .55, 1.05, 1.3, .85, 1.08, .95], [-.62, .55, 1.08, 2, .85, 1.08, .78], [1.85, .55, 1.08, 2.04, .85, 1.08, .8], [2.4, .7, 1.08, 1.6, .85, 1.04, .84]])
    for (const z of [-1.55, 1.5]) for (const s of [-1, 1]) wheel(w, s * .96, z, .5, .34, BLACK)
    w.lathe(OLIVE, 0, .5, [[.52, 2.02], [.5, 2.24], [.44, 2.28], [.02, 2.29]], 10)
  })
  w.noCast(() => {
    const glass = P.flat(0x1a2529, { rough: .25 })
    // Windscreen on the slanted front, windows on the slanted sides.
    for (const s of [-1, 1]) { w.quad(glass, [s > 0 ? .7 : -.06, 1.42, -1.06], [s > 0 ? .06 : -.7, 1.42, -1.06], [s > 0 ? .06 : -.66, 1.9, -.72], [s > 0 ? .66 : -.06, 1.9, -.72]); for (const [z0, z1] of [[-.5, .35], [.55, 1.35]]) { const x = y => s * (1.08 - .3 * (y - 1.08) / .93 + .012), p = [[x(1.34), 1.34, z1], [x(1.34), 1.34, z0], [x(1.8), 1.8, z0], [x(1.8), 1.8, z1]]; w.quad(glass, ...(s > 0 ? p : [p[1], p[0], p[3], p[2]])) } }
    w.bar(GUN, [0, 2.36, .3], [0, 2.4, -1], .035, 6); w.block(GUN, 0, 2.26, .35, .2, .2, .5)
    for (const s of [-1, 1]) { w.block(lit(0xfff0cc, 2), s * .66, .92, -2.4, .22, .14, .14); w.block(lit(0xff3a28, 1.5), s * .8, 1.12, 2.4, .16, .1, .06); w.box(BLACK, s * 1.02 - .1, 1.02, -2.05, s * 1.02 + .1, 1.08, -1, '') }
    w.box(BLACK, -.95, .55, -2.62, .95, .75, -2.42, ''); w.cyl(BLACK, .7, 2, 3.6, 1.7, .012, .006, 4)
  })
  w.solid(-1.14, -2.6, 1.14, 2.45, 0, 2.3, 'guard')
}

/** Close-range gun: a white radar dome over a bundle of barrels, on a low steel tower. */
export const GUN_MUZZLE = { x: .35 + 1.75 * Math.cos(.3), y: 3.42 + 1.75 * Math.sin(.3) } // East-facing barrels.
function closeGun(w) {
  w.both(() => {
    w.box(GREY, -1.4, -.5, -1.4, 1.4, .3, 1.4, 'b'); for (const x of [-1, 1]) for (const z of [-1, 1]) w.bar(OLIVE, [x * 1.1, .3, z * 1.1], [x * .75, 2, z * .75], .08, 6)
    w.box(BLACK, -1.15, 2, -1.15, 1.15, 2.14, 1.15, ''); w.cyl(OLIVE, 0, 2.14, 2.6, 0, .72, .6, 16)
    for (const s of [-1, 1]) w.box(WHITE, s * .52 - .11, 2.55, -.42, s * .52 + .11, 4.05, .5, ''); w.box(WHITE, -.42, 3.05, -.35, .42, 3.95, .8, '')
    w.lathe(WHITE, 0, .1, [[.44, 3.9], [.46, 4.9], [.4, 5.2], [.24, 5.4], [.02, 5.46]], 16)
  })
  w.in(0, 3.42, -.35, 0, () => { w.noCast(() => { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; w.bar(GUN, [Math.cos(a) * .09, Math.sin(a) * .09, .1], [Math.cos(a) * .09, Math.sin(a) * .09, -1.75], .032, 6) } for (const z of [-.5, -1.2]) w.bar(BLACK, [0, 0, z], [0, 0, z - .1], .15, 10); w.bar(BLACK, [0, 0, .1], [0, 0, -.25], .2, 10) }) }, .3)
  w.noCast(() => { for (const [a, b] of [[[-1.1, 2.14, -1.1], [1.1, 2.14, -1.1]], [[1.1, 2.14, -1.1], [1.1, 2.14, 1.1]], [[1.1, 2.14, 1.1], [-1.1, 2.14, 1.1]], [[-1.1, 2.14, 1.1], [-1.1, 2.14, -1.1]]]) w.bar(STEEL, [a[0], 2.72, a[2]], [b[0], 2.72, b[2]], .022, 4); for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) w.bar(STEEL, [x, 2.1, z], [x, 2.72, z], .022, 4); w.box(P.flat(0x1f3862), -.465, 4.3, .1 - .02, .465, 4.42, .12, '') })
  w.glow(0, 5.6, .1, 1, 0xff4030, { blink: 1 }); w.solid(-1.4, -1.4, 1.4, 1.4, 0, 5.4, 'prop')
}

/** Half a ring of sandbags, open at the back. */
function sandbags(w) {
  w.noCast(() => { for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) { const a = Math.PI * (1.02 + (i + (row % 2) * .5) / 8 * .98); if (a > Math.PI * 2.02) continue; w.in(Math.cos(a) * 1.5, .13 + row * .22, Math.sin(a) * 1.5, a + Math.PI / 2, () => w.blob(SAND, 0, 0, 0, [.34, .13, .2], { seg: 7, rows: 4, shade: .85 + (i * 7 + row * 3) % 5 * .05 })) } })
  w.farOnly(() => w.block(SAND, 0, 0, -1.2, 2.4, .9, .4)); w.solid(-1.3, -1.75, 1.3, -1.05, 0, .95, 'prop'); for (const s of [-1, 1]) w.solid(s * 1.5 - .25, -1.1, s * 1.5 + .25, .1, 0, .95, 'prop')
}
function cameraMast(w) {
  w.cyl(P.flat(0x8b9195), 0, 0, 6, 0, .08, .05, 7)
  w.noCast(() => { w.block(DARK, 0, 1.1, .14, .34, .5, .2); for (const s of [-1, 1]) { w.bar(DARK, [0, 5.75, 0], [s * .5, 5.75, 0], .025, 5); w.in(s * .5, 5.62, 0, s * .5, () => { w.box(WHITE, -.08, -.08, -.26, .08, .08, .2, ''); w.box(DARK, -.05, -.05, -.29, .05, .05, -.26, 's') }, -.25) } w.glow(0, 6.05, 0, .7, 0xff4030, { blink: 1 }) })
  w.post(0, 0, .12, 6)
}

export function buildSecurity(plan, w) {
  const { map } = plan, CELL = 110
  for (const site of SITES) {
    // Zones of about a hundred metres, so that only what is close is drawn in full.
    const zone = (x, z) => { const i = Math.round((x - site.x) / CELL), j = Math.round((z - site.z) / CELL); return plan.zone(`guard-${site.id}-${i}-${j}`, { x: site.x + i * CELL, z: site.z + j * CELL, near: 210, far: 1500 }) }
    const put = (list, fn) => { for (const item of list) w.at(zone(item.x, item.z), item.x, map.heightAt(item.x, item.z), item.z, item.heading || 0, () => fn(w, item)) }
    put(site.towers, watchtower); put(site.vehicles.filter(v => v.kind === 'carrier'), carrier); put(site.vehicles.filter(v => v.kind !== 'carrier'), scout)
    put(site.guns.map(gun => ({ ...gun, heading: Math.PI / 2 })), closeGun); put(site.bags || [], sandbags); put(site.cameras || [], cameraMast)
    put(site.checkpoints, (_, item) => { const s = Math.sin(item.heading), c = Math.cos(item.heading), y = map.heightAt(item.x, item.z); checkpoint(w, item, (x, z) => map.heightAt(item.x + c * x - s * z, item.z + s * x + c * z) - y) })
    for (const [x0, z0, x1, z1] of site.fences || []) w.at(zone(x0, z0), 0, map.heightAt((x0 + x1) / 2, (z0 + z1) / 2), 0, 0, () => { fence(w, x0, z0, x1, z1, 2.5, { color: 0x3b4449 }); w.farOnly(() => w.wall(x0, z0, x1, z1, l => w.pane(P.flat(0x59646a), 0, 2.3, l, 2.5))) })
  }
}
