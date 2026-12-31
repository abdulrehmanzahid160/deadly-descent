// A walk-through hall with an open dock, static production stages and a separate traveling crane.
import { AIR_BASE } from '../core/mapData.js'
import { GLOW } from '../buildings/mesh.js'
import { inside } from '../buildings/luxury.js'
import { P, DARK, STEEL, glassMat, lit, paint, put } from '../buildings/kit.js'
import { lightPool } from '../buildings/props.js'
import { townLettering } from '../buildings/town-garages.js'
import { sheet } from './shapes.js'
import { cargoTruck } from './vehicles.js'

const { factory } = AIR_BASE
const W = factory.hx, D = factory.hz, EAVE = 9.45, RIDGE = factory.high - .35, THICK = .36
export const FLOOR_LIFT = .02
const FLOOR = inside(P.concrete, 0xc5c6bb, .52), BASE = P.concrete(0xafada0), CLAD = P.corrugated(0x829298)
const LINER = inside(P.seam, 0xd6d8ce, .7), ROOF = P.corrugated(0x4c5e66), FRAME = inside(P.metal, 0x46545b, .55)
const NAVY = P.seam(0x1d344e), YELLOW = inside(P.flat, 0xdbaa34, .57), LAMP = lit(0xfff3dc, 7, GLOW.interior)
const GLAZING = glassMat(0x9dbdc1, .52, .7, GLOW.interior)

function wall(w, len, opening) {
  const panel = (a, b, low, high, m) => {
    w.both(() => w.pane(m, a, low, b, high))
    w.noCast(() => w.quad(LINER, [b, low, -THICK], [a, low, -THICK], [a, high, -THICK], [b, high, -THICK]))
  }
  const closed = (a, b) => {
    panel(a, b, -.25, 1.35, BASE); panel(a, b, 1.35, 6.75, CLAD); panel(a, b, 8.05, EAVE, CLAD)
    panel(a, a + 1.2, 6.75, 8.05, CLAD); panel(b - 1.2, b, 6.75, 8.05, CLAD)
    const l = a + 1.2, r = b - 1.2, panes = Math.round((r - l) / 2)
    w.farOnly(() => w.pane(P.flat(0x658085), l, 6.75, r, 8.05))
    w.noCast(() => {
      w.pane(GLAZING, l, 6.75, r, 8.05, -.07)
      w.box(STEEL, l, 6.75, -THICK, r, 6.81, .06, 'b')
      w.box(STEEL, l, 7.99, -THICK, r, 8.05, .06, 't')
      for (let i = 0; i <= panes; i++) {
        const x = l + i * (r - l) / panes
        w.box(FRAME, x - .035, 6.81, -.14, x + .035, 7.99, .03, 'bt')
      }
    })
    w.solid(a, -THICK, b, 0, -.25, EAVE)
  }
  if (!opening) { closed(0, len); return }
  const { at, half, height, name } = opening, a = at - half, b = at + half
  closed(0, a); closed(b, len)
  panel(a, b, height, EAVE, CLAD)
  w.both(() => {
    w.box(FRAME, a - .025, 0, -THICK, a, height, 0, 'nswtb')
    w.box(FRAME, b, 0, -THICK, b + .025, height, 0, 'nsetb')
    w.box(FRAME, a, height, -THICK, b, height + .025, 0, 'nsewt')
  })
  w.solid(a, -THICK, b, 0, height, EAVE)
  w.noCast(() => {
    // The raised roller door sits against the head, with its guides clear of the opening.
    for (const x of [a - .085, b + .085]) w.box(STEEL, x - .075, 0, -.022, x + .075, height, .13)
    w.box(NAVY, a - .18, height, .015, b + .18, height + .45, .36, 's')
    w.box(NAVY, a, height + .68, .008, b, height + 1.64, .12, 's')
    w.in(at, 0, 0, 0, () => townLettering(w, name, height + 1.48, .128, .13))
    for (const x of [a - .55, b + .55]) {
      w.box(DARK, x - .2, 3.12, 0, x + .2, 3.38, .21, 's')
      w.box(lit(0xffe9bf, 5), x - .17, 3.09, .025, x + .17, 3.12, .18, 't')
      w.glow(x, 3.05, .2, 1.7, 0xffdfb3)
      lightPool(w, x, 1.5, 2.5, 0xffdda7, .055, 2.8)
    }
  })
}

function roof(w) {
  const yAt = x => RIDGE - (RIDGE - EAVE) * Math.abs(x) / W
  const e = W + .38, tip = D + .32
  for (const [a, b] of [[-e, 0], [0, e]]) {
    const slope = (u, v, h) => { const x = a + (b - a) * u; return [x, yAt(x) + h, -tip + v * 2 * tip] }
    w.both(() => {
      sheet(w, ROOF, 1, 1, (u, v) => slope(u, v, .35), { flip: true })
      sheet(w, LINER, 1, 1, (u, v) => slope(u, v, 0))
      for (const v of [0, 1]) sheet(w, NAVY, 1, 1, (u, h) => slope(u, v, h * .35), { flip: v === 0 })
      const u = a < 0 ? 0 : 1
      sheet(w, NAVY, 1, 1, (v, h) => slope(u, v, h * .35), { flip: u === 1 })
    })
  }
  for (const z of [-D, D]) {
    const gable = (u, v, depth) => { const x = (2 * u - 1) * W; return [x, EAVE + v * (yAt(x) - EAVE), z - Math.sign(z) * depth] }
    w.both(() => sheet(w, CLAD, 2, 1, (u, v) => gable(u, v, 0), { flip: z < 0 }))
    w.noCast(() => sheet(w, LINER, 2, 1, (u, v) => gable(u, v, THICK), { flip: z > 0 }))
  }
  for (let a = -e; a < e - .01; a += e / 5) {
    const b = a + e / 5
    w.solid(a, -tip, b, tip, Math.min(yAt(a), yAt(b)), Math.max(yAt(a), yAt(b)) + .35, 'roof', true)
  }
  for (const z of [-31, -21, -11, -1, 9, 19, 29]) w.noCast(() => {
    w.box(FRAME, -W + .36, 8.44, z - .14, W - .36, 8.7, z + .14, '')
    for (const s of [-1, 1]) {
      const x = s * (W - .61)
      if (s > 0 || Math.abs(z) > 6) {
        w.box(FRAME, x - .19, 0, z - .22, x + .19, 8.73, z + .22)
        w.solid(x - .19, z - .22, x + .19, z + .22, 0, 8.73)
      }
      w.bar(FRAME, [x, 8.68, z], [s * .28, 10.62, z], .12, 5)
      for (const at of [s * 5.2, s * 15.4]) {
        w.box(DARK, at - 1, 8.32, z - .2, at + 1, 8.44, z + .2, 't')
        w.box(LAMP, at - .94, 8.29, z - .15, at + .94, 8.32, z + .15, 't')
        w.glow(at, 8.22, z, 2.7, 0xffefd4)
      }
    }
    w.solid(-W + .36, z - .2, W - .36, z + .2, 8.29, 8.7)
  })
}

// These are display props. Each stage reads as a different silhouette from the aisle.
function displayMissile(w, stage) {
  const finish = inside(P.seam, stage === 0 ? 0x6e8286 : stage === 1 ? 0xb8aa6e : 0xdedfd4, .65)
  const sections = stage === 0 ? [[.001, -2.55], [.34, -2.55], [.39, -2.3], [.39, 2.16], [.32, 2.43], [.001, 2.43]]
    : [[.001, -3.02], [.13, -2.83], [.29, -2.45], [.39, -1.87], [.39, 2.16], [.3, 2.48], [.001, 2.48]]
  w.in(0, 0, 0, 0, () => w.lathe(finish, 0, 0, sections, 16), Math.PI / 2)
  const trim = stage === 0 ? FRAME : inside(P.flat, 0x283d4f, .7)
  for (const z of [-1.5, 1.55]) w.bar(trim, [0, 0, z - .05], [0, 0, z + .05], .405, 16)
  if (stage === 2) for (const roll of [0, Math.PI * .5, Math.PI, Math.PI * 1.5]) {
    w.in(0, 0, 0, 0, () => {
      const fin = [[.34, 1.0], [.67, 1.71], [.67, 2.22], [.29, 2.3]]
      w.prism(finish, [...fin].reverse(), -.034, .034)
      w.quad(finish, ...fin.map(([x, z]) => [x, -.034, z]))
    }, 0, roll)
  }
}

function cradle(w, y) {
  for (const z of [-1.66, 1.65]) {
    w.box(FRAME, -.78, y - .18, z - .14, .78, y, z + .14)
    for (const s of [-1, 1]) w.bar(FRAME, [s * .64, y - .04, z], [s * .25, y + .1, z], .09, 5)
  }
}

function production(w) {
  for (const [i, z] of [-18, -6, 6, 18].entries()) w.in(8.5, FLOOR_LIFT, z, 0, () => {
    for (const x of [-.77, .77]) for (const a of [-1.66, 1.65]) {
      w.box(FRAME, x - .11, 0, a - .13, x + .11, .82, a + .13)
    }
    cradle(w, .91)
    w.in(0, 1.27, 0, 0, () => displayMissile(w, Math.min(i, 2)))
    w.solid(-.88, -3.03, .88, 2.49, 0, 1.97, 'prop')
    // Tool drawers, a worktop and a test screen face the line.
    w.box(NAVY, 4.65, 0, -1.72, 5.75, .92, 1.72)
    w.box(STEEL, 4.54, .92, -1.83, 5.86, 1, 1.83, 'b')
    for (const y of [.24, .48, .72]) w.box(FRAME, 4.48, y, -.93, 4.65, y + .05, .93, 'e')
    w.box(FRAME, 5.28, 1, -1.04, 5.62, 1.11, 1.04, 'b')
    w.box(DARK, 5.36, 1.11, -.77, 5.52, 1.73, .77, 'b')
    w.wall(5.35, -.77, 5.35, .77, len => put(w, 'screen', .065, 1.17, len - .065, 1.67, 0, { glow: 2.8, mode: GLOW.interior }))
    w.solid(4.48, -1.83, 5.86, 1.83, 0, 1.73, 'prop')
  })
  for (const [x, z] of [[-15, -21], [-11.5, -21], [-15, 23], [-11.5, 23]]) w.in(x, FLOOR_LIFT, z, 0, () => {
    for (const s of [-1, 1]) for (const a of [-2.95, 2.95]) {
      w.box(NAVY, s * .8 - .07, 0, a - .09, s * .8 + .07, 2.62, a + .09)
    }
    for (const y of [.63, 1.98]) {
      w.box(FRAME, -.77, y - .13, -2.95, .77, y - .02, 2.95, '')
      cradle(w, y)
      w.in(0, y + .36, 0, 0, () => displayMissile(w, 2))
    }
    w.solid(-.88, -3.05, .88, 3.05, 0, 2.67, 'prop')
  })
}

function floor(w) {
  w.noCast(() => {
    w.flat(FLOOR, -W, -D, W, D, FLOOR_LIFT)
    const safe = paint(0xc69932), grey = paint(0x425458)
    for (const x of [4.7, 16.8]) w.flat(safe, x - .075, -27, x + .075, 27, FLOOR_LIFT + .013)
    for (const x of [-3.2, 1.2]) w.flat(grey, x - .065, 5.5, x + .065, D, FLOOR_LIFT + .013)
    for (const z of [-2.5, 4]) w.flat(grey, -W, z - .065, 1.26, z + .065, FLOOR_LIFT + .013)
    for (const z of [-24, -8, 8, 24]) lightPool(w, 5, z, 14, 0xffebce, FLOOR_LIFT + .045, 9)
  })
}

function crane(plan, w, x, y, z) {
  const zone = plan.zone('base-factory-crane', { x, z })
  w.at(zone, x, y, z, 0, () => {
    w.box(YELLOW, 4.46, 7.14, -.22, 15.93, 7.65, .22, '')
    for (const a of [4.45, 15.94]) w.box(FRAME, a - .22, 7.02, -.53, a + .22, 7.44, .53, '')
    w.box(FRAME, 8.03, 6.78, -.43, 8.97, 7.15, .43, 't')
    w.bar(STEEL, [8.5, 6.8, 0], [8.5, 4.86, 0], .046)
    w.box(YELLOW, 8.25, 4.64, -.18, 8.75, 4.92, .18, 't')
    w.bar(FRAME, [8.5, 4.67, 0], [8.57, 4.44, 0], .053)
    w.bar(FRAME, [8.57, 4.44, 0], [8.7, 4.52, 0], .053)
  })
  plan.zones.delete(zone.id)
  plan.factoryCrane = { x, y: zone.y, z, geometry: zone.sets.solid }
}

export function buildMissileFactory(plan, w) {
  const { map } = plan, { x, z } = factory, y = map.areas.find(a => a.id === 'base-factory').y
  w.at(plan.zone('base-factory', { x, z, near: 380, far: 5000 }), x, y, z, 0, () => {
    w.wall(-W, -D + THICK, -W, D - THICK, len => wall(w, len, { at: len / 2, half: 6, height: 5.6, name: factory.name }))
    w.wall(W, D - THICK, W, -D + THICK, len => wall(w, len))
    w.wall(W, -D, -W, -D, len => wall(w, len))
    w.wall(-W, D, W, D, len => wall(w, len, { at: len / 2 - 1, half: 5, height: 5, name: 'Loading Dock' }))
    roof(w); floor(w); production(w)
    for (const a of [4.45, 15.94]) {
      w.box(FRAME, a - .12, 6.86, -28, a + .12, 7.02, 28, '')
      for (const b of [-21, -11, -1, 9, 19]) w.box(FRAME, a - .064, 7.02, b - .06, a + .064, 8.44, b + .06, 'bt')
      w.solid(a - .12, -28, a + .12, 28, 6.86, 7.02)
    }
  })
  plan.ground.slab({ x, z, hx: W, hz: D, y: y + FLOOR_LIFT, surface: 'concrete' })
  crane(plan, w, x, y, z)
  const dock = plan.zone('base-dock-trucks', { x, z: z + 53, near: 260, far: 0 })
  for (const [dx, heading] of [[-10, Math.PI], [10, 0]]) w.at(dock, x + dx, y, z + 52, heading, () => {
    cargoTruck(w, () => {
      cradle(w, .18)
      w.in(0, .55, 0, 0, () => displayMissile(w, 2))
    })
  })
}
