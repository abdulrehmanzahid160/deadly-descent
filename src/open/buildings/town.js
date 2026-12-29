// Marlow Town: raised pavements along the real road edges, rows of buildings, squares, park and street furniture.
import { ShapeUtils, Vector2 } from 'three'
import { seeded } from '../core/noise.js'
import { P } from './kit.js'
import { streetLamp, bench, bin, planter, bollard, hedge, gardenTree, signPole, trafficLight } from './props.js'
import { townBuilding, cottage } from './town-house.js'
import { townLandmarks } from './town-landmarks.js'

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
export function polygon(w, m, points, holes, y) {
  const v = l => l.map(p => new Vector2(p[0], p[1])), all = [points, ...holes].flat()
  w.noCast(() => { for (const [a, b, c] of ShapeUtils.triangulateShape(v(points), holes.map(v))) { const p = [all[a], all[b], all[c]], up = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0; w.cap(m, (up ? p : [p[0], p[2], p[1]]).map(q => [q[0], y, q[1]])) } })
}
const signedArea = loop => loop.reduce((t, p, i) => { const q = loop[(i + 1) % loop.length]; return t + p[0] * q[1] - q[0] * p[1] }, 0)

export function buildTown(plan, w) {
  const { map } = plan, r = seeded(2207), Y = map.pads.town.y, ring = map.roadById.ring, avenue = map.roadById.avenue, valley = map.roadById['valley-road'], G = 183
  const zoneAt = (x, z) => { const i = Math.floor((x - 220) / G), j = Math.floor((z + 30) / G); return plan.zone(`town-${i}-${j}`, { x: 220 + (i + .5) * G, z: -30 + (j + .5) * G, near: 72, far: 4500 }) }
  const base = plan.zone('town-ground', { x: 500, z: 250, near: 500, far: 4500, shadow: false })
  const place = (x, z, heading, fn, y = UP) => w.at(zoneAt(x, z), x, Y + y, z, heading, fn)
  const along = (road, x, z) => map.nearestRoad(x, z, 60, q => q === road).s
  const lines = (road, a, b, lateral) => { const n = Math.max(2, Math.round(Math.abs(b - a) / 6)), out = [], p = {}; for (let i = 0; i <= n; i++) { map.roadPose(road, a + (b - a) * i / n, lateral, p); out.push([p.x, p.z]) } return out }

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
  const kerb = (loop, inside) => w.noCast(() => {
    const n = loop.length, normal = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l * .32 * inside, (q[0] - p[0]) / l * .32 * inside] }, t = Y + UP + .006
    for (let i = 0; i < n; i++) {
      const a = loop[i], b = loop[(i + 1) % n], na = normal(loop[(i + n - 1) % n], b), nb = normal(a, loop[(i + 2) % n]), p = [a[0] + na[0], a[1] + na[1]], q = [b[0] + nb[0], b[1] + nb[1]], [f, g] = inside > 0 ? [b, a] : [a, b]
      w.quad(stone, [f[0], Y - .4, f[1]], [g[0], Y - .4, g[1]], [g[0], t, g[1]], [f[0], t, f[1]], { shade: .85 })
      w.quad(stone, ...(inside > 0 ? [p, q, b, a] : [a, b, q, p]).map(k => [k[0], t, k[1]]), { n: [0, 1, 0] })
    }
  })
  w.at(base, 0, 0, 0, 0, () => {
    const pave = (edge, holes) => { w.both(() => polygon(w, slabs, edge, holes, Y + UP)); kerb(edge, Math.sign(signedArea(edge))); holes.forEach(hole => kerb(hole, -Math.sign(signedArea(hole)))); plan.ground.polygon(edge, Y + UP, holes) }, walk = loop => plan.sidewalks.push(loop.map(([x, z]) => ({ x, z })))
    for (const block of inner) { pave(joinLines(block(.3), 3), []); walk(joinLines(block(2.65), 2.5)) }
    for (const block of outer) { pave(joinLines(block(.3, 0), 3), [joinLines(block(W, 2.4), 1)]); walk(joinLines(block(2.65, 1.2), 2)) }
  })

  // ---- buildings ----
  const taken = []
  /** Footprint of an object whose front centre is x, z (heading in quarter turns); false when it is not free. */
  function claim(x, z, heading, width, depth, gap = 0, roadMargin = 2.5) {
    const fx = Math.round(Math.sin(heading)), fz = Math.round(-Math.cos(heading)), cx = x - fx * depth / 2, cz = z - fz * depth / 2, hx = Math.abs(fz) * width / 2 + Math.abs(fx) * depth / 2, hz = Math.abs(fx) * width / 2 + Math.abs(fz) * depth / 2, box = [cx - hx - gap, cz - hz - gap, cx + hx + gap, cz + hz + gap]
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { if (i % 8 && j % 8) continue; const n = map.nearestRoad(cx - hx + hx * i / 4, cz - hz + hz * j / 4, 40); if (n && n.dist < n.road.halfWidth + roadMargin) return false }
    if (taken.some(o => o[0] < box[2] && box[0] < o[2] && o[1] < box[3] && box[1] < o[3])) return false
    taken.push(box); return true
  }
  const styles = ['alpine', 'town', 'town', 'stone', 'modern', 'town', 'alpine']
  let count = 0
  /** Row of houses starting at (x, z), all facing `heading`, laid out along their own right-hand side. */
  function row(x, z, heading, length, { shop = .75, min = 3, max = 4, detached = false } = {}) {
    const dx = Math.round(Math.cos(heading)), dz = Math.round(Math.sin(heading)), plots = []
    for (let at = 0; at < length - 10;) {
      const width = Math.min(length - at, 10.5 + r() * 5), depth = 11 + r() * 3
      plots.push({ at, width, depth })
      at += width + (detached ? 10 + r() * 6 : plots.length % 3 ? 2.8 : 9 + r() * 5)
    }
    for (const { at, width, depth } of plots) {
      const c = at + width / 2, px = x + dx * c, pz = z + dz * c, frontage = 1.5
      const fx = dz, fz = -dx
      if (!claim(px + fx * frontage, pz + fz * frontage, heading, width, depth + frontage, .2, 1.15)) continue
      const floors = min + Math.floor(r() * (max - min + 1)), style = styles[(count++ * 3 + Math.floor(r() * 2)) % styles.length]
      place(px, pz, heading, () => townBuilding(w, r, { width, depth, floors, style, shop: r() < shop, compact: true }))
    }
  }
  const EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2, f = h + W, fv = hv + W + 1.3
  const X = { wi: 320 + f, wo: 320 - f, ei: 680 - f, eo: 680 + f, a0: 500 - f, a1: 500 + f }, Z = { ni: 70 + f, no: 70 - f, si: 430 - f, so: 430 + f, v0: 250 - fv, v1: 250 + fv }
  // Reserve the hotel, clock park, cafe terrace and car park before laying out the rows.
  taken.push([432, 195, X.a0, Z.v0], [X.a1, 140, 652, Z.v0], [X.a1, Z.v1, 574, 338], [418, Z.v1, X.a0, 340])
  townLandmarks(plan, w, place, r, UP)
  row(X.wi + 6, Z.ni, 0, 156); row(X.a1, Z.ni, 0, 158); row(X.a0, 98, EAST, 112); row(X.wi, 232, WEST, 142, { shop: .6 }); row(X.ei, 92, EAST, 146, { shop: .6 }); row(428, Z.v0, SOUTH, 94, { shop: .8 })
  row(X.a0, 344, EAST, 72); row(X.a1, 414, WEST, 74); row(576, Z.v1, 0, 92); row(X.ei, 276, EAST, 142, { shop: .6 }); row(664, Z.si, SOUTH, 156, { shop: .8 }); row(490, Z.si, SOUTH, 156, { shop: .8 }); row(X.wi, 404, WEST, 130, { shop: .5 })
  // Open courtyards give the street frontage a green interior when seen from the air.
  const lawn = P.grass(0x7c905c), border = P.setts(0xb0a89a)
  for (const [x, z, hx, hz] of [[395, 157, 32, 23], [594, 115, 42, 12], [382, 337, 24, 42], [610, 350, 35, 24]]) {
    place(x, z, 0, () => {
      w.both(() => w.noCast(() => {
        w.flat(border, -hx - .35, -hz - .35, hx + .35, hz + .35, .014)
        w.flat(lawn, -hx, -hz, hx, hz, .025)
      }))
      for (const offset of [-.65, .65]) w.in(hx * offset, 0, hz * offset, 0, () => gardenTree(w, r, { h: 6, r: 2.1 }))
    })
  }
  const quiet = { shop: .2, min: 2, max: 3, detached: true }
  row(486, Z.no, SOUTH, 140, quiet); row(664, Z.no, SOUTH, 150, quiet); row(340, Z.so, 0, 146, quiet); row(514, Z.so, 0, 150, quiet); row(X.wo, 90, EAST, 142, quiet); row(X.wo, 268, EAST, 142, quiet); row(X.eo, 232, WEST, 142, quiet); row(X.eo, 410, WEST, 142, quiet)
  for (let i = 0; i < 7; i++) for (const [x, z, heading] of [[x0 + 15, 32 + i * 72, WEST], [x1 - 15, 32 + i * 72, EAST], [282 + i * 72, z0 + 15, 0], [282 + i * 72, z1 - 15, SOUTH]]) {
    const width = 10 + r() * 2.5, depth = 8.5 + r() * 1.5; if (!claim(x, z, heading, width, depth, 1.5)) continue
    place(x, z, heading, () => {
      cottage(w, r, { width, depth, floors: 2 }); w.noCast(() => w.flat(P.paving(0xc4bcae), -.9, -12.4, .9, 0, .05)); hedge(w, -width / 2 - 3, -11.6, -1.6, -10.9, 1); hedge(w, 1.6, -11.6, width / 2 + 3, -10.9, 1)
      if (r() < .33) w.in(width / 2 + 1.5, 0, -6, r() * 6, () => gardenTree(w, r, { h: 5 + r() * 1.5, r: 1.8, color: r() < .5 ? 0x5a7d3a : 0x6f8a42 }))
    }, .02)
  }

  // ---- street furniture, along the kerb of every town street ----
  const p = {}, clear = (x, z, d) => map.roads.every(q => { const n = map.nearestRoad(x, z, 40, k => k === q); return !n || n.dist > n.road.halfWidth + d }), crossings = [[500, 70, ring, avenue], [500, 430, ring, avenue], [680, 252, ring, valley], [320, 248, ring, valley], [500, 250, avenue, valley]]
  for (const [road, a, b] of [[ring, 0, L], [avenue, aTop + 6, aEnd - 6], [valley, v0 + 6, v1 - 6]]) for (const s of [-1, 1]) for (let q = a + 4, i = 0; q < b; q += 10.5, i++) {
    map.roadPose(road, q, s * (road.halfWidth + .92), p); if (crossings.some(c => Math.hypot(c[0] - p.x, c[1] - p.z) < 17) || !clear(p.x, p.z, .85)) continue
    const facing = p.heading - s * Math.PI / 2, kind = i % 4
    if (kind === (s > 0 ? 0 : 2)) place(p.x, p.z, facing, () => streetLamp(w, { arm: .55, pool: 8.5 }))
    else if (kind === 1 && r() < .7) place(p.x, p.z, facing + Math.PI, () => { bench(w); if (r() < .5) w.in(1.5, 0, 0, 0, () => bin(w)) })
    else if (kind === 3) place(p.x, p.z, facing, () => planter(w, r, { s: .75, tall: r() < .35 ? 1.8 : 0, ball: false, flowers: r() < .6 ? 0xd8485e : 0 }))
    else if (r() < .35) place(p.x, p.z, facing, () => { for (const o of [-1.2, 0, 1.2]) w.in(o, 0, 0, 0, () => bollard(w)) })
  }
  // The painted crossings start about 2.6 m past the edge of the other road.
  for (const [x, z, first, second] of crossings) for (const [road, other] of [[first, second], [second, first]]) for (const dir of [-1, 1]) {
    const c = along(road, x, z), post = (back, lateral, turn, fn) => { map.roadPose(road, c - dir * (other.halfWidth + back), dir * lateral * (road.halfWidth + .6), p); if (clear(p.x, p.z, .4)) place(p.x, p.z, p.heading + (dir * turn > 0 ? Math.PI : 0), fn) }
    post(7.4, 1, 1, () => trafficLight(w)); post(6.4, -1, -1, () => signPole(w, 'zebra', { glow: .8 }))
  }
}
