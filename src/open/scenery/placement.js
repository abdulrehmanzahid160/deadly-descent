// Where everything in the landscape goes. Pure logic: runs in Node, seeded, no Three.js.
import { AIR_BASE, AIRPORT, AMARA, CAPITAL, HOME_AIRFIELD, HOUSE, LAKE, PLAY_LIMIT } from '../core/mapData.js'
import { seeded, fbm, noise2, ridged, smoothstep, clamp, lerp, wrapAngle } from '../core/noise.js'
import { coast, sandAt } from '../core/sea.js'

export const TREE_CHUNK = 128
export const LAND_REACH = 6500 // Outer edge of the land drawn beyond the map.
export const TREE_MARGIN = 640 // Trees continue this far past the map edge.
export const SPECIES = { spruce: 0, fir: 1, broadleaf: 2, bush: 3 }
const ROAD_TREE_GAP = 5.2 // From the edge of the asphalt to the nearest trunk.
export const RAIL_GAP = .95 // From the edge of the asphalt to a guard rail.

const rectDistance = (r, x, z) => {
  const dx = Math.abs(x - r.x) - r.hx, dz = Math.abs(z - r.z) - r.hz
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz)
}

/** Ground height outside the map. Repeats the map's own formula at the border, so the two meet, then grows into high ranges. */
export function outerHeight(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), south = smoothstep(700, 1200, z)
  let h = 42 + fbm(x / 640 + 3.1, z / 640 - 7.7, 3) * 34 * (1 - .75 * smoothstep(720, 1120, z)) + fbm(x / 150, z / 150, 3) * 2.6
  const sides = smoothstep(1580, 2060, ax) * lerp(230, 60, south), north = smoothstep(-1640, -2060, z) * 300, bottom = smoothstep(1700, 2060, z) * 60
  h += Math.max(sides, north, bottom) * (.5 + ridged(x / 420 + 9, z / 420, 4) * .85)
  const out = Math.hypot(Math.max(0, ax - 2048), Math.max(0, az - 2048))
  // The ridge under the pass runs off the north edge of the map and sinks into the ranges behind it.
  h += smoothstep(-930, -1500, z) * Math.exp(-(((x + 270) / 760) ** 4)) * (188 + ridged(x / 330, z / 330, 4) * 34) * (1 - smoothstep(150, 1500, out))
  if (out <= 0) return coast(x, z, h)
  const r = Math.hypot(x, z), low = smoothstep(.1, .8, z / r) // The ranges are lower in the south, under the approach path.
  const wx = x + fbm(x / 900 + 5, z / 900, 2) * 420, wz = z + fbm(x / 900 - 8, z / 900 + 3, 2) * 420
  const peaks = ridged(wx / 1650 + 2.7, wz / 1650 - 1.3, 5), spine = smoothstep(500, 2500, out) * (1 - .45 * smoothstep(3300, 4500, out))
  h += spine * (190 + 1330 * peaks ** 1.25) * lerp(1, .56, low)
  return coast(x, z, h + smoothstep(120, 900, out) * fbm(x / 330 - 4, z / 330 + 6, 3) * 46, smoothstep(0, 900, out))
}

export function createRules(map) {
  const pads = Object.values(map.pads), eyeY = map.pads.house.y + 2
  const slopeAt = (x, z) => Math.hypot(map.terrainAt(x + 3, z) - map.terrainAt(x - 3, z), map.terrainAt(x, z + 3) - map.terrainAt(x, z - 3)) / 6
  /** Distance to the nearest road edge or paved area; negative on it. Only exact within about 12 m of a road. */
  function pavedEdge(x, z) {
    const r = map.quickRoad(x, z)
    let d = r ? r.dist - r.road.halfWidth : 40
    if (z > 530 || z < -1540 || x < -1440) for (const area of map.areas) d = Math.min(d, rectDistance(area, x, z))
    return d
  }
  const padEdge = (x, z) => { let d = 1e9; for (const pad of pads) d = Math.min(d, rectDistance(pad, x, z)); return d }
  /** Aircraft leave and arrive low over these widening strips: { runway, free length past each end }. */
  const approaches = [{ runway: AIRPORT.runway, free: 950 }, { runway: HOME_AIRFIELD.runway, free: 320 }, { runway: CAPITAL.runway, free: 320 }, { runway: AIR_BASE.runway, free: 420 }]
  const onApproach = (x, z) => approaches.some(({ runway, free }) => {
    const s = Math.sin(runway.heading), c = Math.cos(runway.heading), dx = x - runway.x, dz = z - runway.z, along = Math.abs(dx * s - dz * c) - runway.length / 2
    return along > -40 && along < free && Math.abs(dx * c + dz * s) < runway.width / 2 + 32 + Math.max(0, along) * .13
  })
  /** The view from the terrace to the lake: how high something may stand here without hiding the water, or Infinity outside it. */
  function sightLine(x, z) {
    const front = HOUSE.building.z - HOUSE.building.hz, dz = front - z
    if (dz < 0 || z < LAKE.z) return Infinity
    const centre = lerp(HOUSE.building.x, LAKE.x - 60, clamp(dz / 560, 0, 1))
    if (Math.abs(x - centre) > 95 + dz * .3) return Infinity
    return lerp(eyeY, LAKE.y, clamp(dz / (front - LAKE.z - LAKE.rz), 0, 1)) - 2
  }
  const junctionNear = (x, z, r) => map.junctions.some(j => Math.abs(j.x - x) < r && Math.abs(j.z - z) < r && Math.hypot(j.x - x, j.z - z) < r)
  const inLake = (x, z, y) => y < LAKE.y + .6 && Math.abs(x - LAKE.x) < LAKE.rx * 1.5 && Math.abs(z - LAKE.z) < LAKE.rz * 1.5
  /** In the sea or on its beach. */
  const byTheSea = (x, z) => z > 1200 && sandAt(x, z) > .05
  /** May something `size` metres wide stand here? gap = clear space to asphalt. */
  function isFree(x, z, gap = 2.4, padGap = 6) {
    if (padEdge(x, z) < padGap || onApproach(x, z) || pavedEdge(x, z) < gap) return false
    return !inLake(x, z, map.terrainAt(x, z)) && !byTheSea(x, z)
  }
  return { slopeAt, pavedEdge, padEdge, onApproach, sightLine, junctionNear, inLake, byTheSea, isFree }
}

/** Out in the ranges woods and snow begin higher than on the map: metres to take off a height there. Same formula in shared.js. */
export const rangeLift = (x, z) => smoothstep(2060, 3500, Math.max(Math.abs(x), Math.abs(z))) * 330

/** Forest density 0..1 from position and ground height. */
export function forestDensity(x, z, y, extra = 0) {
  if (y > 214) return 0
  const far = Math.max(Math.abs(x), Math.abs(z)), r = Math.hypot(x - 500, z - 250)
  const n = fbm(x / 430 + 11.3, z / 430 - 4.2, 3) + noise2(x / 74 + 3, z / 74) * .11
  const bias = smoothstep(58, 105, y) * .2 + smoothstep(1250, 1700, far) * .22 + smoothstep(-820, -1050, z) * .16 - .3 * (1 - smoothstep(330, 620, r))
  const treeline = 1 - smoothstep(156, 208, y + noise2(x / 90, z / 90) * 16)
  return smoothstep(0, .22, n + bias + extra) * treeline
}

/** Forest density at every map grid point (used for trees and for the ground texture). */
export function forestGrid(map, rules) {
  const { side, cell, half, heights } = map, grid = new Float32Array(side * side)
  for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) {
    const x = i * cell - half, z = j * cell - half, y = heights[k]
    if (rules.inLake(x, z, y - .5) || rules.byTheSea(x, z)) continue
    const pad = rules.padEdge(x, z)
    if (pad < 4 || rules.onApproach(x, z)) continue
    // The estate's hill is wooded, except where trees would hide the lake from the house.
    const hill = (1 - smoothstep(150, 260, Math.hypot((x + 745) / 2.1, z - 770))) * .3
    grid[k] = forestDensity(x, z, y, hill) * smoothstep(2, 12, rules.sightLine(x, z) - y) * smoothstep(4, 30, pad)
  }
  return grid
}

function sampleGrid(map, grid, x, z) {
  const gx = clamp((x + map.half) / map.cell, 0, map.n - 1e-4), gz = clamp((z + map.half) / map.cell, 0, map.n - 1e-4), i = Math.floor(gx), j = Math.floor(gz), k = j * map.side + i
  return lerp(lerp(grid[k], grid[k + 1], gx - i), lerp(grid[k + map.side], grid[k + map.side + 1], gx - i), gz - j)
}

/** Marks 16 m cells within `reach` of a road, so later loops can test "near a road" cheaply. */
function roadZone(map, reach) {
  const size = 256, cell = 16, zone = new Uint8Array(size * size), k = Math.ceil(reach / cell)
  for (const road of map.roads) for (let i = 0; i <= road.segments; i += 2) {
    const ci = Math.floor((road.xs[i] + 2048) / cell), cj = Math.floor((road.zs[i] + 2048) / cell)
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) if (a * a + b * b <= (k + .5) ** 2) { const q = ci + a, w = cj + b; if (q >= 0 && w >= 0 && q < size && w < size) zone[w * size + q] = 1 }
  }
  return (x, z) => zone[clamp(Math.floor((z + 2048) / cell), 0, size - 1) * size + clamp(Math.floor((x + 2048) / cell), 0, size - 1)] === 1
}

/** Trees and bushes, grouped in square chunks. Each plant is 8 floats: x, y, z, height, angle, tint, width factor, species + rank.
 *  Rank (0..1) is the order in which plants disappear with distance. Inside a chunk trees come first, bushes last. */
export function plantForest(map, rules, grid) {
  const rng = seeded(4152), nearRoad = roadZone(map, 44), chunks = new Map(), trunks = []
  const reach = map.half + TREE_MARGIN, across = Math.ceil(reach * 2 / TREE_CHUNK)
  const chunkAt = (x, z) => {
    const i = Math.floor((x + reach) / TREE_CHUNK), j = Math.floor((z + reach) / TREE_CHUNK), id = j * across + i
    if (!chunks.has(id)) chunks.set(id, { x: (i + .5) * TREE_CHUNK - reach, z: (j + .5) * TREE_CHUNK - reach, minY: 1e9, maxY: -1e9, trees: [], bushes: [] })
    return chunks.get(id)
  }
  function add(x, y, z, h, species, width) {
    const chunk = chunkAt(x, z)
    ;(species === SPECIES.bush ? chunk.bushes : chunk.trees).push([x, y - h * .012, z, h, rng() * Math.PI * 2, rng(), width, species])
    chunk.minY = Math.min(chunk.minY, y); chunk.maxY = Math.max(chunk.maxY, y + h)
  }
  const STEP = 7
  for (let z = -map.half + 3; z < map.half - 3; z += STEP) for (let x = -map.half + 3; x < map.half - 3; x += STEP) {
    const roll = rng(), px = x + (rng() - .5) * STEP * .95, pz = z + (rng() - .5) * STEP * .95
    const wood = sampleGrid(map, grid, px, pz)
    // Woods thicken inwards; bushes grow along their edge; a few single trees stand in the meadows.
    const edge = wood * (1 - wood) * 4, chance = wood > .02 ? .06 + wood * .8 : .007, bush = roll > 1 - (.012 + edge * .16)
    if (roll > chance && !bush) continue
    const y = map.terrainAt(px, pz)
    if (y > 212 || rules.slopeAt(px, pz) > .92) continue
    const near = nearRoad(px, pz)
    if (!rules.isFree(px, pz, bush ? 3 : ROAD_TREE_GAP, bush ? 8 : 12)) continue
    if (near && rules.junctionNear(px, pz, 30)) continue // Keep junctions easy to see into.
    if (bush) { if (y + 2.4 < rules.sightLine(px, pz)) add(px, y, pz, .9 + rng() * 1.5, SPECIES.bush, .8 + rng() * .5); continue }
    const high = smoothstep(120, 205, y), leafy = (1 - smoothstep(48, 92, y)) * (wood < .45 ? .75 : .2) + (wood <= .02 && y < 90 ? .3 : 0)
    const species = rng() < leafy ? SPECIES.broadleaf : noise2(px / 130, pz / 130) + (rng() - .5) * .9 > .05 ? SPECIES.fir : SPECIES.spruce
    const h = species === SPECIES.broadleaf ? 6.5 + rng() * 5.5 : (9.5 + rng() ** 1.5 * 10.5) * (1 - .55 * high) * (.78 + .22 * wood)
    if (y + h > rules.sightLine(px, pz)) continue
    add(px, y, pz, h, species, .85 + rng() * .3)
    if (near || rules.padEdge(px, pz) < 70) trunks.push({ x: px, z: pz, r: .16 + h * .011, y, h })
  }
  // Lime trees and firs line the winding drive up to the house.
  const drive = map.roadById.driveway
  for (let s = 26, k = 0; s < drive.length - 44; s += 13, k++) for (const side of k % 3 === 2 ? [-1, 1] : [k % 2 ? 1 : -1]) {
    const p = map.roadPose(drive, s + rng() * 3, side * (drive.halfWidth + 4 + rng() * 1.2)), y = map.terrainAt(p.x, p.z), leafy = rng() < .7, h = leafy ? 7 + rng() * 3 : 8 + rng() * 4
    if (!rules.isFree(p.x, p.z, 3.4, 6) || y + h > rules.sightLine(p.x, p.z)) continue
    add(p.x, y, p.z, h, leafy ? SPECIES.broadleaf : SPECIES.fir, .8 + rng() * .2); trunks.push({ x: p.x, z: p.z, r: .26, y, h })
  }
  // A thinner belt outside the map, so the woods do not stop at a line.
  const WIDE = 10
  for (let z = -reach + 4; z < reach - 4; z += WIDE) for (let x = -reach + 4; x < reach - 4; x += WIDE) {
    if (Math.abs(x) < map.half && Math.abs(z) < map.half) continue
    const roll = rng(), px = x + (rng() - .5) * WIDE, pz = z + (rng() - .5) * WIDE
    if (roll > .8 || (Math.abs(px) < map.half && Math.abs(pz) < map.half)) continue
    const y = outerHeight(px, pz)
    if (y > 208 || sandAt(px, pz) > .02) continue
    if (roll < forestDensity(px, pz, y) * .8) add(px, y - .8, pz, 11 + rng() * 8, rng() < .5 ? SPECIES.spruce : SPECIES.fir, .9 + rng() * .3)
  }
  const list = [...chunks.values()], total = list.reduce((n, c) => n + c.trees.length + c.bushes.length, 0), data = new Float32Array(total * 8)
  let at = 0
  for (const c of list) {
    c.start = at; c.treeCount = c.trees.length; c.count = c.treeCount + c.bushes.length
    for (const group of [c.trees, c.bushes]) {
      for (let i = group.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [group[i], group[j]] = [group[j], group[i]] }
      group.forEach((p, i) => { p[7] += (i + .5) / group.length * .98; data.set(p, at * 8); at++ })
    }
    delete c.trees; delete c.bushes
  }
  return { data, count: total, chunks: list, trunks }
}

/** Boulders and stones: { x, y, z, r, angle, tint }, largest first. On a slope they sit deeper, so that no side hangs in the air. */
export function placeRocks(map, rules) {
  const rng = seeded(771), rocks = [], STEP = 19
  for (let z = -PLAY_LIMIT; z < PLAY_LIMIT; z += STEP) for (let x = -PLAY_LIMIT; x < PLAY_LIMIT; x += STEP) {
    const roll = rng(), px = x + rng() * STEP, pz = z + rng() * STEP, size = rng(), y = map.terrainAt(px, pz)
    const slope = rules.slopeAt(px, pz), high = smoothstep(90, 190, y), scree = smoothstep(.35, .8, slope)
    if (roll > .035 + high * .22 + scree * .3 + (noise2(px / 60, pz / 60) > .45 ? .22 : 0)) continue
    const r = .28 + size ** 4 * (1.1 + high * 1.9) + size * .3
    if (!rules.isFree(px, pz, 3.2 + r * 1.6, 12 + r)) continue
    rocks.push({ x: px, y: y - r * .7 * Math.min(1.3, slope), z: pz, r, angle: rng() * 6.28, tint: rng() })
  }
  return rocks.sort((a, b) => b.r - a.r)
}

/** s-ranges of a road that must stay open because another road joins there: [{ s, reach, junction, other }]. */
export function junctionZones(map, road) {
  const zones = []
  for (const j of map.junctions) for (const [self, other] of [[j.a, j.b], [j.b, j.a]]) if (self.road === road) {
    const a = map.roadPose(road, self.s), b = map.roadPose(other.road, other.s), sin = Math.max(.45, Math.abs(Math.sin(a.heading - b.heading)))
    zones.push({ s: self.s, reach: other.road.halfWidth / sin, junction: j, other: other.road, otherS: other.s, main: self.road === j.b.road })
  }
  return zones
}
export const alongDistance = (road, a, b) => { const d = Math.abs(a - b); return road.closed ? Math.min(d, road.length - d) : d }

/** Guard rails, and low stone walls along the drive: [{ road, side, stone, points: [{ x, y, z, heading, s }] }], one point every 4 m. */
export function planRails(map, rules) {
  const runs = [], STEP = 4
  for (const road of map.roads) {
    const stone = road.type === 'drive'
    if (road.type !== 'highway' && road.type !== 'pass' && !stone) continue
    const zones = junctionZones(map, road), n = Math.floor(road.length / STEP), pass = road.type === 'pass'
    const pose = {}, mean = new Float32Array(n)
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = -3; k <= 3; k++) sum += map.roadPose(road, (i + k) * STEP, 0, pose).curvature; mean[i] = sum / 7 }
    for (const side of [-1, 1]) {
      const want = new Uint8Array(n)
      for (let i = 0; i < n; i++) {
        const s = i * STEP, outer = Math.sign(mean[i]) === -side && Math.abs(mean[i]) > (stone ? 1 / 95 : pass ? 1 / 85 : 1 / 640)
        const y = map.roadPose(road, s, side * (road.halfWidth + 13), pose).y
        const fall = y - Math.min(map.terrainAt(pose.x, pose.z), (map.roadPose(road, s, side * (road.halfWidth + 22), pose), map.terrainAt(pose.x, pose.z) + 1.5))
        if (outer || (!stone && fall > (pass ? 2.6 : 4.2))) want[i] = 1
      }
      const wrap = i => road.closed ? (i + n) % n : clamp(i, 0, n - 1)
      const grown = want.map((_, i) => { for (let k = -4; k <= 4; k++) if (want[wrap(i + k)]) return 1; return 0 })
      // Close short gaps before cutting the junctions out, so that a cut always survives.
      for (let i = 0; i < n; i++) if (!grown[i] && grown[wrap(i - 1)]) { let k = 1; while (k < 9 && !grown[wrap(i + k)]) k++; if (k < 9) for (let q = 0; q < k; q++) grown[wrap(i + q)] = 1 }
      for (let i = 0; i < n; i++) {
        const s = i * STEP, p = map.roadPose(road, s, side * (road.halfWidth + RAIL_GAP), pose)
        if (zones.some(zone => alongDistance(road, s, zone.s) < zone.reach + 15) || rules.padEdge(p.x, p.z) < 2) { grown[i] = 0; continue }
        // Never inside another road, nor on another leg of the same hairpin.
        const hit = map.quickRoad(p.x, p.z)
        if (!hit || hit.road !== road || hit.dist - road.halfWidth < RAIL_GAP - .4 || alongDistance(road, (hit.i + hit.t) * road.step, s) > 12) grown[i] = 0
      }
      let start = 0
      if (road.closed) while (start < n && grown[start]) start++ // Begin in a gap, so no run is split at s = 0.
      let run = null
      const close = () => { if (run && run.points.length >= (stone ? 4 : 7)) runs.push(run); run = null }
      for (let k = 0; k < n; k++) {
        const i = road.closed ? (start + k) % n : k
        if (!grown[i]) { close(); continue }
        run ||= { road, side, stone, points: [] }
        const p = map.roadPose(road, i * STEP, side * (road.halfWidth + RAIL_GAP), {})
        run.points.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, s: i * STEP })
      }
      close()
    }
  }
  return runs
}

/** White marker posts beside the open roads, where there is no guard rail: [{ x, y, z, heading, side }]. */
export function planPosts(map, rules, rails) {
  const posts = [], railed = new Map()
  for (const run of rails) for (const p of run.points) railed.set(`${run.road.id}${run.side}${Math.round(p.s / 4)}`, 1)
  for (const road of map.roads) {
    const gap = { highway: 48, road: 40, pass: 24 }[road.type]
    if (!gap) continue
    const zones = junctionZones(map, road)
    for (let s = gap / 2; s < road.length; s += gap) for (const side of [-1, 1]) {
      if (railed.has(`${road.id}${side}${Math.round(s / 4)}`) || zones.some(zone => alongDistance(road, s, zone.s) < zone.reach + 9)) continue
      const p = map.roadPose(road, s, side * (road.halfWidth + 1.25), {})
      if (rules.padEdge(p.x, p.z) < 3 || rules.pavedEdge(p.x, p.z) < 1) continue
      posts.push({ x: p.x, y: map.heightAt(p.x, p.z), z: p.z, heading: p.heading, side })
    }
  }
  return posts
}

// Where a joining road leads: junction 'a' road id + end ('start' or 'end') -> names on the sign.
const LEADS = {
  'valley-road:start': ['Home', 'Marlow Town'], 'valley-road:end': ['Marlow Town'], 'avenue:start': ['Marlow Town'], 'avenue:end': ['Marlow Town'],
  'airport-road:start': [AIRPORT.name], 'amara-road:start': [AMARA.name], 'pass:start': ['Col de la Mort'], 'pass:end': ['Col de la Mort'], 'capital-road:start': [CAPITAL.name], 'capital-road:end': [CAPITAL.name], 'driveway:start': ['Home'], 'base-road:start': [AIR_BASE.name],
}

/** Signs: { x, y, z, heading (the way the reader travels), type, label, lines, size: {w, h}, lift, posts }. */
export function planSigns(map, rules) {
  const signs = [], TAKEN = 9
  function put(road, s, dir, off, sign) {
    const length = road.length
    if (road.closed) s = ((s % length) + length) % length; else if (s < 4 || s > length - 4) return false
    const p = map.roadPose(road, s, dir * (road.halfWidth + off), {})
    if (rules.pavedEdge(p.x, p.z) < Math.min(1.2, off - .2) || signs.some(o => Math.hypot(o.x - p.x, o.z - p.z) < (sign.type === 'chevron' ? 3 : TAKEN))) return false
    signs.push({ x: p.x, y: map.heightAt(p.x, p.z), z: p.z, heading: p.heading + (dir < 0 ? Math.PI : 0), lift: 2.1, posts: 1, ...sign })
    return true
  }
  const town = (road, s) => rules.padEdge(map.roadPose(road, s).x, map.roadPose(road, s).z) < 0
  const small = { size: { w: .8, h: .8 } }
  // Direction signs before each junction outside the town, on the right-hand side for the reader.
  for (const j of map.junctions) {
    const main = j.b.road, side = j.a.road, atStart = j.a.s < side.length / 2, names = LEADS[`${side.id}:${atStart ? 'start' : 'end'}`]
    if (!names || side.type === 'street' && main.type === 'street') continue
    const inward = map.roadPose(side, atStart ? j.a.s + 30 : j.a.s - 30), here = map.roadPose(main, j.b.s)
    const right = (inward.x - here.x) * Math.cos(here.heading) + (inward.z - here.z) * Math.sin(here.heading) > 0
    for (const dir of [1, -1]) {
      const away = main.type === 'highway' ? 95 : 48, onRight = right === dir > 0
      put(main, j.b.s - dir * away, dir, main.type === 'highway' ? 3.4 : 2.6, { type: 'direction', lines: names.map(name => ({ name, arrow: onRight ? 'right' : 'left' })), size: { w: 3.9, h: .28 + names.length * .62 }, lift: 1.9, posts: 2 })
    }
    if (side.type !== 'drive') put(side, atStart ? j.a.s + main.halfWidth + 9 : j.a.s - main.halfWidth - 9, atStart ? -1 : 1, 1.7, { type: 'yield', ...small })
  }
  // Which way to the airfield and the mountain when leaving the town.
  const avenue = map.roadById.avenue
  put(avenue, 1330, 1, 2.6, { type: 'direction', lines: [{ name: AIRPORT.name, arrow: 'up' }], size: { w: 3.9, h: .9 }, lift: 1.9, posts: 2 })
  put(avenue, 640, -1, 2.6, { type: 'direction', lines: [{ name: 'Col de la Mort', arrow: 'up' }], size: { w: 3.9, h: .9 }, lift: 1.9, posts: 2 })
  // Speed limits after junctions, and again on long stretches. The town limit starts at its edge.
  for (const road of map.roads) {
    if (road.type === 'drive') continue
    const limit = { type: 'limit', label: String(road.limit), ...small }
    for (const zone of junctionZones(map, road)) for (const dir of [1, -1]) if (!town(road, clamp(zone.s + dir * (zone.reach + 26), 0, road.length))) put(road, zone.s + dir * (zone.reach + 26), dir, 1.9, limit)
    if (road.length > 2500) for (let s = 650; s < road.length - 300; s += 1300) for (const dir of [1, -1]) if (!town(road, s)) put(road, s + dir * 30, dir, 1.9, limit)
    for (let s = 6, inside = town(road, 0); s < road.length; s += 6) {
      const now = town(road, s)
      if (now !== inside) {
        put(road, s, now ? 1 : -1, 1.9, { type: 'limit', label: '50', ...small })
        const entry = map.roadPose(road, now ? s : s - 6)
        put(road, s + (now ? -26 : 26), now ? 1 : -1, 2.4, { type: 'place', lines: [{ name: map.placeName(entry.x, entry.z) }], size: { w: 2.6, h: .8 }, lift: 1.5, posts: 2 })
      }
      inside = now
    }
  }
  // The pass: warnings at both ends, chevrons round the hairpins, a name board on top.
  const pass = map.roadById.pass, pose = {}
  put(pass, 60, 1, 1.9, { type: 'bends', ...small }); put(pass, pass.length - 60, -1, 1.9, { type: 'bends', ...small })
  let top = 0
  for (let i = 0; i <= pass.segments; i++) if (pass.ys[i] > pass.ys[top]) top = i
  put(pass, top * pass.step, 1, 3, { type: 'place', lines: [{ name: 'Col de la Mort' }, { name: `alt. ${Math.round(2240 + pass.ys[top])} m`, small: true }], size: { w: 3.4, h: 1.25 }, lift: 1.3, posts: 2 })
  for (let s = 40; s < pass.length - 40; s += 9) {
    let bend = 0
    for (let k = -2; k <= 2; k++) bend += map.roadPose(pass, s + k * 5, 0, pose).curvature / 5
    if (Math.abs(bend) < 1 / 42) continue
    const outside = bend > 0 ? -1 : 1
    // One board for each direction of travel, back to back a little apart. The arrow points into the bend.
    for (const dir of [1, -1]) put(pass, s + dir * 1.6, outside, 1.75, { type: 'chevron', label: (bend > 0) === (dir > 0) ? 'right' : 'left', size: { w: .75, h: .75 }, lift: .85, flip: dir !== outside })
  }
  for (const sign of signs) if (sign.flip) { sign.heading = wrapAngle(sign.heading + Math.PI); delete sign.flip }
  return signs
}
