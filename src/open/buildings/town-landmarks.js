import { GRANITE, IRON, P, gable, gableWall, lit, paint, put } from './kit.js'
import { bench, bin, cafeSet, gardenTree, mast, planter, signPole, streetLamp } from './props.js'
import { townBuilding } from './town-house.js'

const STONE = P.ashlar(0xddd4c0), SLATE = P.slate(0x46545c)
const PAVING = P.setts(0xbfb6a8), LAWN = P.grass(0x788d58)
const MARK = paint(0xe3e1d4)

export function townLandmarks(plan, w, place, random, raise) {
  place(462, 232, Math.PI, () => {
    townBuilding(w, random, { width: 31, depth: 24, floors: 6, style: 'stone', shop: true })
    w.wall(15.5, -.19, -15.5, -.19, len => {
      w.box(IRON, len / 2 - 4.1, 3.86, -.05, len / 2 + 4.1, 5.19, .02, 'n')
      put(w, 'hotel', len / 2 - 4, 3.9, len / 2 + 4, 5.15, .025, { glow: 2 })
    })
  })
  place(541, 285, 0, () => {
    townBuilding(w, random, { width: 22, depth: 16, floors: 3, style: 'town', shop: true, sign: 1 })
    w.noCast(() => w.flat(PAVING, -14, -17, 14, 0, .014))
    for (const x of [-9, -3, 3, 9]) for (const z of [-12, -6]) {
      w.in(x, 0, z, 0, () => cafeSet(w, random, { parasol: x < 0 ? 0x9d3530 : 0xe4cc9b }))
    }
    for (const x of [-13, 13]) w.in(x, 0, -4, 0, () => planter(w, random, { flowers: 0xc24046 }))
  })
  place(579, 164, Math.PI, () => clockTower(w))
  place(579, 208, 0, () => {
    w.noCast(() => w.flat(PAVING, -33, -26, 33, 26, .014))
    for (const x of [-23, 23]) for (const z of [-17, 17]) {
      w.both(() => w.box(STONE, x - 8, 0, z - 5, x + 8, .2, z + 5, 'bt'))
      w.both(() => w.flat(LAWN, x - 8, z - 5, x + 8, z + 5, .2))
      w.in(x, .2, z, 0, () => gardenTree(w, random, { h: 6, r: 2.3 }))
    }
    for (const x of [-11, 11]) {
      w.in(x, 0, 0, Math.sign(x) * -Math.PI / 2, () => bench(w))
      w.in(x, 0, 4, 0, () => bin(w))
      w.in(x, 0, -5, 0, () => streetLamp(w, { h: 4 }))
    }
    fountain(plan, w)
  })
  place(453, 301, 0, () => parking(plan, w), raise)
}

function clockTower(w) {
  const a = 4.3, wallTop = 21.6, tip = 28.5
  w.both(() => {
    w.box(STONE, -a, -.35, -a, a, wallTop, a)
    for (const y of [.15, 10.6, 16.5, 21.25]) w.block(GRANITE, 0, y, 0, 9.05, .35, 9.05, 'bt')
    w.loft(SLATE, [[6.65, wallTop], [5.55, 24], [3.7, 26], [.01, tip]].map(([r, y]) => w.ring(0, y, 0, r, r, 4, Math.PI / 4)))
    w.cyl(IRON, 0, tip, tip + .8, 0, .07, .05, 6)
  })
  for (let i = 0; i < 4; i++) w.in(0, 0, 0, i * Math.PI / 2, () => {
    w.wall(a, -a - .02, -a, -a - .02, len => {
      w.noCast(() => {
        const x = len / 2, y = 18.65, z = .17
        const disc = (material, r, depth) => w.cap(material, Array.from({ length: 24 }, (_, j) => {
          const t = j * Math.PI / 12
          return [x + r * Math.cos(t), y + r * Math.sin(t), depth]
        }))
        disc(IRON, 1.48, z)
        disc(lit(0xf1dfaa, .65), 1.37, z + .015)
        for (let j = 0; j < 12; j++) {
          const angle = j * Math.PI / 6, dx = Math.sin(angle), dy = Math.cos(angle)
          w.bar(IRON, [x + 1.2 * dx, y + 1.2 * dy, z + .035], [x + 1.04 * dx, y + 1.04 * dy, z + .035], .035, 4)
        }
        for (const [dx, dy] of [[-.55, .34], [.3, .94]]) w.bar(IRON, [x, y, z + .05], [x + dx, y + dy, z + .05], .06, 4)
        for (const offset of [-1.65, 1.65]) put(w, 'win34', x + offset - .48, 12.25, x + offset + .48, 15.15, .025, { glow: 1.4 })
        if (!i) put(w, 'doorWood', x - .94, .16, x + .94, 3.5, .03)
      })
    })
  })
  w.in(0, 0, 7, 0, () => {
    w.both(() => w.box(STONE, -3.8, -.35, -2.7, 3.8, 5.2, 2.7))
    gable(w, { a: 3.8, b: 2.7, y: 5.2, rise: 2, m: SLATE })
    w.wall(-3.8, -2.7, -3.8, 2.7, len => gableWall(w, len, 5.2, 2, STONE))
    w.wall(3.8, 2.7, 3.8, -2.7, len => gableWall(w, len, 5.2, 2, STONE))
    w.solid(-3.8, -2.7, 3.8, 2.7, -.35, 7.2)
  })
  w.solid(-a, -a, a, a, -.35, tip + .8)
}

function fountain(plan, w) {
  const radius = 3.9
  w.both(() => {
    w.lathe(GRANITE, 0, 0, [[radius, 0], [radius, .22], [3.7, .29], [3.65, .72], [3.82, .78], [3.82, .9], [3.46, .9], [3.46, .48]], 28)
    w.cyl(P.water(0x547e88), 0, .59, 0, 3.46, 3.46, 28)
  })
  w.lathe(STONE, 0, 0, [[.76, .48], [.76, .73], [.38, .9], [.33, 1.55], [.73, 1.68], [.84, 1.94], [.73, 1.98], [.44, 1.74]], 16)
  w.post(0, 0, radius, .96, 'prop')
  plan.fountains.push({ ...w.world(0, 0, 0), jets: [{ dx: 0, dy: 1.9, dz: 0, r: .55, h: 1, n: 55 }, ...Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3
    return { dx: Math.cos(a) * 2.8, dy: .61, dz: Math.sin(a) * 2.8, a: a + Math.PI, r: 1.65, h: 1.17, n: 15 }
  })] })
}

function parking(plan, w) {
  w.both(() => w.noCast(() => w.flat(P.concrete(0x5c6061), -27, -34, 27, 26, .012)))
  w.noCast(() => {
    for (const z of [-14, 10]) {
      for (let i = 0; i <= 12; i++) {
        const x = -19.5 + i * 3.25
        w.flat(MARK, x - .055, z - 2.65, x + .055, z + 2.65, .025)
        if (i < 12) plan.parking.push({ ...w.world(x + 1.625, .02, z), heading: z < 0 ? 0 : Math.PI })
      }
      const end = z + Math.sign(z) * 2.65
      w.flat(MARK, -19.55, end - .055, 19.55, end + .055, .025)
    }
  })
  for (const x of [-23, 23]) w.in(x, 0, -20, 0, () => mast(w, { h: 6 }))
  w.in(-22, 0, -29, 0, () => signPole(w, 'parking', { s: .8 }))
}
