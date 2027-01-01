import { MAP_SIZE, MAP_HALF, MAP_CELL, LAKE, SEA, AMARA, VILLA, PADS, AREAS, AREA_LIFT, ROADS, DRIVE_SIDE, AIR_BASE } from './mapData.js'
import { fbm, ridged, smoothstep, lerp, clamp } from './noise.js'
import { coast, inland, sandAt } from './sea.js'

const STEP = 4 // Distance between stored road samples.
const BUCKET = 32, REACH = 22 // Road lookup grid; every segment is listed in cells up to REACH away.
const SHELF = 9, VERGE = 2 // Flat ground beside a road, and the slope from its edge to the ground.
const LANDING = 11 // A joining road stays level with the main one this far past its edge.
const DROP = .4 // Terrain sits this far under a road so it never pokes through.
const COAST = 1200 // On the map the sea and its beach lie south of this line.

const padDistance = (pad, x, z) => {
  const dx = Math.max(0, Math.abs(x - pad.x) - pad.hx), dz = Math.max(0, Math.abs(z - pad.z) - pad.hz)
  return Math.hypot(dx, dz)
}

function wildHeight(x, z) {
  let h = 42 + fbm(x / 640 + 3.1, z / 640 - 7.7, 3) * 34 * (1 - .75 * smoothstep(720, 1120, z)) + fbm(x / 150, z / 150, 3) * 2.6
  // The pass climbs a ridge north of the highway.
  const along = Math.exp(-(((x + 270) / 760) ** 4))
  const climb = smoothstep(-930, -1500, z) * along
  h += climb * (205 + ridged(x / 330, z / 330, 4) * 34 - 17)
  // Mountains close the valley in. They stay low in the south for the runway approaches.
  const south = smoothstep(700, 1200, z)
  const sides = smoothstep(1580, 2060, Math.abs(x)) * lerp(230, 60, south)
  const north = smoothstep(-1640, -2060, z) * 300
  const bottom = smoothstep(1700, 2060, z) * 60
  h += Math.max(sides, north, bottom) * (.5 + ridged(x / 420 + 9, z / 420, 4) * .85)
  if (z > COAST) return coast(x, z, h)
  const d = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + fbm(x / 120, z / 120, 2) * .12
  h = lerp(Math.max(h, LAKE.y + 2.5), h, smoothstep(1.1, 1.7, d))
  return lerp(LAKE.y - 9 * (1 - d * .55), h, smoothstep(.86, 1.3, d))
}

function curvePoints(def) {
  const p = def.points.map(([x, z]) => ({ x, z })), n = p.length, out = []
  if (def.fillet) {
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n]
      const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), r = def.fillet
      const s = { x: b.x + (a.x - b.x) / ab * r, z: b.z + (a.z - b.z) / ab * r }, e = { x: b.x + (c.x - b.x) / bc * r, z: b.z + (c.z - b.z) / bc * r }
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, u = 1 - t
        out.push({ x: u * u * s.x + 2 * u * t * b.x + t * t * e.x, z: u * u * s.z + 2 * u * t * b.z + t * t * e.z })
      }
    }
    out.push(out[0])
    return out
  }
  const at = i => def.closed ? p[(i + n) % n] : i < 0 ? { x: 2 * p[0].x - p[1].x, z: 2 * p[0].z - p[1].z } : i >= n ? { x: 2 * p[n - 1].x - p[n - 2].x, z: 2 * p[n - 1].z - p[n - 2].z } : p[i]
  for (let i = 0; i < (def.closed ? n : n - 1); i++) {
    // Centripetal Catmull-Rom: no loops or overshoot at tight bends.
    const q = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = [0]
    for (let k = 1; k < 4; k++) t[k] = t[k - 1] + Math.max(1e-4, Math.sqrt(Math.hypot(q[k].x - q[k - 1].x, q[k].z - q[k - 1].z)))
    const mix = (a, b, ta, tb, u) => ({ x: lerp(a.x, b.x, (u - ta) / (tb - ta)), z: lerp(a.z, b.z, (u - ta) / (tb - ta)) })
    for (let k = 0; k < 40; k++) {
      const u = lerp(t[1], t[2], k / 40)
      const a1 = mix(q[0], q[1], t[0], t[1], u), a2 = mix(q[1], q[2], t[1], t[2], u), a3 = mix(q[2], q[3], t[2], t[3], u)
      out.push(mix(mix(a1, a2, t[0], t[2], u), mix(a2, a3, t[1], t[3], u), t[1], t[2], u))
    }
  }
  out.push(def.closed ? out[0] : p[n - 1])
  return out
}

function sampleRoad(def) {
  const raw = curvePoints(def), lengths = [0]
  for (let i = 1; i < raw.length; i++) lengths.push(lengths[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z))
  const length = lengths.at(-1), segments = Math.max(2, Math.round(length / STEP)), step = length / segments
  const xs = new Float32Array(segments + 1), zs = new Float32Array(segments + 1), ys = new Float32Array(segments + 1), hs = new Float32Array(segments + 1)
  for (let i = 0, j = 0; i <= segments; i++) {
    const s = Math.min(length, i * step)
    while (j < lengths.length - 2 && lengths[j + 1] < s) j++
    const t = clamp((s - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j]), 0, 1)
    xs[i] = lerp(raw[j].x, raw[j + 1].x, t); zs[i] = lerp(raw[j].z, raw[j + 1].z, t)
  }
  for (let i = 0; i <= segments; i++) {
    const a = def.closed ? (i + segments - 1) % segments : Math.max(0, i - 1), b = def.closed ? (i + 1) % segments : Math.min(segments, i + 1)
    hs[i] = Math.atan2(xs[b] - xs[a], -(zs[b] - zs[a]))
  }
  return {
    id: def.id, name: def.name, type: def.type, lanes: def.lanes, laneWidth: def.laneWidth, median: def.median, shoulder: def.shoulder, limit: def.limit,
    closed: !!def.closed, traffic: def.traffic !== false, halfWidth: def.median / 2 + def.lanes * def.laneWidth + def.shoulder,
    length, segments, step, xs, ys, zs, hs, follow: def.follow,
  }
}

export function createWorldMap() {
  const n = MAP_SIZE / MAP_CELL, side = n + 1
  const pads = Object.fromEntries(PADS.map(pad => [pad.id, { ...pad, y: pad.y ?? wildHeight(pad.x, pad.z) }]))
  const padList = Object.values(pads)
  const areas = AREAS.map(area => ({ ...area, y: pads[area.pad].y + AREA_LIFT }))
  const natural = (x, z) => {
    let h = wildHeight(x, z)
    for (const pad of padList) { const d = padDistance(pad, x, z); if (d < pad.blend) h = lerp(pad.y, h, smoothstep(0, pad.blend, d)) }
    return h
  }

  const buckets = new Map(), roads = [], roadById = {}, junctions = []
  const bucketKey = (x, z) => Math.floor((x + 4096) / BUCKET) * 1024 + Math.floor((z + 4096) / BUCKET)
  function hit(road, i, x, z, best, edge = 0) {
    const ax = road.xs[i], az = road.zs[i], dx = road.xs[i + 1] - ax, dz = road.zs[i + 1] - az
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d - edge < best.dist - best.edge) { best.dist = d; best.edge = edge; best.road = road; best.i = i; best.t = t }
  }
  const near = { dist: 0, edge: 0, road: null, i: 0, t: 0 }
  /** The road under or beside a point (within about REACH of a centre line). Where roads cross, the one whose edge is
   *  furthest away wins, so a wide road is never cut by a narrow one joining it. Single bucket, no allocation. */
  function quickRoad(x, z) {
    near.dist = REACH; near.edge = 0; near.road = null
    const list = buckets.get(bucketKey(x, z))
    if (list) for (let k = 0; k < list.length; k += 2) hit(roads[list[k]], list[k + 1], x, z, near, roads[list[k]].halfWidth)
    return near.road ? near : null
  }

  for (const def of ROADS) {
    const points = def.points.map(p => [...p])
    const snap = (index, id) => {
      const parent = roadById[id], best = { dist: 200, edge: 0, road: null, i: 0, t: 0 }
      for (let i = 0; i < parent.segments; i++) hit(parent, i, points[index][0], points[index][1], best)
      points[index] = [lerp(parent.xs[best.i], parent.xs[best.i + 1], best.t), lerp(parent.zs[best.i], parent.zs[best.i + 1], best.t)]
    }
    if (def.startOn) snap(0, def.startOn)
    if (def.endOn) snap(points.length - 1, def.endOn)
    const road = sampleRoad({ ...def, points }), { segments, xs, ys, zs } = road
    const pinned = new Uint8Array(segments + 1), wish = new Float64Array(segments + 1), h = new Float64Array(segments + 1)
    let cluster = null
    for (let i = 0; i <= segments; i++) {
      wish[i] = h[i] = natural(xs[i], zs[i])
      // Roads are level inside the flattened pads, so buildings and slabs line up with them.
      const pad = padList.find(item => padDistance(item, xs[i], zs[i]) <= (item.level || 0))
      if (pad) { pinned[i] = 1; h[i] = pad.y + AREA_LIFT }
      const other = quickRoad(xs[i], zs[i])
      if (other && other.dist < other.road.halfWidth + LANDING) {
        pinned[i] = 1; h[i] = lerp(other.road.ys[other.i], other.road.ys[other.i + 1], other.t)
        if (!cluster || cluster.other !== other.road || i - cluster.last > 3) { cluster = { other: other.road, best: Infinity }; junctions.push(cluster) }
        cluster.last = i
        if (other.dist < cluster.best) Object.assign(cluster, { best: other.dist, x: xs[i], y: h[i], z: zs[i], a: { road, s: i * road.step }, b: { road: other.road, s: (other.i + other.t) * other.road.step } })
      }
    }
    // Relax the height profile: smooth grades that still follow the land and meet other roads.
    for (let pass = 0; pass < 500; pass++) for (let i = 0; i <= segments; i++) {
      if (pinned[i]) continue
      const a = i > 0 ? h[i - 1] : road.closed ? h[segments - 1] : h[1], b = i < segments ? h[i + 1] : road.closed ? h[1] : h[segments - 1]
      h[i] += 1.8 * ((a + b) / 2 * (1 - road.follow) + wish[i] * road.follow - h[i])
    }
    // Cap the grade: average the lowest profile that stays above the land and the highest that stays below it.
    const rise = def.grade * road.step, cut = h.slice(), fill = h.slice(), loops = road.closed ? 2 : 1
    const high = h.map((y, i) => pinned[i] ? y : 1e6), low = h.map((y, i) => pinned[i] ? y : -1e6) // Reachable from the fixed points.
    for (let k = 0; k < loops; k++) {
      for (let i = 1; i <= segments; i++) { cut[i] = Math.min(cut[i], cut[i - 1] + rise); fill[i] = Math.max(fill[i], fill[i - 1] - rise); high[i] = Math.min(high[i], high[i - 1] + rise); low[i] = Math.max(low[i], low[i - 1] - rise) }
      for (let i = segments - 1; i >= 0; i--) { cut[i] = Math.min(cut[i], cut[i + 1] + rise); fill[i] = Math.max(fill[i], fill[i + 1] - rise); high[i] = Math.min(high[i], high[i + 1] + rise); low[i] = Math.max(low[i], low[i + 1] - rise) }
      if (road.closed) { cut[0] = cut[segments] = Math.min(cut[0], cut[segments]); fill[0] = fill[segments] = Math.max(fill[0], fill[segments]) }
    }
    for (let i = 0; i <= segments; i++) if (!pinned[i]) h[i] = clamp((cut[i] + fill[i]) / 2, low[i], high[i])
    for (let pass = 0; pass < 24; pass++) for (let i = 1; i < segments; i++) if (!pinned[i]) h[i] = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4
    if (road.closed) h[segments] = h[0] = (h[1] + h[segments - 1]) / 2
    ys.set(h)
    const index = roads.push(road) - 1; roadById[road.id] = road
    for (let i = 0; i < segments; i++) {
      const x0 = Math.floor((Math.min(xs[i], xs[i + 1]) - REACH + 4096) / BUCKET), x1 = Math.floor((Math.max(xs[i], xs[i + 1]) + REACH + 4096) / BUCKET)
      const z0 = Math.floor((Math.min(zs[i], zs[i + 1]) - REACH + 4096) / BUCKET), z1 = Math.floor((Math.max(zs[i], zs[i + 1]) + REACH + 4096) / BUCKET)
      for (let bx = x0; bx <= x1; bx++) for (let bz = z0; bz <= z1; bz++) {
        const key = bx * 1024 + bz
        if (!buckets.has(key)) buckets.set(key, [])
        buckets.get(key).push(index, i)
      }
    }
  }
  for (const j of junctions) { delete j.other; delete j.best; delete j.last }

  // Terrain grid: row = z, column = x, heights[row * side + column].
  const heights = new Float32Array(side * side)
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) heights[j * side + i] = natural(i * MAP_CELL - MAP_HALF, j * MAP_CELL - MAP_HALF)
  {
    const RANGE = 52, nearest = new Float32Array(side * side).fill(1e9), nearY = new Float32Array(side * side), sum = new Float32Array(side * side), sumY = new Float32Array(side * side)
    for (const road of roads) for (let s = 0; s < road.segments; s++) {
      const ax = road.xs[s], az = road.zs[s], dx = road.xs[s + 1] - ax, dz = road.zs[s + 1] - az, len2 = dx * dx + dz * dz
      const i0 = Math.max(0, Math.ceil((ax - RANGE + MAP_HALF) / MAP_CELL)), i1 = Math.min(n, Math.floor((ax + RANGE + MAP_HALF) / MAP_CELL))
      const j0 = Math.max(0, Math.ceil((az - RANGE + MAP_HALF) / MAP_CELL)), j1 = Math.min(n, Math.floor((az + RANGE + MAP_HALF) / MAP_CELL))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * MAP_CELL - MAP_HALF, z = j * MAP_CELL - MAP_HALF
        const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - road.halfWidth
        if (d > RANGE) continue
        const y = lerp(road.ys[s], road.ys[s + 1], t), k = j * side + i, w = 1 / (Math.max(0, d) + 1.5) ** 3
        sum[k] += w; sumY[k] += w * y
        if (d < nearest[k]) { nearest[k] = d; nearY[k] = y }
      }
    }
    for (let k = 0; k < heights.length; k++) {
      const d = nearest[k]
      if (d > 46) continue
      const pad = padList.find(item => padDistance(item, (k % side) * MAP_CELL - MAP_HALF, Math.floor(k / side) * MAP_CELL - MAP_HALF) === 0)
      if (pad) { heights[k] = pad.y - (d < SHELF ? DROP - AREA_LIFT : 0); continue }
      const y = lerp(nearY[k], sumY[k] / sum[k], smoothstep(SHELF - 2, SHELF + 8, d))
      heights[k] = lerp(y - DROP, heights[k], smoothstep(SHELF, 46, d))
    }
  }
  /** Terrain only (matches the mesh triangles: each cell is split from its south-west to its north-east corner). */
  function terrainAt(x, z) {
    const gx = clamp((x + MAP_HALF) / MAP_CELL, 0, n - 1e-4), gz = clamp((z + MAP_HALF) / MAP_CELL, 0, n - 1e-4)
    const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * side + i
    const a = heights[k], b = heights[k + 1], c = heights[k + side], d = heights[k + side + 1]
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
  }
  // Paved areas by 64 m square, so that a look-up is quick anywhere on the map.
  const areaCells = new Map()
  for (const area of areas) for (let i = Math.floor((area.x - area.hx + 4096) / 64); i <= Math.floor((area.x + area.hx + 4096) / 64); i++) for (let j = Math.floor((area.z - area.hz + 4096) / 64); j <= Math.floor((area.z + area.hz + 4096) / 64); j++) {
    const key = i * 1024 + j
    if (!areaCells.has(key)) areaCells.set(key, [])
    areaCells.get(key).push(area)
  }
  const areaAt = (x, z) => {
    const near = areaCells.get(Math.floor((x + 4096) / 64) * 1024 + Math.floor((z + 4096) / 64))
    if (near) for (const area of near) if (Math.abs(x - area.x) <= area.hx && Math.abs(z - area.z) <= area.hz) return area
    return null
  }
  /** Level of the lake or the sea that belongs to a point, or null. The ground is under water where it lies lower. */
  function waterAt(x, z) {
    if (z > COAST) return inland(x, z) < 12 ? SEA.y : null
    return Math.abs(x - LAKE.x) < LAKE.rx * 1.4 && Math.abs(z - LAKE.z) < LAKE.rz * 1.4 ? LAKE.y : null
  }
  /** Out of deep water: the nearest dry place, straight ashore. */
  function dryLand(x, z) {
    const sea = z > COAST, out = {}, e = 4
    let dx = x - LAKE.x, dz = z - LAKE.z
    if (sea) { dx = inland(x + e, z) - inland(x - e, z); dz = inland(x, z + e) - inland(x, z - e) }
    const l = Math.hypot(dx, dz) || 1
    for (let r = 0; r < 1600; r += 3) { const px = x + dx / l * r, pz = z + dz / l * r; if (groundAt(px, pz, out).surface !== 'water') return { x: px + dx / l * 2, z: pz + dz / l * 2 } }
    return { x, z }
  }
  /** Drivable ground. Fills out = { y, surface, road, area }. */
  function groundAt(x, z, out = {}) {
    out.road = null; out.area = areaAt(x, z)
    if (out.area) { out.y = out.area.y; out.surface = out.area.surface; return out }
    const hitRoad = quickRoad(x, z)
    if (hitRoad && hitRoad.dist < hitRoad.road.halfWidth + VERGE) {
      const { road, dist, i, t } = hitRoad, y = lerp(road.ys[i], road.ys[i + 1], t)
      if (dist <= road.halfWidth) { out.y = y; out.surface = 'asphalt'; out.road = road; return out }
      out.y = lerp(y, terrainAt(x, z), (dist - road.halfWidth) / VERGE); out.surface = 'gravel'
      return out
    }
    out.y = terrainAt(x, z)
    const level = waterAt(x, z)
    out.surface = level !== null && out.y < level - .2 ? 'water' : z > COAST && sandAt(x, z) > .5 ? 'sand' : out.y > 190 ? 'snow' : 'grass'
    return out
  }
  const scratch = {}
  const heightAt = (x, z) => groundAt(x, z, scratch).y
  function normalAt(x, z, out = { x: 0, y: 1, z: 0 }, e = .8) {
    const nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(nx, 2 * e, nz)
    out.x = nx / l; out.y = 2 * e / l; out.z = nz / l
    return out
  }
  const byId = road => typeof road === 'string' ? roadById[road] : road
  const wrapS = (road, s) => road.closed ? ((s % road.length) + road.length) % road.length : clamp(s, 0, road.length)
  /** World position of a point on a road. lateral > 0 is right of increasing s. */
  function roadPose(road, s, lateral = 0, out = {}) {
    road = byId(road)
    const f = wrapS(road, s) / road.step, i = Math.min(road.segments - 1, Math.floor(f)), t = f - i
    const h0 = road.hs[i], turn = Math.atan2(Math.sin(road.hs[i + 1] - h0), Math.cos(road.hs[i + 1] - h0)), h = h0 + turn * t
    out.x = lerp(road.xs[i], road.xs[i + 1], t) + Math.cos(h) * lateral
    out.z = lerp(road.zs[i], road.zs[i + 1], t) + Math.sin(h) * lateral
    out.y = lerp(road.ys[i], road.ys[i + 1], t)
    out.heading = h; out.pitch = Math.atan2(road.ys[i + 1] - road.ys[i], road.step); out.curvature = turn / road.step
    return out
  }
  /** Lateral offset of a lane centre. dir = 1 drives along increasing s, -1 the other way. lane 0 is nearest the centre line. */
  const laneOffset = (road, lane, dir) => { road = byId(road); return (road.median / 2 + (lane + .5) * road.laneWidth) * dir * (DRIVE_SIDE === 'right' ? 1 : -1) }
  function nearestRoad(x, z, maxDist = 80, filter) {
    const best = { dist: maxDist, edge: 0, road: null, i: 0, t: 0 }, r = Math.ceil(maxDist / BUCKET)
    const bx = Math.floor((x + 4096) / BUCKET), bz = Math.floor((z + 4096) / BUCKET)
    for (let i = bx - r; i <= bx + r; i++) for (let j = bz - r; j <= bz + r; j++) {
      const list = buckets.get(i * 1024 + j)
      if (list) for (let k = 0; k < list.length; k += 2) if (!filter || filter(roads[list[k]])) hit(roads[list[k]], list[k + 1], x, z, best)
    }
    if (!best.road) return null
    const s = (best.i + best.t) * best.road.step, pose = roadPose(best.road, s)
    return { road: best.road, s, dist: best.dist, lateral: (x - pose.x) * Math.cos(pose.heading) + (z - pose.z) * Math.sin(pose.heading), ...pose }
  }
  /** km/h, or null away from roads. */
  const speedLimitAt = (x, z) => { const r = quickRoad(x, z); return r && r.dist < r.road.halfWidth + 1 ? r.road.limit : null }
  function placeName(x, z) {
    if (padDistance(pads.house, x, z) < 30) return 'Home'
    if (x > -552 && x < -358 && z > 744 && z < 846) return 'Proving Ground'
    if (padDistance(pads.strip, x, z) < 30) return 'Home Airfield'
    if (padDistance(pads.town, x, z) < 40) return 'Marlow Town'
    if (padDistance(pads.airport, x, z) < 30) return 'Valley International'
    if (padDistance(pads.base, x, z) < 6) return AIR_BASE.name
    if (padDistance(pads.silo, x, z) < 20) return 'Silo Field'
    if (padDistance(pads.capital, x, z) < 40) return 'Whitecrown'
    if (padDistance(pads.villa, x, z) < 30) return VILLA.name
    if (padDistance(pads.amara, x, z) < 20) return AMARA.name
    const r = nearestRoad(x, z, 24)
    if (r) return r.road.name
    if (z > COAST && inland(x, z) < 70) return inland(x, z) < 0 ? SEA.name : 'Amara Beach'
    if (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.25) return 'Mirror Lake'
    return z < -950 ? 'High Alps' : 'Alpine Valley'
  }
  return { size: MAP_SIZE, half: MAP_HALF, cell: MAP_CELL, n, side, heights, pads, areas, roads, roadById, junctions, lake: LAKE, sea: SEA, waterAt, dryLand, terrainAt, groundAt, heightAt, normalAt, roadPose, laneOffset, nearestRoad, quickRoad, wrapS, speedLimitAt, placeName }
}
