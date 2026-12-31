// Ground vehicles and equipment for the aprons. Object frame: front to -z, y = 0 on the ground.
import { P, DARK, STEEL, WHITE, lit } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { profile, wheel, sheet } from './shapes.js'
import { show } from './pictures.js'

const GLASS = P.flat(0x131a20, { rough: .2 }), AMBER = lit(0xffa52a, 5, GLOW.blink), HEAD = P.flat(0xf4f2ea, { rough: .3 }), TAIL = P.flat(0x9c1f1a, { rough: .4 })
const pairs = (w, x, zs, r, width) => { for (const z of zs) for (const s of [-1, 1]) wheel(w, s * x, z, r, width) }
/** Small beacon on a roof. */
const beacon = (w, x, y, z) => w.noCast(() => { w.cyl(AMBER, x, y, y + .16, z, .09, .07, 8); w.glow(x, y + .1, z, 1.1, 0xffa030, { blink: 1 }) })
/** Cab with a raked windscreen: z0 front, z1 back. */
function cab(w, m, half, z0, z1, y0, y1) {
  const waist = y0 + (y1 - y0) * .5, rake = .42
  profile(w, m, [[z0, y0], [z0, waist - .1], [z0 + .12, waist], [z0 + rake, y1 - .08], [z0 + rake + .15, y1], [z1, y1], [z1, y0]], -half, half)
  w.noCast(() => {
    const a = [z0 + .13, waist + .05], b = [z0 + rake - .03, y1 - .16], o = .03
    w.quad(GLASS, [half - .12, a[1], a[0] - o], [-half + .12, a[1], a[0] - o], [-half + .12, b[1], b[0] - o], [half - .12, b[1], b[0] - o])
    for (const s of [-1, 1]) {
      const p = [[s * (half + .012), waist + .05, z0 + .24], [s * (half + .012), waist + .05, z1 - .2], [s * (half + .012), y1 - .16, z1 - .2], [s * (half + .012), y1 - .16, z0 + rake + .06]]
      w.quad(GLASS, ...(s < 0 ? p : [p[1], p[0], p[3], p[2]])); w.box(HEAD, s * half * .72 - .13, y0 + .28, z0 - .02, s * half * .72 + .13, y0 + .46, z0 + .02, 's')
      w.box(DARK, s * (half + .14) - .07, waist + .1, z0 + .1, s * (half + .14) + .07, waist + .42, z0 + .16, '')
    }
    w.box(DARK, -half, y0 - .12, z0 - .06, half, y0 + .14, z0 + .2, '')
  })
}

export function fuelTruck(w) {
  const white = P.flat(0xeceeee, { rough: .6, glow: .06 }), red = P.flat(0xb9291f, { rough: .6 })
  w.box(P.flat(0x2a3034), -.95, .55, -4, .95, .85, 4.3, ''); cab(w, red, 1.2, -4.5, -2.5, .55, 2.6); pairs(w, 1, [-3.3, 1.8, 3.05], .5, .3); beacon(w, 0, 2.6, -3)
  // Rounded tank with flat ends.
  const at = a => { const c = Math.cos(a), s = Math.sin(a), k = .42; return [Math.sign(c) * Math.abs(c) ** k * 1.22, 1.78 + Math.sign(s) * Math.abs(s) ** k * .86] }
  sheet(w, white, 28, 1, (u, v) => [...at(u * Math.PI * 2), -2.25 + v * 6.5], { wrap: true })
  for (const [z, flip] of [[-2.25, true], [4.25, false]]) w.cap(white, Array.from({ length: 28 }, (_, i) => [...at(i / 28 * Math.PI * 2), z]), flip)
  w.noCast(() => {
    w.wall(1.235, 3.9, 1.235, -1.9, k => show(w, 'tanker', .2, 1.15, k - .2, 2.35)); w.wall(-1.235, -1.9, -1.235, 3.9, k => show(w, 'tanker', .2, 1.15, k - .2, 2.35))
    w.box(STEEL, -.5, 2.63, -1.8, .5, 2.68, 3.8, ''); for (const z of [-1, .8, 2.6]) w.cyl(STEEL, 0, 2.66, 2.8, z, .26, .26, 12)
    for (const s of [-1, 1]) { w.box(P.flat(0x3b444a), s * 1.05 - .15, .5, -1.6, s * 1.05 + .15, .92, .9, ''); w.box(TAIL, s * .8 - .14, .6, 4.28, s * .8 + .14, .74, 4.32, 'n') }
    w.box(STEEL, -1.15, .7, 4.26, 1.15, .84, 4.3, '')
  })
  w.solid(-1.25, -4.5, 1.25, 4.3, 0, 2.7, 'prop')
}

/** Flatbed with a low steel deck and two cargo stops. */
export function cargoTruck(w, load) {
  const frame = P.flat(0x354249)
  w.box(frame, -.86, .53, -4.7, .86, .78, 5.4, '')
  cab(w, P.seam(0x637472), 1.18, -5.2, -2.72, .63, 2.85)
  pairs(w, 1, [-4.06, 2.84, 4.13], .54, .32)
  beacon(w, .78, 2.85, -3.65)
  w.box(STEEL, -1.24, .95, -2.6, 1.24, 1.17, 5.35, '')
  for (const z of [-2.46, 5.14]) w.box(frame, -1.2, 1.17, z, 1.2, 1.48, z + .1, 'b')
  for (const s of [-1, 1]) w.box(TAIL, s * .96 - .13, .71, 5.38, s * .96 + .13, .85, 5.43, 'n')
  w.in(0, 1.17, 1.25, 0, load)
  w.solid(-1.24, -5.2, 1.24, -2.62, 0, 2.85, 'prop')
  w.solid(-1.24, -2.62, 1.24, 5.44, 0, 2.36, 'prop')
}

/** Low aircraft tractor. */
export function tug(w) {
  const m = P.flat(0xe6e8e4, { rough: .6 }), y = P.flat(0xe0ab20, { rough: .6 })
  profile(w, m, [[-3, .35], [-3, .95], [-2.7, 1.12], [2.7, 1.12], [3, .95], [3, .35]], -1.35, 1.35); w.box(y, -1.37, .5, -3.02, 1.37, .66, 3.02, ''); pairs(w, 1.25, [-1.75, 1.75], .55, .38)
  w.in(0, .3, 0, 0, () => cab(w, m, 1.05, -2.1, -.5, .8, 1.75)); beacon(w, .6, 2.05, -.9); w.noCast(() => { w.box(DARK, -.8, 1.12, .3, .8, 1.3, 2.4, ''); w.bar(y, [0, .4, -3], [0, .35, -5.4], .06, 7); w.box(y, -.5, .28, -5.6, .5, .42, -5.4, '') })
  w.solid(-1.37, -3, 1.37, 3, 0, 1.9, 'prop')
}

const BAGS = [0x23303d, 0x7d2a26, 0x2f5b46, 0x3d3f43, 0xb98a3e, 0x54627a, 0x94482c, 0x1f2224]
/** Baggage tractor with carts behind it. */
export function baggageTrain(w, random, { carts = 3 } = {}) {
  const yellow = P.flat(0xe0ab20, { rough: .7 })
  profile(w, yellow, [[-1.5, .3], [-1.5, .8], [-1.3, .95], [-.2, .98], [-.1, .7], [1.4, .7], [1.4, .3]], -.72, .72); pairs(w, .66, [-.95, .85], .33, .22)
  w.noCast(() => { w.box(DARK, -.5, .7, .3, .5, .85, .85, ''); w.box(DARK, -.5, .85, .75, .5, 1.3, .9, ''); w.bar(DARK, [-.3, .95, -.35], [-.3, 1.3, -.05], .03, 5); w.cyl(DARK, -.3, 1.3, 1.33, -.02, .19, .19, 10); for (const s of [-1, 1]) { w.bar(yellow, [s * .66, .9, -.2], [s * .66, 2, -.1], .035, 5); w.bar(yellow, [s * .66, .7, 1.3], [s * .66, 2, 1.2], .035, 5); w.box(HEAD, s * .45 - .1, .6, -1.52, s * .45 + .1, .76, -1.49, 's') } w.box(WHITE, -.74, 2, -.35, .74, 2.06, 1.4, '') })
  beacon(w, 0, 2.06, .5); w.solid(-.75, -1.5, .75, 1.4, 0, 1.8, 'prop')
  for (let i = 0; i < carts; i++) w.in(0, 0, 3.6 + i * 3.5, (random() - .5) * .1, () => {
    const frame = P.flat(0x39464f)
    w.box(frame, -.8, .42, -1.3, .8, .54, 1.3, ''); pairs(w, .68, [-.85, .85], .22, .14); w.box(P.fabric(0x35506a), -.84, 1.86, -1.36, .84, 1.93, 1.36, '')
    w.noCast(() => { for (const x of [-.78, .78]) for (const z of [-1.27, 1.27]) w.bar(frame, [x, .54, z], [x, 1.86, z], .025, 4); w.bar(frame, [0, .4, -1.3], [0, .4, -2.15], .03, 5); w.box(P.fabric(0x35506a), -.8, .6, 1.24, .8, 1.86, 1.28, '') })
    for (let k = 0; k < 9; k++) { const row = Math.floor(k / 3), x = -.5 + (k % 3) * .5, h = .34 + random() * .12; w.block(P.flat(BAGS[Math.floor(random() * 8)], { rough: 1.2 }), x, .54 + Math.floor(row / 2) * .46, -.85 + (row % 2) * .85 + (row > 1 ? .4 : 0), .44, h, .72, '') }
    w.solid(-.84, -1.36, .84, 1.36, 0, 1.9, 'prop')
  })
}

/** Passenger steps: the top platform is at z = 0 and the way down runs to +z. height: door sill. */
export function airStairs(w, height) {
  const white = P.flat(0xe9ebec, { rough: .7, glow: .08 }), n = Math.round(height / .2), rise = height / n, run = .29, z1 = 1.5
  w.box(P.metal(0x9aa1a5), -.95, height - .14, 0, .95, height, z1, '')
  for (let i = 1; i < n; i++) w.box(P.metal(0x9aa1a5), -.85, height - i * rise - .05, z1 + (i - 1) * run, .85, height - i * rise, z1 + i * run + .04, '')
  const end = z1 + (n - 1) * run
  for (const s of [-1, 1]) {
    const x = s * .92, side = [[x, height - .32, 0], [x, height - .32, z1], [x, -.02 + rise * .5, end + .2], [x, 1.05 + rise * .4, end + .2], [x, height + 1.05, z1 - .1], [x, height + 1.05, 0]]
    w.cap(white, side, s > 0); w.cap(white, side.map(p => [p[0] - s * .05, p[1], p[2]]), s < 0, .85); w.noCast(() => { w.bar(STEEL, side[5], side[4], .035, 6); w.bar(STEEL, side[4], side[3], .035, 6) })
    for (const z of [.6, z1 + 1.6]) w.bar(P.flat(0x3b444a), [s * .7, .4, z], [s * .7, height - .4 - Math.max(0, z - z1) / run * rise, z], .07, 6)
  }
  w.box(P.flat(0x3b444a), -.85, .32, .2, .85, .5, end - .2, ''); pairs(w, .8, [.7, end - 1], .3, .2)
  w.solid(-1, 0, 1, z1 + run * 5, 0, height + 1, 'prop'); w.solid(-1, z1 + run * 5, 1, end + .2, 0, 1.4, 'prop')
}

/** Belt loader; the high end of the belt is at z = 0 and height y. */
export function beltLoader(w, y) {
  const m = P.flat(0xe6e8e4, { rough: .6 }), l = 6.6
  w.box(m, -.95, .4, 1.6, .95, .95, 5.8, ''); w.box(P.flat(0xe0ab20), -.97, .55, 1.58, .97, .68, 5.82, ''); pairs(w, .85, [2.3, 5], .36, .24)
  w.in(0, y, 0, 0, () => { w.box(P.flat(0x3b444a), -.5, -.2, 0, .5, -.04, l, ''); w.box(P.flat(0x17191b, { rough: 1.6 }), -.42, -.04, 0, .42, 0, l, 'b'); for (const [i, z] of [.9, 2.6, 4.6].entries()) w.block(P.flat(BAGS[i], { rough: 1.2 }), 0, 0, z, .44, .36, .7) }, Math.atan2(y - .9, l))
  w.box(DARK, -.9, .95, 3.4, -.3, 1.15, 4, ''); w.solid(-.97, 1.6, .97, 5.8, 0, 1.6, 'prop')
}

export function cone(w, x, z) { w.noCast(() => { w.box(DARK, x - .17, 0, z - .17, x + .17, .035, z + .17); w.cyl(P.flat(0xe2571e, { rough: 1.2 }), x, .03, .3, z, .13, .075, 8, false); w.cyl(P.flat(0xf2f2ee), x, .3, .42, z, .075, .055, 8, false); w.cyl(P.flat(0xe2571e, { rough: 1.2 }), x, .42, .56, z, .055, .025, 8) }) }
/** Ground power unit. */
export function powerUnit(w) { w.box(P.flat(0xe0ab20, { rough: .7 }), -.7, .4, -1.2, .7, 1.45, 1.2, ''); pairs(w, .62, [-.7, .7], .26, .18); w.noCast(() => { w.wall(.71, .9, .71, -.9, k => { for (let i = 0; i < 5; i++) w.pane(DARK, .2, .7 + i * .13, k * .6, .76 + i * .13, 0) }); w.bar(DARK, [0, .4, -1.2], [0, .3, -2], .03, 5) }); w.solid(-.7, -1.2, .7, 1.2, 0, 1.45, 'prop') }
