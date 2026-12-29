// Marlow Town: raised pavements along the real road edges, rows of buildings, squares, park and street furniture.
import { ShapeUtils, Vector2 } from 'three'
import { seeded } from '../core/noise.js'
import { CITY_GARAGES } from '../core/mapData.js'
import { P, gable, gableWall } from './kit.js'
import { streetLamp, bench, bin, planter, hedge, signPole, trafficLight } from './props.js'
import { townBuilding, cottage } from './town-house.js'
import { busShelter, parkedCar, townLandmarks, townTree } from './town-landmarks.js'
import { buildTownGarages } from './town-garages.js'

const W = 3.6, UP = .19 // Pavement width, and its height above the pad (the road is at .06).
const EDGE = { x0: 240, x1: 760, z0: -10, z1: 510 } // Outer footpath.

/** Cuts neighbouring lines where they cross and rounds each corner with radius r. Returns one closed loop. */
export function joinLines(lines, r) {
  const n = lines.length, cuts = []
  for (let i = 0; i < n; i++) {
    const A = lines[i], B = lines[(i + 1) % n]; let best = null
    for (let a = A.length - 2; a >= 0 && !best; a--) for (let b = 0; b < B.length - 1; b++) {
      const [p, q, s, e] = [A[a], A[a + 1], B[b], B[b + 1]], d = (q[0] - p[0]) * (e[1] - s[1]) - (q[1] - p[1]) * (e[0] - s[0]); if (Math.abs(d) < 1e-9) continue
      const t = ((s[0] - p[0]) * (e[1] - s[1]) - (s[1] - p[1]) * (e[0] - s[0])) / d, u = ((s[0] - p[0]) * (q[1] - p[1]) - (s[1] - p[1]) * (q[0] - p[0])) / d
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { best = { a, b, p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] }; break }
    }
    if (!best) throw new Error('Town block does not close')
    cuts.push(best)
  }
  /** Walks distance r along a line from the corner p. */
  const away = (list, from, step, p) => { let left = r, last = p; for (let i = from; i >= 0 && i < list.length; i += step) { const q = list[i], d = Math.hypot(q[0] - last[0], q[1] - last[1]); if (d >= left) return { i, p: [last[0] + (q[0] - last[0]) * left / d, last[1] + (q[1] - last[1]) * left / d] }; left -= d; last = q } return { i: from, p: last } }
  const out = []
  for (let i = 0; i < n; i++) {
    const line = lines[i], before = cuts[(i + n - 1) % n], start = away(line, before.b + 1, 1, before.p), end = away(line, cuts[i].a, -1, cuts[i].p), next = away(lines[(i + 1) % n], cuts[i].b + 1, 1, cuts[i].p)
    out.push(start.p); for (let k = start.i; k <= end.i; k++) out.push(line[k]); out.push(end.p)
    if (r > .05) for (let k = 1; k < 5; k++) { const t = k / 5, u = 1 - t; out.push([0, 1].map(c => u * u * end.p[c] + 2 * u * t * cuts[i].p[c] + t * t * next.p[c])) }
  }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .02 })
}
/** Flat polygon with holes, texture in world metres. */
export function polygon(w, m, points, holes, y, cuts = []) {
  const v = l => l.map(p => new Vector2(p[0], p[1])), all = [points, ...holes].flat()
  w.noCast(() => {
    for (const ids of ShapeUtils.triangulateShape(v(points), holes.map(v))) {
      const p = ids.map(i => all[i])
      const pieces = cuts.reduce((list, cut) => list.flatMap(part => subtractRectangle(part, cut)), [p])
      for (const part of pieces) {
        const area = signedArea(part)
        if (Math.abs(area) < .00001) continue
        w.cap(m, (area < 0 ? part : part.reverse()).map(([x, z]) => [x, y, z]))
      }
    }
  })
}
const signedArea = loop => loop.reduce((t, p, i) => { const q = loop[(i + 1) % loop.length]; return t + p[0] * q[1] - q[0] * p[1] }, 0)
const rectangle = ([x0, z0, x1, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

function gardenShed(w) {
  const timber = P.boards(0x80634c)
  w.both(() => w.box(timber, -1.55, -.1, -1.2, 1.55, 2.1, 1.2))
  gable(w, { a: 1.55, b: 1.2, y: 2.1, rise: .75, eave: .15, verge: .2, m: P.slate(0x494e50) })
  w.wall(-1.55, -1.2, -1.55, 1.2, length => gableWall(w, length, 2.1, .75, timber))
  w.wall(1.55, 1.2, 1.55, -1.2, length => gableWall(w, length, 2.1, .75, timber))
  w.noCast(() => w.box(P.boards(0x655447), -.48, 0, -1.24, .48, 1.84, -1.2, 's'))
  w.solid(-1.55, -1.2, 1.55, 1.2, -.1, 2.85, 'garden-shed')
}

// Split off the four exterior half planes in turn. Each retained piece stays convex.
function subtractRectangle(points, box) {
  const parts = []
  for (let side = 0; side < 4 && points.length; side++) {
    const axis = side % 2, sign = side < 2 ? 1 : -1, edge = box[side], inside = [], outside = []
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], da = (a[axis] - edge) * sign, db = (b[axis] - edge) * sign
      if (da >= 0) inside.push(a)
      if (da <= 0) outside.push(a)
      if (da * db < 0) {
        const t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        p[axis] = edge
        inside.push(p); outside.push(p)
      }
    }
    if (outside.length > 2) parts.push(outside)
    points = inside
  }
  return parts
}

export function buildTown(plan, w) {
  const { map } = plan, r = seeded(2207), Y = map.pads.town.y, ring = map.roadById.ring, avenue = map.roadById.avenue, valley = map.roadById['valley-road'], G = 183
  const zoneAt = (x, z) => { const i = Math.floor((x - 220) / G), j = Math.floor((z + 30) / G); return plan.zone(`town-${i}-${j}`, { x: 220 + (i + .5) * G, z: -30 + (j + .5) * G, near: 72, far: 4500 }) }
  const base = plan.zone('town-ground', { x: 500, z: 250, near: 500, far: 4500, shadow: false })
  const place = (x, z, heading, fn, y = UP) => w.at(zoneAt(x, z), x, Y + y, z, heading, fn)
  const along = (road, x, z) => map.nearestRoad(x, z, 60, q => q === road).s
  const lines = (road, a, b, lateral) => { const n = Math.max(2, Math.round(Math.abs(b - a) / 6)), out = [], p = {}; for (let i = 0; i <= n; i++) { map.roadPose(road, a + (b - a) * i / n, lateral, p); out.push([p.x, p.z]) } return out }
  buildTownGarages(plan, w)
  const access = CITY_GARAGES.map(({ id, x, z, helipad }) => {
    const area = map.areas.find(item => item.id === `city-garage-${id}`)
    const slab = [area.x - area.hx, area.z - area.hz, area.x + area.hx, area.z + area.hz]
    const bridge = [...slab], cut = [...slab]
    const road = map.nearestRoad(x, z, 60, item => item === ring)
    const axis = id === 'south' ? 1 : 0, side = Math.sign((axis ? road.z - z : road.x - x))
    const edge = side > 0 ? axis + 2 : axis, end = (axis ? road.z : road.x) - side * (ring.halfWidth + .025)
    cut[edge] = end
    bridge[edge ^ 2] = slab[edge]
    bridge[edge] = end
    return { area, bridge, cut, helipad }
  })
  const garageCuts = access.map(({ cut }) => cut)
  const garageConflict = box => access.some(({ cut, helipad }) => {
    const dx = Math.max(box[0] - helipad.x, helipad.x - box[2], 0)
    const dz = Math.max(box[1] - helipad.z, helipad.z - box[3], 0)
    return overlaps(box, cut) || dx * dx + dz * dz < 121
  })

  // ---- blocks: each is a list of lines at distance d outside the road edges ----
  const N = along(ring, 500, 70), E = along(ring, 680, 252), S = along(ring, 500, 430), Wt = along(ring, 320, 248), L = ring.length, over = 14
  const aN = along(avenue, 500, 70), aC = along(avenue, 500, 250), aS = along(avenue, 500, 430), aTop = along(avenue, 500, -10), aEnd = along(avenue, 500, 510)
  const vW = along(valley, 320, 250), vC = along(valley, 500, 250), vE = along(valley, 680, 250), v0 = along(valley, 240, 253), v1 = along(valley, 760, 250), h = ring.halfWidth, hv = valley.halfWidth
  const side = road => (a, b, d) => { const k = Math.sign(b - a) * over; return lines(road, a - k, b + k, d + Math.sign(d) * road.halfWidth) }, R = side(ring), A = side(avenue), V = side(valley)
  const inner = [d => [R(Wt - L, N, d), A(aN, aC, d), V(vC, vW, -d)], d => [R(N, E, d), V(vE, vC, -d), A(aC, aN, -d)], d => [R(E, S, d), A(aS, aC, -d), V(vC, vE, d)], d => [R(S, Wt, d), V(vW, vC, d), A(aC, aS, d)]]
  // The outer blocks end at a footpath along the edge of the pad; e is its inset.
  const { x0, x1, z0, z1 } = EDGE, H = (z, a, b) => [[a, z], [b, z]], U = (x, a, b) => [[x, a], [x, b]]
  const outer = [
    (d, e) => [R(Wt - L, N, -d), A(aN, aTop, d), H(z0 + e, 520, 220), U(x0 + e, -30, 270), V(v0, vW, -d)], (d, e) => [R(N, E, -d), V(vE, v1, -d), U(x1 - e, 270, -30), H(z0 + e, 780, 480), A(aTop, aN, -d)],
    (d, e) => [R(E, S, -d), A(aS, aEnd, -d), H(z1 - e, 480, 780), U(x1 - e, 530, 230), V(v1, vE, d)], (d, e) => [R(S, Wt, -d), V(vW, v0, d), U(x0 + e, 230, 530), H(z1 - e, 220, 520), A(aEnd, aS, d)],
  ]
  const slabs = P.paving(0xc9c2b6), stone = P.ashlar(0xc3beb4)
  /** Kerb stones: a face to the road and a pale top strip. inside: 1 when the pavement lies right of the loop. */
  const kerb = (loop, inside, cuts) => w.noCast(() => {
    const n = loop.length, normal = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l * .32 * inside, (q[0] - p[0]) / l * .32 * inside] }, t = Y + UP + .006
    for (let i = 0; i < n; i++) {
      const a = loop[i], b = loop[(i + 1) % n], na = normal(loop[(i + n - 1) % n], b), nb = normal(a, loop[(i + 2) % n]), p = [a[0] + na[0], a[1] + na[1]], q = [b[0] + nb[0], b[1] + nb[1]], [f, g] = inside > 0 ? [b, a] : [a, b]
      const bounds = [Math.min(a[0], b[0], p[0], q[0]), Math.min(a[1], b[1], p[1], q[1]), Math.max(a[0], b[0], p[0], q[0]), Math.max(a[1], b[1], p[1], q[1])]
      if (cuts.some(cut => overlaps(bounds, cut))) continue
      w.quad(stone, [f[0], Y - .4, f[1]], [g[0], Y - .4, g[1]], [g[0], t, g[1]], [f[0], t, f[1]], { shade: .85 })
      w.quad(stone, ...(inside > 0 ? [p, q, b, a] : [a, b, q, p]).map(k => [k[0], t, k[1]]), { n: [0, 1, 0] })
    }
  })
  w.at(base, 0, 0, 0, 0, () => {
    const pave = (edge, holes, cuts = []) => {
      w.both(() => polygon(w, slabs, edge, holes, Y + UP, cuts))
      kerb(edge, Math.sign(signedArea(edge)), cuts)
      holes.forEach(hole => kerb(hole, -Math.sign(signedArea(hole)), cuts))
      plan.ground.polygon(edge, Y + UP, [...holes, ...cuts.map(rectangle)])
    }
    const walk = loop => plan.sidewalks.push(loop.map(([x, z]) => ({ x, z })))
    const interiors = [
      [P.grass(0x779054), 'grass'], [P.setts(0xb0a599), 'paving'],
      [P.setts(0x978c7e), 'paving'], [P.grass(0x748955), 'grass'],
    ]
    for (let i = 0; i < inner.length; i++) {
      const block = inner[i], curb = joinLines(block(.3), 3), inside = joinLines(block(W, 2), 1)
      pave(curb, [inside])
      const [material, surface] = interiors[i]
      w.both(() => polygon(w, material, inside, [], Y + UP))
      plan.ground.polygon(inside, Y + UP, [], surface)
      walk(joinLines(block(2.65), 2.5))
    }
    for (const block of outer) { pave(joinLines(block(.3, 0), 3), [joinLines(block(W, 2.4), 1)], garageCuts); walk(joinLines(block(2.65, 1.2), 2)) }
    for (const { area, bridge, cut } of access) {
      w.both(() => w.noCast(() => w.flat(P.concrete(0xa9aaa6), ...bridge, area.y)))
      plan.ground.polygon(rectangle(cut), area.y, [], 'concrete')
    }
  })

  // ---- buildings ----
  const taken = []
  /** Footprint of an object whose front centre is x, z (heading in quarter turns); false when it is not free. */
  function claim(x, z, heading, width, depth, gap = 0, roadMargin = 2.5) {
    const fx = Math.round(Math.sin(heading)), fz = Math.round(-Math.cos(heading)), cx = x - fx * depth / 2, cz = z - fz * depth / 2, hx = Math.abs(fz) * width / 2 + Math.abs(fx) * depth / 2, hz = Math.abs(fx) * width / 2 + Math.abs(fz) * depth / 2, box = [cx - hx - gap, cz - hz - gap, cx + hx + gap, cz + hz + gap]
    if (garageConflict(box) || taken.some(o => overlaps(o, box))) return false
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { if (i % 8 && j % 8) continue; const n = map.nearestRoad(cx - hx + hx * i / 4, cz - hz + hz * j / 4, 40); if (n && n.dist < n.road.halfWidth + roadMargin) return false }
    taken.push(box); return true
  }
  const styles = ['alpine', 'town', 'town', 'stone', 'modern', 'town', 'alpine']
  let count = 0
  /** Row of houses starting at (x, z), all facing `heading`, laid out along their own right-hand side. */
  function row(x, z, heading, length, { shop = .75, min = 3, max = 4, detached = false, main = false } = {}) {
    const dx = Math.round(Math.cos(heading)), dz = Math.round(Math.sin(heading)), plots = []
    for (let at = 0; at < length - 10;) {
      const width = Math.min(length - at, 10.5 + r() * (main ? 7 : 5)), depth = 10 + r() * 3
      plots.push({ at, width, depth })
      at += width + (detached ? 10 + r() * 6 : main ? (plots.length % 4 ? 1.7 : 4.5) : plots.length % 3 ? 2.8 : 7 + r() * 4)
    }
    for (const { at, width, depth } of plots) {
      const c = at + width / 2, px = x + dx * c, pz = z + dz * c, frontage = 1.5
      const fx = dz, fz = -dx
      if (!claim(px + fx * frontage, pz + fz * frontage, heading, width, depth + frontage, .2, 1.15)) continue
      const floors = min + Math.floor(r() * (max - min + 1)), style = styles[(count++ * 3 + Math.floor(r() * 2)) % styles.length]
      const frontageStyle = main && style === 'alpine' ? 'town' : style
      place(px, pz, heading, () => townBuilding(w, r, { width, depth, floors, style: frontageStyle, shop: r() < shop, compact: true, open: main ? [false, false] : [true, true] }))
    }
  }
  const EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2, f = h + W + .9, fv = hv + W + 1.5
  const X = { wi: 320 + f, wo: 320 - f, ei: 680 - f, eo: 680 + f, a0: 500 - f, a1: 500 + f }, Z = { ni: 70 + f, no: 70 - f, si: 430 - f, so: 430 + f, v0: 250 - fv, v1: 250 + fv }
  // The district interiors and their entrances stay open while the street fronts are laid out.
  taken.push([352, 117, 465, 204], [405, 80, 413, 242], [463, 158, 473, 168],
    [538, 114, 644, 224], [576, 220, 588, 244], [442, 257, 478, 394],
    [359, 288, 432, 340], [407, 255, 421, 291])
  townLandmarks(plan, w, place, r)
  const shops = { shop: 1, min: 4, max: 6, main: true }
  row(X.a0, 86, EAST, 148, shops); row(X.a1, 235, WEST, 149, shops)
  row(X.a0, 273, EAST, 143, shops); row(X.a1, 414, WEST, 143, shops)
  row(488, Z.v0, SOUTH, 73, shops); row(400, Z.v0, SOUTH, 65, shops)
  row(665, Z.v0, SOUTH, 76, shops); row(575, Z.v0, SOUTH, 60, shops)
  row(336, Z.v1, 0, 68, shops); row(515, Z.v1, 0, 151, shops)
  row(X.a0, 4, EAST, 52, shops); row(X.a1, 55, WEST, 51, shops)
  row(X.a0, 446, EAST, 53, shops); row(X.a1, 499, WEST, 53, shops)
  row(309, Z.v0, SOUTH, 64, shops); row(246, Z.v1 + 1.5, 0, 63, shops)
  row(751, Z.v0, SOUTH, 57, shops); row(693, Z.v1, 0, 57, shops)

  row(X.wi + 6, Z.ni, 0, 68); row(416, Z.ni, 0, 70); row(514, Z.ni, 0, 149)
  row(X.wi, 232, WEST, 142, { shop: .6 }); row(X.ei, 92, EAST, 146, { shop: .6 })
  row(X.ei, 276, EAST, 142, { shop: .6 }); row(X.wi, 405, WEST, 136, { shop: .5 })
  row(663, Z.si, SOUTH, 148); row(488, Z.si, SOUTH, 151)

  const old = { shop: .15, min: 2, max: 3 }
  for (const z of [296, 345, 393]) {
    row(532, z, 0, 124, old)
    row(654, z - 8, SOUTH, 122, old)
  }
  for (const z of [317, 366]) for (const x of [552, 594, 635]) {
    if (!claim(x, z - 4, 0, 17, 8)) continue
    place(x, z, 0, () => {
      const lawn = P.grass(0x829464)
      w.both(() => w.noCast(() => w.flat(lawn, -8.5, -4, 8.5, 4, .05)))
      plan.ground.slab({ x, z, hx: 8.5, hz: 4, y: Y + UP + .05, surface: 'grass' })
      for (const side of [-1, 1]) w.in(side * 5.4, .05, .9, 0, () => townTree(w, r, 4.5, 1.55))
      w.in(0, .05, 2.2, 0, () => bench(w))
    })
  }
  const quiet = { shop: .2, min: 2, max: 3, detached: true }
  row(486, Z.no, SOUTH, 140, quiet); row(664, Z.no, SOUTH, 150, quiet); row(340, Z.so, 0, 146, quiet); row(514, Z.so, 0, 150, quiet); row(X.wo, 90, EAST, 142, quiet); row(X.wo, 268, EAST, 142, quiet); row(X.eo, 232, WEST, 142, quiet); row(X.eo, 410, WEST, 142, quiet)
  for (let i = 0; i < 7; i++) for (const [x, z, heading] of [[x0 + 15, 32 + i * 72, WEST], [x1 - 15, 32 + i * 72, EAST], [282 + i * 72, z0 + 15, 0], [282 + i * 72, z1 - 15, SOUTH]]) {
    const width = 10 + r() * 2.5, depth = 8.5 + r() * 1.5
    const fx = Math.sin(heading), fz = -Math.cos(heading), side = width / 2 + 4
    if (!claim(x + 12 * fx, z + 12 * fz, heading, side * 2, depth + 19, .4)) continue
    place(x, z, heading, () => {
      cottage(w, r, { width, depth, floors: 2 })
      w.both(() => w.noCast(() => {
        w.flat(P.grass(0x71874e), -side, -11.7, side, depth + 6.5, .025)
        w.flat(P.gravel(0xaea089), -.87, -12.4, .87, 0, .075)
        w.flat(P.gravel(0xaea089), width / 2 + .45, -6, width / 2 + 1.6, depth + 2, .075)
        w.flat(P.gravel(0xaea089), .87, -6, width / 2 + .45, -4.85, .075)
      }))
      for (const s of [-1, 1]) {
        const edge = s * (side - .35)
        hedge(w, edge - .35, -10.9, edge + .35, depth + 6.5, .91)
        w.in(s * (width / 2 + 1.2), .03, -7.6 + r() * 2, r() * 6, () => townTree(w, r, 5 + r() * 1.7, 1.72))
      }
      hedge(w, -side, -11.5, -1.5, -10.85, 1.03)
      hedge(w, 1.5, -11.5, side, -10.85, 1.03)
      hedge(w, -side, depth + 5.9, side, depth + 6.5, 1.12)
      w.in(-side + 2.4, .03, depth + 3.4, 0, () => gardenShed(w))
      for (const x of [-3, 3]) w.in(x, .03, -3.3, 0, () => planter(w, r, { s: .7, ball: false, flowers: 0xb74365 }))
    }, .02)
  }

  // ---- street furniture, along the kerb of every town street ----
  const p = {}, clear = (x, z, d) => map.roads.every(q => {
    const n = map.nearestRoad(x, z, 35, k => k === q)
    return !n || n.dist >= n.road.halfWidth + d
  })
  const crossings = [[500, 70, ring, avenue], [500, 430, ring, avenue], [680, 252, ring, valley], [320, 248, ring, valley], [500, 250, avenue, valley]]
  const streetRoom = (x, z, radius, garageRadius = radius) => {
    const box = [x - garageRadius, z - garageRadius, x + garageRadius, z + garageRadius]
    return !garageConflict(box) && clear(x, z, 2.5 + radius)
  }
  const busS = along(avenue, 500, 211)
  map.roadPose(avenue, busS, avenue.halfWidth + 3.65, p)
  const stop = { x: p.x, z: p.z }
  if (streetRoom(p.x, p.z, 1.03, 2.6)) place(p.x, p.z, p.heading - Math.PI / 2, () => busShelter(w))
  const entrances = [[409, 78], [409, 241], [582, 241], [414.5, 258], [466, 164]]
  const freeStreet = (x, z, radius, garageRadius) => streetRoom(x, z, radius, garageRadius)
    && !crossings.some(c => Math.hypot(c[0] - x, c[1] - z) < 17)
    && !entrances.some(c => Math.hypot(c[0] - x, c[1] - z) < 7)
    && Math.hypot(stop.x - x, stop.z - z) > 4.2

  for (const [road, a, b] of [[ring, 0, L], [avenue, aTop + 6, aEnd - 6], [valley, v0 + 6, v1 - 6]]) for (const s of [-1, 1]) {
    for (let q = a + 7, i = 0; q < b - 3; q += 16, i++) {
      map.roadPose(road, q, s * (road.halfWidth + 4.08), p)
      if (freeStreet(p.x, p.z, .23, 1.74)) place(p.x, p.z, 0, () => townTree(w, r, 5.5 + r() * 1.4, 1.65))
      if (i % 2 === 0) {
        map.roadPose(road, q + 5, s * (road.halfWidth + 3.2), p)
        if (freeStreet(p.x, p.z, .15, .7)) place(p.x, p.z, p.heading - s * Math.PI / 2, () => streetLamp(w, { arm: .45, pool: 8.5 }))
      }
      map.roadPose(road, q + 8, s * (road.halfWidth + 3.9), p)
      if (road === ring && i % 2 === 1 && freeStreet(p.x, p.z, 1.05, 2.5)) {
        const x = p.x, z = p.z, heading = p.heading + (s < 0 ? Math.PI : 0)
        const sx = Math.abs(Math.cos(heading)) * .99 + Math.abs(Math.sin(heading)) * 2.33
        const sz = Math.abs(Math.sin(heading)) * .99 + Math.abs(Math.cos(heading)) * 2.33
        const body = { x, z, y: Y + UP + .05, heading, hl: 2.33, hw: 1, height: 1.65 }
        if (rectangle([x - sx, z - sz, x + sx, z + sz]).every(([px, pz]) => clear(px, pz, 2.5))
          && !plan.colliders.bodyContact(body)) {
          place(x, z, heading, () => {
            w.both(() => w.noCast(() => w.flat(P.setts(0x8d8981), -1.2, -2.8, 1.2, 2.8, .05)))
            plan.ground.slab({ x, z, y: body.y, hx: 1.2, hz: 2.8, heading })
            w.in(0, .05, 0, 0, () => parkedCar(w, i))
          })
          continue
        }
      }
      if (i % 3 === 1 && freeStreet(p.x, p.z, .5, 1.5)) {
        place(p.x, p.z, p.heading + s * Math.PI / 2, () => {
          if (i % 2) planter(w, r, { s: .9, ball: false, flowers: 0xcc5363 })
          else { bench(w); w.in(1.48, 0, 0, 0, () => bin(w)) }
        })
      }
    }
  }
  // The painted crossings start about 2.6 m past the edge of the other road.
  for (const [x, z, first, second] of crossings) for (const [road, other] of [[first, second], [second, first]]) for (const dir of [-1, 1]) {
    const c = along(road, x, z), post = (back, lateral, turn, fn) => {
      map.roadPose(road, c - dir * (other.halfWidth + back), dir * lateral * (road.halfWidth + 2.8), p)
      if (streetRoom(p.x, p.z, .11, .45)) place(p.x, p.z, p.heading + (dir * turn > 0 ? Math.PI : 0), fn)
    }
    post(7.4, 1, 1, () => trafficLight(w)); post(6.4, -1, -1, () => signPole(w, 'zebra', { glow: .8 }))
  }
}
