import { AIR_BASE, AIRPORT, HOME_AIRFIELD } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { alongDistance, createRules, planRails } from '../scenery/placement.js'
import { DARK, IRON, P, STEEL, WHITE, chimney, doorFill, gable, gableWall, lit, paint, put, shopFill, storey, windowFill } from './kit.js'
import { bench, bin, bollard } from './props.js'

const STONE = P.rubble(0xc0b7a4), WOOD = P.beam(0x74573e), ASPHALT = P.asphalt(0x85868a)
const GRAVEL = P.gravel(0xaea18c), DECK = P.deck(0xb18c65), LINE = paint()
const RED = P.metal(0xbd342a), TEAL = P.metal(0x27676a)
const SEP = 3

function point(plot, x, z) {
  const c = Math.cos(plot.heading), s = Math.sin(plot.heading)
  return { x: plot.x + c * x - s * z, z: plot.z + s * x + c * z }
}

function clear(map, p, margin = 0) {
  const road = map.quickRoad(p.x, p.z)
  return (!road || road.dist >= road.road.halfWidth + SEP + margin) &&
    Object.values(map.pads).every(pad => Math.abs(p.x - pad.x) > pad.hx + margin || Math.abs(p.z - pad.z) > pad.hz + margin) &&
    [AIRPORT.runway, HOME_AIRFIELD.runway].every(r => Math.abs(p.z - r.z) > r.width / 2 + 75 + margin) && Math.abs(p.x - AIR_BASE.runway.x) > AIR_BASE.runway.width / 2 + 75 + margin
}

function grid(hx, hz, step, visit) {
  const nx = Math.ceil(2 * hx / step), nz = Math.ceil(2 * hz / step)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) visit(hx * (2 * i / nx - 1), hz * (2 * j / nz - 1))
}

function inspect(map, plot) {
  let lo = Infinity, hi = -Infinity, safe = true
  grid(plot.hx, plot.hz, 3, (x, z) => {
    const p = point(plot, x, z), y = map.terrainAt(p.x, p.z)
    safe &&= clear(map, p, 1.6)
    lo = Math.min(lo, y); hi = Math.max(hi, y)
  })
  return { safe, lo, hi }
}

function beside(map, road, s, side, hx, hz, extra = 2.8) {
  const p = map.roadPose(road, s, side * (road.halfWidth + SEP + hz + extra))
  return { x: p.x, z: p.z, heading: p.heading - side * Math.PI / 2, hx, hz, road: road.id, s }
}

function openShoulder(rails, road, s, side, width) {
  return !rails.some(run => run.road === road && run.side === side &&
    run.points.some(p => alongDistance(road, s, p.s) < width))
}

function highwayPlot(map, rails, hx, hz, anchor) {
  let best, score = Infinity
  for (const road of map.roads.filter(r => r.type === 'highway')) for (let s = 0; s < road.length; s += 12) {
    const p = map.roadPose(road, s)
    const distance = Math.hypot(p.x - anchor[0], p.z - anchor[1])
    if (distance > score || Math.abs(p.pitch) > .032 || Math.abs(p.curvature) > .007 ||
        map.junctions.some(j => Math.hypot(p.x - j.x, p.z - j.z) < 145)) continue
    for (const side of [-1, 1]) {
      if (!openShoulder(rails, road, s, side, hx + 2)) continue
      const plot = beside(map, road, s, side, hx, hz), { safe, lo, hi } = inspect(map, plot)
      const rank = distance + (hi - lo) * 32
      if (safe && hi - lo < .92 && rank < score) { best = plot; score = rank }
    }
  }
  return best
}

function localPlot(map, id, anchor, hx, hz, maxRelief, { rails, rise } = {}) {
  const road = map.roadById[id], near = map.nearestRoad(...anchor, 280, r => r === road)
  if (!near) return
  let best, score = Infinity
  for (let ds = -76; ds <= 76; ds += 4) for (const side of [-1, 1]) {
    const s = near.s + ds
    if (rails && !openShoulder(rails, road, s, side, 6)) continue
    const plot = beside(map, road, s, side, hx, hz, rise ? 13 : 2.8), { safe, lo, hi } = inspect(map, plot)
    const out = point(plot, 0, rails ? 34 : -22)
    const drop = map.terrainAt(plot.x, plot.z) - map.terrainAt(out.x, out.z)
    const rank = Math.abs(ds) * .035 + (hi - lo) - (rails || rise ? Math.min(3, drop) : 0) + (rails && plot.z < near.z ? 2 : 0)
    if (safe && hi - lo < maxRelief && rank < score) { best = plot; score = rank }
  }
  return best
}

function lakePlot(map) {
  const { x, z, rx, rz, y } = map.lake
  for (let i = 0; i < 48; i++) {
    const a = .48 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * .13
    const px = Math.cos(a) * rx, pz = Math.sin(a) * rz, heading = Math.atan2(-px, pz)
    let lo = .85, hi = 1.44
    for (let j = 0; j < 14; j++) {
      const mid = (lo + hi) / 2
      if (map.terrainAt(x + px * mid, z + pz * mid) < y + .32) lo = mid
      else hi = mid
    }
    const plot = { x: x + px * hi, z: z + pz * hi, heading }
    let safe = true
    for (let d = -25; d <= 14; d++) for (const u of [-7, 0, 7]) safe &&= clear(map, point(plot, u, d), 1)
    const tip = point(plot, 0, -24), inland = point(plot, 0, 4)
    if (safe && map.terrainAt(tip.x, tip.z) < y - .45 && Math.abs(map.terrainAt(inland.x, inland.z) - y - .32) < .7) return plot
  }
}

function terrain(w, x, z) {
  const p = w.world(x, 0, z)
  return w.plan.map.terrainAt(p.x, p.z) - p.y
}

function solidBlock(w, m, x, y, z, sx, sy, sz, tag = 'prop') {
  w.block(m, x, y, z, sx, sy, sz, '')
  w.solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, y, y + sy, tag)
}

function paved(w, m, x0, z0, x1, z1, lift = .075) {
  const nx = Math.ceil((x1 - x0) / 2), nz = Math.ceil((z1 - z0) / 2)
  const points = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz
    return [x, terrain(w, x, z) + lift, z]
  }))
  w.noCast(() => {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      w.quad(m, points[j + 1][i], points[j + 1][i + 1], points[j][i + 1], points[j][i])
    }
  })
}

function parking(w, count, x0, z, heading = Math.PI) {
  for (let i = 0; i <= count; i++) {
    const x = x0 + i * 2.7
    paved(w, LINE, x - .05, z - 2.55, x + .05, z + 2.55, .095)
    if (i < count) {
      const bay = w.world(x + 1.35, 0, z)
      w.plan.parking.push({ x: bay.x, z: bay.z, heading: w.yaw + heading })
    }
  }
  paved(w, LINE, x0, z + 2.55, x0 + count * 2.7, z + 2.65, .095)
}

function slab(w, m, x, z, hx, hz, y, bottom, surface) {
  w.both(() => w.box(m, x - hx, bottom, z - hz, x + hx, y, z + hz))
  const p = w.world(x, y, z)
  w.plan.ground.slab({ ...p, hx, hz, heading: w.yaw, surface })
}

function house(w, x, z, { id, a, b, h, rise, wall, roof, door = 'doorWood', shop, chimneyHeight, trim = WHITE }) {
  w.in(x, 0, z, 0, () => {
    const entranceWidth = shop ? a * 1.55 : door === 'roll' ? 3.6 : 1.28
    const doorX = shop ? .695 - entranceWidth / 2 : 0
    const front = terrain(w, doorX, -b), floor = front + .12
    let bottom = front
    grid(a, b, 2, (u, v) => { bottom = Math.min(bottom, terrain(w, u, v)) })
    const entrance = w.world(doorX, floor, -b)
    w.plan.roadsideEntrances.push({ ...entrance, id, heading: w.yaw })
    slab(w, STONE, 0, 0, a, b, floor, bottom - .3, 'paving')
    w.in(0, floor, 0, 0, () => {
      const base = { a, b, y: h, rise, m: roof, eave: .49, verge: .39, edge: trim, ridge: false }
      const window = (x, pic, width = 1.3) => ({ x, w: width, y: 1.02, h: 1.25, fill: windowFill({ pic, wall, trim, sill: STONE, r: .11 }) })
      const frontFill = shop ? shopFill({ interior: shop, frame: trim, depth: 1.6 }) : doorFill({ pic: door, wall, r: .15, step: false, lamp: false })
      const opening = { x: a - entranceWidth / 2, w: entranceWidth, y: 0, h: shop ? 2.75 : door === 'roll' ? 2.7 : 2.16, fill: frontFill }
      w.wall(a, -b, -a, -b, len => storey(w, len, 0, h, wall, shop || door === 'roll' ? [opening] : [window(1, 'win01'), opening, window(len - 2.3, 'win02')], { ground: true }))
      w.wall(-a, b, a, b, len => storey(w, len, 0, h, wall, [window(1, 'win03'), window(len - 2.3, 'win04')], { ground: true }))
      for (const [u, v] of [[a, -b], [-a, b]]) w.wall(u, -v, u, v, len => {
        storey(w, len, 0, h, wall, [window(len / 2 - .65, 'win05')], { ground: true })
        if (rise) gableWall(w, len, h, rise, wall)
      })
      w.farOnly(() => w.box(wall, -a, 0, -b, a, h, b, 'bt'))
      if (rise) gable(w, base)
      else w.both(() => w.box(roof, -a - .42, h, -b - .42, a + .42, h + .24, b + .42, ''))
      w.solid(-a, -b, a, b, bottom - floor - .3, h, 'building', !rise)
      if (rise) w.solid(-a - .39, -b - .49, a + .39, b + .49, h - rise / b * .49, h + rise + .16, 'roof')
      else w.solid(-a - .42, -b - .42, a + .42, b + .42, h, h + .24, 'roof', true)
      if (chimneyHeight) {
        chimney(w, a - 1.6, h - .5, h + chimneyHeight, .6, STONE)
        w.solid(a - 2.08, .12, a - 1.12, 1.08, h - .5, h + chimneyHeight + .48, 'roof')
      }
      if (id === 'fuel' || id === 'diner') {
        const sign = id === 'fuel' ? 'sign7' : 'diner'
        w.wall(a, -b, -a, -b, len => put(w, sign, len / 2 - 3.6, h - .72, len / 2 + 3.6, h - .12, .015, { glow: 1.8 }))
      }
      if (id === 'chapel') {
        solidBlock(w, STONE, 0, h + rise * .45, b * .24, 1.18, 2.1, 1.18, 'building')
        const top = h + rise * .45 + 2.1
        w.cyl(P.slate(0x514d50), 0, top, top + 1.35, b * .24, .87, .025, 4)
        w.solid(-.87, b * .24 - .87, .87, b * .24 + .87, top, top + 1.35, 'roof')
        w.block(IRON, 0, top + 1.32, b * .24, .07, .72, .07)
        w.block(IRON, 0, top + 1.75, b * .24, .52, .07, .09)
        w.post(0, b * .24, .09, top + 2.04)
      }
    })
  })
}

function fuel(w, plot) {
  paved(w, ASPHALT, -plot.hx, -plot.hz, plot.hx, plot.hz)
  house(w, 0, 7, { id: 'fuel', a: 9, b: 4.4, h: 3.75, rise: 0, wall: P.plaster(0xe6ded0), roof: DARK, shop: 'market' })
  const y = terrain(w, 0, -5)
  w.in(0, y, -5, 0, () => {
    w.both(() => w.box(WHITE, -10.7, 4.65, -4.1, 10.7, 5.29, 4.1, ''))
    w.both(() => w.box(RED, -10.74, 5, -4.14, 10.74, 5.3, 4.14, 'bt'))
    w.solid(-10.74, -4.14, 10.74, 4.14, 4.65, 5.3, 'roof', true)
    w.wall(10, -4.15, -10, -4.15, len => put(w, 'fuel', len / 2 - 3.4, 4.74, len / 2 + 3.4, 5.25, 0, { glow: 2 }))
    for (const x of [-7, 0, 7]) {
      const bottom = terrain(w, x, 0) - .1
      solidBlock(w, P.concrete(0xc5bcb1), x, bottom, 0, 2.1, .25, 1.45)
      solidBlock(w, WHITE, x, bottom + .22, 0, .42, 4.43 - bottom, .44, 'pole')
      for (const d of [-.62, .62]) {
        const px = x + d
        solidBlock(w, RED, px, bottom + .21, 0, .53, 1.5, .56, 'pump')
        w.block(DARK, px, bottom + 1.12, -.01, .54, .44, .59)
        w.block(lit(0xabd7cc, 2), px, bottom + 1.25, -.306, .31, .15, .015)
        w.bar(IRON, [px + .27, bottom + 1.2, -.08], [px + .34, bottom + .48, -.16], .026)
        w.bar(IRON, [px + .34, bottom + .48, -.16], [px + .29, bottom + .95, -.28], .026)
      }
      w.block(lit(0xffeed4, 4), x, 4.624, -2, 1.4, .03, .4)
      w.glow(x, 4.58, -2, 1.4, 0xffdda9)
    }
  })
  for (const x of [-11.8, 11.8]) w.in(x, terrain(w, x, 2), 2, 0, () => bollard(w))
  w.in(-plot.hx + 1.3, terrain(w, -plot.hx + 1.3, -plot.hz + 1.7), -plot.hz + 1.7, 0, () => {
    solidBlock(w, DARK, 0, -.1, 0, .3, 5.8, .3, 'pole')
    solidBlock(w, RED, 0, 4.65, 0, 2.5, 1.05, .22, 'sign')
    w.wall(1.2, -.115, -1.2, -.115, len => put(w, 'fuel', 0, 4.91, len, 5.45, 0, { glow: 2 }))
  })
}

function diner(w, plot) {
  paved(w, ASPHALT, -plot.hx, -plot.hz, plot.hx, plot.hz)
  parking(w, 8, -10.8, -6)
  house(w, 0, 6.5, { id: 'diner', a: 9, b: 4.5, h: 3.75, rise: 0, wall: P.brick(0xbb9a81), roof: TEAL, shop: 'bakery', trim: TEAL })
  for (const x of [-7, 7]) w.in(x, terrain(w, x, .3) + .07, .3, 0, () => bench(w))
  w.in(11.5, terrain(w, 11.5, .3) + .07, .3, 0, () => bin(w))
}

function rail(w, x0, x1, z, { m = WOOD, h = 1.03, gap = 3, stone = false } = {}) {
  const n = Math.ceil((x1 - x0) / gap)
  for (let i = 0; i < n; i++) {
    const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n
    const y = terrain(w, a, z), yy = terrain(w, b, z)
    solidBlock(w, m, a, y - .1, z, .17, h + .12, .2, 'rail')
    if (i === n - 1) solidBlock(w, m, b, yy - .1, z, .17, h + .12, .2, 'rail')
    for (const level of [h * .48, h * .9]) w.bar(m, [a, y + level, z], [b, yy + level, z], .048, 5)
    if (stone) w.box(STONE, a, Math.min(y, yy) - .22, z - .24, b, Math.min(y, yy) + .44, z + .24)
    w.solid(a, z - (stone ? .24 : .1), b, z + (stone ? .24 : .1), Math.min(y, yy) - .12, Math.max(y, yy) + h, 'rail')
  }
}

function summit(w, plot) {
  paved(w, GRAVEL, -plot.hx, -plot.hz, plot.hx, plot.hz)
  parking(w, 5, -11.5, -1.9)
  rail(w, -plot.hx + .7, plot.hx - .7, plot.hz - .6, { m: IRON, stone: true, h: 1.24, gap: 2 })
  for (const x of [-7.4, 4.8]) w.in(x, terrain(w, x, 5.3), 5.3, 0, () => bench(w))
  const y = terrain(w, -1, 5.5)
  for (const x of [-2, 0]) solidBlock(w, WOOD, x, y - .16, 5.5, .15, 2.18, .17, 'sign')
  solidBlock(w, WOOD, -1, y + .91, 5.5, 2.4, 1.12, .14, 'sign')
  w.wall(.14, 5.42, -2.14, 5.42, () => {
    w.pane(P.flat(0xe6d7a6), .07, y + 1.02, 2.2, y + 1.92)
    for (let i = 0; i < 6; i++) w.pane(P.flat(0x587361), .22 + i * .28, y + 1.15, .42 + i * .28, y + 1.35 + .08 * (i % 3), .008)
    w.pane(IRON, .22, y + 1.72, 1.2, y + 1.77, .008)
  })
  const f = terrain(w, 9, 5.5)
  w.cyl(STEEL, 9, f - .2, f + 6, 5.5, .08, .048)
  w.solid(8.92, 5.42, 9.08, 5.58, f - .2, f + 6, 'pole')
  w.plan.flags.push({ ...w.world(9, f + 5.91, 5.5), heading: w.yaw + 1, length: 2.3, r0: 1.23, colors: [0x273c78, 0xf5e7c9, 0xa62c30] })
}

function farm(w, plot, i, random) {
  paved(w, GRAVEL, -3.1, -plot.hz, 3.1, 3.5)
  house(w, -7, -1, { id: 'farmhouse-' + i, a: 5.5, b: 3.5, h: 3.7, rise: 2.15, wall: P.plaster([0xe7d7b5, 0xdacbaa, 0xd5b99a, 0xe7decb, 0xd7c5af][i]), roof: P.tiles(i % 2 ? 0x825341 : 0x9c5e49), chimneyHeight: 2.25 })
  house(w, 7, 4, { id: 'barn-' + i, a: 6, b: 4.4, h: 3.25, rise: 2.35, wall: P.corrugated(i % 2 ? 0x8a6150 : 0x926555), roof: P.corrugated(0x767671), door: 'roll', trim: WOOD })
  rail(w, -14, 14, 10)
  for (let k = 0; k < 4; k++) {
    const x = -11.5 + k * 2.2, z = 7.2 + random() * .5, y = terrain(w, x, z) + .61
    w.in(x, y, z, Math.PI / 2 + (random() - .5) * .25, () => {
      w.frame([0, 1, 0], [-1, 0, 0], [0, 0, 1], 0, 0, 0, 0, () => {
        w.cyl(P.grass(0xcba75a), 0, -.72, .72, 0, .72, .72, 12)
        w.cap(P.deck(0xba944c), w.ring(0, -.722, 0, .72, .72, 12), true)
        for (const d of [-.42, .42]) w.cyl(P.beam(0x927643), 0, d, d + .024, 0, .728, .728, 12, false)
      })
      w.solid(-.73, -.73, .73, .73, -.73, .73, 'prop')
    })
  }
}

function jetty(w) {
  house(w, 0, 7.7, { id: 'boat-house', a: 3.6, b: 3.8, h: 3, rise: 1.45, wall: P.boards(0x82654a), roof: P.seam(0x466873), door: 'roll', trim: WOOD })
  const y = terrain(w, 0, 0) + .13
  const board = (x, z, hx, hz) => slab(w, DECK, x, z, hx, hz, y, y - .23, 'paving')
  board(0, -10.475, 1.65, 10.775)
  board(0, -23.2, 3.3, 1.95)
  // Walk the launch ramp between the dry threshold and the constant-height deck.
  const entry = terrain(w, 0, 3.9) + .12
  const ramp = z => y + (entry - y) * (z - .3) / 3.6
  w.both(() => {
    w.quad(DECK, [-1.65, entry, 3.9], [1.65, entry, 3.9], [1.65, y, .3], [-1.65, y, .3])
    for (const x of [-1.65, 1.65]) {
      const end = x < 0 ? [.3, 3.9] : [3.9, .3]
      w.quad(WOOD, [x, ramp(end[0]) - .23, end[0]], [x, ramp(end[1]) - .23, end[1]], [x, ramp(end[1]), end[1]], [x, ramp(end[0]), end[0]])
    }
  })
  for (let i = 0; i < 12; i++) {
    const z = .45 + i * .3, p = w.world(0, ramp(z), z)
    w.plan.ground.slab({ ...p, hx: 1.65, hz: .151, heading: w.yaw, surface: 'paving' })
  }
  for (const z of [2.7, -1, -5, -9, -13, -17, -21, -24.6]) for (const x of z === -24.6 ? [-3, 3] : [-1.4, 1.4]) {
    const bottom = terrain(w, x, z) - .25
    solidBlock(w, WOOD, x, bottom, z, .26, (z > .3 ? ramp(z) : y) - bottom + .36, .27, 'pier')
  }
  for (const x of [-1.56, 1.56]) w.bar(WOOD, [x, y - .17, -23.5], [x, y - .17, 3.85], .1)
  const e = w.world(0, y, 0)
  w.plan.roadsideEntrances.push({ ...e, id: 'jetty', heading: w.yaw })
}

export function buildRoadside(plan, w) {
  const { map } = plan, random = seeded(0x4d41524c), rails = planRails(map, createRules(map))
  plan.roadsideSites = []
  plan.roadsideEntrances = []
  function place(id, plot, build, eye, target, far = 540) {
    if (!plot) return
    const zone = plan.zone('roadside-' + id, { x: plot.x, z: plot.z, near: 115, far })
    const eyePoint = point(plot, ...eye), aim = point(plot, target[0], target[1])
    plan.roadsideSites.push({ ...plot, id, eye: eyePoint, aim: { ...aim, up: target[2] } })
    w.at(zone, plot.x, map.terrainAt(plot.x, plot.z), plot.z, plot.heading, () => build(w, plot))
  }
  place('fuel', highwayPlot(map, rails, 14, 13, [-1150, -680]), fuel, [-17, -21], [0, -2, 2.4])
  place('diner', highwayPlot(map, rails, 13, 12, [1120, 995]), diner, [15, -18], [0, 4, 2])
  place('summit', localPlot(map, 'pass', [-180, -1520], 13, 8, 5, { rails }), summit, [-9, -6.6], [2, 5, 2.2], 860)
  place('jetty', lakePlot(map), jetty, [23, 1.5], [0, -6.2, 1.8])
  for (const [i, anchor] of [[-1260, 315], [-1010, 385], [-375, 410], [19, 310], [1080, 240]].entries()) {
    place('farm-' + (i + 1), localPlot(map, 'valley-road', anchor, 15, 11, 3.5), (writer, p) => farm(writer, p, i, random), [-12, -17], [0, 2, 2.3])
  }
  place('chapel', localPlot(map, 'valley-road', [-160, 370], 6, 6, 1.4, { rise: true }), writer => {
    house(writer, 0, 0, { id: 'chapel', a: 4.15, b: 4, h: 3.5, rise: 2.3, wall: P.plaster(0xe5ddca), roof: P.slate(0x666165), door: 'doorGreen' })
  }, [8, -13], [0, 0, 3.3])
  place('hut', localPlot(map, 'pass', [280, -1335], 7, 6, 4), writer => {
    house(writer, 0, 0, { id: 'hut', a: 4.9, b: 3.8, h: 2.85, rise: 1.95, wall: P.boards(0x856246), roof: P.seam(0x63504a), door: 'doorPlank', trim: WOOD, chimneyHeight: 2.35 })
  }, [8, -12], [0, 0, 2])
}
