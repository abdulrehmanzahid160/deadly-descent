import { GLOW } from '../buildings/mesh.js'
import { P, glassMat, lit } from '../buildings/kit.js'
import { lightPool, planter } from '../buildings/props.js'
import { seeded } from '../core/noise.js'

const dark = P.flat(0x292e30, { glow: .24, mode: GLOW.interior })
const oak = P.beam(0xaa7951, { glow: .6, mode: GLOW.interior })
const ivory = P.plaster(0xe8dfce, { glow: .66, mode: GLOW.interior })
const gold = P.metal(0xdbb673, { glow: .7, mode: GLOW.interior })
const bronze = P.metal(0x846447)
const slate = P.fabric(0x3c5256, { glow: .35, mode: GLOW.interior })
const glow = lit(0xffe0ae, 5.5, GLOW.interior)
const screen = lit(0x335361, 1.65, GLOW.interior)
const glass = glassMat(0x9bb6b6, .19)

function fixture(w, m, x0, y0, z0, x1, y1, z1) {
  w.box(m, x0, y0, z0, x1, y1, z1)
  w.solid(x0, z0, x1, z1, y0, y1, 'prop')
}

function office(w) {
  const deck = 2.77, north = -5.6, south = 5.4, front = -8.5
  fixture(w, dark, -14.65, deck - .27, north, front, deck, south)
  w.flat(oak, -14.65, north, front, south, deck + .012)
  fixture(w, ivory, -14.65, deck, south - .16, front, 5.55, south)
  for (const z of [north + .16, south - .16]) for (const x of [-14.48, front - .18]) {
    fixture(w, dark, x - .1, 0, z - .1, x + .1, 5.55, z + .1)
  }
  w.wall(front, north, front, south, length => {
    w.pane(glass, 0, deck + .1, length, 5.53)
    w.solid(0, -.062, length, .062, deck, 5.55, 'prop')
    for (const y of [deck, 4.01, 5.53]) w.box(dark, 0, y, -.055, length, y + .067, .055)
    for (let x = 1.8; x < length; x += 1.8) w.block(dark, x, deck, 0, .065, 2.77, .11)
  })
  // The stair lands at the opening on the short side of the glazed room.
  w.wall(front, north, -12.25, north, length => {
    w.pane(glass, 0, deck + .1, length, 5.53)
    w.solid(0, -.065, length, .065, deck, 5.55, 'prop')
    for (const x of [length / 2, length]) w.block(dark, x, deck, 0, .067, 2.77, .11)
  })
  w.block(dark, -11.57, 5.53, -.1, 6.15, .15, 11)
  for (const z of [-3.1, .2, 3.4]) {
    w.block(glow, -11.58, 5.49, z, 2.85, .047, .48)
    w.block(glow, -11.58, 2.45, z, 3.4, .038, .12)
    lightPool(w, -11.5, z, 2.55, 0xcf9a60, .026, 2.2)
  }
  fixture(w, oak, -12.55, deck, .5, -11.15, deck + .76, 3.75)
  w.block(ivory, -11.86, deck + .76, 2.12, 1.65, .065, 3.42)
  for (const z of [1.35, 2.76]) {
    w.block(dark, -12.04, deck + .825, z, .19, .09, .24)
    w.block(dark, -12.04, 3.68, z, .09, .42, .72)
    w.block(screen, -11.98, 3.71, z, .027, .35, .63)
  }
  for (const z of [1.7, 3.04]) {
    w.cyl(bronze, -10.34, deck, 3.22, z, .24, .06)
    w.block(slate, -10.34, 3.2, z, .55, .17, .55)
    w.block(slate, -10.1, 3.33, z, .13, .56, .55)
    w.solid(-10.65, z - .3, -10, z + .3, deck, 3.89, 'prop')
  }
  fixture(w, slate, -14.36, deck, -4.2, -13.25, 3.69, -.47)
  w.block(ivory, -13.79, 3.21, -2.33, .82, .13, 3.4)
  const risers = 15, tread = .27, base = north - tread * risers
  for (let i = 0; i < risers; i++) {
    const z = base + i * tread, y = deck * (i + 1) / risers
    w.box(oak, -14.33, y - .11, z, -12.31, y, z + tread + .008)
    w.solid(-14.33, z, -12.31, z + tread, 0, y, 'prop')
  }
  for (const x of [-14.32, -12.34]) {
    w.bar(dark, [x, .07, base], [x, deck - .08, north], .095)
    w.bar(gold, [x, .96, base], [x, deck + .92, north], .031)
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, z = base + (north - base) * t, y = deck * t
      w.bar(dark, [x, y, z], [x, y + .95, z], .029)
      w.solid(x - .04, z - .04, x + .04, z + .04, y, y + .95, 'rail')
    }
  }
}

function mediaWall(w) {
  w.wall(14.56, -10, 14.56, -4.2, length => {
    w.box(oak, 0, .64, -.11, length, 3.86, .08)
    w.box(dark, .43, 1.01, .076, length - .43, 3.64, .165)
    w.pane(screen, .51, 1.09, length - .51, 3.56, .173)
    const mountain = lit(0x577d84, 1.05, GLOW.interior)
    const snow = lit(0xa8c7c9, 1.4, GLOW.interior)
    w.quad(mountain, [.52, 1.1, .176], [5.28, 1.1, .176], [3.19, 2.78, .176], [2.56, 2.76, .176])
    w.quad(snow, [2.23, 2.46, .179], [3.59, 2.47, .179], [3.19, 2.78, .179], [2.56, 2.76, .179])
    w.box(glow, .14, .71, .076, length - .14, .75, .10)
    w.solid(0, -.12, length, .18, .64, 3.86, 'prop')
  })
  const random = seeded(882)
  for (const [x, z] of [[13.9, -12.9], [13.9, -1.85], [13.8, 9.3], [-9.6, -12.25]]) {
    w.in(x, 0, z, 0, () => planter(w, random, { tall: 1.86, s: .82, tub: bronze }))
  }
}

function displays(w) {
  fixture(w, dark, 9.7, 0, 13.27, 14.04, 1.08, 14.74)
  w.box(oak, 9.62, 1.08, 13.2, 14.13, 1.17, 14.84)
  w.box(dark, 9.7, 1.17, 14.65, 14.04, 2.5, 14.78)
  w.box(glow, 9.78, 2.49, 13.28, 13.97, 2.55, 13.39)
  w.pane(glass, 9.72, 1.17, 14.04, 2.49, 13.3)
  w.solid(9.7, 13.27, 14.04, 14.78, 1.16, 2.55, 'prop')
  for (const [x, h] of [[10.28, .68], [11.35, .82], [12.42, .57], [13.46, .89]]) {
    w.block(bronze, x, 1.17, 14, .31, .1, .31)
    w.lathe(gold, x, 14, [[.12, 1.27], [.05, 1.34], [.04, 1.17 + h * .64], [.2, 1.17 + h]], 10)
    for (const s of [-1, 1]) w.bar(gold, [x + s * .08, 1.17 + h * .59, 14], [x + s * .23, 1.17 + h * .93, 14], .026)
  }
  const navy = P.fabric(0x263b58, { glow: .65, mode: GLOW.interior })
  const burgundy = P.fabric(0x843d40, { glow: .57, mode: GLOW.interior })
  for (const [x, fabric] of [[-11, navy], [11.3, burgundy]]) {
    w.bar(gold, [x - 1.27, 5.93, 16.44], [x + 1.27, 5.93, 16.44], .038)
    w.quad(fabric, [x + 1.08, 3.6, 16.49], [x - 1.08, 3.6, 16.49], [x - 1.14, 5.89, 16.39], [x + 1.14, 5.89, 16.39])
    w.quad(gold, [x + .86, 3.8, 16.476], [x - .86, 3.8, 16.476], [x - .86, 3.89, 16.473], [x + .86, 3.89, 16.473])
    w.quad(ivory, [x + .68, 4.88, 16.427], [x, 4.35, 16.45], [x - .68, 4.88, 16.427], [x, 4.68, 16.437])
  }
}

function kart(w) {
  const tyres = P.flat(0x25272a, { glow: .25, mode: GLOW.interior })
  const enamel = P.flat(0xd14331, { rough: .23, glow: .54, mode: GLOW.interior })
  w.in(-10.1, .016, 11.1, -.32, () => {
    for (const x of [-.77, .77]) for (const [z, r] of [[-.79, .25], [.84, .3]]) {
      w.bar(tyres, [x - .14, r, z], [x + .14, r, z], r, 14)
      w.bar(gold, [x - .148, r, z], [x + .148, r, z], r * .46, 10)
    }
    w.block(dark, 0, .17, 0, 1.61, .14, 2.09)
    w.block(enamel, 0, .29, -1.05, 1.41, .25, .39)
    w.block(ivory, 0, .541, -1.04, .45, .015, .31)
    for (const x of [-.69, .69]) w.block(enamel, x, .3, .12, .3, .19, 1.1)
    w.block(tyres, 0, .29, .4, .59, .12, .59)
    w.bar(dark, [-.25, .37, .62], [-.25, .75, .86], .066)
    w.box(tyres, -.3, .4, .69, .3, .78, .85)
    w.bar(dark, [0, .35, -.51], [0, .7, -.22], .035)
    w.in(0, .7, -.22, 0, () => {
      const ring = w.ring(0, 0, 0, .2, .2, 12)
      for (let i = 0; i < ring.length; i++) w.bar(dark, ring[i], ring[(i + 1) % ring.length], .025)
      w.bar(dark, [-.19, 0, 0], [.19, 0, 0], .024)
    }, .72)
    w.block(bronze, .46, .3, .73, .38, .36, .49)
    w.solid(-.93, -1.28, .93, 1.18, 0, .8, 'prop')
  })
  for (const z of [9.3, 14.05]) {
    fixture(w, dark, -12.75, .16, z, -11.99, .92, z + .96)
    w.block(enamel, -12.36, .18, z + .48, .72, .7, .94)
    for (const y of [.3, .49, .67, .82]) w.box(gold, -11.99, y, z + .15, -11.94, y + .029, z + .82)
    for (const x of [-12.65, -12.11]) for (const dz of [.12, .82]) w.bar(tyres, [x - .04, .08, z + dz], [x + .04, .08, z + dz], .074, 8)
  }
}

export function fitOutHangar(w) {
  w.noCast(() => {
    office(w)
    mediaWall(w)
    displays(w)
    kart(w)
  })
}
