import { HOME_AIRFIELD, TOWERS } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { GLOW } from '../buildings/mesh.js'
import { P, glassMat, lit, paint } from '../buildings/kit.js'
import { bench, bollardLight, lightPool, planter } from '../buildings/props.js'
import { line, ringMark } from '../buildings/slabs.js'
import { buildEastApron } from './home-east-apron.js'
import { fitOutHangar } from './home-interior.js'
import { letters } from './shapes.js'
import { tower } from './tower.js'

const metal = P.metal(0x41484a)
const frame = P.flat(0x303639)
const cedar = P.boards(0x856448, { glow: .36, mode: GLOW.interior })
const timber = P.beam(0xb18761, { glow: .58, mode: GLOW.interior })
const stone = P.ashlar(0x91877a)
const floor = P.concrete(0xc9c4b7, { rough: .17, glow: .77, mode: GLOW.interior })
const glazing = glassMat(0x86a9ad, .14)
const champagne = P.metal(0xd3ad77)
const lamp = lit(0xffdfae, 5, GLOW.interior)
const warm = 0xffbf77
const signFace = lit(0xe0bd85, 1.05, GLOW.interior)
const panel = lit(0xffe6c6, 6.4, GLOW.interior)
// The shared alphabet is limited to the commercial terminal's lettering.
const extraLetters = {
  H: [[.1, 0, .1, 1], [.66, 0, .66, 1], [.1, .5, .66, .5]],
  M: [[.1, 0, .1, 1], [.1, 1, .39, .44], [.39, .44, .68, 1], [.68, 1, .68, 0]],
  F: [[.1, 0, .1, 1], [.1, .94, .63, .94], [.1, .5, .53, .5]],
  D: [[.1, 0, .1, 1], [.1, .94, .43, .94], [.43, .94, .67, .71], [.67, .71, .67, .29], [.67, .29, .43, .06], [.43, .06, .1, .06]],
}

function box(w, material, x0, y0, z0, x1, y1, z1, tag = 'building') {
  w.box(material, x0, y0, z0, x1, y1, z1, y0 > 0 ? '' : 'b')
  w.solid(x0, z0, x1, z1, y0, y1, tag)
}

function hangarMarkings(w, depth) {
  const amber = paint(0xc69645), navy = paint(0x3d5864), pearl = paint(0xdbd3bf)
  const z = 3.5, y = .028
  line(w, 0, -depth, 0, z - 3.28, .22, y, amber)
  line(w, 0, z + 3.28, 0, depth - 1.6, .22, y, amber)
  w.cap(navy, w.ring(0, y, z, 3.19, 3.19, 48))
  ringMark(w, 0, z, 3.07, .12, y + .002, pearl, 48)
  ringMark(w, 0, z, 2.76, .055, y + .002, amber, 48)
  for (const s of [-1, 1]) {
    const wing = [[s * 2.24, y + .003, z + .67], [s * .36, y + .003, z + .26], [s * .36, y + .003, z - .48], [s * 1.68, y + .003, z + .23]]
    if (s > 0) wing.reverse()
    w.quad(pearl, ...wing, { n: [0, 1, 0] })
    line(w, s * .56, z + .61, s * 1.57, z + .83, .09, y + .003, amber)
  }
  line(w, 0, z - 1.42, 0, z + 1.02, .19, y + .003, pearl)
  line(w, -.48, z + .9, .48, z + .9, .12, y + .003, pearl)
}

function hangar(w, width, depth) {
  const a = width, b = depth, ceiling = 6.8, roof = 7.2
  w.both(() => {
    w.box(metal, -a, ceiling, -b, a, roof, b, 't')
    w.flat(P.seam(0x535b5d, { scale: .68 }), -a, -b, a, b, roof)
  })
  w.solid(-a, -b, a, b, ceiling, roof, 'building', true)
  w.both(() => {
    w.box(cedar, -a, 0, b - .34, a, ceiling, b, 'bt')
    w.box(cedar, -a, 0, -b, -a + .32, ceiling, b - .34, 'bt')
    w.box(frame, -a + .32, 5.72, -b, a, ceiling, -b + .42, 't')
    w.box(stone, a - .3, 0, -b + .42, a, .55, b - .34, 'b')
    w.box(cedar, a - .3, 4.8, -b + .42, a, ceiling, b - .34, 't')
  })
  w.farOnly(() => w.box(P.flat(0x45575b), a - .22, .55, -b + .42, a - .02, 4.8, b - .34, 'bt'))
  w.solid(-a, b - .34, a, b, -.12, ceiling)
  w.solid(-a, -b, -a + .32, b - .34, -.12, ceiling)
  w.solid(-a + .32, -b, a, -b + .42, 5.72, ceiling)
  w.solid(a - .3, -b + .42, a, b - .34, -.12, ceiling)

  w.noCast(() => {
    w.flat(floor, -a, -b, a, b, .015)
    // The apron finishes a metre before the hangar datum. Ease that gap into the floor.
    w.quad(floor, [-a, 0, -b - 1], [-a, .015, -b], [a, .015, -b], [a, 0, -b - 1])
    const seam = P.flat(0x928e85)
    for (const x of [-10, -5, 0, 5, 10]) w.flat(seam, x - .012, -b, x + .012, b - .35, .017)
    for (const z of [-11, -5.5, 0, 5.5, 11]) w.flat(seam, -a + .32, z - .012, a - .3, z + .012, .017)
    hangarMarkings(w, b)
    w.wall(a - .15, -b + .42, a - .15, b - .34, length => {
      w.pane(glazing, 0, .55, length, 4.8)
      for (let i = 0; i <= 12; i++) {
        const x = length * i / 12
        w.box(frame, Math.max(0, x - .06), .55, -.1, Math.min(length, x + .06), 4.8, .1, 'bt')
      }
      w.box(frame, 0, 2.6, -.1, length, 2.67, .1, '')
    })
    w.wall(a - .65, -b - .01, -a + .65, -b - .01, length => nameSign(w, length * .5))
    for (let x = -a + .55; x < a - .4; x += .54) w.box(timber, x, 6.7, -b + .42, x + .19, 6.8, b - .34, 't')
  })

  for (const z of [-16.55, -10.8, -5.4, 0, 5.4, 10.8, 16.35]) {
    for (const x of [-a + .38, a - .38]) box(w, metal, x - .25, 0, z - .18, x + .25, 6.8, z + .18)
    box(w, metal, -a + .32, 6.13, z - .14, a - .32, 6.8, z + .14)
    w.noCast(() => {
      for (const x of [-9.6, 0, 9.6]) {
        box(w, lamp, x - 3.65, 6.065, z - .065, x + 3.65, 6.13, z + .065)
      }
    })
  }
  w.noCast(() => {
    for (const z of [-13.73, -8.1, -2.7, 2.7, 8.1, 13.58]) {
      for (const x of [-8.9, 0, 8.9]) {
        w.block(frame, x, 6.49, z, 4.42, .24, 1.26, '')
        w.block(panel, x, 6.475, z, 4.27, .016, 1.11, 't')
        lightPool(w, x, z, 4.4, 0xc7986a, .032, 2.6)
      }
    }
  })
  lounge(w)
  workshop(w)
  fitOutHangar(w)
}

function nameSign(w, center) {
  const name = HOME_AIRFIELD.name.toUpperCase(), height = .76, advance = .81, y = 5.88
  for (let i = 0; i < name.length; i++) {
    const c = name[i], x = center + (i - (name.length - 1) / 2) * advance
    if (c === ' ') continue
    if (extraLetters[c]) {
      for (const [ax, ay, bx, by] of extraLetters[c]) {
        w.bar(signFace, [x + (ax - .39) * height, y + ay * height, .036], [x + (bx - .39) * height, y + by * height, .036], .043, 6)
      }
    } else letters(w, c, x, y, height, { front: signFace, side: champagne, depth: .067, back: false })
  }
  const half = name.length * advance / 2
  w.solid(center - half, 0, center + half, .08, y - .045, y + height + .045, 'sign')
}

function lounge(w) {
  const leather = P.fabric(0xbf8b60, { glow: .46, mode: GLOW.interior })
  const walnut = P.beam(0x68432b, { glow: .28, mode: GLOW.interior })
  const counter = P.concrete(0xd8c9ac, { rough: .26, glow: .4, mode: GLOW.interior })
  w.noCast(() => {
    w.flat(P.fabric(0x756456, { glow: .2, mode: GLOW.interior }), 8.3, -11.7, 14.3, -2.7, .024)
    for (const [z, angle] of [[-10.6, 0], [-3.5, Math.PI]]) {
      w.in(11.5, 0, z, angle, () => {
        w.box(walnut, -1.65, .09, -.52, 1.65, .38, .52)
        w.box(leather, -1.65, .38, -.52, 1.65, .98, -.31)
        for (const x of [-1.13, -.38, .38, 1.13]) w.block(leather, x, .38, .046, .722, .17, .69)
        for (const x of [-1.51, 1.51]) w.block(leather, x, .38, 0, .27, .32, 1.04)
        w.solid(-1.65, -.52, 1.65, .52, 0, .98, 'prop')
      })
    }
    box(w, walnut, 10, .04, -7.75, 13, .42, -6.4, 'prop')
    box(w, counter, 9.9, .42, -7.83, 13.1, .49, -6.32, 'prop')
    box(w, walnut, 10.2, 0, 3, 14, 1.05, 4.03, 'prop')
    box(w, counter, 10.06, 1.05, 2.82, 14.14, 1.14, 4.12, 'prop')
    w.box(lamp, 10.25, .91, 2.98, 13.95, .94, 3.01, 's')
    box(w, walnut, 10.2, 0, 6.1, 14, .94, 6.55, 'prop')
    box(w, walnut, 10.2, 1.42, 6.1, 14, 1.49, 6.55, 'prop')
    for (let i = 0; i < 11; i++) {
      const x = 10.45 + i * .31, h = .16 + (i % 3) * .048
      const bottle = P.flat([0x7a9260, 0x9e5e32, 0xc1ad80][i % 3], { rough: .28, glow: .3, mode: GLOW.interior })
      w.cyl(bottle, x, 1.49, 1.49 + h, 6.34, .05, .047, 6)
      w.cyl(bottle, x, 1.49 + h, 1.55 + h, 6.34, .025, .022, 6)
    }
    w.solid(10.37, 6.26, 13.64, 6.42, 1.49, 1.76, 'prop')
    for (const x of [10.8, 12.1, 13.4]) {
      w.cyl(frame, x, 0, .7, 2.15, .16, .042)
      w.cyl(leather, x, .7, .79, 2.15, .22)
      w.post(x, 2.15, .22, .79, 'prop')
    }
    lightPool(w, 11.5, -7, 3.4, 0xbd8c53, .028, 5)
  })
}

function workshop(w) {
  const cabinet = P.flat(0x78463a, { glow: .24, mode: GLOW.interior })
  const grip = P.metal(0xacaaa2)
  w.noCast(() => {
    box(w, cabinet, -14.4, 0, 8, -13.28, .94, 15.8, 'prop')
    box(w, timber, -14.47, .94, 7.92, -13.18, 1.035, 15.88, 'prop')
    box(w, frame, -14.46, 1.04, 8, -14.35, 2.7, 15.8, 'prop')
    for (let i = 0; i < 11; i++) {
      const z = 8.3 + i * .68
      for (const y of [.37, .59, .81]) w.box(grip, -13.28, y, z, -13.245, y + .025, z + .3)
      const y = 1.53 + i % 3 * .23
      w.bar(grip, [-14.32, y, z], [-14.32, y + .39, z + .13], .027)
      w.bar(grip, [-14.32, y + .36, z + .02], [-14.32, y + .39, z + .24], .033)
    }
    box(w, lamp, -14.45, 2.7, 8.02, -14.27, 2.77, 15.78, 'prop')
    w.solid(-14.36, 8.24, -14.275, 15.36, 1.5, 2.42, 'prop')
    lightPool(w, -12.7, 11.9, 2.2, 0xae7f50, .025, 4.8)
  })
}

function windsock(plan, w) {
  w.cyl(metal, 0, 0, 4.5, 0, .088, .053)
  w.cyl(stone, 0, 0, .17, 0, .24)
  w.post(0, 0, .24, 4.5)
  w.bar(frame, [0, 4.46, 0], [.36, 4.46, 0], .034)
  plan.flags.push({ ...w.world(.35, 4.42, 0), length: 2.7, r0: .35, r1: .115, heading: Math.PI / 2, colors: [0xe05a2c, 0xece5d5] })
}

function fuel(w) {
  box(w, stone, -1.9, -.16, -.82, 1.9, .12, .82, 'prop')
  box(w, frame, -.63, .12, -.43, .63, 1.48, .43, 'prop')
  w.box(champagne, -.64, 1.23, -.44, .64, 1.49, .44)
  w.box(lit(0xc1d7cd, 2, GLOW.interior), -.38, 1.02, .431, .31, 1.21, .45)
  w.bar(frame, [.43, 1.13, .46], [.51, .27, .53], .037)
  w.bar(frame, [.51, .27, .53], [.62, .81, .49], .037)
  w.solid(.39, .42, .66, .57, .23, 1.2, 'prop')
  for (const x of [-1.48, 1.48]) {
    w.cyl(metal, x, .12, .9, .48, .078)
    w.cyl(champagne, x, .76, .9, .48, .079)
    w.post(x, .48, .08, .9)
  }
}

export function buildHomeAirfield(plan, w) {
  const { map } = plan, { hangar: site } = HOME_AIRFIELD
  const zone = plan.zone('home-airfield', { x: site.x, z: site.z, near: 320, far: 2400 })
  const apron = map.areas.find(area => area.id === 'home-apron')
  w.at(zone, site.x, apron.y, site.z, site.opensToward, () => hangar(w, site.hz, site.hx))
  plan.ground.slab({ ...site, y: apron.y + .015, surface: 'concrete' })

  const place = (x, z, fn) => w.at(zone, x, map.heightAt(x, z), z, 0, fn)
  place(-778, 752, () => windsock(plan, w))
  place(-742, 755.8, () => fuel(w))
  place(-761, 753, () => {
    box(w, stone, -12, -.26, -3.6, 12, .78, -2.82, 'rail')
    w.noCast(() => {
      box(w, metal, -12.06, .78, -3.66, 12.06, .85, -2.76, 'rail')
      w.pane(glazing, -6.4, .12, 6.4, 1.85, -.6)
      box(w, frame, -6.48, 0, -.67, 6.48, .12, -.53, 'rail')
      box(w, frame, -6.48, 1.85, -.67, 6.48, 1.91, -.53, 'rail')
      for (const x of [-6.42, -3.21, 0, 3.21, 6.42]) w.block(frame, x, .12, -.6, .1, 1.73, .13)
      w.solid(-6.48, -.67, 6.48, -.53, .12, 1.85, 'rail')
      for (const x of [-3.2, 3.2]) w.in(x, 0, 2.18, Math.PI, () => bench(w, { wood: timber }))
    })
  })
  const random = seeded(6121)
  for (const x of [-768.7, -753.3]) place(x, 755, () => planter(w, random, { s: 1.28, ball: false, tub: stone }))
  for (const x of [-818, -805, -773, -766, -756, -749, -734]) {
    place(x, 757.45, () => bollardLight(w, { h: .45, pool: 2.2, y: apron.y - map.heightAt(x, 757.45) + .014, color: warm }))
  }
  buildEastApron(plan, w, zone)
  const { x, z, drop } = TOWERS[0]; place(x, z, () => tower(w, drop))
}
