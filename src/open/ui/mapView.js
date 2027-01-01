// Map geometry without a canvas: projection, simplified road shapes, relief pixels and routes. Runs in Node.
import { clamp, lerp, smoothstep } from '../core/noise.js'
import { sandAt, shoreAt } from '../core/sea.js'

/** A view puts world point (x, z) at pixel (px, py), `scale` pixels per metre, with heading `turn` pointing up. */
export function project(view, x, z, out = {}) {
  const dx = x - view.x, dz = z - view.z, c = Math.cos(view.turn), s = Math.sin(view.turn)
  out.x = view.px + (dx * c + dz * s) * view.scale
  out.y = view.py + (dz * c - dx * s) * view.scale
  return out
}
export function unproject(view, sx, sy, out = {}) {
  const X = (sx - view.px) / view.scale, Y = (sy - view.py) / view.scale, c = Math.cos(view.turn), s = Math.sin(view.turn)
  out.x = view.x + X * c - Y * s
  out.z = view.z + X * s + Y * c
  return out
}
/** Arguments for ctx.setTransform, so world metres can be drawn directly. */
export function worldTransform(view, dpr = 1) {
  const c = Math.cos(view.turn) * view.scale * dpr, s = Math.sin(view.turn) * view.scale * dpr
  return [c, -s, s, c, view.px * dpr - (c * view.x + s * view.z), view.py * dpr - (c * view.z - s * view.x)]
}
/** Zoom while the world point under (sx, sy) stays where it is. */
export function zoomAt(view, sx, sy, factor, min, max) {
  const at = unproject(view, sx, sy)
  view.scale = clamp(view.scale * factor, min, max)
  const moved = unproject(view, sx, sy)
  view.x += at.x - moved.x; view.z += at.z - moved.z
  return view
}
export function keepInside(view, half) {
  view.x = clamp(view.x, -half, half); view.z = clamp(view.z, -half, half)
  return view
}
/** Pulls a point back onto a circle. Returns true when it was outside. */
export function clampToCircle(point, cx, cy, r) {
  const dx = point.x - cx, dy = point.y - cy, d = Math.hypot(dx, dy)
  if (d <= r) return false
  point.x = cx + dx / d * r; point.y = cy + dy / d * r
  return true
}

/** Markers closer than `radius` pixels become one group: [{ x, y, items }]. Items need x and y in pixels. */
export function groupMarkers(items, radius) {
  const groups = []
  for (const item of items) {
    const group = groups.find(g => Math.hypot(g.x - item.x, g.y - item.y) < radius)
    if (!group) { groups.push({ x: item.x, y: item.y, items: [item] }); continue }
    group.items.push(item)
    const n = group.items.length
    group.x += (item.x - group.x) / n; group.y += (item.y - group.y) / n
  }
  return groups
}
/** Takes the first candidate { x, y, w, h } (centre and size) that touches nothing in `taken`, and adds it. Null when all are blocked. */
export function placeBox(taken, candidates, gap = 2) {
  const free = a => taken.every(b => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + gap || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 + gap)
  const spot = candidates.find(free)
  if (spot) taken.push(spot)
  return spot || null
}
/** Places around a w x h box: below, right, left, above. */
export const around = (x, y, r, w, h) => [{ x, y: y + r + h / 2, w, h }, { x: x + r + w / 2, y, w, h }, { x: x - r - w / 2, y, w, h }, { x, y: y - r - h / 2, w, h }]

/** Douglas-Peucker. Takes and returns a flat [x, z, x, z, ...] list. */
export function simplify(points, tolerance) {
  const n = points.length / 2, keep = new Uint8Array(n), stack = [[0, n - 1]]
  keep[0] = keep[n - 1] = 1
  while (stack.length) {
    const [a, b] = stack.pop(), ax = points[a * 2], az = points[a * 2 + 1], dx = points[b * 2] - ax, dz = points[b * 2 + 1] - az, len2 = dx * dx + dz * dz
    let far = tolerance, at = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i * 2] - ax, pz = points[i * 2 + 1] - az, t = len2 ? clamp((px * dx + pz * dz) / len2, 0, 1) : 0
      const d = Math.hypot(px - dx * t, pz - dz * t)
      if (d > far) { far = d; at = i }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i * 2], points[i * 2 + 1])
  return out
}

const ORDER = { drive: 0, street: 1, road: 2, pass: 3, highway: 4 }
/** Roads as short point lists (widest last), the shorelines of the lake and the sea, and the paved areas. */
export function buildShapes(map) {
  const roads = map.roads.map(road => {
    const points = []
    for (let i = 0; i <= road.segments; i++) points.push(road.xs[i], road.zs[i])
    return { id: road.id, name: road.name, type: road.type, width: road.halfWidth * 2, closed: road.closed, length: road.length, points: simplify(points, .25) }
  }).sort((a, b) => ORDER[a.type] - ORDER[b.type])
  const shore = [], { lake } = map
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * Math.PI * 2, wet = k => map.terrainAt(lake.x + Math.cos(a) * lake.rx * k, lake.z + Math.sin(a) * lake.rz * k) < lake.y
    let k = .5
    while (k < 1.5 && wet(k)) k += .01
    shore.push(lake.x + Math.cos(a) * lake.rx * k, lake.z + Math.sin(a) * lake.rz * k)
  }
  // The sea reaches the edge of the map in the west and in the south.
  const sea = []
  for (let x = -map.half; x < map.half; x += 16) { const z = shoreAt(x); if (z >= map.half) break; sea.push(x, z) }
  const east = sea.at(-2); sea.push(east + 16, map.half, -map.half, map.half)
  return { roads, shore, sea: simplify(sea.slice(0, -4), .5).concat(sea.slice(-4)), areas: map.areas, half: map.half }
}

/** Shaded relief as RGBA pixels: dark ground lit from the north-west, contour lines, pale summits. */
export function reliefPixels(map, size) {
  const out = new Uint8ClampedArray(size * size * 4), step = map.size / size, row = size + 1, grid = new Float32Array(row * row)
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) grid[j * row + i] = map.terrainAt(i * step - map.half, j * step - map.half)
  const CONTOUR = 25
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * row + i, h = grid[k], gx = (grid[k + 1] - h) / step, gz = (grid[k + row] - h) / step
    const light = (gx * .62 + gz * .62 + .72) / Math.sqrt(gx * gx + gz * gz + 1) // Slopes facing the light are brighter.
    const shade = clamp(.35 + light * .85, .3, 1.7), high = smoothstep(120, 300, h)
    const slope = Math.hypot(gx, gz) * step / CONTOUR, f = h / CONTOUR, line = clamp(1 - Math.abs(f - Math.round(f)) / Math.max(slope, .02) * 1.1, 0, 1) * smoothstep(.02, .06, slope) * 11
    const p = (j * size + i) * 4
    const x = i * step - map.half, z = j * step - map.half, sand = z > 1200 ? sandAt(x, z) : 0
    out[p] = lerp(lerp(31, 92, high), 128, sand) * shade + line; out[p + 1] = lerp(lerp(46, 104, high), 116, sand) * shade + line; out[p + 2] = lerp(lerp(43, 106, high), 84, sand) * shade + line; out[p + 3] = 255
  }
  return out
}

/** Shortest way along the roads. route(from, to) -> { points: [x, z, ...], length } or null when a point is far from any road. */
export function createRouter(map) {
  const nodes = map.junctions.map((j, i) => ({ id: i, at: [j.a, j.b] }))
  return function route(from, to) {
    const start = map.nearestRoad(from.x, from.z, 260), end = map.nearestRoad(to.x, to.z, 260) || map.nearestRoad(to.x, to.z, 520) // A place off the road: as near as the roads go.
    if (!start || !end) return null
    const direct = Math.hypot(to.x - from.x, to.z - from.z)
    if (direct < start.dist + end.dist) return { points: [from.x, from.z, to.x, to.z], length: direct } // Closer than the road.
    const all = [...nodes, { id: nodes.length, at: [start] }, { id: nodes.length + 1, at: [end] }], first = nodes.length, last = first + 1
    const links = all.map(() => [])
    for (const road of map.roads) {
      const stops = []
      for (const node of all) for (const at of node.at) if (at.road === road) stops.push({ id: node.id, s: at.s })
      stops.sort((a, b) => a.s - b.s)
      const join = (a, b, length) => { links[a.id].push({ to: b.id, road, from: a.s, length }); links[b.id].push({ to: a.id, road, from: b.s, length: -length }) }
      for (let i = 1; i < stops.length; i++) join(stops[i - 1], stops[i], stops[i].s - stops[i - 1].s)
      if (road.closed && stops.length > 1) join(stops.at(-1), stops[0], road.length - stops.at(-1).s + stops[0].s)
    }
    const cost = all.map(() => Infinity), via = all.map(() => null), open = new Set([first])
    cost[first] = 0
    while (open.size) {
      let node = -1
      for (const id of open) if (node < 0 || cost[id] < cost[node]) node = id
      open.delete(node)
      if (node === last) break
      for (const link of links[node]) {
        const next = cost[node] + Math.abs(link.length)
        if (next < cost[link.to] - 1e-6) { cost[link.to] = next; via[link.to] = { node, link }; open.add(link.to) }
      }
    }
    if (!Number.isFinite(cost[last])) return null
    const legs = [], points = [from.x, from.z], pose = {}
    for (let node = last; via[node]; node = via[node].node) legs.unshift(via[node].link)
    for (const { road, from: s, length } of legs) {
      const count = Math.max(1, Math.ceil(Math.abs(length) / 12))
      for (let i = 0; i <= count; i++) { map.roadPose(road, s + length * i / count, 0, pose); points.push(pose.x, pose.z) }
    }
    points.push(to.x, to.z)
    return { points: simplify(points, 1), length: cost[last] + start.dist + end.dist }
  }
}
