import { AIR_BASE, AREAS, BEACH_GARAGES, CITY_GARAGES, PLACES, ROADS, STATE_GARAGE } from '../core/mapData.js'
import { clamp, lerp, smoothstep, wrapAngle } from '../core/noise.js'
import { ahead, createNetwork } from './network.js'

const STEP = 3
const heading = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const direction = dir => dir < 0 ? Math.PI : 0
const hold = { throttle: 0, brake: 0, steer: 0, handbrake: true, boost: false }
const garages = [...CITY_GARAGES, ...BEACH_GARAGES]
const pavedStops = new Set(['home', 'airport', 'home-airfield', STATE_GARAGE.id, ...garages.map(g => g.id)])

function destinations() {
  const area = id => AREAS.find(p => p.id === id)
  const forecourt = area('forecourt'), apron = area('home-apron'), gate = area('airport-gate')
  const lookout = ROADS.find(road => road.id === 'highway').points[13]
  return [
    { id: 'home', name: 'Home', x: forecourt.x, z: forecourt.z },
    { id: 'town', name: 'Town centre', ...coords(PLACES.find(p => p.id === 'town')) },
    ...garages.map(g => ({
      id: g.id, name: g.name, x: g.x + Math.sin(g.opensToward) * 10, z: g.z - Math.cos(g.opensToward) * 10,
    })),
    { ...PLACES.find(p => p.id === 'amara') },
    { id: 'capital', name: 'Government House', ...coords(PLACES.find(p => p.id === 'capital')) },
    { id: STATE_GARAGE.id, name: STATE_GARAGE.name, x: STATE_GARAGE.x + 16, z: STATE_GARAGE.z },
    { id: 'airport', name: 'Commercial airport', x: gate.x, z: area('apron').z - 18 },
    { id: 'base', name: AIR_BASE.name, x: -1540, z: AIR_BASE.gate.z },
    { id: 'lookout', name: 'Highway lookout', x: lookout[0], z: lookout[1] },
    { id: 'lake', name: 'Mirror Lake', ...coords(PLACES.find(p => p.id === 'lake')) },
    { id: 'home-airfield', name: 'Your airfield', x: apron.x - apron.hx + 20, z: apron.z },
  ]
}

const coords = ({ x, z }) => ({ x, z })

function cubic(a, b, reach = .35) {
  const d = distance(a, b), r = d * reach, count = Math.max(2, Math.ceil(d / 1.3))
  const x1 = a.x + Math.sin(a.heading) * r, z1 = a.z - Math.cos(a.heading) * r
  const x2 = b.x - Math.sin(b.heading) * r, z2 = b.z + Math.cos(b.heading) * r
  const result = [a]
  for (let i = 1; i < count; i++) {
    const t = i / count, u = 1 - t
    result.push({ x: u ** 3 * a.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * b.x,
      z: u ** 3 * a.z + 3 * u * u * t * z1 + 3 * u * t * t * z2 + t ** 3 * b.z })
  }
  result.push(b)
  return result
}

export function createAutopilot({ map, network = createNetwork(map), colliders }) {
  const places = destinations(), route = []
  const state = { on: false, name: '', left: 0, arrived: false }
  const input = { ...hold }, roadPose = {}, ground = {}, probe = {}, aim = {}
  let cursor = 0, progress = 0, jam = 0, close = 0, backing = 0, passing = 0, side = 0, goal = null
  const pose = (road, s, dir, lane = 0) => {
    const p = map.roadPose(road, s, map.laneOffset(road, lane, dir))
    return { ...p, heading: p.heading + direction(dir), road, s, dir, lane }
  }

  function clear(points, body, paved = false) {
    let lastY
    Object.assign(probe, { hl: body.hl + .15, hw: body.hw + .15, height: body.height })
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      map.groundAt(p.x, p.z, ground)
      if (ground.surface === 'water' || (paved && ['grass', 'sand'].includes(ground.surface))) return false
      if (i && Math.abs(ground.y - lastY) > distance(p, points[i - 1]) * .37 + .12) return false
      lastY = ground.y
      Object.assign(probe, { x: p.x, z: p.z, y: lastY, heading: heading(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]) })
      if (colliders?.bodyContact(probe)) return false
    }
    return true
  }

  // A graph vertex is the exit of a legal junction movement. Edges run down one directed road and through the next movement.
  const turns = []
  for (const node of network.nodes) {
    for (const m of node.moves) if (!m.stay) {
      const points = Array.from(m.xs, (x, i) => ({ x, z: m.zs[i] }))
      turns.push({ entry: pose(m.road, m.enter, m.dir, m.lane), exit: pose(m.to.road, m.to.s, m.to.dir, m.to.lane), points, speed: m.speed, node })
    }
    for (const from of node.roads) for (const to of node.roads) {
      if (from === to || (from.road.traffic && to.road.traffic)) continue
      for (const dir of [1, -1]) for (const out of [1, -1]) {
        const a = from.s - dir * (from.line + 6), b = to.s + out * (to.line + 6)
        if ((!from.road.closed && (a < 0 || a > from.road.length)) || (!to.road.closed && (b < 0 || b > to.road.length))) continue
        const entry = pose(from.road, a, dir), exit = pose(to.road, b, out)
        turns.push({ entry, exit, points: cubic(entry, exit, .44), speed: 4.5, node })
      }
    }
  }

  /** The ways onto the nearest road, or onto the next one when houses stand in between. */
  function starts(body) {
    const near = map.nearestRoad(body.x, body.z, 120), found = near ? startsOn(near, body) : []
    if (found.length || !near || near.dist < near.road.halfWidth) return found
    const other = map.nearestRoad(body.x, body.z, 120, road => road !== near.road)
    return other ? startsOn(other, body) : found
  }

  function startsOn(near, body) {
    const a = { ...coords(body), heading: body.heading }, result = []
    const turnsAtStart = []
    const openArea = near.dist > near.road.halfWidth + 1
    if (openArea && Math.abs(body.speed) <= 2) {
      const sin = Math.sin(a.heading), cos = Math.cos(a.heading), r = 6.5
      for (const side of [-1, 1]) {
        const loop = [a]
        for (let i = 1; i <= 18; i++) {
          const angle = i * Math.PI / 18, along = r * Math.sin(angle), across = side * r * (1 - Math.cos(angle))
          loop.push({ x: a.x + sin * along + cos * across, z: a.z - cos * along + sin * across, heading: a.heading + side * angle })
        }
        if (clear(loop, body, true)) turnsAtStart.push(loop)
      }
    }
    for (const dir of [1, -1]) for (let lane = 0; lane < near.road.lanes; lane++) {
      for (const advance of [3, 10, 20, 34, 50]) {
        const s = map.wrapS(near.road, near.s + dir * advance)
        if (Math.abs(s - near.s) < 1 && near.dist < 3) continue
        const exit = pose(near.road, s, dir, lane), d = distance(a, exit)
        const turn = Math.abs(wrapAngle(exit.heading - a.heading))
        if (d < 1) { result.push({ exit, points: [a, exit], speed: 8, cost: 0 }); break }
        if (turn > 1.9 && Math.abs(body.speed) > 2) continue
        const atEnd = !near.road.closed && (near.s < 2 || near.road.length - near.s < 2)
        const bothOnRoad = near.dist < near.road.halfWidth && !atEnd
        if (turn > 1.9 && bothOnRoad && (near.road.halfWidth < 8 || near.road.median > 0)) continue
        let points = cubic(a, exit, turn > 1.9 ? .65 : .36)
        if (!clear(points, body, bothOnRoad) || tightest(points) > .32) {
          if (turn <= 1.9) continue
          points = null
          for (const loop of turnsAtStart) {
            const tail = cubic(loop.at(-1), exit)
            if (tightest(tail) > .25 || !clear(tail, body)) continue
            points = [...loop, ...tail.slice(1)]
            break
          }
          if (!points) continue
        }
        result.push({ exit, points, speed: bothOnRoad && turn < .3 ? near.road.limit / 3.6 * 1.6 : 6,
          cost: d + turn * 12 + (turn > 1.9 ? 40 : 0) })
        break
      }
    }
    return result
  }

  function finishes(target, body) {
    const near = map.nearestRoad(target.x, target.z, 850)
    if (!near) return []
    const { road } = near, result = []
    const paved = pavedStops.has(target.id)
    for (const dir of [1, -1]) {
      const s = map.wrapS(road, near.s), entry = pose(road, s, dir, road.lanes - 1)
      if (paved) {
        for (const run of [0, 9, 18, 30, 48]) {
          const begin = pose(road, map.wrapS(road, s - dir * run), dir, road.lanes - 1)
          const h = heading(begin, target)
          if (Math.abs(wrapAngle(h - begin.heading)) > 1.25 || distance(begin, target) > 110) continue
          const points = cubic(begin, { ...target, heading: h })
          if (tightest(points) < .26 && clear(points, body)) {
            result.push({ entry: begin, points, speed: 6, cost: distance(begin, target) })
            break
          }
        }
      }
      result.push({ entry, points: [entry], speed: 0, cost: paved ? 120 : 0 })
    }
    return result
  }

  function tightest(points) {
    let max = 0
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i - 1], b = points[i], c = points[i + 1], ds = (distance(a, b) + distance(b, c)) / 2
      if (ds > .1) max = Math.max(max, Math.abs(wrapAngle(heading(b, c) - heading(a, b))) / ds)
    }
    return max
  }

  function findWay(body, target) {
    const start = starts(body), finish = finishes(target, body)
    const open = start.map(part => ({ part, cost: part.cost, previous: null }))
    const best = new Map(), checked = new Map()
    while (open.length) {
      open.sort((a, b) => b.cost - a.cost)
      const step = open.pop(), at = step.part.exit
      if (!at) {
        const path = []
        for (let e = step; e; e = e.previous) path.push(e.part)
        return path.reverse()
      }
      if (step.previous && step.cost > best.get(step.part)) continue
      for (const part of [...finish, ...turns]) {
        const { entry } = part
        if (entry.road !== at.road || entry.dir !== at.dir || part.node && part.node === step.part.node) continue
        const d = ahead(at.road, at.dir, at.s, entry.s)
        if (!Number.isFinite(d) || (entry.lane !== at.lane && d < 14)) continue
        const cost = step.cost + d + (part.cost ?? part.points.length + 12)
        if (cost >= (best.get(part) ?? Infinity)) continue
        if (!checked.has(part)) checked.set(part, part.points.length < 2 || clear(part.points, body))
        if (!checked.get(part)) continue
        best.set(part, cost); open.push({ part, cost, previous: step })
      }
    }
    return null
  }

  function build(parts) {
    route.length = 0
    function add(p, road, s, dir, limit, bend, lateral = 0, connector = false) {
      const prev = route.at(-1), ds = prev ? distance(prev, p) : 0
      if (prev && ds < .08) return
      route.push({ x: p.x, z: p.z, road, s, dir, lateral, connector, limit, bend, arc: (prev?.arc || 0) + ds })
    }
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], last = parts[i - 1]?.exit, next = part.entry
      if (last) {
        const { road, dir } = last, length = ahead(road, dir, last.s, next.s), n = Math.ceil(length / STEP)
        for (let j = 0; j <= n; j++) {
          const d = length * j / Math.max(1, n), s = map.wrapS(road, last.s + d * dir)
          const t = smoothstep(Math.max(0, length - 65), Math.max(.1, length), d)
          const lat = lerp(map.laneOffset(road, last.lane, dir), map.laneOffset(road, next.lane, dir), t)
          map.roadPose(road, s, lat, roadPose)
          const limit = road.limit / 3.6, calm = network.calmSpeed(road, dir, s)
          const bend = Math.min(Math.sqrt(3.3 / Math.max(.0001, Math.abs(roadPose.curvature))), calm < limit - .15 ? calm : Infinity)
          add(roadPose, road, s, dir, limit, bend, lat * dir)
        }
      }
      const anchor = part.entry || part.exit
      let gap = Infinity
      const cap = Math.min(part.speed || 6, Math.sqrt(3.1 / Math.max(.0001, tightest(part.points))))
      for (let j = 0; j < part.points.length; j++) {
        if (j) gap += distance(part.points[j - 1], part.points[j])
        if (gap < 2.25 && j < part.points.length - 1) continue
        const meta = j * 2 < part.points.length ? anchor : part.exit || anchor
        add(part.points[j], meta.road, meta.s, meta.dir, cap, cap, Math.abs(map.laneOffset(meta.road, meta.lane, meta.dir)), true)
        gap = 0
      }
    }
    for (let i = 0; i < route.length; i++) route[i].heading = heading(route[Math.max(0, i - 1)], route[Math.min(i + 1, route.length - 1)])
    let normal = 0, escort = 0
    for (let i = route.length - 1; i >= 0; i--) {
      const p = route[i], d = i + 1 < route.length ? route[i + 1].arc - p.arc : 0
      normal = p.speed = Math.min(p.limit, p.bend, Math.sqrt(normal ** 2 + 5 * d))
      escort = p.escortSpeed = Math.min(p.limit * 1.6, p.bend * (p.connector ? 1.15 : 1.3), Math.sqrt(escort ** 2 + 6.4 * d))
    }
  }

  function stop(reason) {
    state.on = false; state.arrived = reason === 'arrived'; state.left = 0
    if (!state.arrived) route.length = 0
    goal = null
  }

  function start(body, target) {
    const place = typeof target === 'string' ? places.find(p => p.id === target) : target
    if (!place || !Number.isFinite(place.x) || !Number.isFinite(place.z)) return false
    const parts = findWay(body, place)
    if (!parts) return false
    build(parts)
    if (route.length < 2) return false
    goal = place; cursor = progress = close = jam = backing = passing = side = 0
    Object.assign(state, { on: true, name: place.name || 'Destination', left: route.at(-1).arc, arrived: false })
    return true
  }

  function locate(body) {
    let best = Infinity, index = cursor, arc = progress
    for (let i = Math.max(0, cursor - 5); i < Math.min(route.length - 1, cursor + 19); i++) {
      const a = route[i], b = route[i + 1], x = b.x - a.x, z = b.z - a.z
      const t = clamp(((body.x - a.x) * x + (body.z - a.z) * z) / (x * x + z * z), 0, 1)
      const d = (body.x - a.x - t * x) ** 2 + (body.z - a.z - t * z) ** 2
      if (d < best) { best = d; index = i; arc = lerp(a.arc, b.arc, t) }
    }
    cursor = index; progress = arc
  }

  function sample(arc, out) {
    let i = cursor
    while (i + 1 < route.length - 1 && route[i + 1].arc < arc) i++
    const a = route[i], b = route[i + 1], t = clamp((arc - a.arc) / (b.arc - a.arc), 0, 1)
    out.x = lerp(a.x, b.x, t); out.z = lerp(a.z, b.z, t); out.heading = heading(a, b)
    return a
  }

  function controls(dt, body, bodies = [], { escorted = false, cleared = false } = {}) {
    if (!state.on) return hold
    locate(body)
    const end = route.at(-1), v = Math.max(0, body.speed), p = route[cursor]
    state.left = end.arc - progress
    if (state.left < 2.2 && distance(body, end) < 3.5 && Math.abs(body.speed) < .45) {
      stop('arrived'); return hold
    }
    let want = escorted ? p.escortSpeed : p.speed
    want = Math.min(Math.max(want, 1), Math.sqrt(4.5 * Math.max(0, state.left - 1)))
    const fx = Math.sin(p.heading), fz = -Math.cos(p.heading)
    let gap = Infinity, leader = 0, stalled = false, otherFree = true, behindFree = true
    const passSide = p.road.lanes === 2 && p.lateral < p.road.laneWidth ? p.road.laneWidth : -p.road.laneWidth
    for (const o of bodies) {
      if (o === body || Math.abs(o.y - body.y) > 3) continue
      const dx = o.x - p.x, dz = o.z - p.z
      let straight = dx * fx + dz * fz, lateral = dz * fx - dx * fz
      if (cleared && straight > 5 && straight < 75) { // Round a bend: measured from the place on the way that is nearest to it.
        let best = Infinity, q = p
        for (let i = cursor; i < Math.min(route.length, cursor + 26); i++) { const d = (o.x - route[i].x) ** 2 + (o.z - route[i].z) ** 2; if (d < best) { best = d; q = route[i] } }
        const sin = Math.sin(q.heading), cos = -Math.cos(q.heading), x = o.x - q.x, z = o.z - q.z
        straight = q.arc - p.arc + x * sin + z * cos; lateral = z * sin - x * cos
      }
      const along = straight - (progress - p.arc), ov = o.vx * fx + o.vz * fz
      const hitWidth = body.hw + o.hw + .35
      // An escort car right beside this one waits for it, not the other way round.
      if (o.kind === 'escort' && along < body.hl + o.hl && Math.abs((o.x - body.x) * Math.cos(body.heading) + (o.z - body.z) * Math.sin(body.heading)) > body.hw + o.hw + .1) continue
      if (along < 0 && along > -11 && Math.abs(lateral - side) < hitWidth) behindFree = false
      if (along > -12 && along < 35 + Math.max(0, -ov) * 2 && Math.abs(lateral - passSide) < hitWidth + .45) otherFree = false
      const cross = o.vz * fx - o.vx * fz
      const intercept = clamp((along - body.hl - o.hl) / Math.max(2, v - ov), .2, 1.3)
      const merging = Math.abs(cross) > .6 && Math.abs(lateral + cross * intercept - side) < hitWidth + .6
      if (along > -1 && along - o.hl - body.hl < gap && (Math.abs(lateral - side) < hitWidth || merging)) {
        gap = along; leader = merging ? Math.min(ov, v * .55) : ov; stalled = Math.abs(ov) < .65 && o.kind !== 'escort'
        gap -= o.hl + body.hl
      }
    }
    if (stalled && gap < 20 && gap > 1 && otherFree && !p.connector && Math.abs(p.heading - route[Math.min(cursor + 8, route.length - 1)].heading) < .23) passing = 3.5
    passing = Math.max(0, passing - dt)
    // On a road that was cleared for the motorcade one drives in the middle, past the cars at both sides.
    const middle = cleared && !p.connector && !route[Math.min(cursor + 4, route.length - 1)].connector ? (p.road.lanes === 1 ? .45 : p.lateral - .45) - p.lateral : 0
    const shift = passing && otherFree ? passSide : middle
    side += clamp(shift - side, -1.7 * dt, 1.7 * dt)
    if (passing || (!cleared && Math.abs(side) > .3)) want = Math.min(want, 7.5)
    want = Math.min(want, Math.sqrt(Math.max(0, leader) ** 2 + 8 * Math.max(0, gap - 4 - v * .5)))
    // The cars in front take the last few metres: that is close enough.
    close = escorted && state.left < 11 && v < .4 && gap < 9 ? close + dt : 0
    if (close > 1) { stop('arrived'); return hold }
    jam = v < .4 && state.left > 4 && (!Number.isFinite(gap) || stalled) ? jam + dt : 0
    if (jam > 3 && behindFree && !backing) { backing = 1.3; jam = 0 }
    if (backing > 0 && behindFree) {
      backing -= dt
      if (backing <= 0) { backing = 0; start(body, goal) }
      Object.assign(input, { throttle: 0, brake: body.speed > -3 ? .55 : .12, steer: 0, handbrake: false })
      return input
    }
    backing = 0
    sample(progress + clamp(4.1 + v * .64, 4.1, 31), aim)
    aim.x += Math.cos(aim.heading) * side; aim.z += Math.sin(aim.heading) * side
    const dx = aim.x - body.x, dz = aim.z - body.z, sin = Math.sin(body.heading), cos = Math.cos(body.heading)
    const curvature = 2 * (dx * cos + dz * sin) / Math.max(3, dx * dx + dz * dz)
    const lock = body.tuning?.lock ?? .6, wheelbase = body.dims?.wheelbase ?? 2.7
    const grip = (body.tuning?.grip[0] ?? 1.1) * (9.81 + (body.tuning?.downforce ?? 0) * v * v / (body.mass || 1400))
    const sharp = Math.tan(lock) / wheelbase
    const steer = curvature / Math.min(sharp, grip / Math.max(1, v * v))
    const error = want - body.speed
    input.steer = clamp(steer * 1.12, -1, 1)
    input.handbrake = want < .45 && v < .7
    input.throttle = input.handbrake ? 0 : clamp(error * .24 + .08, 0, 1)
    input.brake = input.handbrake ? 0 : clamp(-error * .2, 0, 1)
    return input
  }

  return { state, places, start, stop, controls, route }
}




