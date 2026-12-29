// Road surfaces, verges and the data for their painted markings. Pure logic: runs in Node, no Three.js.
import { clamp, lerp } from '../core/noise.js'
import { alongDistance, junctionZones } from './placement.js'

const VERGE = 2, SKIRT = 2.35 // The verge meets the ground at 2 m; a little more dips under it to hide the join.
const FAR = 30 // Stored as "no other road near".
const CHUNK = 512
export const FILLET = { open: 5, town: 3 } // Radius of the asphalt corner where two roads meet.
// Centre line styles.
export const CENTRE = { none: 0, dashed: 1, solid: 2, double: 3 }

/** Distance from a point to the edge of a road's asphalt, looking only near s. */
function edgeNear(road, s, reach, x, z) {
  const n = road.segments, k = Math.ceil(reach / road.step), from = Math.floor(s / road.step)
  let best = 1e9
  for (let q = from - k; q <= from + k; q++) {
    const i = road.closed ? ((q % n) + n) % n : q
    if (i < 0 || i >= n) continue
    const ax = road.xs[i], az = road.zs[i], dx = road.xs[i + 1] - ax, dz = road.zs[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return best - road.halfWidth
}
const areaDistance = (a, x, z) => { const dx = Math.abs(x - a.x) - a.hx, dz = Math.abs(z - a.z) - a.hz; return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz) }

/** Everything painted on one road, as ranges of s. */
export function planMarkings(map, road, rules) {
  const zones = junctionZones(map, road), wrap = s => road.closed ? ((s % road.length) + road.length) % road.length : clamp(s, 0, road.length)
  const gaps = [], stops = []
  for (const zone of zones) {
    const { other, reach } = zone, corner = zone.junction && (road.type === 'street' && other.type !== 'highway' ? FILLET.town : FILLET.open)
    const inTown = rules.padEdge(zone.junction.x, zone.junction.z) < 0
    const through = alongDistance(road, zone.s, 0) > 25 && (road.closed || road.length - zone.s > 25) // The road carries on past the junction.
    const otherThrough = zone.otherS > 25 && other.length - zone.otherS > 25 || other.closed
    const mouth = reach + corner * .55
    // The minor road of a T-junction, and every road of a town crossing, loses all its lines. The main road only opens on the joining side.
    if (!zone.main || (inTown && otherThrough)) gaps.push({ s: zone.s, reach: mouth + (inTown ? 1 : 0), all: true })
    else {
      const p = map.roadPose(other, zone.otherS < 25 ? zone.otherS + 28 : zone.otherS - 28), here = map.roadPose(road, zone.s)
      gaps.push({ s: zone.s, reach: mouth, side: Math.sign((p.x - here.x) * Math.cos(here.heading) + (p.z - here.z) * Math.sin(here.heading)), centre: other.type !== 'drive' })
    }
    if ((!zone.main || (inTown && otherThrough)) && road.type !== 'drive') for (const dir of [1, -1]) {
      const line = zone.s - dir * mouth
      if (through || (dir > 0 ? zone.s > 25 : zone.s < 25)) stops.push({ s: line, dir, cross: inTown })
    }
  }
  const pose = {}
  const bendAt = s => Math.abs(map.roadPose(road, wrap(s - 20), 0, pose).curvature + map.roadPose(road, wrap(s), 0, pose).curvature + map.roadPose(road, wrap(s + 20), 0, pose).curvature) / 3
  /** Flags for the stretch of road around s. */
  function at(s) {
    const out = { centre: CENTRE.none, lanes: road.lanes > 1 ? 1 : 0, left: 1, right: 1, stop: 0, u: 0 }
    if (road.type === 'drive') { out.left = out.right = 0; return out }
    const nearStop = stops.some(stop => alongDistance(road, s, stop.s) < 34)
    out.centre = road.type === 'highway' ? CENTRE.double : road.type === 'pass' || nearStop || bendAt(s) > 1 / 420 ? CENTRE.solid : CENTRE.dashed
    for (const gap of gaps) if (alongDistance(road, s, gap.s) < gap.reach) {
      if (gap.all) { out.centre = CENTRE.none; out.lanes = out.left = out.right = 0 } else { if (gap.side > 0) out.right = 0; else out.left = 0; if (gap.centre) out.centre = CENTRE.none }
    }
    for (const stop of stops) {
      const back = road.closed ? ((stop.s - s) * stop.dir + road.length * 1.5) % road.length - road.length / 2 : (stop.s - s) * stop.dir
      if (back >= 0 && back < 7) { out.stop = (stop.cross ? 2 : 1) * stop.dir; out.u = stop.s; if (stop.cross && back < 5.4) { out.centre = CENTRE.none; out.left = out.right = 0 } }
    }
    return out
  }
  const breaks = []
  for (const gap of gaps) breaks.push(gap.s - gap.reach, gap.s + gap.reach)
  for (const stop of stops) breaks.push(stop.s, stop.s - stop.dir * 5.4, stop.s - stop.dir * 7, stop.s - stop.dir * 34, stop.s + stop.dir * 34)
  return { at, breaks: breaks.map(s => road.closed ? wrap(s) : s).filter(s => s > .01 && s < road.length - .01), zones, stops, gaps }
}

/** Builds all roads, grouped in square chunks: { x, z, position, normal, road, paint, kind, index }.
 *  road = lateral offset, s, distance to the edge of another road, distance to a stop line.
 *  paint = centre style, lane lines, edge lines (1 left, 2 right), stop kind (0 none, 1-2 for traffic along s, 3-4 against it).
 *  kind = half width in dm, median in dm, lane width in dm, lanes + 16 when in town. */
export function buildRoads(map, rules) {
  const chunks = new Map(), pose = {}
  const chunkAt = (x, z) => {
    const i = Math.floor((x + map.half) / CHUNK), j = Math.floor((z + map.half) / CHUNK), id = j * 64 + i
    if (!chunks.has(id)) chunks.set(id, { position: [], normal: [], road: [], paint: [], kind: [], index: [] })
    return chunks.get(id)
  }
  for (const road of map.roads) {
    const marks = planMarkings(map, road, rules), hw = road.halfWidth, { zones } = marks
    const areas = map.areas.filter(a => [0, road.length].some(s => { const p = map.roadPose(road, s, 0, pose); return areaDistance(a, p.x, p.z) < 12 }))
    const reachOf = zone => zone.reach + 18
    const nearZone = s => zones.some(zone => alongDistance(road, s, zone.s) < reachOf(zone)) || (areas.length > 0 && Math.min(s, road.length - s) < 14)
    // Stations: every sample, thinned where the road is straight and even, every metre near junctions, and exactly where paint changes.
    const stations = new Set([0, road.length, ...marks.breaks.map(s => +s.toFixed(3))])
    let last = 0
    for (let i = 1; i < road.segments; i++) {
      const s = i * road.step, bend = Math.abs(map.roadPose(road, s, 0, pose).curvature)
      const kink = Math.abs(road.ys[i + 1] - 2 * road.ys[i] + road.ys[i - 1])
      if (nearZone(s) || i - last >= (bend > .004 || kink > .02 ? 1 : bend > .0012 || kink > .008 ? 2 : 3)) { stations.add(+s.toFixed(3)); last = i }
    }
    for (const zone of zones) for (let s = zone.s - reachOf(zone); s < zone.s + reachOf(zone); s += 1) { const w = road.closed ? (s + road.length) % road.length : s; if (w > 0 && w < road.length) stations.add(+w.toFixed(3)) }
    const list = [...stations].sort((a, b) => a - b).filter((s, i, all) => i === 0 || i === all.length - 1 || s - all[i - 1] > .02)
    const plain = [-hw - SKIRT, -hw, 0, hw, hw + SKIRT], fine = [-hw - SKIRT, -hw - VERGE, -hw - 1.3, -hw - .6, -hw]
    for (let k = 1, n = Math.ceil(hw * 2 / 2.2); k < n; k++) fine.push(-hw + hw * 2 * k / n)
    fine.push(hw, hw + .6, hw + 1.3, hw + VERGE, hw + SKIRT)

    const vertex = (s, lateral, flags) => {
      map.roadPose(road, s, lateral, pose)
      const { x, z } = pose, off = Math.abs(lateral) - hw, y = off <= 0 ? pose.y : lerp(pose.y, map.terrainAt(x, z), Math.min(1, off / VERGE)) - Math.max(0, off - VERGE) * .35
      return { x, y, z, lateral, s, other: FAR, back: flags.stop ? (flags.u - s) * Math.sign(flags.stop) : 99, pitch: pose.pitch, heading: pose.heading }
    }
    const between = (a, b, t) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], t); return o }
    /** Keeps the part of a polygon where keep(v) >= 0. */
    const clip = (poly, keep) => {
      const out = [], value = poly.map(keep)
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length
        if (value[i] >= 0) out.push(poly[i])
        if (value[i] >= 0 !== value[j] >= 0) {
          let lo = 0, hi = 1
          for (let k = 0; k < 9; k++) { const t = (lo + hi) / 2; if (keep(between(poly[i], poly[j], t)) >= 0 === value[i] >= 0) lo = t; else hi = t }
          out.push(between(poly[i], poly[j], (lo + hi) / 2))
        }
      }
      return out
    }
    for (let k = 0; k < list.length - 1; k++) {
      const s0 = list[k], s1 = list[k + 1], middle = (s0 + s1) / 2, flags = marks.at(middle), close = nearZone(middle), lat = close ? fine : plain
      const here = map.roadPose(road, middle, 0, {}), chunk = chunkAt(here.x, here.z)
      const others = close ? zones.filter(zone => alongDistance(road, middle, zone.s) < reachOf(zone) + 1) : []
      const town = rules.padEdge(here.x, here.z) < 0 ? 16 : 0
      const paint = [flags.centre, flags.lanes, flags.left + flags.right * 2, flags.stop > 0 ? flags.stop : flags.stop < 0 ? 2 - flags.stop : 0]
      const kind = [Math.round(hw * 10), Math.round(road.median * 10), Math.round(road.laneWidth * 10), road.lanes + town]
      const emit = v => {
        const off = Math.abs(v.lateral) - hw, tilt = off > .01 ? Math.sign(v.lateral) * .12 : 0
        const nx = Math.cos(v.heading) * tilt - Math.sin(v.heading) * Math.sin(v.pitch), nz = Math.sin(v.heading) * tilt + Math.cos(v.heading) * Math.sin(v.pitch), l = Math.hypot(nx, Math.cos(v.pitch), nz)
        chunk.position.push(v.x, v.y, v.z); chunk.normal.push(nx / l, Math.cos(v.pitch) / l, nz / l)
        chunk.road.push(v.lateral, v.s, clamp(v.other, 0, FAR), v.back); chunk.paint.push(...paint); chunk.kind.push(...kind)
        return chunk.position.length / 3 - 1
      }
      const row = [lat.map(l => vertex(s0, l, flags)), lat.map(l => vertex(s1, l, flags))]
      for (const line of row) for (const v of line) for (const zone of others) v.other = Math.min(v.other, edgeNear(zone.other, zone.otherS, 44, v.x, v.z))
      const ids = [[], []]
      for (let c = 0; c < lat.length - 1; c++) {
        const quad = [row[0][c], row[0][c + 1], row[1][c + 1], row[1][c]], verge = Math.abs(lat[c] + lat[c + 1]) / 2 > hw
        let poly = quad
        if (close) {
          // The main road keeps its whole surface; a joining road ends at its edge. Verges share the corner between two roads equally, as map.groundAt does.
          for (const zone of others) {
            const gap = v => edgeNear(zone.other, zone.otherS, 44, v.x, v.z)
            if (verge) poly = clip(poly, v => gap(v) - Math.max(0, Math.abs(v.lateral) - hw)); else if (!zone.main) poly = clip(poly, v => gap(v) + .015)
          }
          for (const area of areas) poly = clip(poly, v => areaDistance(area, v.x, v.z) + .02)
          if (poly.length < 3) continue
        }
        if (poly === quad) {
          const at = (r, q) => ids[r][q] ??= emit(row[r][q]), a = at(0, c), b = at(0, c + 1), d = at(1, c), e = at(1, c + 1)
          chunk.index.push(a, b, d, b, e, d)
        } else {
          const first = poly.map(emit)
          for (let q = 1; q < first.length - 1; q++) chunk.index.push(first[0], first[q], first[q + 1])
        }
      }
    }
  }
  return [...chunks.values()]
}
