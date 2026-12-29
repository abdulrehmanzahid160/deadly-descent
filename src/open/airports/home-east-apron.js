import { HOME_AIRFIELD } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { P, lit, paint } from '../buildings/kit.js'
import { gardenTree, hedge, lightPool } from '../buildings/props.js'
import { drawArea, line } from '../buildings/slabs.js'

const steel = P.metal(0x424e50)
const pale = P.metal(0xd4d9d3)
const yellow = paint(0xeab82c)
const white = paint(0xf4f0e4)
const red = P.flat(0xb92f26)
const serviceYellow = P.flat(0xe9a32d)
const rubber = P.flat(0x23282a)

function solid(w, m, x0, y0, z0, x1, y1, z1, tag = 'prop') {
  w.box(m, x0, y0, z0, x1, y1, z1)
  w.solid(x0, z0, x1, z1, y0, y1, tag)
}

function turn(w, [x0, z0], [x1, z1], [x2, z2], y) {
  let ax = x0, az = z0
  for (let i = 1; i <= 12; i++) {
    const t = i / 12, u = 1 - t
    const bx = u * u * x0 + 2 * u * t * x1 + t * t * x2
    const bz = u * u * z0 + 2 * u * t * z1 + t * t * z2
    line(w, ax, az, bx, bz, .28, y, yellow)
    ax = bx; az = bz
  }
}

function markings(w, apron, taxi, runway) {
  const y = apron.y + .017, turnZ = apron.z + apron.hz - 14
  const slots = Object.entries(HOME_AIRFIELD.jetSlots)
  for (const [index, [id, { x, z }]] of slots.entries()) {
    const half = id === 'bizjet' ? 12 : 9, north = z - half, south = z + half
    for (const s of [-1, 1]) {
      line(w, x + s * half, north, x + s * half, south, .24, y, white)
      line(w, x + s * half, north, x, north, .24, y, white)
      line(w, x + s * half, south, x + s * 2.2, south, .24, y, white)
    }
    const side = Math.sign(x - taxi.x), branchEnd = x - side * 5
    line(w, x, z - 2, x, turnZ - 5, .28, y, yellow)
    turn(w, [x, turnZ - 5], [x, turnZ], [branchEnd, turnZ], y)
    if (index === 0 || index === slots.length - 1) {
      line(w, branchEnd, turnZ, taxi.x + side * 9, turnZ, .28, y, yellow)
    }
    line(w, x - 2.3, z - 2, x + 2.3, z - 2, .28, y, yellow)
    for (let i = 0; i <= index; i++) {
      line(w, x - index * .275 + i * .55, north + .8, x - index * .275 + i * .55, north + 2.3, .25, y, white)
    }
  }
  // Two mirrored turns meet a single stem at a common tangent.
  for (const direction of [-1, 1]) {
    turn(w, [taxi.x + direction * 9, turnZ], [taxi.x, turnZ], [taxi.x, turnZ + 9], y)
  }
  line(w, taxi.x, turnZ + 9, taxi.x, runway.z - 4, .28, y, yellow)
  for (const [offset, dashed] of [[-1.8, true], [-.85, true], [0, false], [.95, false]]) {
    const z = taxi.z - offset
    for (let x = taxi.x - 8.5; x < taxi.x + 8; x += 2.3) {
      line(w, x, z, dashed ? x + 1.35 : x + 2.3, z, .18, y, yellow)
    }
  }
}

function shelter(w) {
  const roof = P.seam(0x778785), soffit = P.beam(0xae8861)
  w.both(() => w.box(roof, -9, 3, -3.5, 9, 3.23, 3.5))
  w.noCast(() => {
    w.box(soffit, -8.9, 2.91, -3.36, 8.9, 3, 3.36, 't')
    for (const x of [-5.8, 0, 5.8]) w.block(lit(0xffdfb2, 4), x, 2.88, 0, 3.8, .04, .17)
  })
  w.solid(-9, -3.5, 9, 3.5, 2.88, 3.23)
  for (const x of [-8.6, 8.6]) for (const z of [-3.12, 3.12]) {
    w.both(() => w.block(steel, x, 0, z, .25, 3, .25))
    w.post(x, z, .18, 3)
  }
}

function floodlight(w, apronY) {
  w.both(() => w.cyl(steel, 0, 0, 8.2, 0, .16, .065, 8))
  w.cyl(pale, 0, 0, .21, 0, .29)
  w.block(steel, 0, 8, .09, 2.18, .1, .14)
  w.post(0, 0, .3, 8.4)
  w.noCast(() => {
    for (const x of [-.78, 0, .78]) {
      w.in(x, 8.12, .2, 0, () => {
        w.block(steel, 0, 0, 0, .66, .32, .23, '')
        w.pane(lit(0xe6f1ff, 6), -.29, .04, .29, .28, .121)
        w.glow(0, .17, .19, 2.8, 0xdceaff)
      }, Math.PI / 7)
    }
    lightPool(w, 0, 10.8, 10.5, 0x9badca, apronY + .022, 9.2)
  })
}

function firePoint(w) {
  solid(w, red, -.45, 0, -.33, .45, .7, .33)
  for (const x of [-.22, .22]) {
    w.cyl(red, x, .7, 1.21, 0, .14, .115)
    w.cyl(steel, x, 1.21, 1.31, 0, .045)
    w.bar(rubber, [x, 1.27, 0], [x + .14, .96, .11], .025)
    w.pane(white, x - .065, .94, x + .065, 1.05, .146)
  }
  w.solid(-.38, -.15, .38, .15, .7, 1.31, 'prop')
}

function wheels(w, track, axleZ, r) {
  for (const z of axleZ) for (const s of [-1, 1]) {
    const x = s * track
    w.bar(rubber, [x - .12, r, z], [x + .12, r, z], r, 12)
    w.bar(pale, [x, r, z], [x + s * .13, r, z], r * .5, 10)
  }
}

function equipment(w, kind) {
  if (kind === 'power') {
    wheels(w, .72, [0], .28)
    solid(w, serviceYellow, -.65, .24, -.88, .65, 1.11, .82)
    w.block(steel, 0, .62, .84, .85, .36, .055)
    w.bar(steel, [0, .43, -.83], [0, .28, -1.48], .055)
    w.solid(-.87, -1.55, .87, .87, 0, .56, 'prop')
    for (let i = 0; i < 4; i++) w.block(steel, -.43 + i * .21, .3, .833, .12, .22, .035)
  } else if (kind === 'tug') {
    wheels(w, .93, [-.99, 1.01], .35)
    solid(w, serviceYellow, -1.08, .33, -1.46, 1.08, .8, 1.56)
    w.block(rubber, 0, .2, -1.43, 2.15, .2, .24)
    w.block(rubber, 0, .2, 1.49, 2.15, .2, .25)
    w.block(steel, 0, .8, -.63, 1.86, .34, 1.39)
    w.block(rubber, 0, .8, .52, .64, .38, .5)
    w.block(rubber, 0, 1.1, .75, .64, .42, .12)
    w.bar(steel, [0, 1.01, .03], [0, 1.38, .17], .04)
    w.cyl(rubber, 0, 1.36, 1.41, .17, .17)
    w.solid(-1.1, -1.55, 1.1, 1.63, 0, 1.5, 'prop')
  } else {
    wheels(w, 1.05, [-1.2, 1.14], .38)
    solid(w, steel, -1.19, .34, -1.91, 1.19, .61, 1.95)
    w.bar(pale, [0, 1.17, -1.63], [0, 1.17, 1.64], .68, 20)
    w.bar(serviceYellow, [0, 1.17, -1.22], [0, 1.17, -1.05], .694, 20)
    w.bar(serviceYellow, [0, 1.17, 1.06], [0, 1.17, 1.23], .694, 20)
    w.block(red, 0, .7, 1.76, .65, .59, .29)
    w.cyl(steel, 0, 1.84, 1.96, 0, .22)
    w.solid(-1.2, -2.04, 1.2, 2.04, 0, 1.97, 'prop')
  }
}

export function buildEastApron(plan, w, zone) {
  const { map } = plan, area = id => map.areas.find(a => a.id === id)
  const apron = area('home-apron-east'), taxi = area('home-taxiway-east'), runway = area('home-runway')
  w.at(zone, 0, 0, 0, 0, () => {
    drawArea(w, apron, [], { m: P.concrete(0xbfbcb3), step: 8, vary: .17 })
    drawArea(w, taxi, [apron, runway])
    markings(w, apron, taxi, runway)
  })

  // Keep service equipment on the shoulder so the entire paved apron stays clear.
  const place = (x, z, fn, heading = 0) => w.at(zone, x, map.heightAt(x, z), z, heading, fn)
  const slots = Object.values(HOME_AIRFIELD.jetSlots)
  for (const { x } of slots) place(x, 769.8, () => shelter(w))
  for (const x of [-679, -650.5, -622, -570]) place(x, 773.25, () => floodlight(w, apron.y - map.heightAt(x, 773.25)))
  for (const { x } of slots) place(x - 6.8, 772.2, () => firePoint(w))
  place(-665, 770.7, () => equipment(w, 'power'), Math.PI / 2)
  place(-638, 770.7, () => equipment(w, 'tug'), Math.PI / 2)
  place(-588, 770.7, () => equipment(w, 'fuel'), Math.PI / 2)
  for (const { x } of slots) place(x + 5.5, 772.3, () => {
    for (const dx of [-.4, .4]) w.bar(serviceYellow, [dx - .16, .12, 0], [dx + .16, .12, 0], .13, 3)
    w.solid(-.6, -.13, .6, .13, 0, .25, 'prop')
  })

  // Tilted steel deflector panels with splayed supports sit ahead of the planting belt.
  for (let x = -680; x < -563; x += 5.3) place(x, 763, () => {
    w.both(() => w.in(0, .18, 0, 0, () => w.block(P.corrugated(0x666f70), 0, 0, 0, 5.19, 2.36, .13), -.20))
    w.bar(steel, [-2.52, 0, -.83], [-2.52, 2.43, .44], .078)
    w.solid(-2.65, -.91, 2.65, .58, 0, 2.58, 'rail')
  })
  const random = seeded(3207)
  for (let x = -678; x < -568; x += 11) place(x, 759.6, () => hedge(w, -5.5, -.79, 5.5, .79, 1.1 + random() * .35))
  for (let x = -675; x < -570; x += 12) {
    const z = 751 + random() * 3, h = 4.7 + random() * 2.3, r = 1.45 + random() * .45
    place(x, z, () => {
      gardenTree(w, random, { h, r, color: 0x526e3d })
      w.farOnly(() => w.blob(P.leaf(0x526e3d), 0, h * .68, 0, [r, h * .37, r], { seg: 7, rows: 4 }))
    })
  }
}
