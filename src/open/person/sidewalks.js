// Where people can walk: closed loops cut into one-metre steps, with the stretches that lie on a road marked,
// and links that join two loops across a street beside a junction. Pure logic, built once.
import { AIRPORT, PLACES } from '../core/mapData.js'

const KERB = 1.6 // Distance from the edge of the asphalt to the path of the stand-in loops.

function resample(points) {
  const n = points.length, lengths = points.map((p, i) => Math.hypot(points[(i + 1) % n].x - p.x, points[(i + 1) % n].z - p.z))
  const total = lengths.reduce((a, b) => a + b, 0), count = Math.max(8, Math.round(total)), xs = new Float32Array(count), zs = new Float32Array(count)
  let i = 0, start = 0
  for (let k = 0; k < count; k++) {
    const s = k * total / count
    while (i < n - 1 && s > start + lengths[i]) start += lengths[i++]
    const t = lengths[i] ? (s - start) / lengths[i] : 0, a = points[i], b = points[(i + 1) % n]
    xs[k] = a.x + (b.x - a.x) * t; zs[k] = a.z + (b.z - a.z) * t
  }
  return { count, step: total / count, xs, zs }
}

export const onRoad = (map, x, z, margin = 0) => { const r = map.quickRoad(x, z); return !!r && r.dist < r.road.halfWidth + margin }

export function makeLoop(map, points) {
  const loop = resample(points), { count, xs, zs } = loop
  loop.road = new Uint8Array(count); loop.links = new Map()
  for (let i = 0; i < count; i++) loop.road[i] = onRoad(map, xs[i], zs[i], .1) ? 1 : 0
  // For every step on a road: how many steps to the kerb, forwards and backwards.
  loop.left = [new Uint16Array(count), new Uint16Array(count)]
  for (const [k, dir] of [[0, 1], [1, -1]]) for (let i = 0; i < count; i++) if (loop.road[i]) { let n = 0; while (n < count && loop.road[(((i + n * dir) % count) + count) % count]) n++; loop.left[k][i] = n }
  let x = 0, z = 0, r = 0
  for (let i = 0; i < count; i++) { x += xs[i] / count; z += zs[i] / count }
  for (let i = 0; i < count; i++) r = Math.max(r, Math.hypot(xs[i] - x, zs[i] - z))
  return Object.assign(loop, { x, z, r })
}

// One straight crossing per junction arm and pair of loops, square to the road.
function linkLoops(map, loops) {
  for (const junction of map.junctions) {
    const near = loops.map(loop => { const out = []; for (let i = 0; i < loop.count; i++) if (!loop.road[i] && Math.hypot(loop.xs[i] - junction.x, loop.zs[i] - junction.z) < 26) out.push(i); return out })
    for (let a = 0; a < loops.length; a++) for (let b = a + 1; b < loops.length; b++) {
      const best = new Map(), A = loops[a], B = loops[b]
      for (const i of near[a]) for (const j of near[b]) {
        const dx = B.xs[j] - A.xs[i], dz = B.zs[j] - A.zs[i], length = Math.hypot(dx, dz)
        if (length < 6 || length > 19) continue
        const mx = A.xs[i] + dx / 2, mz = A.zs[i] + dz / 2, hit = map.quickRoad(mx, mz)
        if (!hit || hit.dist > hit.road.halfWidth) continue
        const { road } = hit, h = road.hs[hit.i], along = Math.abs(dx * Math.sin(h) - dz * Math.cos(h)) / length
        if (along > .2) continue
        const from = Math.hypot(mx - junction.x, mz - junction.z), key = `${road.id}${Math.sign((mx - junction.x) * Math.sin(h) - (mz - junction.z) * Math.cos(h))}`
        const score = length + from * .15, old = best.get(key)
        if (from > 7 && (!old || score < old.score)) best.set(key, { score, i, j, length })
      }
      for (const { i, j, length } of best.values()) {
        const add = (loop, k, link) => { if (!loop.links.has(k)) loop.links.set(k, []); loop.links.get(k).push(link) }
        add(A, i, { to: B, index: j, length }); add(B, j, { to: A, index: i, length })
      }
    }
  }
}

const oval = (x, z, along, across, heading) => Array.from({ length: 16 }, (_, i) => {
  const a = i / 16 * Math.PI * 2, u = Math.sin(a) * along, v = Math.cos(a) * across
  return { x: x + Math.sin(heading) * u + Math.cos(heading) * v, z: z - Math.cos(heading) * u + Math.sin(heading) * v }
})

/** Zones that can hold people: { id, x, z, r, loops, view }. */
export function createPaths({ map, sidewalks = [] }) {
  const { town, amara } = map.pads, { terminal } = AIRPORT, summit = PLACES.find(place => place.id === 'summit')
  const given = sidewalks.filter(points => points.length > 2).map(points => makeLoop(map, points)), near = (spot, reach) => given.filter(loop => Math.hypot(loop.x - spot.x, loop.z - spot.z) < reach)
  const streets = near(town, 480)
  if (!streets.length) {
    const ring = map.roadById.ring, points = []
    const inside = [1, -1].find(side => { const p = map.roadPose(ring, 0, side * 9); return Math.hypot(p.x - town.x, p.z - town.z) < Math.hypot(ring.xs[0] - town.x, ring.zs[0] - town.z) })
    for (let s = 0; s < ring.length; s += 4) { const p = map.roadPose(ring, s, inside * (ring.halfWidth + KERB)); points.push({ x: p.x, z: p.z }) }
    streets.push(makeLoop(map, points))
  }
  linkLoops(map, streets)
  const beach = near(amara, amara.hx)
  if (beach.length) linkLoops(map, beach)
  const zone = (id, loops, extra) => {
    const x = loops.reduce((s, l) => s + l.x, 0) / loops.length, z = loops.reduce((s, l) => s + l.z, 0) / loops.length
    return { id, loops, x, z, r: Math.max(...loops.map(l => Math.hypot(l.x - x, l.z - z) + l.r)), view: null, ...extra }
  }
  // The terminal's front faces the road from town (north).
  const doors = near(terminal, 130)
  if (!doors.length) doors.push(makeLoop(map, oval(terminal.x, terminal.z - terminal.hz - 4.2, terminal.hx * .72, 1.3, Math.PI / 2)))
  // The viewpoint: the level side of the road with the deeper drop beyond it.
  const outlook = near(summit, 130), road = map.nearestRoad(summit.x, summit.z, 60)
  let view = null
  if (road) {
    const side = [1, -1].map(k => {
      const x = road.x + Math.cos(road.heading) * k * (road.road.halfWidth + 4.6), z = road.z + Math.sin(road.heading) * k * (road.road.halfWidth + 4.6)
      return { k, x, z, drop: road.y - map.heightAt(road.x + Math.cos(road.heading) * k * 90, road.z + Math.sin(road.heading) * k * 90) - Math.abs(map.heightAt(x, z) - road.y) * 12 }
    }).sort((a, b) => b.drop - a.drop)[0]
    view = road.heading + side.k * Math.PI / 2
    if (!outlook.length) outlook.push(makeLoop(map, oval(side.x, side.z, 7, 1.2, road.heading)))
  }
  return [zone('town', streets), beach.length && zone('amara', beach), zone('terminal', doors), outlook.length && zone('summit', outlook, { view })].filter(Boolean)
}
