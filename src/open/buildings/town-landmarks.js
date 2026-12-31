import { DARK, GRANITE, IRON, P, gable, gableWall, glassMat, lit, put } from './kit.js'
import { bench, bin, cafeSet, hedge, mast, signPole, streetLamp } from './props.js'
import { townBuilding } from './town-house.js'
import { townLettering } from './town-garages.js'

const STONE = P.ashlar(0xddd4c0), SLATE = P.slate(0x46545c)
const GRAVEL = P.gravel(0xb5a48a), COBBLES = P.setts(0xaea391)
const MARK = P.flat(0xe6e3d4), ASPHALT = P.asphalt(0x636566)
const WOOD = P.beam(0x9b704b), RUBBER = P.flat(0x232427)
const CAR_COLORS = [0x435d73, 0x963f38, 0xa9ada8, 0x384136, 0xd5cebb, 0x30363c]

function cover(w, material, x0, z0, x1, z1, y, surface) {
  w.both(() => w.noCast(() => w.flat(material, x0, z0, x1, z1, y)))
  if (!surface) return
  const p = w.world((x0 + x1) / 2, y, (z0 + z1) / 2)
  w.plan.ground.slab({ ...p, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, heading: w.yaw, surface })
}

export function townTree(w, r, h = 6, radius = 2.1) {
  const crown = P.leaf([0x688847, 0x56783b, 0x486c3e, 0x839652][Math.floor(r() * 4)])
  w.both(() => w.cyl(WOOD, 0, -.2, h * .7, 0, .14, .075, 6, false))
  w.noCast(() => {
    for (const [x, z, y, size] of [[0, 0, .8, .78], [-.42, .23, .69, .65], [.44, -.21, .7, .62]]) {
      w.blob(crown, radius * x, h * y, radius * z, [radius * size, radius * size * 1.09, radius * size], { seg: 7, rows: 4, jitter: .24, random: r })
    }
    w.farOnly(() => w.blob(crown, 0, h * .77, 0, [radius, radius * .98, radius * .88], { seg: 6, rows: 3, jitter: .16, random: r }))
  })
  w.post(0, 0, .2, h, 'tree')
}

export function parkedCar(w, i, tag = 'parked-car') {
  const body = P.metal(CAR_COLORS[i % CAR_COLORS.length]), window = P.flat(0x40535d, { rough: .36 })
  const paint = i % 4 === 0 ? .15 : 0, half = 2.16 + paint
  w.both(() => w.block(body, 0, .34, 0, 1.86, .5, 2 * half))
  w.both(() => {
    const rings = [
      [[-.86, .83, -1.34], [-.86, .83, 1.45], [.86, .83, 1.45], [.86, .83, -1.34]],
      [[-.72, 1.43 + paint, -.49], [-.72, 1.43 + paint, .83], [.72, 1.43 + paint, .83], [.72, 1.43 + paint, -.49]],
    ]
    w.loft(window, rings)
    w.cap(body, rings[1])
  })
  w.noCast(() => {
    for (const x of [-.84, .84]) for (const z of [-1.35, 1.35]) {
      w.in(x, .33, z, 0, () => {
        w.cyl(RUBBER, 0, -.14, .14, 0, .33, .33, 9)
        const hub = Math.sign(x) * .149
        w.cyl(P.metal(0x9da2a2), 0, hub - .012, hub + .012, 0, .17, .17, 8)
      }, 0, Math.PI / 2)
    }
    for (const x of [-.66, .66]) {
      w.block(P.flat(0xf2ead1), x, .64, -half, .36, .14, .02)
      w.block(P.flat(0xa12824), x, .62, half, .33, .14, .02)
    }
  })
  w.solid(-.99, -half - .02, .99, half + .02, 0, 1.43 + paint, tag)
}

function flowerBed(w, hx, hz, color, y = 0) {
  w.both(() => w.box(STONE, -hx, y, -hz, hx, y + .26, hz))
  w.both(() => w.flat(P.flowers(color), -hx + .17, -hz + .17, hx - .17, hz - .17, y + .31))
  w.solid(-hx, -hz, hx, hz, y, y + .31, 'prop')
}

function stall(w, i) {
  const colors = [0xa13c39, 0x406c57, 0xb5833d, 0x346379]
  const canvas = P.fabric(colors[i % colors.length]), cream = P.fabric(0xe9d8b4)
  w.both(() => {
    w.box(WOOD, -1.8, 0, -.18, 1.8, .95, 1.3)
    for (const x of [-1.75, 1.75]) for (const z of [-1.3, 1.2]) w.block(WOOD, x, 0, z, .09, 2.65, .09)
    for (let j = 0; j < 8; j++) {
      const x = -2 + j * .5, m = j % 2 ? canvas : cream
      w.quad(m, [x, 2.32, -1.55], [x, 3.11, .03], [x + .5, 3.11, .03], [x + .5, 2.32, -1.55])
      w.quad(m, [x, 3.11, .03], [x, 2.42, 1.52], [x + .5, 2.42, 1.52], [x + .5, 3.11, .03])
      w.quad(m, [x + .5, 2.09, -1.55], [x, 2.09, -1.55], [x, 2.32, -1.55], [x + .5, 2.32, -1.55])
    }
  })
  w.noCast(() => {
    for (let j = 0; j < 5; j++) {
      const x = -1.34 + j * .67
      w.block(P.boards(0xa78153), x, .94, .15, .56, .18, .59)
      w.block(P.flat([0xb44a35, 0xdbab4d, 0x667e3f][(i + j) % 3]), x, 1.12, .15, .47, .09, .5)
    }
  })
  w.solid(-1.82, -.23, 1.82, 1.34, 0, .98, 'market-stall')
  for (const x of [-1.75, 1.75]) w.post(x, -1.3, .07, 2.65, 'market-stall')
  w.solid(-2, -1.55, 2, 1.52, 2.1, 3.11, 'market-canopy')
}

function market(w, place, r) {
  place(582, 174, Math.PI, () => clockTower(w))
  for (const x of [553, 613]) for (let i = 0; i < 5; i++) {
    place(x, 121 + i * 8, x < 580 ? Math.PI / 2 : -Math.PI / 2, () => stall(w, i + (x < 580 ? 0 : 1)), .24)
  }
  place(628, 196, -Math.PI / 2, () => townBuilding(w, r, { width: 22, depth: 14, floors: 4, style: 'town', shop: true, sign: 1, compact: true }), .24)
  for (const x of [611, 619]) for (const z of [188, 194, 200, 206]) {
    place(x, z, 0, () => {
      cafeSet(w, r, { parasol: x === 611 ? 0x9c3e3d : 0xead6ac })
      w.post(0, 0, .91, .85, 'cafe-seating')
      w.solid(-1.08, -1.08, 1.08, 1.08, 2, 2.72, 'cafe-parasol')
    }, .24)
  }
  for (const x of [543, 638]) for (const z of [120, 218]) {
    place(x, z, 0, () => flowerBed(w, 3.1, 1.15, x < 600 ? 0xa74362 : 0xd9a23c), .24)
    place(x, z + 4, 0, () => streetLamp(w, { h: 4.5, pool: 6 }), .24)
  }
  for (const x of [553, 611]) place(x, 215, Math.PI, () => { bench(w); w.in(1.45, 0, 0, 0, () => bin(w)) }, .24)
}

function playground(w) {
  cover(w, P.gravel(0xc3a784), -16, -10, 16, 10, .05, 'gravel')
  const teal = P.flat(0x33827d), yellow = P.flat(0xe7b74c), red = P.flat(0xad5342)
  w.both(() => {
    for (const x of [-8, -4]) for (const z of [-2, 2]) w.block(teal, x, .05, z, .12, 3.5, .12)
    w.box(WOOD, -8.1, 1.8, -2.1, -3.9, 2, 2.1)
    w.in(-6, 0, 0, 0, () => gable(w, { a: 2.35, b: 2.35, y: 3.55, rise: .78, m: red, eave: .08, verge: .08 }))
    w.quad(yellow, [-6.7, .1, 6], [-5.25, .1, 6], [-5.25, 1.99, 2], [-6.7, 1.99, 2])
    for (const x of [-6.71, -5.24]) w.bar(teal, [x, .22, 6], [x, 2.17, 2], .067, 5)
    for (const x of [2, 10]) {
      for (const z of [-2.7, 2.7]) w.bar(teal, [x, .05, z], [x, 3.35, 0], .1, 6)
    }
    w.bar(teal, [1.8, 3.35, 0], [10.2, 3.35, 0], .1, 6)
    for (const x of [4.1, 7.9]) {
      for (const side of [-.48, .48]) w.bar(IRON, [x + side, .8, 0], [x + side, 3.3, 0], .022, 4)
      w.block(red, x, .75, 0, 1, .1, .32)
    }
  })
  for (const z of [-2, 2]) for (const x of [-8, -4]) w.post(x, z, .11, 3.55, 'playground')
  w.solid(-8.15, -2.15, -3.85, 2.15, 1.8, 2, 'playground')
  w.solid(-8.4, -2.4, -3.6, 2.4, 3.55, 4.33, 'playground')
  w.solid(-6.8, 2, -5.15, 6, .05, 2.18, 'playground')
  for (const x of [2, 10]) w.solid(x - .13, -2.83, x + .13, 2.83, .05, 3.47, 'playground')
  for (const x of [4.1, 7.9]) w.solid(x - .55, -.17, x + .55, .17, .75, 3.3, 'playground')
  w.solid(1.8, -.1, 10.2, .1, 3.25, 3.45, 'playground')
}

function park(plan, w, place, r) {
  place(409, 160, 0, () => {
    for (const rect of [[-54, -43, 54, -39], [-54, 39, 54, 43], [-54, -39, -50, 39], [50, -39, 54, 39], [-50, 1, 50, 5], [-2, -39, 2, 1], [-2, 5, 2, 39], [-2, 43, 2, 81], [-2, -72, 2, -43], [54, 1, 65, 5]]) {
      cover(w, GRAVEL, ...rect, .05, 'gravel')
    }
    w.in(0, .05, -12, 0, () => {
      const court = w.ring(0, .05, 0, 8.1, 8.1, 28)
      w.both(() => w.noCast(() => w.cap(COBBLES, court)))
      w.in(0, .05, 0, 0, () => fountain(plan, w))
    })
    for (const x of [-38, -25, -15, 15, 25, 38]) for (const z of [-31, 31]) {
      w.in(x, 0, z + (r() - .5) * 4, r() * 6, () => townTree(w, r, 6.5 + r() * 2.4, 2.2 + r() * .45))
    }
    for (const x of [-43, -30, 33, 43]) for (const z of [-19, -7, 12, 23]) {
      w.in(x, 0, z, r() * 6, () => townTree(w, r, 5.4 + r() * 3, 2.2 + r() * .5))
    }
    for (const x of [-13, 13]) for (const z of [-12, 9]) {
      w.in(x, 0, z, 0, () => flowerBed(w, 4.5, 1.45, z < 0 ? 0xbe5b7f : 0xe9be45))
      w.in(x, .05, z < 0 ? -16.3 : 3, z < 0 ? Math.PI : 0, () => { bench(w); w.in(1.6, 0, 0, 0, () => bin(w)) })
    }
    for (const x of [-52, 52]) for (const z of [-40, 40]) w.in(x, .05, z, 0, () => streetLamp(w, { h: 4.5, pool: 6 }))
    w.in(20, 0, 20, 0, () => playground(w))
    w.in(-22, 0, 20, 0, () => {
      for (const x of [-9, 9]) hedge(w, x - .35, -6, x + .35, 7, .65)
      for (const x of [-4, 4]) for (const z of [-3, 3]) w.in(x, 0, z, 0, () => flowerBed(w, 2.2, 1.3, z < 0 ? 0xcd7b42 : 0xb74c63))
    })
  })
}

function hotelAndHall(w, place, r) {
  place(460, 260, 0, () => {
    townBuilding(w, r, { width: 31, depth: 24, floors: 6, style: 'stone', shop: true, compact: true })
    w.wall(15.5, -.19, -15.5, -.19, len => {
      w.box(IRON, len / 2 - 4.1, 3.86, -.05, len / 2 + 4.1, 5.19, .02, 'n')
      put(w, 'hotel', len / 2 - 4, 3.9, len / 2 + 4, 5.15, .025, { glow: 2 })
    })
  })
  place(458, 325, 0, () => {
    cover(w, GRAVEL, -2, -41, 2, 45, .05, 'gravel')
    cover(w, GRAVEL, -18, -2, -2, 2, .05, 'gravel')
    cover(w, GRAVEL, 2, -2, 18, 2, .05, 'gravel')
    for (const side of [-1, 1]) {
      const x = side * 16
      for (const ends of [[-36, -3], [3, 39]]) hedge(w, x - .45, ends[0], x + .45, ends[1], .9)
      for (const z of [-31, -16, 15, 30]) w.in(side * 9, 0, z, 0, () => townTree(w, r, 5.9, 2.3))
      for (const z of [-23, 22]) w.in(side * 8, 0, z, 0, () => flowerBed(w, 4.3, 1.65, z < 0 ? 0x9773ad : 0xde933f))
      w.in(side * 6, .05, 0, side < 0 ? Math.PI / 2 : -Math.PI / 2, () => bench(w))
    }
  })
  place(458, 370, 0, () => {
    townBuilding(w, r, { width: 32, depth: 19, floors: 3, style: 'stone', shop: false, compact: true })
    w.both(() => w.box(DARK, -3.5, 2.75, -.32, 3.5, 3.4, -.05))
    w.wall(3.5, -.326, -3.5, -.326, () => townLettering(w, 'MARLOW TOWN HALL', 3.29, 0, .062))
    for (const x of [-2.6, 2.6]) w.in(x, 0, -4, 0, () => bollardGarden(w))
  })
}

function bollardGarden(w) {
  w.both(() => w.block(GRANITE, 0, 0, 0, .24, .76, .24))
  w.post(0, 0, .17, .76)
}

export function townLandmarks(plan, w, place, r) {
  market(w, place, r)
  park(plan, w, place, r)
  hotelAndHall(w, place, r)
  place(389, 315, 0, () => parking(plan, w))
}

function parking(plan, w) {
  cover(w, ASPHALT, -29, -26, 42, 24, .05, 'asphalt')
  cover(w, ASPHALT, 21, -59.5, 30, -26, .05, 'asphalt')
  for (const z of [-14, 14]) {
    const end = z + Math.sign(z) * 2.55
    w.both(() => w.noCast(() => w.flat(MARK, -22.05, end - .06, 18.85, end + .06, .10)))
    for (let i = 0; i <= 12; i++) {
      const x = -22 + i * 3.4
      w.both(() => w.noCast(() => w.flat(MARK, x - .06, z - 2.55, x + .06, z + 2.55, .10)))
      if (i === 12) continue
      const heading = z < 0 ? 0 : Math.PI
      if ((i + (z < 0 ? 0 : 2)) % 4 < 2) {
        w.in(x + 1.7, .05, z, heading, () => parkedCar(w, i + (z < 0 ? 2 : 0), 'parking-lot-car'))
      } else plan.parking.push({ ...w.world(x + 1.7, .05, z), heading })
    }
  }
  for (const x of [-25, 36]) w.in(x, .05, -21, 0, () => mast(w, { h: 6, pool: 7, y: .05 }))
  w.in(20, .05, -48, 0, () => signPole(w, 'parking', { s: .8 }))
  for (const z of [-19, 19]) w.in(-26.6, .05, z, 0, () => flowerBed(w, 1.3, 2.4, 0xc39058))
}

export function busShelter(w) {
  const m = P.metal(0x36504c)
  w.both(() => {
    w.box(m, -2.35, 2.62, -1.02, 2.35, 2.82, 1.02)
    w.box(m, -2.2, .12, .85, 2.2, .63, .98)
    for (const x of [-2.12, 2.12]) for (const z of [-.81, .89]) w.block(m, x, 0, z, .11, 2.67, .11)
  })
  w.wall(-2.12, .92, 2.12, .92, length => w.pane(glassMat(0x809999, .34), 0, .64, length, 2.6))
  w.wall(2.35, -1.028, -2.35, -1.028, () => townLettering(w, 'BUS', 2.78, 0, .026))
  w.in(0, 0, .33, 0, () => bench(w))
  w.solid(-2.16, .85, 2.16, .98, .12, 2.65, 'bus-stop')
  w.solid(-2.35, -1.02, 2.35, 1.02, 2.62, 2.82, 'bus-stop')
  for (const x of [-2.12, 2.12]) w.post(x, -.81, .08, 2.65, 'bus-stop')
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

export function fountain(plan, w) {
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

