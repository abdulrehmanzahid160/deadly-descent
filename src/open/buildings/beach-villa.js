// A two-storey villa looking south across its pool and the bay.
import { BEACH_GARAGES, VILLA } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { GLOW } from './mesh.js'
import { DARK, P, WARM, glassMat, glassRail, lit, put, reveal, storey } from './kit.js'
import { around, bed, daySofa, floorLamp, glassWall, inside, lounger, pendants, pergola, plantPot, shelves, sofa, table } from './luxury.js'
import { palm, WHITE } from './beach-house.js'
import { bench, bollardLight, planter, tuft, umbrella } from './props.js'
import { drawArea, helipad } from './slabs.js'
import { garageHall } from './town-garages.js'

const F = .36, U = 3.76, SOFFIT = U - .29, CEILING = 6.9, ROOF = 7.24, T = .24
const SHELL = [-17, -10, 17, 8], DECK = [-17.6, -10.6, 17.6, 10.7], TOP = [-15.6, -9.4, 15.6, 5]
const WELL = [2.4, -1.9, 4.6, 4.1], POOL = [-8, 19, 6, 25]
const stone = P.ashlar(0xe8dcca), paving = P.paving(0xece2ce), oak = inside(P.deck, 0xba936f)
const plaster = inside(P.plaster, 0xf0e5d5, .65), trim = P.beam(0x6d4f38), tile = P.paving(0x5da9a6)
const door = (left, width = 1.6) => ({ x: left, w: width, y: 0, h: 2.1, open: true })
const window = (x, w, y = .25, h = 2.45) => ({ x, w, y, h })

// The same openings cut both faces, the reveals and the collision wall.
function partition(w, ax, az, bx, bz, low, high, openings = [], exterior = false) {
  w.wall(ax, az, bx, bz, len => {
    const outer = exterior ? WHITE : plaster
    const holes = openings.map(h => ({ ...h, fill: (w, { w: width, h: height }) => {
      reveal(w, outer, 0, 0, width, height, T, { floor: !h.open })
      if (h.open) {
        w.box(trim, 0, 0, -.17, .045, height, -.07, 'wb')
        w.box(trim, width - .045, 0, -.17, width, height, -.07, 'eb')
        w.box(trim, .045, height - .045, -.17, width - .045, height, -.07, 't')
      } else {
        glassWall(w, 0, width, 0, height, { z: -.04, d: .14, cover: .14 })
        w.solid(0, -T, width, 0, 0, height, 'glass')
      }
    } }))
    storey(w, len, low, high, outer, holes, exterior ? { far: { m: P.farModern(0xf7f2e6), bays: Math.max(2, openings.length) } } : {})
    const inner = openings.map(h => ({ ...h, x: len - h.x - h.w, fill: () => {} })).reverse()
    w.in(len, 0, -T, Math.PI, () => storey(w, len, low, high, plaster, inner))
    let end = 0
    const solid = (a, b, y0, y1) => { if (b - a > .01 && y1 - y0 > .01) w.solid(a, -T, b, 0, y0, y1) }
    for (const h of openings) {
      solid(end, h.x, low, high)
      solid(h.x, h.x + h.w, low, low + h.y)
      solid(h.x, h.x + h.w, low + h.y + h.h, high)
      end = h.x + h.w
    }
    solid(end, len, low, high)
  })
}

function envelope(w, [a, b, c, d], low, high, { north, east, south, west }) {
  partition(w, c, b, a, b, low, high, north, true)
  partition(w, c, d - T, c, b + T, low, high, east, true)
  partition(w, a, d, c, d, low, high, south, true)
  partition(w, a, b + T, a, d - T, low, high, west, true)
  // Return the exterior faces across the corner ends of the north and south walls.
  w.both(() => {
    for (const [s, t] of [[b, b + T], [d - T, d]]) {
      w.wall(a, s, a, t, len => w.pane(WHITE, 0, low, len, high))
      w.wall(c, t, c, s, len => w.pane(WHITE, 0, low, len, high))
    }
  })
}

function slab(w, rect, low, high, top, hole) {
  const edge = ([a, b, c, d], inset = false) => {
    for (const [ax, az, bx, bz] of [[c, b, a, b], [c, d, c, b], [a, d, c, d], [a, b, a, d]]) {
      const line = inset ? [bx, bz, ax, az] : [ax, az, bx, bz]
      w.wall(...line, len => w.pane(WHITE, 0, low, len, high))
    }
  }
  w.both(() => {
    around(rect, hole, (a, b, c, d) => {
      w.flat(top, a, b, c, d, high)
      w.quad(plaster, [a, low, b], [c, low, b], [c, low, d], [a, low, d])
    })
    edge(rect)
    if (hole) edge(hole, true)
  })
  around(rect, hole, (a, b, c, d) => { w.solid(a, b, c, d, low, high, 'villa-floor', true).step = true })
}

function rail(w, ax, az, bx, bz, y) {
  w.wall(ax, az, bx, bz, len => {
    glassRail(w, 0, len, y, 0)
    w.solid(0, -.045, len, .045, y, y + 1.05, 'rail')
  })
}

function staircase(w) {
  const [a, top, b, foot] = WELL, count = 18, run = (foot - top) / count, rise = (U - F) / count
  for (let i = 0; i < count; i++) {
    const z = foot - i * run, y = F + (i + 1) * rise
    w.box(oak, a, F, z - run, b, y, z, 'nsb')
    w.wall(a, z, b, z, len => w.pane(trim, 0, y - rise, len, y))
    w.solid(a, z - run, b, z, F, y, 'stair', true).step = true
    w.solid(a - .045, z - run, a + .045, z, y - .15, y + 1.05, 'rail')
    w.solid(b - .045, z - run, b + .045, z, y - .15, y + 1.05, 'rail')
  }
  for (const x of [a, b]) {
    w.noCast(() => w.quad(glassMat(0x9fc0c8, .15), [x, F + rise, foot], [x, U, top], [x, U + 1, top], [x, F + rise + 1, foot]))
    w.bar(DARK, [x, F + rise + 1, foot], [x, U + 1, top], .035, 6)
  }
  rail(w, a, foot, a, top, U)
  rail(w, b, top, b, foot, U)
  rail(w, b, foot, a, foot, U)
}

function counter(w, x, z, sx, sz, h = .92) {
  w.block(trim, x, 0, z, sx - .05, h - .055, sz - .05)
  w.block(stone, x, h - .055, z, sx, .055, sz, '')
  w.solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, 0, h, 'prop')
}

function bathroom(w, x, z) {
  counter(w, x, z, 1.8, .65)
  w.lathe(P.concrete(0xf7f3ef), x, z, [[.18, .92], [.28, 1.04], [.25, 1.04], [.16, .96], [.002, .96]], 14)
  w.bar(P.metal(0xb1b4b3), [x, .93, z - .25], [x, 1.18, z - .25], .021, 6)
  w.bar(P.metal(0xb1b4b3), [x, 1.18, z - .25], [x, 1.18, z - .07], .021, 6)
  w.box(DARK, x - .79, 1.15, z - .35, x + .79, 2.09, z - .31, '')
  w.wall(x - .74, z - .307, x + .74, z - .307, len => w.pane(P.metal(0xc4d5d7, { rough: .12 }), 0, 1.2, len, 2.04))
  w.lathe(P.concrete(0xf7f3ef), x + 1.65, z - .08, [[.14, 0], [.18, .33], [.31, .43], [.28, .43], [.18, .36], [.002, .36]], 12)
  w.block(P.concrete(0xf7f3ef), x + 1.65, .28, z + .24, .42, .53, .17)
  w.solid(x + 1.34, z - .4, x + 1.96, z + .33, 0, .81, 'prop')
}

function rooms(w, r) {
  const wall = (a, b, c, d, y, h, openings) => partition(w, a, b, c, d, y, h, openings)
  wall(-16.76, -3.25, -5, -3.25, F, SOFFIT, [door(2), door(8.8)])
  wall(-10.35, -9.76, -10.35, -3.49, F, SOFFIT)
  wall(-5, -9.76, -5, -3.25, F, SOFFIT)
  wall(4.95, 7.76, 4.95, -9.76, F, SOFFIT, [door(1.1, 2.2), door(9.9, 2)])
  w.in(0, F, 0, 0, () => {
    plantPot(w, -3.8, -8.4, 1.65, r)
    counter(w, 3.1, -7.8, 1.6, .55, .78)
    sofa(w, -10.9, -.65, Math.PI, 3.8, 0xc4d1cc)
    sofa(w, -13.7, 1.7, Math.PI / 2, 2.4, 0xe4d3bb)
    table(w, -10.9, 1.5, 1.7, .92, .39)
    floorLamp(w, -14.9, .1)
    plantPot(w, -15.6, 6.2, 1.85, r)
    table(w, -3.9, 3.6, 3.25, 1.4)
    for (const x of [-5, -3.9, -2.8]) for (const s of [-1, 1]) {
      counter(w, x, 3.6 + s * 1.12, .45, .45, .47)
      w.block(trim, x, .47, 3.6 + s * 1.3, .43, .43, .075)
    }
    table(w, -13.6, -7.65, 2.6, 1.15, .78)
    sofa(w, -14.3, -5.7, Math.PI, 1.9, 0x91a9a4)
    w.wall(-16.73, -4.1, -16.73, -8.6, len => shelves(w, 0, len, .18, 2.45))
    w.solid(-16.76, -8.6, -16.37, -4.1, 0, 2.45, 'prop')
    bathroom(w, -8.3, -9.42)
    counter(w, 10.95, -8.9, 8, .92)
    counter(w, 11.1, -3.55, 4.55, 1.15)
    w.block(DARK, 11.85, .92, -3.55, .87, .026, .58, 'b')
    w.block(P.metal(0xb9bdc0), 15.47, 0, -8.89, .95, 2.1, .91)
    for (const y of [.65, 1.65]) w.bar(DARK, [15.77, y - .12, -8.41], [15.77, y + .12, -8.41], .022, 6)
    w.solid(15, -9.35, 15.95, -8.43, 0, 2.1, 'prop')
    w.wall(2, -9.75, 4.45, -9.75, len => put(w, 'art1', .35, .85, len - .35, 2.35, .01))
  })
  pendants(w, -5.5, -2.3, 3.6, SOFFIT, 3, 1)
  pendants(w, 9.1, 13.1, -3.55, SOFFIT, 3, .94)
  pendants(w, -13.8, -8, 1.6, SOFFIT, 3, .53)

  // The upper landing serves three bedrooms, a bath, and the shared sea balcony.
  wall(-15.36, -4.1, 15.36, -4.1, U, CEILING, [door(4.9), door(14.7), door(24.4)])
  wall(-4.25, -9.16, -4.25, -4.34, U, CEILING)
  wall(5.7, -9.16, 5.7, -4.34, U, CEILING)
  wall(-15.36, -1.7, -1.35, -1.7, U, CEILING, [door(6.7)])
  wall(-1.35, -1.7, -1.35, 4.76, U, CEILING)
  w.in(0, U, 0, 0, () => {
    for (const x of [-11.8, 11.7]) {
      bed(w, x, -7.35, Math.PI)
      floorLamp(w, x + 2.2, -8.1)
      counter(w, x - 2.3, -5.45, .68, 1.7, .68)
    }
    bathroom(w, -.9, -8.82)
    w.box(tile, 2.95, 0, -9.16, 5.15, .075, -7.52, 'nb')
    w.solid(2.95, -9.16, 5.15, -7.52, 0, .075, 'shower', true).step = true
    w.wall(2.95, -7.52, 5.15, -7.52, len => {
      glassWall(w, 0, len, .075, 2.09, { n: 1 })
      w.solid(0, -.14, len, .04, .075, 2.09, 'glass')
    })
    w.bar(P.metal(0xb1b4b3), [4.7, 1.03, -9.1], [4.7, 2.28, -9.1], .023, 7)
    w.bar(P.metal(0xb1b4b3), [4.7, 2.28, -9.1], [4.7, 2.28, -8.77], .021, 7)
    w.cyl(P.metal(0xb1b4b3), 4.7, 2.245, 2.28, -8.77, .115, .115, 10)
    bed(w, -12.9, 1.75, Math.PI / 2)
    floorLamp(w, -14.55, 3.85)
    table(w, -4, 1.7, 1.65, .6, .76)
    plantPot(w, -3.6, 4.2, 1.5, r)
    sofa(w, 10.2, -.25, Math.PI, 3.05, 0xc1ad92)
    table(w, 10.2, 1.6, 1.4, .78, .4)
    plantPot(w, 14, .6, 1.6, r)
    for (const x of [-12, .25, 11]) w.in(x, 0, 8.45, Math.PI, () => lounger(w, 0, 0, 0, 0x4b9696))
    for (const x of [-14.6, 14.6]) plantPot(w, x, 9.2, 1.45, r)
  })
  for (const [x, z] of [[-10, -6.5], [-.35, -6.5], [10.5, -6.5], [-10, 1.7], [10.2, 1.6], [.3, -2.9]]) pendants(w, x - 1, x + 1, z, CEILING, 2, .46)
}

function house(plan, w, y, r) {
  const { x, z } = VILLA, zone = plan.zone('villa-house', { x, z, near: 160, far: 4200 })
  plan.ground.slab({ x, z: z - 1, hx: 17, hz: 9, y: y + F })
  w.at(zone, x, y, z, 0, () => {
    slab(w, SHELL, -.28, F, paving)
    slab(w, DECK, SOFFIT, U, oak, WELL)
    slab(w, [-16.3, -10, 16.3, 5.9], CEILING, ROOF, WHITE)
    envelope(w, SHELL, F, SOFFIT, {
      north: [window(2, 7.5, .57, 1.92), door(15.65, 2.7), window(24.8, 5, .72, 1.77)],
      east: [window(1.3, 6.4), window(10.1, 4.8, .8, 1.7)],
      south: [window(1, 5.5), door(7.2, 2.8), window(10.7, 7.4), door(18.8, 2.1), window(23, 4), door(27.6, 2.8), window(31, 2)],
      west: [window(1.1, 3.8, .62, 1.94), window(9.1, 6.7)],
    })
    envelope(w, TOP, U, CEILING, {
      north: [window(1.3, 7.75, .57, 1.93), window(12, 7.2, 1.24, 1.16), window(22, 7.7, .57, 1.93)],
      east: [window(1.1, 5), window(9.65, 3.1, .55, 2)],
      south: [window(.95, 5.2), door(7.5, 2.1), window(10.4, 2.7), door(15.35, 1.9), window(21.1, 5), door(26.9, 2.1), window(29.55, 1.15)],
      west: [window(1.1, 3.4, .55, 2), window(8.8, 3.6)],
    })
    rail(w, -17.6, 5.1, -17.6, 10.7, U)
    rail(w, -17.6, 10.7, 17.6, 10.7, U)
    rail(w, 17.6, 10.7, 17.6, 5.1, U)
    rail(w, -15.6, 5.1, -17.6, 5.1, U)
    rail(w, 17.6, 5.1, 15.6, 5.1, U)
    for (const px of [-15.9, 15.9]) {
      w.block(stone, px, F, -11.75, .38, 2.83, .38)
      w.solid(px - .19, -11.94, px + .19, -11.56, F, F + 2.83)
    }
    slab(w, [-16.65, -12.65, 16.65, -10], F + 2.83, F + 3.04, WHITE)
    staircase(w)
    w.noCast(() => rooms(w, r))
  })
}

function grounds(plan, w, y, r) {
  const { map } = plan, { x, z } = VILLA, zone = plan.zone('villa-garden', { x, z: z + 7, near: 120, far: 2400 })
  const surface = (a, b, c, d, h, m = paving) => {
    plan.ground.slab({ x: x + (a + c) / 2, z: z + (b + d) / 2, hx: (c - a) / 2, hz: (d - b) / 2, y: y + h })
    w.both(() => w.box(m, a, -.32, b, c, h, d, 'b'))
  }
  w.at(zone, x, y, z, 0, () => {
    surface(-4, -23, 4, -13, F)
    surface(-16.65, -13, 16.65, -10, F)
    surface(-48, -45, -28, -41, .14)
    surface(-27.8, -23, -24.4, 8, .18)
    const terrace = [-20, 8, 20, 36.5], height = F - .04
    around(terrace, POOL, (a, b, c, d) => {
      plan.ground.slab({ x: x + (a + c) / 2, z: z + (b + d) / 2, hx: (c - a) / 2, hz: (d - b) / 2, y: y + height })
      w.both(() => w.flat(paving, a, b, c, d, height))
    })
    const [a, b, c, d] = terrace, [e, f, g, h] = POOL
    w.both(() => {
      w.box(stone, a, -.35, b, c, height, d, 'ntb')
      for (const [p, q] of [[a, SHELL[0]], [SHELL[2], c]]) w.wall(q, b, p, b, len => w.pane(stone, 0, -.35, len, height))
      for (const [ax, az, bx, bz] of [[e, f, g, f], [g, f, g, h], [g, h, e, h], [e, h, e, f]]) w.wall(ax, az, bx, bz, len => w.pane(tile, 0, -.12, len, height))
      w.flat(P.water(0x55b8bd, { glow: .65 }), e, f, g, h, .16)
    })
    w.solid(e, f, g, h, -.15, .91, 'pool')
    for (const px of [-5, 3]) w.glow(px, .16, 21.2, 4.2, 0x58dcea)
    w.in(0, height, 0, 0, () => {
      pergola(w, 10, 10.8, 17.6, 16.6, 2.85)
      table(w, 13.7, 13.5, 2.25, 1.05)
      daySofa(w, 13.7, 15.15, 0, 2.8)
      daySofa(w, 13.7, 11.75, Math.PI, 2.8)
      for (const px of [-14.4, -11.9, 9.8, 12.3]) lounger(w, px, 22.9, -Math.PI / 2, 0x328d92)
      for (const px of [-13.15, 11.05]) w.in(px, 0, 24.5, 0, () => { umbrella(w, 0xf5e5ca, 1.75, 2.64); w.post(0, 0, .07, 2.64) })
      for (const [px, pz] of [[-18.5, 11.1], [18.5, 17.8], [-18.5, 32], [18.5, 32], [-3, 34.2], [3, 34.2]]) w.in(px, 0, pz, 0, () => bollardLight(w))
    })
    // A short path continues beyond the slab, following the slope down to the sand.
    for (let i = 0; i < 6; i++) {
      const pz = 36.5 + i * 3, h = i ? map.heightAt(x, z + pz) - y + .05 : height - .08
      surface(-1.6, pz, 1.6, pz + 3, h)
    }
    for (const [px, pz] of [[-30, -18], [-22, -9], [-31, -.5], [-23, 10], [-25, 29], [23, 17], [24, 31], [12, 40], [-10, 40], [-44, -35]]) {
      const base = map.heightAt(x + px, z + pz) - y
      w.in(px, base, pz, r() * Math.PI * 2, () => {
        palm(w, r, 6.3 + r() * 2.1, { fronds: 9 })
        for (let i = 0; i < 7; i++) tuft(w, Math.cos(i * .9) * 1.25, Math.sin(i * .9) * 1.25, .46, r, 0x8d9c64)
      })
    }
    for (const s of [-1, 1]) for (const pz of [-19.7, -13.5]) w.in(s * 3.15, F, pz, 0, () => planter(w, r, { s: .93, flowers: 0xb14573 }))
    w.in(-26.1, .18, -6.5, Math.PI / 2, () => bench(w))
    for (const s of [-1, 1]) {
      w.block(stone, s * 3.7, F, -10.34, .43, 1.13, .46)
      w.solid(s * 3.7 - .215, -10.57, s * 3.7 + .215, -10.11, F - .12, F + 1.13)
      w.block(lit(0xffdea8, 5, GLOW.night), s * 3.7, F + 1.02, -10.57, .25, .055, .04, '')
      w.glow(s * 3.7, F + 1.08, -10.65, 2.5, WARM)
    }
  })
}

export function buildBeachVilla(plan, w) {
  const { map } = plan, y = map.pads.villa.y, r = seeded(1267)
  house(plan, w, y, r)
  grounds(plan, w, y, r)
  const garage = BEACH_GARAGES.find(g => g.id === 'villa'), pad = garage.helipad
  const area = id => map.areas.find(a => a.id === id)
  const court = area('villa-court'), floor = area('villa-garage'), landing = area('villa-helipad')
  const forecourt = plan.zone('villa-court', { x: court.x, z: court.z, near: 115, far: 3000 })
  const flight = plan.zone('villa-helipad', { x: pad.x, z: pad.z, near: 105, far: 2400 })
  w.at(forecourt, 0, 0, 0, 0, () => { drawArea(w, court, [], { m: paving }); drawArea(w, floor, [court], { m: stone }) })
  w.at(flight, 0, 0, 0, 0, () => { drawArea(w, landing, [], { m: P.concrete(0xd4cbbc) }); helipad(w, pad.x, pad.z, pad.r, landing.y, { square: true }) })
  garageHall(w, forecourt, garage, floor.y, { wall: P.boards(0xb38b66), side: WHITE, trim: DARK, band: WHITE, post: .15 })
}
