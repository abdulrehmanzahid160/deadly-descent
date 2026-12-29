// The road map as drivers see it: junctions with every legal way through them, how fast each bend can be
// taken, and shortest routes for the police.
import { clamp, wrapAngle } from '../core/noise.js'

const LINE = 1.2 // Gap between a stop line and the edge of the crossing road.
const NOSE = 2.2 // Turns start with the middle of an ordinary car this far behind the stop line.
const CLASH = 2.5 // Paths closer than this cannot be used at the same time.
const RANK = { highway: 4, road: 3, pass: 2, street: 2, drive: 1 }

/** Distance from one place on a road to another when driving in dir (Infinity when it lies behind on an open road). */
export function ahead(road, dir, from, to) {
  const d = (to - from) * dir
  return road.closed ? ((d % road.length) + road.length) % road.length : d < 0 ? Infinity : d
}

/** Highest speed at every road sample: bends limit it, and braking for a bend starts in time. Returns [along s, against s]. */
function speedProfile(road, cap, lateral, slow, grade) {
  const n = road.segments, at = i => road.closed ? (i + n) % n : clamp(i, 0, n), base = new Float32Array(n + 1)
  const bend = i => Math.abs(wrapAngle(road.hs[at(i + 1)] - road.hs[at(i - 1)])) / (2 * road.step)
  for (let i = 0; i <= n; i++) {
    const k = Math.max(bend(i - 1), bend(i), bend(i + 1)), slope = Math.abs(road.ys[at(i + 1)] - road.ys[at(i - 1)]) / (2 * road.step)
    base[i] = Math.min(cap, Math.sqrt(lateral / Math.max(k, 1e-5))) * (1 - Math.max(0, slope - .03) * grade)
  }
  const along = base.slice(), against = base.slice(), gain = 2 * slow * road.step
  for (let lap = 0; lap < (road.closed ? 2 : 1); lap++) {
    if (road.closed) { along[n] = Math.min(along[n], along[0]); against[0] = Math.min(against[0], against[n]) }
    for (let i = n - 1; i >= 0; i--) along[i] = Math.min(along[i], Math.sqrt(along[i + 1] ** 2 + gain))
    for (let i = 1; i <= n; i++) against[i] = Math.min(against[i], Math.sqrt(against[i - 1] ** 2 + gain))
  }
  return [along, against]
}

/** Points every metre along a chain of cubic curves through poses { x, z, heading }. */
function tracePath(map, poses, reach) {
  const raw = []
  for (let k = 0; k < poses.length - 1; k++) {
    const a = poses[k], b = poses[k + 1], h = Math.hypot(b.x - a.x, b.z - a.z) * reach
    const x1 = a.x + Math.sin(a.heading) * h, z1 = a.z - Math.cos(a.heading) * h, x2 = b.x - Math.sin(b.heading) * h, z2 = b.z + Math.cos(b.heading) * h
    for (let i = k ? 1 : 0; i <= 40; i++) {
      const t = i / 40, u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, w = t * t * t
      raw.push({ x: p * a.x + q * x1 + r * x2 + w * b.x, z: p * a.z + q * z1 + r * z2 + w * b.z })
    }
  }
  const lengths = [0]
  for (let i = 1; i < raw.length; i++) lengths.push(lengths[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z))
  const length = lengths.at(-1), n = Math.max(2, Math.round(length)), step = length / n
  const xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), ys = new Float32Array(n + 1), hs = new Float32Array(n + 1)
  for (let i = 0, j = 0; i <= n; i++) {
    while (j < raw.length - 2 && lengths[j + 1] < i * step) j++
    const t = clamp((i * step - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j]), 0, 1)
    xs[i] = raw[j].x + (raw[j + 1].x - raw[j].x) * t; zs[i] = raw[j].z + (raw[j + 1].z - raw[j].z) * t
    ys[i] = map.heightAt(xs[i], zs[i])
  }
  let tightest = 1e-4
  for (let i = 0; i <= n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n, i + 1)
    hs[i] = i === 0 ? poses[0].heading : i === n ? poses.at(-1).heading : Math.atan2(xs[b] - xs[a], -(zs[b] - zs[a]))
    if (i > 1) tightest = Math.max(tightest, Math.abs(wrapAngle(hs[i] - hs[i - 2])) / (2 * step))
  }
  return { xs, zs, ys, hs, length, step, n, tightest }
}

export function createNetwork(map) {
  const nodes = [], stops = new Map(map.roads.map(road => [road, []]))
  for (const j of map.junctions) {
    let node = nodes.find(item => Math.hypot(item.x - j.x, item.z - j.z) < 14)
    if (!node) nodes.push(node = { id: nodes.length, x: j.x, z: j.z, end: false, roads: [], moves: [], inside: [], clash: null })
    for (const { road, s } of [j.a, j.b]) if (!node.roads.some(item => item.road === road)) node.roads.push({ road, s, line: 0, rank: 0 })
  }
  // Road ends that meet nothing.
  for (const road of map.roads) if (!road.closed) for (const s of [0, road.length]) {
    if (nodes.some(node => node.roads.some(item => item.road === road && Math.abs(item.s - s) < 25))) continue
    const p = map.roadPose(road, s)
    nodes.push({ id: nodes.length, x: p.x, z: p.z, end: true, roads: [{ road, s, line: 0, rank: 0 }], moves: [], inside: [], clash: null })
  }
  for (const node of nodes) for (const item of node.roads) stops.get(item.road).push({ s: item.s, node, item })
  for (const list of stops.values()) list.sort((a, b) => a.s - b.s)

  const through = ({ road, s }) => road.closed || (s > 25 && s < road.length - 25)
  const leaves = (item, out) => through(item) || (out > 0 ? item.s <= 25 : item.s > 25)
  const heading = (road, s, dir) => map.roadPose(road, s).heading + (dir < 0 ? Math.PI : 0)
  for (const node of nodes) {
    for (const item of node.roads) {
      item.rank = through(item) ? RANK[item.road.type] - (item.road.type === 'street' && item.road.closed ? 1 : 0) : 0
      for (const other of node.roads) if (other !== item) {
        const across = Math.abs(Math.sin(heading(item.road, item.s, 1) - heading(other.road, other.s, 1)))
        if (across > .4) item.line = Math.max(item.line, other.road.halfWidth / across + LINE)
      }
    }
    if (node.end) {
      // A dead end: drive on past the end, round a wide loop and back.
      const { road, s } = node.roads[0]
      if (!road.traffic) continue
      const dir = s > 25 ? 1 : -1, h = heading(road, s, dir), end = map.roadPose(road, s), lane = Math.abs(map.laneOffset(road, 0, 1)), r = 6.5
      const at = (right, on, turn) => ({ x: end.x + Math.cos(h) * right + Math.sin(h) * on, z: end.z + Math.sin(h) * right - Math.cos(h) * on, heading: h + turn })
      const path = tracePath(map, [at(lane, -1, 0), at(r, 10.5, 0), at(0, 10.5 + r, -Math.PI / 2), at(-r, 10.5, -Math.PI), at(-lane, -1, -Math.PI)], .39)
      node.moves.push({ id: 0, node, kind: 'around', road, dir, lane: 0, to: { road, dir: -dir, lane: 0, s: s - dir }, enter: s - dir, stay: false, rank: 0, speed: Math.sqrt(2.6 / path.tightest), ...path })
      continue
    }
    for (const from of node.roads) for (const dir of [1, -1]) {
      if (!from.road.traffic || !leaves(from, -dir)) continue
      for (const to of node.roads) for (const out of [1, -1]) {
        if (!to.road.traffic || !leaves(to, out) || (to === from && out === -dir)) continue
        const turn = wrapAngle(heading(to.road, to.s, out) - heading(from.road, from.s, dir))
        const kind = Math.abs(turn) < .6 ? 'straight' : turn > 0 ? 'right' : 'left', { lanes } = from.road
        for (let lane = 0; lane < lanes; lane++) {
          if ((kind === 'right' && lane !== lanes - 1) || (kind === 'left' && lane !== 0)) continue
          const lane2 = to === from ? lane : kind === 'right' ? to.road.lanes - 1 : kind === 'left' ? 0 : Math.min(lane, to.road.lanes - 1)
          let enter, leave, path
          // Where roads meet at a sharp angle the turn starts earlier, so that a real car could make it.
          for (let extra = 0; extra <= 7.5; extra += 1.5) {
            enter = from.s - dir * (from.line + NOSE + extra); leave = to.s + out * (to.line + NOSE + extra)
            const a = map.roadPose(from.road, enter, map.laneOffset(from.road, lane, dir)), b = map.roadPose(to.road, leave, map.laneOffset(to.road, lane2, out))
            a.heading += dir < 0 ? Math.PI : 0; b.heading += out < 0 ? Math.PI : 0
            path = tracePath(map, [a, b], kind === 'straight' ? .34 : .39)
            if (path.tightest < 1 / 4.8) break
          }
          node.moves.push({
            id: node.moves.length, node, kind, road: from.road, dir, lane, to: { road: to.road, dir: out, lane: lane2, s: map.wrapS(to.road, leave) },
            enter: map.wrapS(from.road, enter), stay: to === from, rank: from.rank, speed: to === from ? 99 : Math.max(3.6, Math.sqrt(3 / path.tightest)), ...path,
          })
        }
      }
    }
    const n = node.moves.length
    node.clash = new Uint8Array(n * n)
    for (const a of node.moves) for (const b of node.moves) {
      if (a.id >= b.id || (a.road === b.road && a.dir === b.dir && a.lane === b.lane)) continue
      let close = false
      for (let i = 0; i <= a.n && !close; i++) for (let j = 0; j <= b.n; j++) if ((a.xs[i] - b.xs[j]) ** 2 + (a.zs[i] - b.zs[j]) ** 2 < CLASH * CLASH) { close = true; break }
      if (close) node.clash[a.id * n + b.id] = node.clash[b.id * n + a.id] = 1
    }
  }
  const clashes = (a, b) => a.node.clash !== null && a.node.clash[a.id * a.node.moves.length + b.id] === 1

  /** The next junction or road end in this direction, leaving out one node (the one just driven through). */
  function nextStop(road, dir, s, skip = null) {
    let best = null, near = Infinity
    for (const stop of stops.get(road)) {
      if (stop.node === skip) continue
      const d = ahead(road, dir, s, stop.s)
      if (d < near) { near = d; best = stop }
    }
    return best
  }

  // Everyday driving, and driving at the limit of 10 m/s2 of grip.
  const calm = new Map(map.roads.map(road => [road, speedProfile(road, road.limit / 3.6, 3.1, 1.9, 1.6)]))
  const fast = new Map(map.roads.map(road => [road, speedProfile(road, 95, 10, 6, .2)]))
  const speedAt = (table, road, dir, s) => table.get(road)[dir > 0 ? 0 : 1][clamp(Math.round(map.wrapS(road, s) / road.step), 0, road.segments)]

  // Shortest ways between nodes (Floyd-Warshall). first[a][b] is the first hop from a towards b.
  const size = nodes.length, dist = nodes.map((_, i) => nodes.map((__, j) => i === j ? 0 : Infinity)), first = nodes.map(() => new Array(size).fill(null))
  const placeOn = (node, road) => node.roads.find(item => item.road === road).s
  for (const [road, list] of stops) for (const stop of list) for (const dir of [1, -1]) {
    const other = nextStop(road, dir, stop.s, stop.node)
    if (!other) continue
    const d = ahead(road, dir, stop.s, other.s), a = stop.node.id, b = other.node.id
    if (d < dist[a][b]) { dist[a][b] = d; first[a][b] = { road, dir, to: other.node } }
  }
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) for (let j = 0; j < size; j++)
    if (dist[i][k] + dist[k][j] < dist[i][j]) { dist[i][j] = dist[i][k] + dist[k][j]; first[i][j] = first[i][k] }
  /** Shortest way along the roads: { length, legs: [{ road, dir, from, to }] }. */
  function route(road1, s1, road2, s2) {
    let length = Infinity, pick = null
    if (road1 === road2) for (const dir of [1, -1]) {
      const d = ahead(road1, dir, s1, s2)
      if (d < length) { length = d; pick = { dir } }
    }
    for (const dir of [1, -1]) {
      const a = nextStop(road1, dir, s1)
      if (!a) continue
      const start = ahead(road1, dir, s1, a.s)
      if (start >= length) continue
      for (const dir2 of [1, -1]) {
        const b = nextStop(road2, -dir2, s2)
        if (!b) continue
        const d = start + dist[a.node.id][b.node.id] + ahead(road2, dir2, b.s, s2)
        if (d < length) { length = d; pick = { dir, a, b, dir2 } }
      }
    }
    const legs = []
    if (!pick) return { length, legs }
    if (!pick.a) legs.push({ road: road1, dir: pick.dir, from: s1, to: s2 })
    else {
      legs.push({ road: road1, dir: pick.dir, from: s1, to: pick.a.s })
      let node = pick.a.node
      for (let guard = 0; node !== pick.b.node && guard < size; guard++) {
        const hop = first[node.id][pick.b.node.id]
        legs.push({ road: hop.road, dir: hop.dir, from: placeOn(node, hop.road), to: placeOn(hop.to, hop.road) })
        node = hop.to
      }
      legs.push({ road: road2, dir: pick.dir2, from: pick.b.s, to: s2 })
    }
    return { length, legs }
  }

  // Places every 20 m along the roads, for spawning.
  const points = []
  for (const road of map.roads) if (road.traffic) for (let s = 10; s < road.length - 10; s += 20) { const p = map.roadPose(road, s); points.push({ road, s, x: p.x, y: p.y, z: p.z }) }

  const pose = {}
  /** Position of x, z in a road's own coordinates, searching from a nearby guess: fills { s, lat, heading, y } or returns null. */
  function project(road, guess, x, z, out) {
    let s = guess
    for (let i = 0; i < 4; i++) {
      map.roadPose(road, s, 0, pose)
      const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading), dx = x - pose.x, dz = z - pose.z
      const along = dx * sin - dz * cos, lat = dx * cos + dz * sin
      if (Math.abs(along) < .4 || i === 3) {
        if (Math.abs(along) > 6) return null
        out.s = s + along; out.lat = lat; out.heading = pose.heading; out.y = pose.y
        return out
      }
      // On the inside of a bend a step along the tangent overshoots.
      s += along / Math.max(.4, 1 - pose.curvature * lat)
    }
    return null
  }
  return { nodes, stops, points, clashes, nextStop, project, route, calmSpeed: (road, dir, s) => speedAt(calm, road, dir, s), fastSpeed: (road, dir, s) => speedAt(fast, road, dir, s) }
}
