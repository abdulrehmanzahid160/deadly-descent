// The state's aircraft halls in the capital: wide arched hangars, open towards the runway. Object frame: centred, the open side is -z.
import { P, DARK, STEEL, lit, paint } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { lightPool } from '../buildings/props.js'
import { inside } from '../buildings/luxury.js'
import { townLettering } from '../buildings/town-garages.js'
import { sheet } from './shapes.js'

const RISE = 3.4, NATION = [0x1d3a6e, 0xf4f1e8, 0xc89b3c]

/** half: half the width, deep: half the depth, high: clear height at the walls, name: over the entrance, bays: x of each parking line. */
export function stateHangar(w, { half: W, deep: D, high: H, name, bays = [0] }) {
  const R = (W * W + RISE * RISE) / (2 * RISE), arch = x => H + RISE - R + Math.sqrt(Math.max(0, R * R - x * x))
  const clad = P.corrugated(0x6d7f92), navy = P.seam(0x1d3a6e), gold = P.metal(0xd8a748), stone = P.ashlar(0xd9d3c4), roof = P.seam(0x8d98a3), interior = { mode: GLOW.interior }
  const liner = P.corrugated(0xe9ecec, { glow: .5, ...interior }), sky = P.flat(0xcfdde2, { glow: 1.3, ...interior }), steel = inside(P.flat, 0x55636e, .24), lamp = lit(0xfff3df, 7, GLOW.interior), floor = P.concrete(0xd6d8d6, { rough: .42, glow: .3, ...interior })
  const vault = (out, z0, z1) => (u, v) => { const x = (u * 2 - 1) * (W + out * .5); return [x, arch(Math.min(W, Math.abs(x))) + out, z0 + (z1 - z0) * v] }
  sheet(w, roof, 24, 1, vault(.4, -D - .9, D + .4), { flip: true, uv: (u, v) => [v * D * .8, u * W * .9] }); w.farOnly(() => sheet(w, P.flat(0x87929c), 8, 1, vault(.4, -D - .9, D + .4), { flip: true }))
  w.noCast(() => {
    sheet(w, liner, 24, 1, vault(0, -D - .9, D), { shade: .8, uv: (u, v) => [v * D * .8, u * W * .9] })
    for (let c = -W + 6; c < W - 5; c += 8) sheet(w, sky, 2, 1, (u, v) => { const x = c + u * 1.6; return [x, arch(x) - .03, -D + 2 + v * (D * 2 - 4)] })
    w.flat(floor, -W, -D, W, D, .02); w.quad(floor, [-W, 0, -D - 1], [-W, .02, -D], [W, .02, -D], [W, 0, -D - 1])
    const yellow = paint(0xe5b526), blue = paint(0x1d3a6e)
    for (const x of bays) { w.flat(yellow, x - .13, -D, x + .13, D - 4, .035); w.flat(yellow, x - 2.6, D - 4.2, x + 2.6, D - 3.95, .035) }
    for (const s of [-1, 1]) w.flat(blue, s * (W - 1.7) - .12, -D + 1, s * (W - 1.7) + .12, D - 1.5, .035)
    lightPool(w, 0, -D - 5, W * .8, 0xffe6c4, .1, 9)
  })
  for (const s of [-1, 1]) {
    const x = s * W, a = s > 0 ? D : -D, b = -a
    w.wall(x, a, x, b, len => {
      w.both(() => w.pane(clad, 0, 1.3, len, H + .2)); w.box(stone, 0, -.3, 0, len, 1.3, .14, 'nb')
      w.noCast(() => { w.box(navy, 0, H - 1, 0, len, H - .5, .08, 'nb'); w.pane(sky, 2, H * .52, len - 2, H * .52 + 1.7, .04); for (let i = 0; i <= 14; i++) { const p = 2 + i * (len - 4) / 14; w.box(STEEL, p - .05, H * .52 - .06, .04, p + .05, H * .52 + 1.76, .12, 'n') } })
    })
    w.noCast(() => w.wall(x - s * .3, b, x - s * .3, a, len => { w.pane(inside(P.concrete, 0xb9bec2, .25), 0, 0, len, 1.4, 0, { shade: .65 }); w.pane(liner, 0, 1.4, len, H * .52, 0, { shade: .8 }); w.pane(sky, 0, H * .52, len, H * .52 + 1.7, 0); w.pane(liner, 0, H * .52 + 1.7, len, H + .2, 0, { shade: .8 }) }))
    w.solid(x - .35, -D, x + .2, D, 0, H)
    // Stone piers beside the entrance, each with a gold cap and a lamp.
    w.both(() => w.box(stone, s * W - 1.1, -.2, -D - 1.1, s * W + 1.1, H + 1.4, -D + .5, 'b')); w.noCast(() => { w.box(gold, s * W - 1.25, H + 1.4, -D - 1.25, s * W + 1.25, H + 1.7, -D + .65, ''); w.box(DARK, s * W - .3, 3.5, -D - 1.3, s * W + .3, 4.6, -D - 1.1, 's'); w.box(lit(0xffe2b0, 5), s * W - .22, 3.6, -D - 1.33, s * W + .22, 4.5, -D - 1.29, 's'); w.glow(s * W, 4, -D - 1.6, 2.2, 0xffd9a0) })
    w.solid(s * W - 1.1, -D - 1.1, s * W + 1.1, -D + .5, 0, H + 1.4)
    // Tool chests and lockers along the walls.
    for (let i = 0; i < 4; i++) { const z = -D + 8 + i * (D * 2 - 14) / 4, x0 = s * (W - .9); w.box(inside(P.flat, i % 2 ? 0xa3261d : 0x27507e, .25), x0 - .45, .05, z - .9, x0 + .45, 1.25, z + .9, 'b'); w.solid(x0 - .45, z - .9, x0 + .45, z + .9, 0, 1.25, 'prop') }
  }
  // Back wall with the flag of the country inside.
  const gable = (z, m, flip, shade = 1) => sheet(w, m, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, arch(x) * v, z] }, { flip, shade })
  w.both(() => gable(D, clad, false)); w.solid(-W, D - .3, W, D + .2, 0, H + RISE - .6)
  w.noCast(() => { gable(D - .3, liner, true, .82); w.wall(6, D - .34, -6, D - .34, len => NATION.forEach((color, i) => w.pane(P.flat(color, { glow: .8, ...interior }), len * i / 3, H - 6.2, len * (i + 1) / 3, H - .8))) })
  // The arch over the entrance: a navy band with gold edges and the name.
  for (const [z, flip] of [[-D - .95, true], [-D - .25, false]]) sheet(w, navy, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, Math.max(H - .6, arch(x) - 2.1) + (arch(x) + .42 - Math.max(H - .6, arch(x) - 2.1)) * v, z] }, { flip })
  w.noCast(() => { for (const k of [.3, -2.2]) sheet(w, gold, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, Math.max(H - .7, arch(x) + k) + v * .16, -D - 1] }, { flip: true }); w.wall(12, -D - 1.02, -12, -D - 1.02, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, name, H + RISE - .25, 0, .19))) })
  for (let i = 0; i < 6; i++) { const x0 = -W + i * W / 3, x1 = x0 + W / 3, low = Math.min(arch(x0), arch(x1)); w.solid(x0, -D - .9, x1, D, low - .3, Math.max(arch(x0), arch(x1)) + .4) }
  // Arched frames with lamps.
  w.noCast(() => {
    const n = Math.round(D * 2 / 6)
    for (let i = 0; i <= n; i++) {
      const z = -D + .6 + i * (D * 2 - 1.4) / n
      for (const o of [-.14, .14]) sheet(w, steel, 16, 1, (u, v) => { const x = (u * 2 - 1) * (W - .35); return [x, arch(x) - v * .55, z + o] }, { flip: o > 0, shade: .8 })
      sheet(w, steel, 16, 1, (u, v) => { const x = (u * 2 - 1) * (W - .35); return [x, arch(x) - .55, z - .2 + v * .4] }, { shade: .9 })
      for (const s of [-1, 1]) w.box(steel, s * (W - .55) - .22, 0, z - .16, s * (W - .55) + .22, H, z + .16, 'bt')
      if (i % 2) for (let x = -W + 7; x < W - 5; x += 9) { const y = arch(x) - 1.1; w.box(DARK, x - .8, y + .04, z - .2, x + .8, y + .2, z + .2, 'b'); w.box(lamp, x - .76, y, z - .16, x + .76, y + .04, z + .16, 'nsewt'); w.glow(x, y - .2, z, 2.6, 0xfff0d8) }
    }
  })
}
