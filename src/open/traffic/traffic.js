// Two-way traffic. A car normally runs "on rails": road, distance s along it and a sideways offset t, so it can never
// leave its lane by accident and costs almost nothing. Junctions hand out rights of way. A car that is hit turns into a
// free sliding body, and later drives itself back to its lane (see vehicle.js).
import { bodyOverlap, resolveContact } from '../core/dynamics.js'
import { clamp, seeded, wrapAngle } from '../core/noise.js'
import { ahead, createNetwork } from './network.js'
import { massOf, moveBody, planSteer, steerBody } from './vehicle.js'
import { createFleet } from './fleet.js'

export const COUNTS = { low: 14, medium: 22, high: 30 }
const NEAR = 120, FAR = 650 // Cars live inside this ring around the player.
const OPEN_VIEW = 430 // Nothing appears closer than this when the player could be looking at it.
const PULL = 2.3, SLOW = 2.5, HARD = 8.5 // Pulling away, comfortable and emergency braking, m/s2.
const COLORS = ['#d9dcdc', '#1b1f23', '#7c858b', '#23405e', '#8d2020', '#b9bfc0', '#3d4a3d', '#c9b78e', '#4b5966', '#e9e6dc', '#5b2a2f', '#2d6170']

export function createTraffic({ scene, map, colliders, emit = () => {}, models, count, quality = 'medium' }) {
  const network = createNetwork(map), random = seeded(20241), fleet = createFleet({ scene, models })
  const cars = [], units = [], bodies = [], hits = [], loose = []
  const walker = { kind: 'person', x: 0, y: 0, z: 0, heading: 0, hl: .4, hw: .4, height: 1.8, vx: 0, vz: 0, mass: 80 }
  const view = { x: 0, y: 0, z: 0, fx: 0, fz: 0, speed: 0, vx: 0, vz: 0, body: null, road: null }
  let target = count ?? COUNTS[quality], time = 0, spawnClock = 0, serial = 0, fresh = true
  let clearway = null // The motorcade's road (see clearway.js): who has to pull over, and which junctions are shut.
  const isTraffic = road => road.traffic
  const laneT = (road, lane) => map.laneOffset(road, lane, 1)

  /** True when the player cannot see a place, or it is too far away to notice a car appearing there. */
  function hidden(x, z, y) {
    const dx = x - view.x, dz = z - view.z, d = Math.hypot(dx, dz)
    if (d > OPEN_VIEW) return true
    if (d < NEAR) return false
    if ((view.fx || view.fz) && dx * view.fx + dz * view.fz < -.35 * d) return true
    return colliders.lineBlocked(view.x, view.z, x, z, y + 1) || landBlocks(view.x, view.y + 1.6, view.z, x, y + 1, z)
  }
  /** A hill between two points. */
  function landBlocks(x1, y1, z1, x2, y2, z2) {
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 14)
    for (let i = 1; i < n; i++) if (map.terrainAt(x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n) > y1 + (y2 - y1) * i / n) return true
    return false
  }

  // ---------------------------------------------------------------- putting cars on the road
  const pose = {}
  function setOnRoad(c, road, dir, lane, s, v) {
    Object.assign(c, {
      mode: 'lane', road, dir, lane, s: map.wrapS(road, s), t: laneT(road, lane), tv: 0, skew: 0, v, speed: v, goal: laneT(road, lane), off: 0, u: 0,
      move: null, granted: false, past: null, grants: 0, dist: Infinity, wait: 0, cruise: Math.max(v, 8), gap: Infinity, leadV: 0, leadRest: 2, lead: null, pull: 0,
      changeT: 2, yieldT: 0, swerveT: 0, passing: null, still: 0, stuck: 0, tries: 0, hornT: 0, hurt: 0, rest: 0, hazard: false, blink: 0, braking: false, order: 0, parked: false, halt: false, leaveT: 0,
      vx: 0, vy: 0, vz: 0, yawRate: 0, steer: 0, curve: 0, free: Infinity, freeT: 0, reverseT: 0, surface: 'asphalt', think: random() * .12,
    })
    map.roadPose(c.road, c.s, c.t * dir, pose)
    c.heading = pose.heading + (dir < 0 ? Math.PI : 0); c.pitch = pose.pitch * dir; c.roll = 0
    followLane(c, 0)
    return c
  }
  function newCar() {
    const model = fleet.pick(random()), { dims } = models[model], heavy = dims.length > 5.6
    return {
      kind: 'traffic', id: ++serial, model, color: COLORS[Math.floor(random() * COLORS.length)], dims, heavy, wheelbase: dims.wheelbase, maxSteer: .62,
      hl: dims.length / 2, hw: dims.width / 2, height: dims.height, mass: massOf(dims), x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0,
      pace: (heavy ? .8 : .9) + random() * .16, headway: 1.1 + random() * .7, phase: random() * 9, met: false, nearT: -1, spin: 0,
    }
  }
  /** Either way, but far out mostly the way that brings the car nearer: the others would leave again at once. */
  function pickDirection(p, d) {
    const dir = random() < .5 ? 1 : -1
    if (d < 300 || random() < .15) return dir
    map.roadPose(p.road, p.s, 0, pose)
    const v = network.calmSpeed(p.road, dir, p.s) * dir, rx = Math.sin(pose.heading) * v - view.vx, rz = -Math.cos(pose.heading) * v - view.vz
    return rx * (view.x - p.x) + rz * (view.z - p.z) > 0 ? dir : -dir
  }
  const WEIGHT = { highway: 1, road: .75, street: .7, pass: .4 }
  function spawnOne(anywhere) {
    for (let tries = 0; tries < 30; tries++) {
      const p = network.points[Math.floor(random() * network.points.length)], d = Math.hypot(p.x - view.x, p.z - view.z)
      if (d > FAR || d < (anywhere ? 45 : NEAR) || random() > WEIGHT[p.road.type] * (p.road === view.road ? 1 : .38) * (1.15 - d / 900)) continue
      const { road } = p, dir = pickDirection(p, d), lane = road.lanes > 1 && random() < .62 ? 1 : 0, s = map.wrapS(road, p.s + random() * 16 - 8)
      if (network.stops.get(road).some(stop => Math.min(ahead(road, 1, s, stop.s), ahead(road, -1, s, stop.s)) < 34)) continue
      if (!anywhere && !hidden(p.x, p.z, p.y)) continue
      if (clearway?.reserved(road, s)) { if (spawnParked(road, dir, s)) return true; continue }
      const v = network.calmSpeed(road, dir, s) * .85
      if (bodies.some(b => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.mode === 'lane' && b.road === road && (b.dir !== dir || b.lane !== lane) ? 100 : (16 + v * 1.1) ** 2))) continue
      const c = setOnRoad(newCar(), road, dir, lane, s, v)
      cars.push(c); bodies.push(c); fleet.add(c)
      return true
    }
    return false
  }
  /** On the motorcade's way new cars already stand at the roadside. */
  function spawnParked(road, dir, s) {
    if (bodies.some(b => { map.roadPose(road, s, 0, pose); return (b.x - pose.x) ** 2 + (b.z - pose.z) ** 2 < 196 })) return false
    const c = setOnRoad(newCar(), road, dir, road.lanes - 1, s, 0); c.order = clearway.order(c)
    if (c.order !== 1 && cars.filter(o => o.parked).length > 9) return false
    c.t = c.goal = edgeOf(c); c.parked = c.halt = c.hazard = true; followLane(c, 0)
    cars.push(c); bodies.push(c); fleet.add(c)
    return true
  }
  function recycle(c) {
    leaveJunctions(c)
    const i = cars.indexOf(c)
    if (i >= 0) { cars.splice(i, 1) }
  }

  // ---------------------------------------------------------------- junctions
  function leaveJunctions(c) {
    if (c.grants) for (const node of network.nodes) for (let i = node.inside.length - 1; i >= 0; i--) if (node.inside[i].car === c) node.inside.splice(i, 1)
    c.grants = 0; c.granted = false; c.move = null
  }
  const openEnd = new Map()
  /** The turning loop at a dead end must be free of gates and parked aircraft. */
  function canTurnAround(road) {
    const known = openEnd.get(road)
    if (known && time - known.at < 15) return known.ok
    const node = network.nodes.find(item => item.end && item.roads[0].road === road), m = node?.moves[0]
    let ok = !!m
    for (let i = 0; ok && i <= m.n; i += 2) colliders.query(m.xs[i], m.zs[i], 1.3, shape => { if (shape.minY < m.ys[i] + 2 && shape.maxY > m.ys[i] + .1 && colliders.circleHit(shape, m.xs[i], m.zs[i], 1.3, contact)) { ok = false; return true } })
    openEnd.set(road, { at: time, ok })
    return ok
  }
  const contact = { nx: 0, nz: 0, depth: 0 }
  /** Picks where to go at the next junction. same: only moves possible from the present lane. */
  function choose(c, node, same, avoid = null) {
    let total = 0, pick = null
    for (const m of node.moves) {
      if (m.road !== c.road || m.dir !== c.dir || m === avoid || ((same || m.stay) && m.lane !== c.lane)) continue
      const dead = !m.to.road.closed && m.to.road.length < 400 && !m.stay
      if (dead && (c.heavy || !canTurnAround(m.to.road))) continue
      const w = m.kind === 'straight' ? (m.stay && c.road.type === 'highway' ? 6 : 3) : dead ? .5 : 1
      total += w
      if (random() * total < w) pick = m
    }
    return pick
  }
  function mayGo(c, m) {
    const { node } = m, long = c.wait > 20
    if (clearway && (c.order === 1 || (c.order !== 2 && clearway.shut(node)))) return false
    for (const g of node.inside) if (g.car !== c && network.clashes(m, g.move)) return false
    const clear = c.dist / Math.max(c.v, 3.5) + (m.length + c.hl * 2) / Math.max(m.stay ? c.v : m.speed * .8, 3.5) + .8
    if (!long) for (const list of [cars, units]) for (const o of list) {
      if (o === c || !o.move || o.move.node !== node || o.granted || o.mode !== 'lane' || o.v < 1.5 || !network.clashes(m, o.move)) continue
      if ((o.move.rank > m.rank || (o.move.rank === m.rank && m.kind === 'left' && o.move.kind !== 'left')) && o.dist / Math.max(o.v, 4) < clear + .7) return false
    }
    // Keep the exit clear, so nobody waits in the middle of the junction.
    if (c.wait < 12) for (const o of cars) if (o !== c && o.mode === 'lane' && o.road === m.to.road && o.dir === m.to.dir && o.lane === m.to.lane && o.v < 2 && ahead(o.road, o.dir, m.to.s, o.s) < c.hl + o.hl + 3) return false
    // Something stands in the way right now.
    if (!long) for (const o of bodies) {
      if (o === c || (o.x - node.x) ** 2 + (o.z - node.z) ** 2 > 400 || Math.hypot(o.vx, o.vz) > 2) continue
      const os = Math.sin(o.heading), oc = Math.cos(o.heading)
      for (let i = 2; i <= m.n; i += 2) { const dx = m.xs[i] - o.x, dz = m.zs[i] - o.z; if (Math.abs(dx * os - dz * oc) < o.hl + 1 && Math.abs(dx * oc + dz * os) < o.hw + 1) return false }
    }
    // The player and other free bodies: would they cross our path before we are through?
    const sin = Math.sin(c.heading), cos = Math.cos(c.heading)
    for (const o of loose) {
      const dx = o.x - node.x, dz = o.z - node.z, speed = Math.hypot(o.vx, o.vz)
      if (dx * dx + dz * dz > (25 + speed * clear) ** 2 || (speed < .8 && c.wait > 3) || long) continue
      if ((o.x - c.x) * sin - (o.z - c.z) * cos < 0 && o.vx * sin - o.vz * cos > 0) continue
      if (!m.stay && speed > 6) {
        const d = Math.hypot(dx, dz), on = -(dx * o.vx + dz * o.vz) / (d * speed)
        if (d > 14 && on > .8 && (d - 8) / (speed * on) < clear + .8 && node.roads.some(({ road, s }) => { const p = map.roadPose(road, s, 0, pose), side = dx * Math.sin(p.heading) - dz * Math.cos(p.heading); return network.project(road, s + side, o.x, o.z, seen) && Math.abs(seen.lat) < road.halfWidth + 2 })) return false
      }
      for (let t = 0, pace = Math.min(.4, 2.8 / Math.max(speed, .1)); t < clear; t += pace) {
        const x = o.x + o.vx * t, z = o.z + o.vz * t
        for (let i = 0; i <= m.n; i += 3) if ((x - m.xs[i]) ** 2 + (z - m.zs[i]) ** 2 < 11) return false
      }
    }
    return true
  }
  function planJunction(c) {
    if (c.past) { const p = c.past.roads.find(item => item.road === c.road), d = p ? ahead(c.road, c.dir, c.s, p.s) : Infinity; if (d > 40) c.past = null }
    const stop = network.nextStop(c.road, c.dir, c.s, c.past)
    if (!stop) { c.move = null; c.dist = Infinity; return }
    const away = ahead(c.road, c.dir, c.s, stop.s)
    if (c.move && c.move.node !== stop.node && !c.granted) c.move = null
    if (away > 260) { c.dist = Infinity; return }
    if (!c.move) { c.move = choose(c, stop.node, away < 110) || choose(c, stop.node, true); c.wait = 0 }
    const m = c.move
    if (!m) { c.dist = Math.max(0, away - 8 - c.hl); return }
    c.dist = toEnter(c, m)
    if (c.granted) return
    // Came into the junction sideways, after a crash for example: just drive out of it.
    if (c.dist === 0 && away < 12) { c.past = stop.node; c.move = null; c.dist = Infinity; return }
    if (m.lane !== c.lane && c.dist < 18 + c.v * 1.4) { c.move = choose(c, stop.node, true) || m; c.dist = toEnter(c, c.move); return }
    if (c.wait > 13 && c.wait < 13.3) { c.move = choose(c, stop.node, true, m) || m; c.wait = 13.4; return }
    if (m.lane === c.lane && c.dist < c.v * c.v / (2 * 2.3) + c.v * .8 + 9 && mayGo(c, m)) {
      m.node.inside.push({ car: c, move: m, left: c.dist + m.length + c.hl + 1.5 })
      c.granted = true; c.grants++; c.wait = 0
    }
  }
  /** Metres to the point where a move leaves the lane; 0 when just past it. */
  function toEnter(c, m) {
    const d = ahead(c.road, c.dir, c.s, m.enter)
    return d === Infinity || d > c.road.length / 2 && c.road.closed ? 0 : d
  }

  // ---------------------------------------------------------------- looking around
  const seen = { s: 0, lat: 0, heading: 0, y: 0 }
  const front = [0, 0], frontV = [0, 0], back = [0, 0], backV = [0, 0]
  const other = { d: 0, lo: 0, hi: 0, v: 0, vt: 0, half: 0 }
  /** Puts another body in this car's lane coordinates: d ahead, lo..hi across (right positive), v along, half its length. */
  function locate(c, o, look) {
    if (o.mode === 'lane' && o.road === c.road) {
      let d = (o.s - c.s) * c.dir
      if (c.road.closed) { const l = c.road.length; d = ((d % l) + l * 1.5) % l - l / 2 }
      if (d > look || d < -120) return false
      const same = o.dir === c.dir ? 1 : -1, a = o.t * same, b = o.goal * same
      other.d = d; other.lo = Math.min(a, b) - o.hw; other.hi = Math.max(a, b) + o.hw; other.v = o.v * same; other.vt = o.tv * same; other.half = o.hl
      return true
    }
    const dx = o.x - c.x, dz = o.z - c.z
    if (dx * dx + dz * dz > look * look) return false
    const along = dx * Math.sin(c.heading) - dz * Math.cos(c.heading)
    if (along < (o.siren ? -110 : -40) || !network.project(c.road, c.s + along * c.dir, o.x, o.z, seen)) return false
    if (Math.abs(seen.y - o.y) > 3.5) return false
    const h = seen.heading + (c.dir < 0 ? Math.PI : 0), sin = Math.sin(h), cos = Math.cos(h), turn = Math.abs(Math.sin(o.heading - h)), flat = Math.sqrt(Math.max(0, 1 - turn * turn))
    const t = seen.lat * c.dir, wide = turn * o.hl + flat * o.hw
    other.d = (seen.s - c.s) * c.dir; other.v = o.vx * sin - o.vz * cos; other.vt = o.vx * cos + o.vz * sin; other.half = flat * o.hl + turn * o.hw
    other.lo = t - wide + Math.min(0, other.vt * .5); other.hi = t + wide + Math.max(0, other.vt * .5)
    return true
  }
  /** Finds who to keep a distance from, and how much room each lane has. */
  function lookAhead(c) {
    const { v } = c, look = clamp(v * v / 5 + v * 1.6 + 14, 28, 200), two = c.road.lanes > 1, turning = c.move && !c.move.stay
    const shift = c.goal - c.t, across = sideSpeed(c)
    const pad = c.passing || c.swerveT > 0 ? .22 : .32
    let worst = 0
    c.gap = Infinity; c.lead = null; c.leadV = 0
    front[0] = front[1] = back[0] = back[1] = 300; frontV[0] = frontV[1] = 40; backV[0] = backV[1] = 0
    for (const o of bodies) {
      if (o === c || !locate(c, o, look)) continue
      const gap = other.d - c.hl - other.half
      if (o.siren && !o.rails && other.d < 12 && other.d > -110 && Math.abs(other.lo + other.hi) < 26 && other.v > Math.max(5, v - 3)) c.yieldT = 2.5
      if (two) for (let lane = 0; lane < 2; lane++) {
        const at = laneT(c.road, lane)
        if (other.hi < at - c.hw - .4 || other.lo > at + c.hw + .4) continue
        if (other.d > 0) { if (gap < front[lane]) { front[lane] = gap; frontV[lane] = other.v } } else { const g = -other.d - c.hl - other.half; if (g < back[lane]) { back[lane] = g; backV[lane] = other.v } }
      }
      if (other.d <= 0 || (turning && other.d > c.dist + 9)) continue
      // While moving across, only what cannot be cleared in time counts as being in the way.
      const need = shift > .25 ? other.hi + c.hw + pad - c.t : shift < -.25 ? c.t - other.lo + c.hw + pad : 0
      const settle = need <= 0 || gap > (c.passing ? passRoom(need) : Math.max(2.1 * Math.sqrt(6 * need), v * (need / Math.max(across, .3) + .5))), lo = (settle ? c.goal : Math.min(c.t, c.goal)) - c.hw - pad, hi = (settle ? c.goal : Math.max(c.t, c.goal)) + c.hw + pad
      if (other.hi < lo || other.lo > hi) continue
      // Two drivers nose to nose will never move by themselves either.
      const facing = c.stuck > 3 && Math.cos(o.heading - c.heading) < -.5
      const still = Math.abs(other.v) < .7 && (facing || (o.mode !== 'lane' && o.mode !== 'turn')), rest = still ? 8 : o.kind === 'person' ? 4 : 2.4
      const risk = (rest + Math.max(0, v * c.headway + v * (v - other.v) / 4.8)) / Math.max(gap, .1)
      if (risk > worst) { worst = risk; c.gap = gap; c.leadV = other.v; c.lead = o; c.leadStill = still; c.leadRest = rest; c.leadT = (other.lo + other.hi) / 2 + other.vt * .3; c.leadHalf = (other.hi - other.lo) / 2 }
    }
  }
  /** The same along a turn: walks the curve and the first metres of the road behind it. */
  function lookAlong(c) {
    const m = c.move, reach = c.u + c.hl + 9
    c.gap = Infinity; c.lead = null; c.leadV = 0; c.leadStill = false; c.leadRest = 2
    for (const o of bodies) {
      if (o === c || Math.abs(o.y - c.y) > 3 || (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 900) continue
      const os = Math.sin(o.heading), oc = Math.cos(o.heading), pad = c.hw + .25
      for (let d = c.u + c.hl * .8; d < reach; d += 1.2) {
        let x, z, h
        if (d <= m.length) { const i = Math.min(m.n, Math.round(d / m.step)); x = m.xs[i]; z = m.zs[i]; h = m.hs[i] } else {
          map.roadPose(m.to.road, m.to.s + (d - m.length) * m.to.dir, laneT(m.to.road, m.to.lane) * m.to.dir, pose); x = pose.x; z = pose.z; h = pose.heading + (m.to.dir < 0 ? Math.PI : 0)
        }
        const dx = x - o.x, dz = z - o.z
        if (Math.abs(dx * os - dz * oc) < o.hl + pad * .8 && Math.abs(dx * oc + dz * os) < o.hw + pad) {
          const gap = d - c.u - c.hl
          if (gap < c.gap) { c.gap = gap; c.lead = o; c.leadV = o.vx * Math.sin(h) - o.vz * Math.cos(h); c.leadStill = Math.hypot(o.vx, o.vz) < .7 && o.mode !== 'lane' && o.mode !== 'turn' }
          break
        }
      }
    }
  }
  /** Metres a slow car needs to move this far sideways. */
  const passRoom = across => across / .55 + 1.2
  const spans = []
  /** Looks for a way round something that is not going to move. */
  function findPass(c) {
    spans.length = 0
    let end = 0
    for (const o of bodies) if (o !== c && (o === c.lead || (o.mode !== 'lane' && o.mode !== 'turn')) && Math.hypot(o.vx, o.vz) < .8 && locate(c, o, 45) && other.d > 0) { spans.push(other.lo, other.hi); if (other.d + other.half > end && other.d < c.gap + 22) end = other.d + other.half }
    if (!spans.length) return false
    const edge = c.road.halfWidth - c.hw, home = laneT(c.road, c.lane), options = [home]
    for (let i = 0; i < spans.length; i += 2) options.push(spans[i] - c.hw - .55, spans[i + 1] + c.hw + .55)
    options.sort((a, b) => Math.abs(a - home) + (a < 0 ? 2 : 0) - Math.abs(b - home) - (b < 0 ? 2 : 0))
    const gone = end + c.hl + 5
    if (c.dist < gone + 6) return false
    for (const t of options) {
      if (t > edge + .9 || t < -edge) continue
      let ok = true
      for (let i = 0; ok && i < spans.length; i += 2) if (spans[i + 1] > t - c.hw - .3 && spans[i] < t + c.hw + .3) ok = false
      if (!ok || c.gap < passRoom(Math.abs(t - c.t)) + .8) continue
      for (const o of bodies) {
        if (o === c || !locate(c, o, 170) || other.hi < Math.min(t, c.t) - c.hw - .4 || other.lo > Math.max(t, c.t) + c.hw + .4) continue
        // Oncoming cars must not arrive before we are back; faster ones behind go first.
        if (other.v < -.8 && other.d > -4 && other.d < gone + 8 - other.v * (gone / 5 + 1.5)) ok = false
        if (other.d <= 0 && other.d > -c.hl - other.half - 5 - Math.max(0, other.v - c.v) * 3 && other.v > .5) ok = false
      }
      if (ok) { c.passing = { t, left: gone }; return true }
    }
    return false
  }

  function changeLane(c) {
    const { road, lane, v } = c, side = 1 - lane, m = c.move
    let want = -1
    if (m && m.lane !== lane && c.dist < 240) want = m.lane
    else if (c.yieldT > 0 && lane === 0) want = 1
    else if (c.changeT > 0 || (m && !m.stay && c.dist < 240)) return
    else if (front[lane] < 25 + v * 1.5 && frontV[lane] < c.cruise - 2.5 && (front[side] > front[lane] + 18 || frontV[side] > frontV[lane] + 3)) want = side
    else if (lane === 0 && front[1] > 60 + v && back[1] > 25) want = 1
    if (want < 0 || v < 3) return
    if (front[want] < 6 + Math.max(0, v - frontV[want]) * 2.4 + v * .25 || back[want] < 6 + Math.max(0, backV[want] - v) * 2.6 + v * .2) return
    if (c.granted && m?.stay && c.dist < 40) return
    c.lane = want; c.changeT = 4 + random() * 4; c.blink = want === 1 ? 1 : -1
    c.goal = laneT(road, want)
    if (m && m.lane !== want && !c.granted) c.move = null
  }

  function honk(c) {
    if (c.hornT > 0) return
    c.hornT = 3 + random() * 4
    emit('horn', { x: c.x, z: c.z })
  }

  /** Where a car stands that has pulled over: half on the verge where that is open, otherwise along the kerb or the rail. */
  function edgeOf(c) {
    const { road, dir } = c, tight = road.halfWidth - c.hw - .06
    for (const on of [-.6, .6]) {
      const p = map.roadPose(road, c.s + on * c.hl, (road.halfWidth + .5) * dir, pose)
      if (map.groundAt(p.x, p.z, verge).surface !== 'gravel') return tight
      let hit = false
      colliders.query(p.x, p.z, .5, shape => { if (shape.minY < p.y + 1.5 && shape.maxY > p.y + .1 && colliders.circleHit(shape, p.x, p.z, .5, contact)) { hit = true; return true } })
      if (hit) return tight
    }
    return tight + .85
  }
  const verge = {}
  /** Makes room for the motorcade: over to the edge, and there it stops. order 2: out of the junction first. */
  function pullOver(c) {
    const last = c.road.lanes - 1
    if (!c.parked) { c.parked = true; c.leaveT = .3 + random() * 1.6; c.passing = null }
    if (c.lane !== last) {
      if (front[last] > 5 && back[last] > 5 + Math.max(0, backV[last] - c.v) * 1.5) { c.lane = last; if (!c.granted) c.move = null } else { c.cruise = Math.min(c.cruise, 11); return }
    }
    if (c.v > .2 || c.edge === undefined) c.edge = edgeOf(c)
    if (c.swerveT <= 0) c.goal = c.edge
    const there = Math.abs(c.goal - c.t) < .3
    c.blink = 0; c.hazard = true; c.changeT = 2
    // The first of a row drives on until the ones behind it have left the lane too.
    const room = !there || !cars.some(o => o !== c && o.mode === 'lane' && o.road === c.road && o.dir === c.dir && !o.halt && Math.abs(o.t - c.edge) > .5 && ahead(c.road, -c.dir, c.s, o.s) < 13 + c.hl + o.hl)
    c.leadRest = Math.min(c.leadRest, .7)
    c.halt = c.order === 1 && there && room; c.cruise = Math.min(c.cruise, c.halt ? 0 : c.order === 2 ? 11 : 8)
  }
  function carryOn(c, dt) {
    if ((c.leaveT -= dt) > 0) { c.cruise = 0; c.goal = c.edge ?? c.t; return } // Not everybody at once.
    c.parked = c.halt = c.hazard = false; c.edge = undefined; c.changeT = 2; c.still = c.stuck = 0
  }

  /** Decisions, about eight times a second. */
  function think(c, dt) {
    c.changeT -= dt; c.yieldT -= dt; c.hornT -= dt
    c.order = clearway && c.kind === 'traffic' ? clearway.order(c) : 0
    if (c.mode === 'turn') { lookAlong(c); c.cruise = c.move.speed; blocked(c, dt); return }
    planJunction(c)
    lookAhead(c)
    const { road, dir, v } = c, m = c.move
    c.blink = m && !m.stay && c.dist < 70 && (m.kind === 'left' || m.kind === 'right') ? (m.kind === 'left' ? -1 : 1) : c.changeT > 3 && road.lanes > 1 && Math.abs(c.goal - c.t) > .5 ? c.blink : 0
    c.cruise = Math.min(network.calmSpeed(road, dir, c.s) * c.pace * (road.lanes > 1 ? (c.lane ? .95 : 1.12) : 1), c.heavy ? 23 : 40)
    if (c.yieldT > 0) c.cruise *= c.siren ? 1 : .45
    if (c.passing) c.cruise = Math.min(c.cruise, 6.5)
    if (road.lanes > 1 && !c.passing && c.swerveT <= 0) changeLane(c)
    c.goal = laneT(road, c.lane) + Math.sin(time * .3 + c.phase) * .1
    if (c.yieldT > 0 && c.lane === road.lanes - 1) c.goal = road.halfWidth - c.hw - .1
    if (c.passing) c.goal = c.passing.t

    // Something is coming straight at us, or stopped too close: brake, hoot and swerve to the freer side.
    const closing = v - c.leadV
    if (c.lead && v > 4 && closing > 5 && c.gap / closing < (c.leadV < -3 ? 2.3 : 1.5) && (c.lead.mode !== 'lane' || c.leadV < -3)) {
      const edge = road.halfWidth - c.hw + .7, right = c.leadT + c.leadHalf + c.hw + .7, left = c.leadT - c.leadHalf - c.hw - .7
      if (c.swerveT <= 0) c.swerveTo = right < edge && (c.leadT < c.t + .3 || left < -edge) ? right : left > -edge ? left : edge
      if (c.swerveT <= 0) honk(c)
      c.swerveT = .9
    }
    if (c.swerveT > 0) c.goal = clamp(c.swerveTo, -road.halfWidth + c.hw, road.halfWidth - c.hw + .7)
    if (c.order) pullOver(c); else if (c.parked) carryOn(c, dt)
    blocked(c, dt)
    if (!c.granted && m && c.v < .5 && c.dist < 14) c.wait += dt
  }
  /** Patience runs out: hoot, go round, and in the end turn round. */
  function blocked(c, dt) {
    c.stuck = c.v < .4 ? c.stuck + dt : 0
    if (c.parked || c.lead?.kind === 'post' || (c.move && clearway?.shut(c.move.node))) { c.still = 0; return } // Told to wait.
    if (!c.lead || !c.leadStill || c.gap > 24) { c.still = Math.max(0, c.still - dt); return }
    if (c.v < 3) c.still += dt
    if (c.still > 2 && c.v < .5 && !c.passing && c.lead.kind !== 'traffic' && c.lead.kind !== 'police') honk(c)
    if (c.mode === 'lane' && c.still > 1.1 && !c.passing && findPass(c)) { c.still = 0; return }
    if (c.still > (c.gap < 7 ? 4 : 9)) { c.tries++; c.still = 0; goFree(c, c.tries > 2 ? -c.dir : c.dir) }
  }

  // ---------------------------------------------------------------- moving
  function speedUp(c, dt) {
    const { v } = c, top = Math.max(.5, c.cruise)
    let a = v > top ? Math.max(-3.2, -PULL * ((v / top) ** 3 - 1)) : PULL * (1 - (v / top) ** 4)
    const follow = (gap, lead, rest) => { const need = rest + Math.max(0, v * c.headway + v * (v - lead) / (2 * Math.sqrt(PULL * SLOW))), r = need / Math.max(gap, .15); return PULL * r * r }
    let drag = 0
    if (c.lead) { c.gap += (c.leadV - v) * dt; drag = follow(c.gap, c.leadV, c.leadRest) }
    if (c.mode === 'lane') {
      c.dist -= v * dt
      if (c.move ? !c.granted : c.dist < 200) {
        const line = c.dist - (c.move ? Math.max(0, c.hl - 2.2) : 0)
        drag = Math.max(drag, line < .4 ? HARD : v * v / (2 * line) > 1.2 || line < 12 ? follow(line, 0, .5) : 0)
      }
      if (c.move && !c.move.stay) { const limit = Math.sqrt(c.move.speed ** 2 + 3.8 * Math.max(0, c.dist)); if (v > limit) a = Math.min(a, -3 * (v / limit - 1) * 6 - .5) }
    }
    if (c.halt) a = -3.6
    a = clamp(a - drag, -HARD, PULL)
    c.pull = a; c.v = Math.max(0, v + a * dt)
    if (c.v < .05 && a <= 0) c.v = 0
    c.braking = a < -1 || (c.v < .3 && a <= .2)
  }
  const sideSpeed = c => c.swerveT > 0 ? Math.min(5.5, .42 * c.v) : c.passing ? Math.min(2.4, .6 * c.v) : c.parked ? Math.min(2.6, .58 * c.v) : Math.min(1.7, .3 * c.v)
  function followLane(c, dt) {
    const { road, dir } = c
    const swerving = c.swerveT > 0, pass = c.passing, k = swerving ? 3.2 : pass ? 1.5 : 1, most = sideSpeed(c)
    c.swerveT -= dt
    const push = (swerving ? 11 : pass || c.parked ? 5 : 1.8) * dt
    c.tv = clamp(c.tv + clamp(clamp((c.goal - c.t) * k, -most, most) - c.tv, -push, push), -.62 * c.v, .62 * c.v)
    c.t += c.tv * dt
    map.roadPose(road, c.s, c.t * dir, pose)
    c.s = map.wrapS(road, c.s + dir * c.v * dt / Math.max(.5, 1 - pose.curvature * c.t * dir))
    if (pass && (pass.left -= c.v * dt) < 0) c.passing = null
    map.roadPose(road, c.s, c.t * dir, pose)
    c.skew += ((c.v > .3 ? Math.atan2(c.tv, c.v) : c.skew) - c.skew) * Math.min(1, c.v * dt * .9)
    setPose(c, pose.x, pose.y, pose.z, pose.heading + (dir < 0 ? Math.PI : 0) + c.skew, pose.pitch * dir, dt)
  }
  function followTurn(c, dt) {
    const m = c.move
    c.u += c.v * dt; c.off *= Math.max(0, 1 - c.v * dt * .25)
    if (c.u >= m.length) {
      const over = c.u - m.length
      c.mode = 'lane'; c.road = m.to.road; c.dir = m.to.dir; c.lane = m.to.lane; c.s = map.wrapS(c.road, m.to.s + over * c.dir)
      c.t = laneT(c.road, c.lane) + c.off; c.goal = laneT(c.road, c.lane); c.tv = 0; c.skew = 0; c.move = null; c.granted = false; c.past = m.node; c.dist = Infinity; c.changeT = 3; c.think = 0
      c.cruise = network.calmSpeed(c.road, c.dir, c.s) * c.pace
      followLane(c, 0); return
    }
    const f = c.u / m.step, i = Math.min(m.n - 1, Math.floor(f)), k = f - i, h = m.hs[i] + wrapAngle(m.hs[i + 1] - m.hs[i]) * k
    setPose(c, m.xs[i] + (m.xs[i + 1] - m.xs[i]) * k + Math.cos(h) * c.off, m.ys[i] + (m.ys[i + 1] - m.ys[i]) * k, m.zs[i] + (m.zs[i + 1] - m.zs[i]) * k + Math.sin(h) * c.off, h, Math.atan2(m.ys[i + 1] - m.ys[i], m.step), dt)
  }
  function setPose(c, x, y, z, heading, pitch, dt) {
    const turn = wrapAngle(heading - c.heading)
    c.vx = Math.sin(heading) * c.v; c.vz = -Math.cos(heading) * c.v; c.vy = 0; c.speed = c.v
    if (dt > 0) c.yawRate += (turn / dt - c.yawRate) * Math.min(1, dt * 10)
    c.x = x; c.y = y; c.z = z; c.heading = heading
    c.pitch += (pitch - c.pitch) * Math.min(1, dt * 7)
    c.steer += (clamp(Math.atan(c.yawRate * c.wheelbase / Math.max(c.v, 1.5)), -.6, .6) - c.steer) * Math.min(1, dt * 9)
  }
  function drive(c, dt) {
    if ((c.think -= dt) <= 0) { const far = (c.x - view.x) ** 2 + (c.z - view.z) ** 2 > 40000; const step = far ? .16 : .08; think(c, step - c.think); c.think = step }
    if (c.mode === 'free') return
    speedUp(c, dt)
    if (c.mode === 'turn') followTurn(c, dt)
    else {
      if (c.granted && c.move && c.dist <= 0) {
        if (c.move.stay) { c.past = c.move.node; c.move = null; c.granted = false; c.dist = Infinity } else {
          c.mode = 'turn'; c.u = -c.dist; c.off = c.t - laneT(c.road, c.lane); c.passing = null; c.swerveT = 0; c.think = 0
          followTurn(c, 0); return
        }
      }
      followLane(c, dt)
    }
  }

  // ---------------------------------------------------------------- crashes
  /** A rail car becomes a free body. speed: how hard it was hit, m/s. */
  function knock(c, speed) {
    if (c.mode === 'lane' || c.mode === 'turn') { leaveJunctions(c); c.groundY = c.y; c.vy = 0; c.passing = null; c.swerveT = 0; c.hurt = 0; c.parked = c.halt = false }
    if (c.mode !== 'crash') { c.mode = 'crash'; c.rest = 0 }
    c.hurt = Math.max(c.hurt, speed); c.braking = true; c.blink = 0; c.lead = null
    if (c.hurt > 3) c.hazard = true
    if (speed > 1) c.rest = 0
    c.patience = c.hurt < 3 ? 1.3 : c.hurt < 9 ? 6 + random() * 4 : 14 + random() * 8
  }
  function slide(c, dt) {
    moveBody(c, dt, map, { want: 0, brake: 4.6, grip: 7.6, locked: true })
    hitWalls(c)
    c.v = Math.hypot(c.vx, c.vz)
    if (c.v < .35 && Math.abs(c.yawRate) < .1) c.rest += dt
    if (c.rest > c.patience) { if (!goFree(c)) c.rest = c.patience - 6 }
  }
  function hitWalls(c) {
    const wall = colliders.bodyContact(c)
    if (!wall) return
    const speed = resolveContact(c, null, wall)
    if (speed > 1.5) emit('impact', { x: wall.px, y: c.y + .5, z: wall.pz, speed, nx: wall.nx, nz: wall.nz, kind: 'static', body: c, other: null })
  }
  /** Drives itself back to a lane. False when there is no road near. */
  function goFree(c, dir) {
    const near = map.nearestRoad(c.x, c.z, 45, isTraffic)
    if (!near || c.surface === 'water') return false
    leaveJunctions(c)
    c.mode = 'free'; c.road = near.road; c.s = near.s; c.dir = dir ?? (Math.cos(c.heading - near.heading) >= 0 ? 1 : -1)
    const t = near.lateral * c.dir
    c.lane = c.road.lanes > 1 && t > laneT(c.road, 0) + 1 ? 1 : 0
    c.freeT = 0; c.think = 0; c.reverseT = 0; c.held = 0; c.curve = 0; c.passing = null; c.swerveT = 0; c.groundY = c.y; c.lead = null
    return true
  }
  function wander(c, dt) {
    c.freeT += dt; c.reverseT -= dt
    const lane = laneT(c.road, c.lane) * c.dir
    if ((c.think -= dt) <= 0) {
      c.think = .1
      if (!network.project(c.road, c.s, c.x, c.z, seen)) { if (!goFree(c)) { knock(c, 0); return } } else {
        c.s = map.wrapS(c.road, seen.s)
        const off = seen.lat - lane, turn = wrapAngle(c.heading - seen.heading - (c.dir < 0 ? Math.PI : 0))
        if (Math.abs(off) < .8 && Math.abs(turn) < .2 && c.speed > 1.5) {
          const { hurt } = c, x = c.speed
          Object.assign(c, { mode: 'lane', t: seen.lat * c.dir, goal: lane * c.dir, tv: Math.sin(turn) * x, skew: turn, v: x, hazard: false, still: 0, stuck: 0, move: null, granted: false, past: null, dist: Infinity, cruise: 8, changeT: 3, hurt: hurt * .5, think: 0 })
          return
        }
        map.roadPose(c.road, c.s + c.dir * clamp(7 + Math.abs(off) * 1.1, 8, 17), lane, pose)
        planSteer(c, pose.x, pose.z, { map, colliders, bodies, grip: 7, stray: .5, pad: .75 })
      }
    }
    let want = Math.min(6.5, Math.sqrt(Math.max(0, 7 * (c.free - c.hl - 1.3))))
    if (Math.abs(c.speed) < .35 && c.reverseT <= 0) c.held += dt
    if (c.held > 1) { c.held = 0; c.reverseT = 1.7 }
    // Let passing traffic go first, unless it never ends.
    if (Math.abs(c.speed) < 1 && c.reverseT <= 0 && c.freeT < 12 && someoneComing(c)) { want = 0; c.held = 0 }
    if (c.reverseT > 0) { want = roomBehind(c) ? -2.8 : 0; const k = c.curve; c.curve = -k; steerBody(c, dt); c.curve = k } else steerBody(c, dt)
    c.hazard = c.freeT < 2 && c.hurt > 3; c.braking = want < c.speed - .5 && c.reverseT <= 0; c.reversing = want < 0
    moveBody(c, dt, map, { want, power: 2.6, brake: 7, grip: 9 })
    hitWalls(c)
    c.v = Math.abs(c.speed); c.stuck = c.v < .4 ? c.stuck + dt : 0
  }
  function someoneComing(c) {
    for (const o of bodies) {
      const v = Math.hypot(o.vx, o.vz)
      if (o === c || v < 4) continue
      const dx = c.x - o.x, dz = c.z - o.z, along = (dx * o.vx + dz * o.vz) / v
      if (along > 0 && along < v * 3 + 8 && Math.abs(dx * o.vz - dz * o.vx) / v < 5.5 && Math.abs(c.y - o.y) < 5) return true
    }
    return false
  }
  function roomBehind(c) {
    const x = c.x - Math.sin(c.heading) * (c.hl + 1.6), z = c.z + Math.cos(c.heading) * (c.hl + 1.6)
    for (const o of bodies) if (o !== c && (o.x - x) ** 2 + (o.z - z) ** 2 < (o.hl + .6) ** 2 && Math.abs(o.y - c.y) < 3) return false
    return true
  }

  /** Contact of a car with another body. Fast pairs are also tested on the way, so they cannot pass through each other. */
  function collide(c, o, dt) {
    const far = c.hl + o.hl + 1, rx = c.vx - o.vx, rz = c.vz - o.vz, travel = Math.hypot(rx, rz) * dt, dx = c.x - o.x, dz = c.z - o.z
    if (dx * dx + dz * dz > (far + travel) ** 2) return 0
    const steps = Math.ceil(travel / 1.2) || 1
    for (let k = steps - 1; k >= 0; k--) {
      const back = dt * k / steps, cx = c.x, cz = c.z, ox = o.x, oz = o.z
      c.x -= c.vx * back; c.z -= c.vz * back; o.x -= o.vx * back; o.z -= o.vz * back
      const hit = bodyOverlap(o, c)
      if (!hit) { c.x = cx; c.z = cz; o.x = ox; o.z = oz; continue }
      const speed = resolveContact(o, c, hit)
      if (speed > .8) emit('impact', { x: hit.px, y: c.y + .55, z: hit.pz, speed, nx: hit.nx, nz: hit.nz, kind: 'vehicle', body: o, other: c })
      return Math.max(speed, .01)
    }
    return 0
  }
  function crashes(dt, player) {
    const p = view.body
    for (const c of cars) {
      const dx = c.x - view.x, dz = c.z - view.z, d2 = dx * dx + dz * dz
      if (p && d2 < 400 && Math.abs(c.y - p.y) < 3) {
        const speed = collide(c, p, dt)
        if (speed) { knock(c, speed); c.nearT = -1; c.met = true; if (speed > 1) hits.push({ speed, car: c }) }
        // A near miss counts once the car is safely past.
        const rx = c.vx - p.vx, rz = c.vz - p.vz, rel = Math.hypot(rx, rz)
        if (!c.met && player.mode === 'car' && player.speed > 12 && rel > 11) {
          const side = Math.abs(dx * rz - dz * rx) / rel - c.hw - p.hw, along = Math.abs(dx * rx + dz * rz) / rel
          if (along < c.hl + p.hl && side < 1.25) { c.met = true; c.nearT = .35; c.nearV = rel; c.headOn = c.vx * p.vx + c.vz * p.vz < 0 }
        }
      } else if (!p && player.mode === 'foot' && d2 < 60 && Math.abs(c.y - walker.y) < 2 && c.v > 0 && bodyOverlap(c, walker)) { c.v = 0; c.vx = c.vz = 0; honk(c) }
      if (c.nearT > 0 && (c.nearT -= dt) <= 0) emit('nearMiss', { speed: c.nearV, headOn: c.headOn, x: c.x, z: c.z })
      if (player.parked && d2 < 90000) for (const o of player.parked) { const speed = collide(c, o, dt); if (speed) knock(c, speed) }
      if (c.mode === 'crash' || c.mode === 'free') for (const o of cars) {
        if (o === c || (o.mode !== 'lane' && o.mode !== 'turn' && o.id < c.id)) continue
        const speed = collide(c, o, dt)
        if (speed) { knock(o, speed); if (speed > 1.5 || c.mode === 'crash') knock(c, speed) }
      }
    }
  }

  // ---------------------------------------------------------------- every frame
  function look(player) {
    const { body } = player
    view.x = player.x; view.y = player.y; view.z = player.z; view.speed = player.speed; view.vx = player.vx || 0; view.vz = player.vz || 0; view.body = body || null
    const v = Math.hypot(player.vx || 0, player.vz || 0)
    if (v > 3) { view.fx = player.vx / v; view.fz = player.vz / v } else if (body) { view.fx = Math.sin(body.heading); view.fz = -Math.cos(body.heading) } else view.fx = view.fz = 0
    bodies.length = loose.length = 0
    if (body) loose.push(body)
    else { walker.x = player.x; walker.y = player.y; walker.z = player.z; walker.vx = player.vx || 0; walker.vz = player.vz || 0; loose.push(walker) }
    if (player.parked) for (const o of player.parked) loose.push(o)
    for (const o of loose) bodies.push(o)
    for (const list of [cars, units]) for (const c of list) { bodies.push(c); if (c.mode !== 'lane' && c.mode !== 'turn') loose.push(c) }
  }
  function tidy(dt) {
    if ((spawnClock -= dt) > 0) return
    spawnClock = .2
    view.road = map.nearestRoad(view.x, view.z, 80, isTraffic)?.road || null // Most of the traffic belongs where the player is.
    let roadLength = 0
    for (const p of network.points) if ((p.x - view.x) ** 2 + (p.z - view.z) ** 2 < FAR * FAR) roadLength += 20 * p.road.lanes
    const room = Math.min(target, Math.round(roadLength / 60))
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], d = Math.hypot(c.x - view.x, c.z - view.z), behind = (c.x - view.x) * view.fx + (c.z - view.z) * view.fz < 0
      const useless = (c.stuck > 14 && !c.parked) || (c.mode === 'crash' && c.rest > 5) || c.freeT > 30 && c.mode === 'free' || c.surface === 'water' || cars.length > room
      if (d > FAR + 60 || (behind && view.speed > 20 && d > 380) || (useless && hidden(c.x, c.z, c.y))) recycle(c)
    }
    if (fresh) { fresh = false; for (let i = 0; i < room * 3 && cars.length < room; i++) spawnOne(true) } else if (cars.length < room) spawnOne(false)
  }
  function update(dt, player, night = 0) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1); time += dt
    hits.length = 0
    look(player); tidy(dt)
    for (const list of [cars, units]) for (const c of list) {
      if (list === units && !c.rails) continue
      if (c.mode === 'crash') slide(c, dt)
      else if (c.mode === 'free') wander(c, dt)
      else drive(c, dt)
    }
    for (const node of network.nodes) for (let i = node.inside.length - 1; i >= 0; i--) {
      const g = node.inside[i]
      if ((g.left -= g.car.v * dt) < 0) { node.inside.splice(i, 1); g.car.grants-- }
    }
    crashes(dt, player)
    fleet.update(dt, cars, view, night)
  }
  /** Police: hand a unit over to the everyday driver (it finds a lane by itself), or take it back. */
  function adopt(c, road, dir, lane, s, v = 0) {
    c.rails = true; c.pace ??= 1; c.headway ??= 1.3; c.phase ??= random() * 9
    if (road) setOnRoad(c, road, dir, lane, s, v)
    else { setIdle(c); if (!goFree(c)) { c.rails = false; return false } }
    return true
  }
  function setIdle(c) { Object.assign(c, { move: null, granted: false, past: null, grants: c.grants || 0, tv: 0, off: 0, goal: 0, order: 0, parked: false, halt: false, leaveT: 0, changeT: 2, yieldT: 0, swerveT: 0, passing: null, still: 0, stuck: 0, tries: 0, hornT: 0, hurt: 0, rest: 0, hazard: false, blink: 0, wait: 0, leadRest: 2 }) }
  function release(c) { leaveJunctions(c); c.rails = false; c.mode = 'free'; c.groundY = c.y; c.speed = c.v ?? 0; c.curve = 0; c.blink = 0; c.hazard = false }
  function reset() { for (const c of [...cars]) recycle(c); fresh = true; spawnClock = 0 }
  return {
    cars, update, reset, network,
    /** Police cars and other extra vehicles: push bodies here (and take them out again). Traffic brakes for them, goes round
     *  them, and pulls over when body.siren is true. While body.rails is true traffic also drives them (see adopt). */
    units,
    /** Everything solid that moves, rebuilt by each update: cars, units, the player (or a walker) and parked vehicles. */
    bodies,
    /** The player's crashes with traffic during the last update: [{ speed, car }]. */
    hits,
    /** adopt(unit, road, dir, lane, s, v) puts a unit on a lane as ordinary traffic; adopt(unit) lets it find the way to a lane
     *  from where it stands (false: no road near). release(unit) hands the driving back to the caller. */
    adopt, release,
    /** collide(a, b, dt): contact of two bodies, resolved and announced as an impact; returns the closing speed or 0.
     *  knock(car, speed): turns a traffic car into a sliding wreck, call it after a collide with a car from the list. */
    collide, knock, hitWalls, roomBehind,
    /** hidden(x, z, y): the player cannot notice something appearing there. landBlocks(x1, y1, z1, x2, y2, z2): a hill between. */
    hidden, landBlocks,
    /** For demos and tests: puts a car at an exact place. */
    place(road, dir, lane, s, v = 0) { const c = setOnRoad(newCar(), map.roadById[road], dir, lane, s, v); cars.push(c); fleet.add(c); fresh = false; return c },
    /** A bare body to push into units, for demos and tests. */
    newUnit: () => ({ kind: 'police', mode: 'free', siren: true, x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, yawRate: 0, hl: 2.4, hw: .95, height: 1.5, mass: 1700, wheelbase: 2.8, maxSteer: .62 }),
    /** The motorcade's road: { order(car), shut(node), reserved(road, s) }, or null. See clearway.js. */
    setClearway(next) { clearway = next },
    setQuality(q) { target = COUNTS[q] ?? target },
    destroy() { for (const c of [...cars]) recycle(c); fleet.destroy() },
  }
}
