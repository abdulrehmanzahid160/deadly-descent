// Things that break: walls, barriers, crates, drums and panes, and the physics of the rubble.
// A piece is drawn whole until something strikes it. Then Voronoi cells of the same box, cut beforehand, take its place and
// fly as rigid bodies. One batched mesh draws everything opaque and a second one the glass.
import * as THREE from 'three'
import { seeded, clamp, lerp, smoothstep } from './core/noise.js'

const G = 9.81, STEP = 1 / 120
const LIMIT = { low: 220, medium: 400, high: 560 } // Chunks lying about before the oldest sink away.
const LIFE = 40, SINK = 2.6 // Seconds a chunk stays, and how long it takes to sink.
const HEAVY = 20000 // A vehicle of this mass (kg) goes through everything.
const TAU = Math.PI * 2

// limit: a car breaks it above this speed (m/s). land: a whole piece that falls faster than this breaks. loss: how much it slows a vehicle.
const KINDS = {
  concrete: { density: 2300, bounce: .12, rub: .8, limit: 12.5, land: 6.5, loss: .75, dust: 0xbfbab0, dusty: 1 },
  brick: { density: 1800, bounce: .1, rub: .8, limit: 7.5, land: 3.4, loss: .6, dust: 0xc2a594, dusty: 1 },
  wood: { density: 560, bounce: .22, rub: .6, limit: 3.5, land: 5, loss: .5, dust: 0xb39a78, dusty: .35 },
  glass: { density: 2500, bounce: .1, rub: .5, limit: 2.5, land: 1.6, loss: .3, dust: 0xdfe9ea, dusty: .12 },
  metal: { density: 620, bounce: .3, rub: .45, limit: 5.5, land: 11, loss: .5, dust: 0x8a7767, dusty: .25 }, // Thin sheet: the density counts the air inside.
}

// ---- convex solids: { p: [x, y, z, ...], faces: [{ loop: corner numbers, anticlockwise from outside, n: [x, y, z], skin }] } ----
// skin: 1 the outside, 0 a broken face, 2 a clean cut.

/** A convex solid from its corners and the loops of its sides, in either direction. */
function solid(points, loops, skins) {
  const p = points.flat(), mid = [0, 1, 2].map(k => points.reduce((s, q) => s + q[k], 0) / points.length)
  const faces = loops.map((list, i) => {
    const loop = [...list], n = [0, 0, 0], c = [0, 0, 0]
    loop.forEach((a, k) => {
      const q = points[a], r = points[loop[(k + 1) % loop.length]]
      n[0] += (q[1] - r[1]) * (q[2] + r[2]); n[1] += (q[2] - r[2]) * (q[0] + r[0]); n[2] += (q[0] - r[0]) * (q[1] + r[1])
      for (let j = 0; j < 3; j++) c[j] += q[j] / loop.length - mid[j] / loop.length
    })
    const l = Math.hypot(...n) * (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0 ? -1 : 1)
    if (l < 0) loop.reverse()
    return { loop, n: n.map(v => v / l), skin: skins?.[i] ?? 1 }
  })
  return { p, faces }
}
const BOX_LOOPS = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]] // -x +x -y +y -z +z
const block = (x0, y0, z0, x1, y1, z1, skins) => solid([0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]), BOX_LOOPS, skins)
/** An outline [[s, t], ...] pulled along a line: place(s, t, k) gives the corner at end k = 0 or 1. skins: sides first, then the two ends. */
function prism(outline, place, skins) {
  const n = outline.length, points = [0, 1].flatMap(k => outline.map(([s, t]) => place(s, t, k)))
  return solid(points, [...outline.map((_, i) => [i, (i + 1) % n, n + (i + 1) % n, n + i]), outline.map((_, i) => i), outline.map((_, i) => n + i)], skins)
}

/** Cuts away what lies beyond the plane n·p = d and closes the hole. Returns null when nothing is left. */
function clip(poly, nx, ny, nz, d) {
  const { p } = poly, count = p.length / 3, side = new Float64Array(count), cut = new Map(), rim = new Set(), faces = []
  let over = false, under = false
  for (let i = 0; i < count; i++) {
    const s = p[i * 3] * nx + p[i * 3 + 1] * ny + p[i * 3 + 2] * nz - d
    if (s > 1e-7) { side[i] = s; over = true } else if (s < -1e-7) { side[i] = s; under = true }
  }
  if (!over) return poly
  if (!under) return null
  const out = p.slice()
  const crossing = (a, b) => {
    if (a > b) [a, b] = [b, a]
    const key = a * 65536 + b
    let k = cut.get(key)
    if (k === undefined) {
      const t = side[a] / (side[a] - side[b]); k = out.length / 3
      for (let j = 0; j < 3; j++) out.push(p[a * 3 + j] + (p[b * 3 + j] - p[a * 3 + j]) * t)
      cut.set(key, k)
    }
    return k
  }
  for (const face of poly.faces) {
    const loop = [], from = face.loop
    for (let i = 0; i < from.length; i++) {
      const a = from[i], b = from[(i + 1) % from.length]
      if (side[a] <= 0) { loop.push(a); if (side[a] === 0) rim.add(a) }
      if (side[a] * side[b] < 0) { const k = crossing(a, b); loop.push(k); rim.add(k) }
    }
    if (loop.length > 2) faces.push({ loop, n: face.n, skin: face.skin })
  }
  // The new face: its corners in order round the normal.
  const ux = Math.abs(nx) < .8 ? 0 : -nz, uy = Math.abs(nx) < .8 ? nz : 0, uz = Math.abs(nx) < .8 ? -ny : nx, vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux
  const loop = [...rim]
  let mx = 0, my = 0, mz = 0
  for (const i of loop) { mx += out[i * 3]; my += out[i * 3 + 1]; mz += out[i * 3 + 2] }
  mx /= loop.length; my /= loop.length; mz /= loop.length
  const turn = new Map(loop.map(i => { const x = out[i * 3] - mx, y = out[i * 3 + 1] - my, z = out[i * 3 + 2] - mz; return [i, Math.atan2(x * vx + y * vy + z * vz, x * ux + y * uy + z * uz)] }))
  loop.sort((a, b) => turn.get(a) - turn.get(b))
  if (loop.length > 2) faces.push({ loop, n: [nx, ny, nz], skin: 0 })
  return { p: out, faces }
}

/** Drops corners no face uses any more. */
function tidy(poly) {
  const use = new Map(), p = []
  const faces = poly.faces.map(f => ({ ...f, loop: f.loop.map(i => { if (!use.has(i)) { use.set(i, p.length / 3); p.push(poly.p[i * 3], poly.p[i * 3 + 1], poly.p[i * 3 + 2]) } return use.get(i) }) }))
  return { p, faces }
}

/** Voronoi cells of a convex solid. stretch: a cell comes out this much longer along each axis (splinters). */
function voronoi(base, sites, stretch = [1, 1, 1]) {
  const shrink = (poly, k) => ({ // Scales a solid; the normals scale the other way.
    p: poly.p.map((v, i) => v * k[i % 3]),
    faces: poly.faces.map(f => { const n = f.n.map((v, i) => v / k[i]), l = Math.hypot(...n); return { ...f, n: n.map(v => v / l) } }),
  })
  const into = stretch.map(v => 1 / v), start = shrink(base, into), at = sites.map(s => s.map((v, i) => v * into[i])), cells = []
  for (const s of at) {
    const others = at.filter(o => o !== s).map(o => ({ o, d: Math.hypot(o[0] - s[0], o[1] - s[1], o[2] - s[2]) })).filter(e => e.d > 1e-5).sort((a, b) => a.d - b.d)
    let cell = start, reach = Infinity
    for (const { o, d } of others) {
      if (d / 2 > reach) break // Too far away to cut this cell, and so are all the rest.
      const nx = (o[0] - s[0]) / d, ny = (o[1] - s[1]) / d, nz = (o[2] - s[2]) / d
      const next = clip(cell, nx, ny, nz, (nx * (o[0] + s[0]) + ny * (o[1] + s[1]) + nz * (o[2] + s[2])) / 2)
      if (!next) { cell = null; break }
      if (next !== cell) {
        cell = next; reach = 0
        for (const { loop } of cell.faces) for (const i of loop) reach = Math.max(reach, Math.hypot(cell.p[i * 3] - s[0], cell.p[i * 3 + 1] - s[1], cell.p[i * 3 + 2] - s[2]))
      }
    }
    if (cell) cells.push(shrink(tidy(cell), stretch))
  }
  return cells
}

/** Volume and centre of mass. */
function measure({ p, faces }) {
  let volume = 0, x = 0, y = 0, z = 0
  for (const { loop } of faces) for (let i = 1; i < loop.length - 1; i++) {
    const [a, b, c] = [loop[0] * 3, loop[i] * 3, loop[i + 1] * 3]
    const v = (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6
    volume += v; x += (p[a] + p[b] + p[c]) / 4 * v; y += (p[a + 1] + p[b + 1] + p[c + 1]) / 4 * v; z += (p[a + 2] + p[b + 2] + p[c + 2]) / 4 * v
  }
  return { volume, centre: volume > 1e-12 ? [x / volume, y / volume, z / volume] : [p[0], p[1], p[2]] }
}

// ---- how each style of thing breaks ----

/** What a piece is, from its kind and proportions, unless the caller says. */
function styleOf(kind, [w, h, d], tag) {
  if (kind === 'concrete') return tag === 'barrier' ? 'barrier' : 'block'
  if (kind === 'metal') return tag === 'drum' ? 'drum' : tag === 'wreck' ? 'wreck' : 'plate'
  if (kind !== 'wood') return kind
  const [a, b, c] = [w, h, d].sort((p, q) => p - q)
  if (a > .4 && c < a * 1.9) return 'crate'
  if (h < .22 && Math.min(w, d) > .6) return 'pallet'
  return a < .16 && b > .45 ? 'panel' : 'beam'
}

/** Points spread over a box, crowded round the focus, where the blow lands and the pieces are smallest. */
function scatter([x0, y0, z0, x1, y1, z1], n, rnd, [fx, fy, fz]) {
  const size = [x1 - x0, y1 - y0, z1 - z0], focus = [x0 + size[0] * fx, y0 + size[1] * fy, z0 + size[2] * fz], list = []
  while (list.length < n) {
    let best = null, far = -1
    // Of a few tries the one with the most room wins: no slivers.
    for (let k = 0; k < 4; k++) {
      const close = list.length % 5 < 2, q = size.map((s, i) => close ? clamp(focus[i] + (rnd() + rnd() + rnd() - 1.5) * .3 * s, [x0, y0, z0][i], [x1, y1, z1][i]) : [x0, y0, z0][i] + rnd() * s)
      const room = list.reduce((m, o) => Math.min(m, Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2])), 9)
      if (room > far) { far = room; best = q }
    }
    list.push(best)
  }
  return list
}
/** Boards side by side across axis b, each snapped in one or two places along axis a. */
function boards([x0, y0, z0, x1, y1, z1], a, b, wide, rnd, snap = .6) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], mid = lo.map((v, i) => (v + hi[i]) / 2), rows = Math.max(1, Math.round((hi[b] - lo[b]) / wide)), list = []
  for (let j = 0; j < rows; j++) {
    const cuts = rnd() < snap ? rnd() < .3 && hi[a] - lo[a] > 1.6 ? 3 : 2 : 1, shift = (rnd() - .5) * .5
    for (let i = 0; i < cuts; i++) { const q = [...mid]; q[a] = lerp(lo[a], hi[a], (i + .5 + (cuts > 1 ? shift : 0)) / cuts); q[b] = lerp(lo[b], hi[b], (j + .5) / rows) + (cuts > 1 ? (i - .5) * .03 * wide : 0); list.push(q) }
  }
  return list
}

const DRUM_SIDES = 14
/** The convex parts of a thing and the Voronoi sites of each: [{ base, sites, stretch, grain, empty }]. Origin in the middle of the box. */
function partsOf(style, [w, h, d], rnd, focus, detail = 1) {
  const a = w / 2, b = h / 2, c = d / 2, all = [-a, -b, -c, a, b, c], volume = w * h * d, many = n => Math.max(3, Math.round(n * detail))
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2
  if (style === 'brick') {
    // Courses with staggered joints, so the lumps are blocky and toothed like real masonry.
    const rows = clamp(Math.round(h / .27), 1, 6), cols = clamp(Math.round(w / .4), 1, 7), deep = d > .5 ? 2 : 1, sites = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (let k = 0; k < deep; k++) {
      const stagger = (j % 2 ? .22 : -.22) + (rnd() - .5) * .34
      sites.push([-a + w * (i + .5 + stagger) / cols, -b + h * (j + .5 + (rnd() - .5) * .4) / rows, deep > 1 ? -c + d * (k + .5) / 2 : (rnd() - .5) * d * .3])
    }
    // A few small bits where the blow lands.
    for (let i = many(5); i > 0; i--) sites.push([clamp(-a + w * focus[0] + (rnd() - .5) * .5, -a, a), clamp(-b + h * focus[1] + (rnd() - .5) * .4, -b, b), (rnd() - .5) * d])
    return [{ base: block(...all), sites }]
  }
  if (style === 'glass') {
    // Rings of spokes: the cells between them are long shards that point at the blow.
    const flat = d <= w && d <= h ? [0, 1] : w <= h ? [2, 1] : [0, 2], size = [w, h, d], [u, v] = flat, far = Math.max(size[u], size[v]), spokes = Math.round(12 * Math.sqrt(detail)), sites = [], turn = rnd() * TAU
    for (const [r, n] of [[.05, 5], [.17, spokes], [.36, spokes], [.62, spokes], [.98, spokes]]) for (let i = 0; i < n; i++) {
      const t = turn + (i + (rnd() - .5) * .5) / n * TAU, q = [0, 0, 0], k = r * far * (.85 + rnd() * .3)
      q[u] = size[u] * (focus[u] - .5) + Math.cos(t) * k; q[v] = size[v] * (focus[v] - .5) + Math.sin(t) * k
      if (Math.abs(q[u]) < size[u] * .56 && Math.abs(q[v]) < size[v] * .56) sites.push(q)
    }
    return [{ base: block(...all), sites }]
  }
  if (style === 'barrier') {
    const foot = b * 2 * .095, knee = h * .39, k = c * .6, top = c * .29, across = (s, t, e) => [e ? a : -a, t - b, s], n = many(8 + w * 3)
    return [
      { base: prism([[-c, 0], [c, 0], [c, foot], [k, knee], [-k, knee], [-c, foot]], across, [1, 1, 1, 0, 1, 1, 1, 1]), sites: scatter([-a, -b, -k, a, knee - b, k], Math.round(n * .5), rnd, focus) },
      { base: prism([[-k, knee], [k, knee], [top, h], [-top, h]], across, [0, 1, 1, 1, 1, 1]), sites: scatter([-a, knee - b, -top, a, b, top], Math.round(n * .5), rnd, focus) },
    ]
  }
  if (style === 'drum') {
    const ring = Array.from({ length: DRUM_SIDES }, (_, i) => [Math.cos(i / DRUM_SIDES * TAU) * a, Math.sin(i / DRUM_SIDES * TAU) * c]), sites = [[0, b * .96, 0], [0, -b * .96, 0]], turn = rnd() * TAU
    for (const y of [-.45, .42]) for (let i = 0; i < 5; i++) { const t = turn + y + (i + rnd() * .5) / 5 * TAU; sites.push([Math.cos(t) * a * .8, b * (y + (rnd() - .5) * .4), Math.sin(t) * c * .8]) }
    return [{ base: prism(ring, (s, t, e) => [s, e ? b : -b, t]), sites, sheet: true }]
  }
  if (style === 'wreck') {
    const { body, cabin } = wreckShape(w, h, d), low = [-a, -b + h * .15, -c, a, -b + h * .6, c], high = [-a * .8, -b + h * .62, -c * .4, a * .8, b, c * .7]
    return [{ base: body, sites: scatter(low, many(12), rnd, focus), sheet: true }, { base: cabin, sites: scatter(high, many(6), rnd, focus), sheet: true }]
  }
  if (style === 'plate') return [{ base: block(...all), sites: scatter(all, many(9), rnd, focus), sheet: Math.min(w, h, d) > .08 }]
  if (style === 'crate') {
    const t = Math.min(.05, w * .06), side = (box, a, b, skins) => ({ base: block(...box, skins), sites: boards(box, a, b, .36, rnd, .55), stretch: [a === 0 ? 3 : 1, 1, a === 2 ? 3 : 1], grain: a })
    return [
      side([-a, -b, -c, a, b, -c + t], 0, 1, [1, 1, 1, 1, 1, 2]), side([-a, -b, c - t, a, b, c], 0, 1, [1, 1, 1, 1, 2, 1]),
      side([-a, -b, -c + t, -a + t, b, c - t], 2, 1, [1, 2, 1, 1, 2, 2]), side([a - t, -b, -c + t, a, b, c - t], 2, 1, [2, 1, 1, 1, 2, 2]),
      side([-a + t, -b, -c + t, a - t, -b + t, c - t], 0, 2, [2, 2, 1, 2, 2, 2]), side([-a + t, b - t, -c + t, a - t, b, c - t], 0, 2, [2, 2, 2, 1, 2, 2]),
      { base: block(-a + t, -b + t, -c + t, a - t, b - t, c - t), sites: [[0, 0, 0]], empty: true },
    ]
  }
  if (FRAMED.has(style)) return frameOf(style, w, h, d).map(box => {
    const size = [0, 1, 2].map(i => box[i + 3] - box[i]), g = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2, mid = size.map((s, i) => box[i] + s / 2), sites = []
    const cuts = size[g] > .7 && rnd() < .75 ? 2 : 1, at = .3 + rnd() * .4
    for (let i = 0; i < cuts; i++) { const q = [...mid]; q[g] = box[g] + size[g] * (cuts < 2 ? .5 : at + (i - .5) * .3); sites.push(q) }
    return { base: block(...box), sites, grain: g, stretch: [0, 1, 2].map(i => i === g ? 2.5 : 1) }
  })
  if (style === 'target') { // A square board on two legs.
    const foot = b - w, board = [-a, foot, -c, a, b, c]
    return [{ base: block(...board), sites: boards(board, 0, 1, .25, rnd, .85), stretch: [3, 1, 1], grain: 0 }, ...[-1, 1].map(s => ({ base: block(s * a * .6 - .04, -b, -c, s * a * .6 + .04, foot, c), sites: [[s * a * .6, -b + (foot + b) * .3, 0], [s * a * .6 + .01, -b + (foot + b) * .75, .01]], stretch: [1, 4, 1], grain: 1 }))]
  }
  if (style === 'panel') {
    const size = [w, h, d], thin = size.indexOf(Math.min(w, h, d)), g = long, across = 3 - thin - g
    return [{ base: block(...all), sites: boards(all, g, across, .21, rnd, .8), stretch: [0, 1, 2].map(i => i === g ? 3 : 1), grain: g }]
  }
  if (style === 'beam') {
    // Two fibres side by side with the breaks at different heights: long splinters along the grain.
    const size = [w, h, d], n = clamp(Math.round(size[long] / .5 * detail), 3, 9), sites = [], other = [0, 1, 2].filter(i => i !== long)
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = [0, 0, 0]; q[long] = size[long] * ((i + .5 + s * .2 + (rnd() - .5) * .5) / n - .5); for (const k of other) q[k] = size[k] * (s * .24 + (rnd() - .5) * .22); sites.push(q) }
    return [{ base: block(...all), sites, stretch: [0, 1, 2].map(i => i === long ? 4.5 : 1), grain: long }]
  }
  return [{ base: block(...all), sites: scatter(all, many(clamp(11 + Math.cbrt(volume) * 11, 12, 26)), rnd, focus) }]
}

/** Convex cells that fill a box of this size exactly: [{ p, faces, volume, centre, empty }] with the origin in the middle. Pure and seeded. */
export function fractureCells(size, kind, { seed = 1, style = styleOf(kind, size), focus = [.5, .5, .5], detail = 1 } = {}) {
  return partsOf(style, size, seeded(seed * 7919 + 13), focus, detail).flatMap(part => voronoi(part.base, part.sites, part.stretch).map(cell => Object.assign(cell, measure(cell), { grain: part.grain ?? -1, empty: !!part.empty, sheet: !!part.sheet })))
}

const FRAMED = new Set(['pallet', 'fence', 'trestle', 'frame'])
/** Boards of a pallet, a fence panel, a pair of braced posts or a window frame as boxes [x0, y0, z0, x1, y1, z1]. */
function frameOf(style, w, h, d) {
  const a = w / 2, b = h / 2, c = d / 2, list = []
  if (style === 'pallet') {
    const t = Math.min(.024, h * .2)
    for (let i = 0; i < 6; i++) { const z = -c + d * (i + .08) / 6; list.push([-a, b - t, z, a, b, z + d * .84 / 6]) }
    for (const x of [-a, -.06, a - .12]) list.push([x, -b + t, -c, x + .12, b - t, c])
    for (const z of [-c, -.06, c - .12]) list.push([-a, -b, z, a, -b + t, z + .12])
    return list
  }
  if (style === 'trestle') {
    for (const x of [-a, a - d]) list.push([x, -b, -c, x + d, b, c])
    for (const y of [.16, .52, .86]) list.push([-a + d, -b + h * y, -c * .5, a - d, -b + h * y + .13, c * .5])
    return list
  }
  if (style === 'frame') { // Posts, the sill at .4 m and the head.
    for (const x of [-a, a - .07]) list.push([x, -b, -c, x + .07, b, c])
    for (const y of [-b + .4, b - .07]) list.push([-a + .07, y, -c, a - .07, y + .07, c])
    return list
  }
  for (const x of [-a, a - .11]) list.push([x, -b, -c, x + .11, b, c])
  for (const y of [.22, .55, .88]) list.push([-a + .02, -b + h * y - .075, -c * .9, a - .02, -b + h * y + .075, -c * .9 + .035])
  return list
}

/** Two convex halves of a stripped old car: the tub with its bonnet, and the cabin. */
function wreckShape(w, h, d) {
  const a = w / 2, b = h / 2, c = d / 2, y = k => h * k - b, across = (s, t, e) => [e ? a : -a, t, s]
  const body = prism([[-c, y(.17)], [-c, y(.44)], [-c * .46, y(.6)], [c * .95, y(.63)], [c, y(.46)], [c, y(.17)]], across, [1, 1, 1, 1, 1, 1, 1, 1])
  const cabin = prism([[-c * .48, y(.6)], [-c * .12, y(.99)], [c * .45, y(1)], [c * .76, y(.62)]], (s, t, e) => [(e ? 1 : -1) * a * (t > y(.8) ? .74 : .93), t, s], [1, 1, 1, 0, 1, 1])
  return { body, cabin }
}

// ---- surfaces: one array texture, colour in rgb and height in alpha ----

/** Layers of the array texture. */
export const SKIN = { concrete: 0, rubble: 1, brick: 2, masonry: 3, wood: 4, splinter: 5, metal: 6, target: 7, stripes: 8, soil: 9 }
const TILE = [2, 1, .96, .96, 1.3, .7, 1.6, 1, 1, 2.4] // Metres one repeat covers.
// Roughness, metalness, height of the relief in metres, occlusion in its hollows.
const LOOK = [[.9, 0, .006, .25], [.96, 0, .017, .6], [.9, 0, .012, .5], [.95, 0, .014, .6], [.82, 0, .006, .5], [.9, 0, .01, .6], [.55, .35, .004, .2], [.75, 0, .003, .2], [.88, 0, .006, .25], [1, 0, .016, .45]]

function paintSkins(size) {
  const cells = size * size, data = new Uint8Array(cells * 4 * TILE.length), rnd = seeded(4711)
  const ease = t => t * t * (3 - 2 * t)
  /** Value noise that repeats: fu waves along u and fv along v. */
  function waves(fu, fv, out, gain) {
    const grid = Float32Array.from({ length: fu * fv }, rnd), iu = new Int32Array(size), ku = new Float32Array(size)
    for (let i = 0; i < size; i++) { const x = i / size * fu; iu[i] = Math.floor(x); ku[i] = ease(x - iu[i]) }
    for (let j = 0, k = 0; j < size; j++) {
      const y = j / size * fv, j0 = Math.floor(y), t = ease(y - j0), a = j0 * fu, b = (j0 + 1) % fv * fu
      for (let i = 0; i < size; i++, k++) { const p = iu[i], q = (p + 1) % fu, s = ku[i], top = grid[a + p] + (grid[a + q] - grid[a + p]) * s, low = grid[b + p] + (grid[b + q] - grid[b + p]) * s; out[k] += (top + (low - top) * t - .5) * gain }
    }
    return out
  }
  const cloud = (fu, fv, octaves) => { const out = new Float32Array(cells); for (let i = 0, g = .55; i < octaves; i++, g *= .55, fu *= 2, fv *= 2) waves(Math.min(fu, size), Math.min(fv, size), out, g); return out } // About -.5 .. .5
  /** Pebbles: distance to the nearest centre (0..1) and a random number for each. */
  function pebbles(n) {
    const px = Float32Array.from({ length: n * n }, rnd), py = Float32Array.from({ length: n * n }, rnd), id = Float32Array.from({ length: n * n }, rnd), near = new Float32Array(cells), who = new Float32Array(cells)
    for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k++) {
      const x = i / size * n, y = j / size * n, x0 = Math.floor(x), y0 = Math.floor(y)
      let best = 9
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const c = (y0 + b + n) % n * n + (x0 + a + n) % n, dx = x0 + a + px[c] - x, dy = y0 + b + py[c] - y, e = dx * dx + dy * dy; if (e < best) { best = e; who[k] = id[c] } }
      near[k] = Math.sqrt(best)
    }
    return { near, who }
  }
  const big = cloud(3, 3, 5), fine = cloud(14, 14, 4), grit = cloud(size / 4, size / 4, 2), stones = pebbles(22), gravel = pebbles(46), grain = cloud(3, 46, 4), knots = cloud(2, 7, 2), fibre = cloud(6, 120, 3)
  const courses = 12, bricks = 4, tone = Float32Array.from({ length: courses * bricks * 2 }, rnd)
  const put = (layer, k, r, g, b, h) => { const o = (layer * cells + k) * 4; data[o] = clamp(r, 0, 1) * 255; data[o + 1] = clamp(g, 0, 1) * 255; data[o + 2] = clamp(b, 0, 1) * 255; data[o + 3] = clamp(h, 0, 1) * 255 }
  const line = (v, at, half) => smoothstep(half, half * .35, Math.abs(v - at))
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k++) {
    const u = (i + .5) / size, v = (j + .5) / size, B = big[k], F = fine[k], R = grit[k]
    // Cast concrete: stains, air bubbles, faint lines of the boards it was cast in.
    const bubble = gravel.who[k] > .955 ? smoothstep(.2, .1, gravel.near[k]) : 0, board = line(v * 4 % 1, .5, .012) * .5
    const c = .63 + B * .2 + F * .1 + R * .07 - bubble * .2 - board * .1 - smoothstep(.1, .35, F + B * .7) * .07
    put(0, k, c, c * .985, c * .945, .6 + R * .2 + F * .12 - bubble * .5 - board * .25)
    // Broken concrete: pale, with stones of every colour sticking out.
    const s = stones.who[k], stone = s > .42 ? smoothstep(.2 + s * .28, .1 + s * .22, stones.near[k] + F * .5 + R * .12) : 0, hue = (s * 37) % 1, m = .79 + B * .2 + F * .26 + R * .26, q = .47 + (s * 91 % 1) * .26 + R * .16 + F * .1
    put(1, k, lerp(m, q * (1 + hue * .1), stone), lerp(m * .975, q * (.97 + hue * .02), stone), lerp(m * .925, q * (.98 - hue * .16), stone), .42 + B * .5 + F * .75 + R * .4 + stone * .09)
    // Brick in running bond.
    const row = Math.floor(v * courses), x = u * bricks + (row % 2) * .5, col = Math.floor(x) % bricks, fx = x % 1, fy = v * courses % 1, rough = F * .05 + R * .03
    const edge = Math.min(Math.min(fx, 1 - fx) * 3, Math.min(fy, 1 - fy)) + rough, face = smoothstep(.055, .12, edge), t = tone[row * bricks + col], dark = t > .84 ? .68 : 1, w = (.84 + t * .28 + F * .2 + R * .16 + B * .14) * dark, mortar = .66 + F * .16 + R * .14
    put(2, k, lerp(mortar, .6 * w, face), lerp(mortar * .97, .31 * w + .015, face), lerp(mortar * .9, .215 * w + .01, face), .2 + R * .12 + face * (.5 + F * .2 + R * .15))
    // The same wall seen from a broken face: raw brick, and the mortar between the courses.
    const core = smoothstep(.03, .1, edge + F * .1), e = .93 + t * .16 + F * .24 + R * .16 + B * .14
    put(3, k, lerp(mortar * 1.08, .7 * e, core), lerp(mortar * 1.05, .375 * e, core), lerp(mortar * .98, .255 * e, core), .45 + B * .4 + F * .6 + R * .3 - (1 - core) * .1)
    // Weathered boards. The grain runs along u.
    const g = grain[k], knot = smoothstep(.2, .36, knots[k]), a = .6 + g * .36 + B * .14 + R * .05 - knot * .16
    put(4, k, a * 1.02, a * .83, a * .62, .55 + g * .6 + R * .1)
    const f = fibre[k], y = .84 + f * .34 + B * .1
    put(5, k, y * 1.02, y * .86, y * .6, .5 + f * 1.1)
    // Painted sheet: r is rust, g the tone of the paint.
    const rust = smoothstep(.13, .3, B + F * .55 + R * .2), chip = smoothstep(.33, .4, F + R * .3)
    put(6, k, Math.max(rust, chip * .8), .72 + F * .3 + R * .12 + B * .12, 0, .6 - rust * .25 + rust * R * .9 + B * .1)
    // Target: rings on white board, and a worn rim.
    const r = Math.hypot(u - .5, v - .5) * 2, ring = r < .96 ? Math.floor(r / .192) % 2 === 0 : false, wear = smoothstep(.2, .34, F + B * .5), p = .88 + B * .1 + R * .05, red = ring ? 1 - wear * .6 : 0
    put(7, k, lerp(p, .72, red), lerp(p * .985, .07, red), lerp(p * .93, .05, red), .5 + R * .2 + g * .2)
    // Concrete with a worn band of black and yellow.
    const band = smoothstep(.43, .45, v + F * .02) * smoothstep(.72, .7, v + F * .02) * (1 - smoothstep(.04, .2, F + B * .55) * .85), black = (u * 2 + v) % 1 < .5
    put(8, k, lerp(c, black ? .09 : .86, band), lerp(c * .985, black ? .09 : .61, band), lerp(c * .945, black ? .095 : .1, band), .6 + R * .2 + F * .12 - bubble * .5)
    // Trodden earth with gravel in it.
    const d = gravel.who[k], e1 = stones.who[k], pebble = Math.max(d > .8 ? smoothstep((d - .74) * 1.5, (d - .78) * .9, gravel.near[k] + R * .12) : 0, e1 > .93 ? smoothstep(.26, .17, stones.near[k] + F * .3) : 0)
    const h = .5 + B * .07 + F * .2 + R * .24, z = h * (.98 + (d * 53 % 1) * .34)
    put(9, k, lerp(h * 1.03, z, pebble), lerp(h * .875, z * .93, pebble), lerp(h * .7, z * .83, pebble), .4 + B * .1 + F * .5 + R * .4 + pebble * .22)
  }
  const texture = new THREE.DataArrayTexture(data, size, size, TILE.length)
  texture.format = THREE.RGBAFormat; texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true
  return texture
}
const skins = new Map() // By size. Painted when a material first compiles, so that Node never does it.
const skinTexture = size => { if (!skins.has(size)) skins.set(size, paintSkins(size)); return skins.get(size) }

/** Standard material for meshes made by createSheet(). edge: fade out by the vertex alpha, for ground. */
export function createSkinMaterial(quality = 'medium', { edge = false } = {}) {
  const material = new THREE.MeshStandardMaterial(edge ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {})
  material.onBeforeCompile = shader => {
    shader.uniforms.uSkin = { value: skinTexture(quality === 'low' ? 256 : 512) }; shader.uniforms.uLook = { value: LOOK.flat() }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot;\nattribute vec4 tint;\nvarying vec4 vSpot;\nvarying vec4 vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot;\nvTint = vec4(pow(tint.rgb, vec3(2.2)), tint.a);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler2DArray uSkin;
uniform float uLook[${LOOK.length * 4}];
varying vec4 vSpot;
varying vec4 vTint;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int skinId = int(vSpot.z + .5);
vec4 skin = texture(uSkin, vec3(vSpot.xy, float(skinId)));
float skinRough = uLook[skinId * 4], skinMetal = uLook[skinId * 4 + 1], skinShade = 1. - uLook[skinId * 4 + 3] * smoothstep(.5, .08, skin.a);
if (skinId == ${SKIN.metal}) {
  float rust = smoothstep(.05, .7, skin.r + vSpot.w * (.55 + skin.g * .6));
  diffuseColor.rgb *= mix(vTint.rgb * (.45 + skin.g), vec3(.23, .1, .047) * (.35 + skin.g * 1.5), rust);
  skinRough = mix(skinRough, .95, rust); skinMetal *= 1. - rust;
} else diffuseColor.rgb *= skin.rgb * vTint.rgb;
${edge ? `// The same ground once more, much larger: it breaks up the repeats and frays the edge.
vec4 coarse = texture(uSkin, vec3(vSpot.yx * .137 + .31, 0.));
float rag = smoothstep(.3, .7, vTint.a + (coarse.r - .36) * 1.5 + (skin.a - .4) * .5);
if (rag < .01) discard;
diffuseColor.a *= rag; diffuseColor.rgb *= .62 + coarse.r * 1.05;` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ // Relief from the height in alpha, without tangents.
  vec2 du = dFdx(vSpot.xy), dv = dFdy(vSpot.xy);
  float hx = texture(uSkin, vec3(vSpot.xy + du, float(skinId))).a - skin.a, hy = texture(uSkin, vec3(vSpot.xy + dv, float(skinId))).a - skin.a;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * uLook[skinId * 4 + 2]);
}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= skinShade${edge ? '' : ' * vTint.a'};\nreflectedLight.directDiffuse *= .5 + .5 * skinShade;`)
  }
  material.customProgramCacheKey = () => `fracture-skin-${edge}`
  return material
}

function createGlassMaterial() {
  const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .06, metalness: 0, envMapIntensity: 1.5 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot;\nattribute vec4 tint;\nvarying vec4 vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = vec4(pow(tint.rgb, vec3(2.2)), tint.a * (1. + spot.w));')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor = vec4(diffuseColor.rgb * vTint.rgb, vTint.a);')
      // Glass reflects more at a glancing angle, and a bright reflection hides what lies behind.
      .replace('#include <opaque_fragment>', 'float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 4.);\ndiffuseColor.a = clamp(max(diffuseColor.a + rim * .5, dot(totalSpecular, vec3(.3, .5, .2)) * .9), 0., 1.);\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'fracture-glass'
  return material
}

// ---- drawing: sheets of triangles ----

/** Texture coordinates in metres: u along the grain, or level; v across it, or up. */
function planar([x, y, z], [nx, ny, nz], grain) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz)
  if (grain === 0) return ax > .75 ? [z, y] : [x, ay > az ? z : y]
  if (grain === 1) return ay > .75 ? [x, z] : [y, ax > az ? z : x]
  if (grain === 2) return az > .75 ? [x, y] : [z, ay > ax ? x : y]
  return ay > ax && ay > az ? [x, z] : [ax > az ? z : x, y]
}

/** Collects triangles with the attributes the materials above want. Positions in metres. origin: where the texture starts. */
export function createSheet() {
  const pos = [], nor = [], spot = [], tint = [], index = [], sheet = {
    origin: [0, 0, 0],
    get size() { return index.length / 3 },
    /** color: 0xrrggbb. shade: occlusion 0..1 (opacity for glass). uv: metres, worked out from the position when left out. */
    point(p, n, skin, color, { shade = 1, tone = 1, grain = -1, uv, scale = TILE[skin], extra = 0 } = {}) {
      const [u, v] = uv || planar(p.map((q, i) => q + sheet.origin[i]), n, grain)
      pos.push(...p); nor.push(...n); spot.push(u / scale, v / scale, skin, extra)
      tint.push((color >> 16 & 255) * tone, (color >> 8 & 255) * tone, (color & 255) * tone, shade * 255)
      return pos.length / 3 - 1
    },
    /** A flat convex polygon, anticlockwise from outside. */
    poly(points, skin, color, options) {
      let n = [0, 0, 0]
      points.forEach((q, i) => { const r = points[(i + 1) % points.length]; n[0] += (q[1] - r[1]) * (q[2] + r[2]); n[1] += (q[2] - r[2]) * (q[0] + r[0]); n[2] += (q[0] - r[0]) * (q[1] + r[1]) })
      const l = Math.hypot(...n) || 1; n = n.map(v => v / l)
      const at = points.map((p, i) => sheet.point(p, n, skin, color, options?.uvs ? { ...options, uv: options.uvs[i] } : options))
      for (let i = 1; i < at.length - 1; i++) index.push(at[0], at[i], at[i + 1])
    },
    tri(a, b, c) { index.push(a, b, c) },
    box(x0, y0, z0, x1, y1, z1, skin, color, options = {}) {
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0])
      for (const [i, loop] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]].entries()) if (!options.skip?.includes(i)) sheet.poly(loop.map(k => c[k]), skin, color, options)
    },
    solid(poly, skin, color, options) { for (const f of poly.faces) sheet.poly(f.loop.map(i => poly.p.slice(i * 3, i * 3 + 3)), skin, color, options) },
    /** Turned shape round the y axis: profile [[radius, y], ...] from the top down on the outside. */
    lathe(x, z, profile, sides, skin, color, options = {}) {
      for (let k = 0; k < profile.length - 1; k++) {
        const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y0 - y1) / l, ny = (r1 - r0) / l, first = pos.length / 3
        for (let i = 0; i <= sides; i++) {
          const t = i / sides * TAU, c = Math.cos(t), s = Math.sin(t), n = [c * nr, ny, s * nr]
          for (const [r, y] of [[r0, y0], [r1, y1]]) sheet.point([x + c * r, y, z + s * r], n, skin, color, { ...options, uv: Math.abs(ny) > .9 ? [c * r, s * r] : [t * Math.max(r0, r1), y] })
        }
        for (let i = 0; i < sides; i++) { const a = first + i * 2; if (r0 > 1e-4) index.push(a, a + 2, a + 1); if (r1 > 1e-4) index.push(a + 1, a + 2, a + 3) }
      }
    },
    /** Moves everything added since `from` (a value of `mark`) by a turn about y and a step. */
    get mark() { return pos.length / 3 },
    place(from, x, y, z, heading = 0) {
      const c = Math.cos(heading), s = Math.sin(heading)
      for (let i = from * 3; i < pos.length; i += 3) { const a = pos[i], b = pos[i + 2], m = nor[i], n = nor[i + 2]; pos[i] = x + a * c - b * s; pos[i + 1] += y; pos[i + 2] = z + a * s + b * c; nor[i] = m * c - n * s; nor[i + 2] = m * s + n * c }
    },
    geometry() {
      const g = new THREE.BufferGeometry(), n = pos.length / 3, normal = new Int8Array(n * 4)
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) normal[i * 4 + k] = Math.round(nor[i * 3 + k] * 127)
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
      g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(spot), 4)); g.setAttribute('tint', new THREE.BufferAttribute(Uint8Array.from(tint, v => clamp(Math.round(v), 0, 255)), 4, true))
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
      return g
    },
  }
  return sheet
}

// What the outside and the broken inside of each style look like: [skin, colour] and how ragged a break is along the three axes.
const WHITE = 0xffffff, TIMBER = 0xe8dccb, PALE = 0xfff2dc
const LOOKS = {
  block: { out: [SKIN.concrete, 0xe9e7e2], raw: [SKIN.rubble, WHITE], rough: .2, seg: .2 }, barrier: { out: [SKIN.stripes, 0xe9e7e2], raw: [SKIN.rubble, WHITE], rough: .2, seg: .2 },
  brick: { out: [SKIN.brick, 0xf6f0ea], raw: [SKIN.masonry, WHITE], rough: .12, seg: .12 }, glass: { out: [SKIN.concrete, 0xd4e8e5, .2], raw: [SKIN.concrete, 0xc4f2e4, .95], rough: 0 },
  drum: { out: [SKIN.metal, 0xb8231a] }, frame: { out: [SKIN.metal, 0x59646a], raw: [SKIN.metal, 0xa8a39c], rough: 0 }, wreck: { out: [SKIN.metal, 0x6f8288] }, plate: { out: [SKIN.metal, 0x8d979b] },
}
const PLANKS = { out: [SKIN.wood, TIMBER], raw: [SKIN.splinter, PALE], rough: .1, along: .5, seg: .045 }
const lookOf = style => LOOKS[style] || PLANKS

/** The whole thing, origin in the middle of its box. */
function drawWhole(sheet, style, [w, h, d], colour, rnd) {
  const a = w / 2, b = h / 2, c = d / 2, look = lookOf(style), [skin, base] = look.out, color = colour ?? base
  sheet.origin = [a, b, c]
  if (style === 'glass') return sheet.box(-a, -b, -c, a, b, c, skin, color, { shade: look.out[2] })
  if (style === 'block') { // Edges of cast concrete are never sharp.
    const e = Math.min(.022, Math.min(w, h, d) * .1), at = (i, k, s) => { const q = [i & 1 ? a : -a, i & 2 ? b : -b, i & 4 ? c : -c]; return q.map((v, j) => j === k ? v : v - Math.sign(v) * e * s) }
    /** Turns a side so that it faces away from the middle. */
    const out = (pts, tone) => {
      const m = [0, 1, 2].map(k => pts.reduce((s, v) => s + v[k], 0)), [x, y, z] = pts
      const n = [(y[1] - x[1]) * (z[2] - x[2]) - (y[2] - x[2]) * (z[1] - x[1]), (y[2] - x[2]) * (z[0] - x[0]) - (y[0] - x[0]) * (z[2] - x[2]), (y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0])]
      sheet.poly(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? pts.reverse() : pts, skin, color, { tone })
    }
    BOX_LOOPS.forEach((loop, f) => out(loop.map(i => at(i, f >> 1, 1)), 1))
    for (const [i, j, p, q] of [[0, 1, 1, 2], [2, 3, 1, 2], [4, 5, 1, 2], [6, 7, 1, 2], [0, 2, 0, 2], [1, 3, 0, 2], [4, 6, 0, 2], [5, 7, 0, 2], [0, 4, 0, 1], [1, 5, 0, 1], [2, 6, 0, 1], [3, 7, 0, 1]]) out([at(i, p, 1), at(j, p, 1), at(j, q, 1), at(i, q, 1)], 1.05)
    for (let i = 0; i < 8; i++) out([at(i, 0, 1), at(i, 1, 1), at(i, 2, 1)], 1.05)
    return
  }
  if (style === 'drum') {
    const r = a, rib = y => [[r * .965, y + .022], [r, y + .009], [r, y - .009], [r * .965, y - .022]]
    sheet.lathe(0, 0, [[0, b - .014], [r * .93, b - .014], [r * .95, b], [r, b], [r, b - .018], [r * .965, b - .03], ...rib(h * .17), ...rib(-h * .17), [r * .965, -b + .03], [r, -b + .018], [r, -b], [0, -b]], 18, skin, color)
    sheet.lathe(r * .55, r * .1, [[0, b + .006], [.032, b + .006], [.036, b - .014]], 8, skin, 0xa9a9a4)
    return
  }
  if (style === 'wreck') {
    const { body, cabin } = wreckShape(w, h, d), y = k => h * k - b, dark = 0x15181a
    sheet.solid(body, skin, color, { extra: .34 }); sheet.solid(cabin, skin, color, { extra: .42 })
    // Empty windows, wheel arches with bare rims, the grille and broken lamps.
    const on = (pts, tone = dark) => sheet.poly(pts, SKIN.metal, tone, { uv: [.37, .61] })
    for (const s of [-1, 1]) {
      const x = t => s * (a * lerp(.93, .74, t) + .006), pane = (z0, z1, z2, z3) => { const q = [[x(.14), y(.655), z0], [x(.14), y(.655), z1], [x(.86), y(.945), z2], [x(.86), y(.945), z3]]; on(s > 0 ? q.reverse() : q) }
      pane(-c * .36, c * .1, c * .1, -c * .1); pane(c * .15, c * .6, c * .41, c * .15)
      for (const z of [-c * .62, c * .62]) {
        const r = h * .235, disc = (k, off, tone) => { const pts = Array.from({ length: 12 }, (_, i) => [s * (a + off), y(.2) + Math.sin(i / 12 * TAU) * r * k, z + Math.cos(i / 12 * TAU) * r * k]); on(s > 0 ? pts.reverse() : pts, tone) }
        disc(1.16, .004, 0x0c0d0e); disc(.66, .012, 0x6d5a4b); disc(.2, .016, 0x191512)
      }
    }
    // Gaps round the doors, the boot and the bonnet.
    const gap = (p, q, lift) => { const e = [0, 1, 2].map(k => q[k] - p[k]), l = Math.hypot(...e), s = lift[0] ? [0, e[2] / l * .008, -e[1] / l * .008] : [.008, 0, 0], r = (v, k) => v.map((w, i) => w + lift[i] + s[i] * k), pts = [r(p, -1), r(p, 1), r(q, 1), r(q, -1)], n = lift[0] ? (pts[1][1] - pts[0][1]) * (pts[2][2] - pts[0][2]) - (pts[1][2] - pts[0][2]) * (pts[2][1] - pts[0][1]) : (pts[1][2] - pts[0][2]) * (pts[2][0] - pts[0][0]) - (pts[1][0] - pts[0][0]) * (pts[2][2] - pts[0][2]); on((lift[0] || lift[1]) * n < 0 ? pts.reverse() : pts) }
    for (const s of [-1, 1]) { for (const z of [-c * .42, c * .125, c * .5]) gap([s * a, y(.22), z], [s * a, y(.595), z], [s * .003, 0, 0]); gap([s * a, y(.42), -c * .96], [s * a, y(.42), c * .96], [s * .003, 0, 0]) }
    for (const z of [-c * .5, c * .8]) gap([-a * .9, y(z < 0 ? .594 : .629), z], [a * .9, y(z < 0 ? .594 : .629), z], [0, .006, 0])
    on([[-a * .7, y(.64), -c * .452], [a * .7, y(.64), -c * .452], [a * .6, y(.96), -c * .152], [-a * .6, y(.96), -c * .152]].reverse())
    on([[-a * .66, y(.67), c * .735], [a * .66, y(.67), c * .735], [a * .58, y(.95), c * .505], [-a * .58, y(.95), c * .505]])
    on([[-a * .5, y(.28), -c - .006], [a * .5, y(.28), -c - .006], [a * .5, y(.4), -c - .006], [-a * .5, y(.4), -c - .006]].reverse())
    for (const s of [-1, 1]) for (const [z, tone] of [[-c - .006, 0x5b605e], [c + .006, 0x4a1512]]) { const q = [[s * a * .78 - .13, y(.3), z], [s * a * .78 + .13, y(.3), z], [s * a * .78 + .13, y(.41), z], [s * a * .78 - .13, y(.41), z]]; on(z < 0 ? q.reverse() : q, tone) }
    sheet.box(-a * .98, y(.13), -c - .05, a * .98, y(.25), -c + .05, SKIN.metal, 0x4c5052); sheet.box(-a * .98, y(.13), c - .05, a * .98, y(.25), c + .05, SKIN.metal, 0x4c5052)
    return
  }
  const board = (box, grain, tone = .84 + rnd() * .26, tint = color) => { sheet.origin = [a + rnd() * 3, b + rnd() * 3, c + rnd() * 3]; sheet.box(...box, SKIN.wood, tint, { grain, tone }) }
  if (style === 'crate') {
    const t = .03, rows = Math.max(2, Math.round(h / .34)), rim = Math.min(.1, w * .1), g = .007
    sheet.box(-a + .05, -b + .03, -c + .05, a - .05, b - .05, c - .05, SKIN.wood, 0x3a2f24)
    for (const s of [-1, 1]) {
      const zs = s < 0 ? [-c + t * .7, -c + t * 1.6] : [c - t * 1.6, c - t * .7], xs = s < 0 ? [-a + t * .7, -a + t * 1.6] : [a - t * 1.6, a - t * .7], zf = s < 0 ? [-c, -c + t] : [c - t, c], xf = s < 0 ? [-a, -a + t] : [a - t, a]
      for (let j = 0; j < rows; j++) { const y0 = -b + h * j / rows + g, y1 = -b + h * (j + 1) / rows - g; board([-a + .02, y0, zs[0], a - .02, y1, zs[1]], 0); board([xs[0], y0, -c + .02, xs[1], y1, c - .02], 2) }
      for (const e of [-1, 1]) {
        const k = e < 0 ? [-a, -a + rim] : [a - rim, a], q = e < 0 ? [-c + t, -c + rim] : [c - rim, c - t], v = e < 0 ? [-b, -b + rim] : [b - rim, b]
        board([k[0], -b, zf[0], k[1], b, zf[1]], 1, .96); board([xf[0], -b, q[0], xf[1], b, q[1]], 1, .96)
        board([-a + rim, v[0], zf[0], a - rim, v[1], zf[1]], 0, 1); board([xf[0], v[0], -c + rim, xf[1], v[1], c - rim], 2, 1)
      }
    }
    for (let j = 0; j < 4; j++) for (const y of [-b + .006, b - t]) board([-a + .012, y, -c + d * j / 4 + g, a - .012, y + t - .006, -c + d * (j + 1) / 4 - g], 0)
    return
  }
  if (FRAMED.has(style)) { for (const box of frameOf(style, w, h, d)) { const s = [0, 1, 2].map(i => box[i + 3] - box[i]); if (style === 'frame') sheet.box(...box, skin, color); else board(box, s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2) } return }
  if (style === 'panel') {
    const size = [w, h, d], thin = size.indexOf(Math.min(...size)), g = w >= h && w >= d ? 0 : h >= d ? 1 : 2, across = 3 - thin - g, rows = Math.max(1, Math.round(size[across] / .21))
    for (let j = 0; j < rows; j++) { const box = [-a, -b, -c, a, b, c]; box[across] = -size[across] / 2 + size[across] * j / rows + .004; box[across + 3] = -size[across] / 2 + size[across] * (j + 1) / rows - .004; box[thin] += size[thin] * .12 * rnd(); box[thin + 3] -= size[thin] * .12 * rnd(); board(box, g) }
    return
  }
  if (style === 'target') {
    const foot = b - w
    sheet.box(-a, foot, -c, a, b, c, SKIN.wood, TIMBER, { grain: 0, skip: [4] })
    for (const s of [-1, 1]) sheet.box(s * a * .6 - .04, -b, -c, s * a * .6 + .04, foot, c, SKIN.wood, TIMBER, { grain: 1 })
    return sheet.poly([[-a, foot, -c], [-a, b, -c], [a, b, -c], [a, foot, -c]], SKIN.target, WHITE, { uvs: [[0, 0], [0, 1], [1, 1], [1, 0]] })
  }
  if (style === 'barrier') {
    const parts = partsOf(style, [w, h, d], () => .5, [.5, .5, .5])
    for (const { base } of parts) for (const f of base.faces) if (f.skin) sheet.poly(f.loop.map(i => base.p.slice(i * 3, i * 3 + 3)), skin, color)
    for (const s of [-1, 1]) for (const x of [-w * .25, w * .25]) { const z = s * (c + .002), q = [[x - .17, -b, z], [x + .17, -b, z], [x + .17, -b + h * .09, z], [x - .17, -b + h * .09, z]]; sheet.poly(s < 0 ? q.reverse() : q, SKIN.concrete, 0x2b2a28) } // Drain holes.
    return
  }
  const size = [w, h, d], g = style === 'beam' ? size.indexOf(Math.max(...size)) : -1
  sheet.box(-a, -b, -c, a, b, c, skin, color, { grain: g })
}

/** One broken piece, moved so that its centre is the origin. Broken faces are ragged, but never stick out of the convex hull. */
function drawCell(sheet, cell, style, size, colour, rnd) {
  const look = lookOf(style), { p, faces, centre, grain } = cell, [cx, cy, cz] = centre, at = i => [p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz]
  const outside = (style === 'target' ? WHITE : colour) ?? look.out[1], tone = .93 + rnd() * .12, planks = look === PLANKS
  sheet.origin = [cx + size[0] / 2, cy + size[1] / 2, cz + size[2] / 2]
  const owners = new Map(), edges = new Map(), key = (a, b) => a < b ? a * 4096 + b : b * 4096 + a
  for (const f of faces) f.loop.forEach((i, k) => {
    if (!owners.has(i)) owners.set(i, []); if (f.skin) owners.get(i).push(f.n)
    const e = key(i, f.loop[(k + 1) % f.loop.length]); if (!edges.has(e)) edges.set(e, { flat: [], mids: null }); if (f.skin) edges.get(e).flat.push(f.n)
  })
  /** Pulls a point in towards the centre by a share k, but keeps it on the outside faces it belongs to. */
  const pull = (q, normals, k) => {
    if (normals.length > 2) return q
    const m = q.map((v, i) => -v * k * (planks ? i === grain ? look.along : look.rough : look.rough))
    for (let pass = 0; pass < 2; pass++) for (const n of normals) { const s = m[0] * n[0] + m[1] * n[1] + m[2] * n[2]; for (let i = 0; i < 3; i++) m[i] -= n[i] * s }
    return q.map((v, i) => v + m[i])
  }
  const corner = new Map([...owners].map(([i, n]) => [i, look.rough ? pull(at(i), n, rnd()) : at(i)]))
  for (const [e, edge] of edges) {
    const a = Math.floor(e / 4096), b = e % 4096, p0 = corner.get(a), p1 = corner.get(b), l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
    const n = look.rough && edge.flat.length < 2 ? clamp(Math.round(l / look.seg), 1, planks ? 5 : 3) : 1
    edge.mids = Array.from({ length: n - 1 }, (_, i) => pull(p0.map((v, k) => lerp(v, p1[k], (i + 1 + (rnd() - .5) * .5) / n)), edge.flat, .15 + rnd() * 1.1))
  }
  for (const f of faces) {
    const ring = []
    f.loop.forEach((i, k) => { const j = f.loop[(k + 1) % f.loop.length], { mids } = edges.get(key(i, j)); ring.push(corner.get(i), ...(i < j ? mids : [...mids].reverse())) })
    const middle = [0, 1, 2].map(k => ring.reduce((s, q) => s + q[k], 0) / ring.length)
    // A board keeps its planed sides; only the ends are splintered.
    const clean = f.skin || planks && grain >= 0 && Math.abs(f.n[grain]) < .45 && style !== 'beam', front = style === 'target' && grain === 0 && f.skin === 1 && f.n[2] < -.9
    const [skin, color] = front ? [SKIN.target, outside] : clean ? look.out : look.raw, options = { grain, tone, shade: look.out[2] ? clean ? look.out[2] * (1.1 + rnd() * .5) + .12 * smoothstep(.02, .001, cell.volume) : look.raw[2] : 1 }, paint = clean && !front && f.skin ? outside : color
    const up = Math.abs(f.n[1]) > .9 ? [0, 0, 1] : [0, 1, 0], lean = up[1] * f.n[1] + up[2] * f.n[2], v = up.map((c, i) => c - f.n[i] * lean), vl = Math.hypot(...v), u = [v[1] * f.n[2] - v[2] * f.n[1], v[2] * f.n[0] - v[0] * f.n[2], v[0] * f.n[1] - v[1] * f.n[0]]
    const level = q => { const w = q.map((c, i) => c + sheet.origin[i]); return { ...options, uv: [(w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / vl, (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / vl] } }
    const uv = q => front ? { ...options, uv: [q[0] + sheet.origin[0], q[1] + sheet.origin[1] - size[1] + size[0]], scale: size[0] } : f.skin || grain >= 0 ? options : level(q)
    if (!look.rough || f.skin && ring.length === f.loop.length) { const ids = ring.map(q => sheet.point(q, f.n, skin, paint, uv(q))); for (let i = 1; i < ids.length - 1; i++) sheet.tri(ids[0], ids[i], ids[i + 1]); continue }
    const hub = f.skin ? middle : pull(middle, [], .2 + rnd() * .9), n = ring.length, normals = ring.map(() => [0, 0, 0]), heart = [0, 0, 0]
    if (!f.skin) for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ux = a[0] - hub[0], uy = a[1] - hub[1], uz = a[2] - hub[2], vx = b[0] - hub[0], vy = b[1] - hub[1], vz = b[2] - hub[2]
      const t = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      for (const m of [normals[i], normals[(i + 1) % n], heart]) for (let k = 0; k < 3; k++) m[k] += t[k]
    }
    const unit = m => { const l = Math.hypot(...m); return f.skin || l < 1e-9 ? f.n : m.map(v => v / l) }
    const c = sheet.point(hub, unit(heart), skin, paint, uv(hub)), ids = ring.map((q, i) => sheet.point(q, unit(normals[i]), skin, paint, uv(q)))
    if (f.skin || look.raw[0] !== SKIN.rubble || Math.hypot(...heart) < .09) { for (let i = 0; i < n; i++) sheet.tri(c, ids[i], ids[(i + 1) % n]); continue }
    // Large broken faces of concrete get a ring of lumps half way in.
    const lumps = ring.map(q => { const k = .42 + rnd() * .22, dent = (rnd() - .6) * .05; return q.map((v, j) => lerp(hub[j], v, k) + f.n[j] * dent) })
    const inner = lumps.map((q, i) => { const a = lumps[(i + n - 1) % n], b = lumps[(i + 1) % n], o = ring[i], e = b.map((v, j) => v - a[j]), g = o.map((v, j) => v - hub[j]); return sheet.point(q, unit([g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]]), skin, paint, uv(q)) })
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; sheet.tri(c, inner[i], inner[j]); sheet.tri(inner[i], ids[i], ids[j]); sheet.tri(inner[i], ids[j], inner[j]) }
  }
  return [...corner.values()]
}

/** A torn piece of sheet metal: only the outside of the cell, given a little thickness. Returns its corners. */
function drawShell(sheet, cell, style, size, colour, rnd) {
  const color = colour ?? lookOf(style).out[1], { p, faces, centre } = cell, skin = faces.filter(f => f.skin === 1), t = .014, tone = .8 + rnd() * .25
  sheet.origin = centre.map((v, i) => v + size[i] / 2)
  const sums = new Map(), edges = new Map()
  for (const f of skin) f.loop.forEach((i, k) => {
    const s = sums.get(i) || sums.set(i, [0, 0, 0, 0]).get(i); for (let j = 0; j < 3; j++) s[j] += f.n[j]; s[3]++
    const b = f.loop[(k + 1) % f.loop.length], e = i < b ? i * 4096 + b : b * 4096 + i; edges.set(e, (edges.get(e) || 0) + 1)
  })
  // The blast crumples the sheet: every corner moves a little.
  const outer = new Map(), inner = new Map()
  for (const [i, s] of sums) {
    const l = (s[0] ** 2 + s[1] ** 2 + s[2] ** 2) / s[3] || 1, q = [0, 1, 2].map(k => p[i * 3 + k] - centre[k] - s[k] / s[3] * rnd() * .035)
    outer.set(i, q); inner.set(i, q.map((v, k) => v - s[k] / l * t))
  }
  for (const f of skin) {
    const n = f.loop.length
    sheet.poly(f.loop.map(i => outer.get(i)), SKIN.metal, color, { tone, extra: style === 'wreck' ? .38 : .12 })
    sheet.poly([...f.loop].reverse().map(i => inner.get(i)), SKIN.metal, 0x3b3532, { tone })
    for (let k = 0; k < n; k++) { const i = f.loop[k], j = f.loop[(k + 1) % n]; if (edges.get(i < j ? i * 4096 + j : j * 4096 + i) === 1) sheet.poly([outer.get(j), outer.get(i), inner.get(i), inner.get(j)], SKIN.metal, 0xa8a39c, { tone, uv: [.3, .3] }) }
  }
  return [...outer.values(), ...inner.values()]
}

/** Contact points and box of a body, from its corners. */
function hullOf(corners, centre = true) {
  let list = corners
  if (list.length > 16) { // Keep the sixteen that lie furthest apart.
    list = [corners.reduce((a, b) => Math.hypot(...b) > Math.hypot(...a) ? b : a)]
    while (list.length < 16) list.push(corners.reduce((best, q) => { const room = Math.min(...list.map(o => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]))); return room > best.room ? { q, room } : best }, { q: null, room: -1 }).q)
  }
  const lo = [0, 1, 2].map(k => Math.min(...corners.map(q => q[k]))), hi = [0, 1, 2].map(k => Math.max(...corners.map(q => q[k]))), h = lo.map((v, k) => Math.max(.006, (hi[k] - v) / 2)), long = h.indexOf(Math.max(...h)), rest = [0, 1, 2].filter(k => k !== long)
  // A long plank also needs points along its edges, or two planks could pass through each other.
  if (h[long] > 3.5 * Math.max(...rest.map(k => h[k])) && list.length <= 10) for (const s of [-.34, .34]) for (const i of [-1, 1]) for (const j of [-1, 1]) { const q = lo.map((v, k) => (v + hi[k]) / 2); q[long] += s * h[long]; q[rest[0]] += i * h[rest[0]] * .9; q[rest[1]] += j * h[rest[1]] * .9; list = [...list, q] }
  return { pts: new Float32Array(list.flat()), n: list.length, h, o: centre ? lo.map((v, k) => (v + hi[k]) / 2) : [0, 0, 0], r: Math.max(...corners.map(q => Math.hypot(...q))) }
}

const SOUND = { concrete: 'break-concrete', brick: 'break-brick', wood: 'break-wood', glass: 'break-glass', metal: 'break-metal' }
const FOCI = [[.5, .55, .5], [.24, .35, .5], [.76, .68, .5]] // Where the blow lands in each prepared variant.
const DEBRIS = { concrete: ['block', [.5, .46, .5]], brick: ['brick', [.24, .115, .07]], wood: ['beam', [.09, .035, .55]], glass: ['glass', [.5, .5, .012]], metal: ['plate', [.5, .36, .2]] }

/** See the list at the end for what it returns. Besides the basics: dust(x, y, z, amount, colour) draws a puff about `amount`
 *  metres across, sound(name, ...) gets 'break-concrete', 'break-brick', 'break-wood', 'break-glass', 'break-metal' and 'rubble', and
 *  onBreak(piece, x, y, z) is told of everything that breaks (an oil drum goes off, a target scores). */
export function createFracture({ scene, map, colliders, sound = () => {}, random = Math.random, quality = 'medium', dust = () => {}, onBreak = () => {} }) {
  const root = new THREE.Group(); root.name = 'fracture'; scene.add(root)
  const kits = new Map(), pieces = [], bodies = [], spare = [], queue = [], stats = { active: 0, sleeping: 0, broken: 0 }, detail = quality === 'low' ? .65 : 1
  let limit = LIMIT[quality] || LIMIT.medium, left = 0, tick = 0, rubble = 0, puffs = 0

  // ---- drawing ----
  const matrix = new THREE.Matrix4(), hue = new THREE.Color()
  function createBatch(material, instances, vertices) {
    const mesh = new THREE.BatchedMesh(instances, vertices, vertices * 3, material), free = []
    let used = 0
    mesh.frustumCulled = false; mesh.sortObjects = material.transparent; mesh.matrixAutoUpdate = false; mesh.visible = false; root.add(mesh)
    return {
      mesh,
      shape(sheet) {
        const g = sheet.geometry(), n = g.attributes.position.count, k = g.index.count
        if (mesh.unusedVertexCount < n || mesh.unusedIndexCount < k) mesh.setGeometrySize(Math.round(mesh._maxVertexCount * 1.5) + n, Math.round(mesh._maxIndexCount * 1.5) + k)
        const id = mesh.addGeometry(g); g.dispose()
        return id
      },
      take(shape) {
        let id = free.pop()
        if (id === undefined) { if (mesh.instanceCount >= mesh.maxInstanceCount) mesh.setInstanceCount(Math.round(mesh.maxInstanceCount * 1.5)); id = mesh.addInstance(shape) } else { mesh.setGeometryIdAt(id, shape); mesh.setVisibleAt(id, true) }
        used++; mesh.visible = true
        return id
      },
      give(id) { mesh.setVisibleAt(id, false); free.push(id); if (!--used) mesh.visible = false },
    }
  }
  const solids = createBatch(createSkinMaterial(quality), 720, 90000), panes = createBatch(createGlassMaterial(), 120, 6000)
  solids.mesh.castShadow = solids.mesh.receiveShadow = true; panes.mesh.renderOrder = 3
  solids.mesh.name = 'fracture solids'; panes.mesh.name = 'fracture glass'
  const batchOf = kind => kind === 'glass' ? panes : solids

  /** Everything prepared for one size of one thing. The broken variants are cut later, one a frame, or at once when needed. */
  function kitOf(kind, style, size, colour) {
    const key = `${kind} ${style} ${size.map(v => v.toFixed(3))} ${colour ?? ''}`
    if (kits.has(key)) return kits.get(key)
    const seed = kits.size * 31 + 7, sheet = createSheet(), [a, b, c] = size.map(v => v / 2), batch = batchOf(kind)
    drawWhole(sheet, style, size, colour, seeded(seed))
    const corners = style === 'drum' ? [-b, b].flatMap(y => Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU) * a, y, Math.sin(i / 8 * TAU) * c])) : [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? a : -a, i & 2 ? b : -b, i & 4 ? c : -c])
    const kit = { kind, style, size, colour, seed, batch, whole: batch.shape(sheet), hull: hullOf(corners), volume: size[0] * size[1] * size[2] * (style === 'crate' ? .2 : style === 'barrier' ? .6 : FRAMED.has(style) || style === 'target' ? .3 : 1), variants: [] }
    kits.set(key, kit); for (let i = 0; i < FOCI.length; i++) queue.push([kit, i])
    return kit
  }
  function variantOf(kit, i) {
    if (kit.variants[i]) return kit.variants[i]
    const { kind, style, size, colour, batch } = kit, seed = kit.seed + i * 101, rnd = seeded(seed), list = []
    for (const cell of fractureCells(size, kind, { seed, style, focus: FOCI[i], detail })) {
      if (cell.empty || cell.volume < 2e-7) continue
      const sheet = createSheet()
      if (cell.sheet) {
        const skin = cell.faces.filter(f => f.skin === 1)
        if (!skin.length) continue // All inside: there is only air.
        // A sheet turns about its own middle, not about the middle of the cell behind it.
        const used = [...new Set(skin.flatMap(f => f.loop))]; cell.centre = [0, 1, 2].map(k => used.reduce((s, v) => s + cell.p[v * 3 + k], 0) / used.length)
      }
      const corners = (cell.sheet ? drawShell : drawCell)(sheet, cell, style, size, colour, rnd)
      list.push({ shape: batch.shape(sheet), centre: cell.centre, hull: hullOf(corners), volume: cell.volume, size: Math.cbrt(cell.volume) })
    }
    return kit.variants[i] = list
  }
  /** Loose bits of a kind, for things that come from nowhere. */
  function bitsOf(kind) {
    const [style, size] = DEBRIS[kind], kit = kitOf(kind, style, size)
    // Loose brick is mostly whole bricks and halves.
    if (kind === 'brick' && !kit.bits) { const sheet = createSheet(), h = size.map(v => v / 2); sheet.box(-h[0] * .55, -h[1], -h[2], h[0] * .55, h[1], h[2], SKIN.masonry, WHITE); kit.bits = [{ shape: kit.whole, hull: kit.hull, volume: kit.volume }, { shape: kit.batch.shape(sheet), hull: hullOf([0, 1, 2, 3, 4, 5, 6, 7].map(i => [(i & 1 ? 1 : -1) * h[0] * .55, (i & 2 ? 1 : -1) * h[1], (i & 4 ? 1 : -1) * h[2]])), volume: kit.volume * .55 }, ...variantOf(kit, 0)] }
    return kit.bits || (kit.bits = variantOf(kit, 0))
  }

  // ---- rigid bodies ----
  const fresh = () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, m0: 1, m1: 0, m2: 0, m3: 0, m4: 1, m5: 0, m6: 0, m7: 0, m8: 1, // m: the local axes in the world, one after the other.
    mass: 1, im: 1, i0: 1, i1: 1, i2: 1, h0: 0, h1: 0, h2: 0, o0: 0, o1: 0, o2: 0, r: 0, wide: 0, s: 1, pts: null, n: 0, left: 0, right: 0,
    gx: 0, gy: 1, gz: 0, gd: 0, sx: NaN, sz: NaN, near: [], top: -Infinity, kind: '', info: null, batch: null, id: -1, piece: null, group: 0,
    age: 0, rest: 0, calm: 0, touching: false, asleep: false, sink: 0, smash: 0, moved: true, live: false, hit: 0,
  })
  function rotate(b) {
    const l = 1 / Math.hypot(b.qx, b.qy, b.qz, b.qw), x = b.qx *= l, y = b.qy *= l, z = b.qz *= l, w = b.qw *= l
    b.m0 = 1 - 2 * (y * y + z * z); b.m1 = 2 * (x * y + w * z); b.m2 = 2 * (x * z - w * y)
    b.m3 = 2 * (x * y - w * z); b.m4 = 1 - 2 * (x * x + z * z); b.m5 = 2 * (y * z + w * x)
    b.m6 = 2 * (x * z + w * y); b.m7 = 2 * (y * z - w * x); b.m8 = 1 - 2 * (x * x + y * y)
  }
  /** A new moving body. shape and hull come from a kit; s scales both. */
  function spawn(kind, batch, shape, hull, volume, x, y, z, s = 1) {
    while (bodies.length >= limit * 1.3) drop(oldest())
    const b = spare.pop() || fresh(), info = KINDS[kind], mass = Math.max(.02, info.density * volume * s ** 3)
    Object.assign(b, { x, y, z, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, mass, im: 1 / mass, r: hull.r * s, s, pts: hull.pts, n: hull.n, h0: hull.h[0] * s, h1: hull.h[1] * s, h2: hull.h[2] * s, o0: hull.o[0] * s, o1: hull.o[1] * s, o2: hull.o[2] * s })
    Object.assign(b, { sx: NaN, sz: NaN, top: -Infinity, kind, info, batch, piece: null, group: 0, age: 0, rest: 0, calm: 0, touching: false, asleep: false, sink: 0, smash: 0, moved: true, live: true, hit: 0, left: x - b.r, right: x + b.r })
    // Solid box inertia. Very thin axes are thickened, or a splinter would spin faster than the steps can follow.
    const most = Math.max(b.h0, b.h1, b.h2) * .3, e0 = Math.max(b.h0, most) ** 2, e1 = Math.max(b.h1, most) ** 2, e2 = Math.max(b.h2, most) ** 2
    b.i0 = 3 / (mass * (e1 + e2)); b.i1 = 3 / (mass * (e0 + e2)); b.i2 = 3 / (mass * (e0 + e1)); b.wide = (b.h0 + b.h1 + b.h2 - Math.max(b.h0, b.h1, b.h2)) / 2
    b.near.length = 0; b.id = shape === null ? -1 : batch.take(shape); bodies.push(b)
    return b
  }
  const oldest = () => { let best = bodies[0]; for (const b of bodies) if (!b.piece && (best.piece || b.age > best.age)) best = b; return best }
  function drop(b) {
    const i = bodies.indexOf(b)
    if (i < 0) return
    bodies.splice(i, 1); b.live = false; spare.push(b)
    if (b.piece) { b.piece.body = null; release(b.piece) } else if (b.id >= 0) b.batch.give(b.id)
    b.id = -1; b.piece = null
  }
  function wake(b) {
    if (b.asleep) { b.asleep = false; b.sx = NaN; if (b.piece) release(b.piece) }
    b.rest = b.calm = 0
  }
  function wakeNear(x, y, z, r) { for (const b of bodies) if (b.asleep && !b.sink && Math.abs(b.x - x) < r + b.r && Math.abs(b.z - z) < r + b.r && Math.abs(b.y - y) < r + b.r + .3) wake(b) }

  // Inverse effective mass of a point (arm r from the centre) in direction n, and an impulse there.
  function give(b, rx, ry, rz, nx, ny, nz) {
    const x = ry * nz - rz * ny, y = rz * nx - rx * nz, z = rx * ny - ry * nx
    return b.im + (x * b.m0 + y * b.m1 + z * b.m2) ** 2 * b.i0 + (x * b.m3 + y * b.m4 + z * b.m5) ** 2 * b.i1 + (x * b.m6 + y * b.m7 + z * b.m8) ** 2 * b.i2
  }
  function push(b, rx, ry, rz, jx, jy, jz) {
    const x = ry * jz - rz * jy, y = rz * jx - rx * jz, z = rx * jy - ry * jx
    const p = (x * b.m0 + y * b.m1 + z * b.m2) * b.i0, q = (x * b.m3 + y * b.m4 + z * b.m5) * b.i1, s = (x * b.m6 + y * b.m7 + z * b.m8) * b.i2
    b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im
    b.wx += b.m0 * p + b.m3 * q + b.m6 * s; b.wy += b.m1 * p + b.m4 * q + b.m7 * s; b.wz += b.m2 * p + b.m5 * q + b.m8 * s
  }
  /** The ground below a body as a plane, and the solid things round it. Looked up once a frame at most: both are slow. */
  function feel(b, far) {
    if (!(Math.abs(b.x - b.sx) + Math.abs(b.z - b.sz) < .2) || b.near.length || tick % 3 === 0) {
      b.near.length = 0; b.top = -Infinity
      colliders?.query(b.x, b.z, b.r + far, shape => {
        if (b.near.length > 5 || b.y - b.r > shape.maxY + far || b.y + b.r < shape.minY - far || shape.piece?.body) return
        if (!colliders.circleHit(shape, b.x, b.z, b.r + far, touch)) return
        b.near.push(shape)
        // It lies on top only when its middle is well over it. On the very edge of a wall it slides off.
        if (b.y > shape.maxY - .03 && shape.maxY > b.top && colliders.circleHit(shape, b.x, b.z, .02, touch) && touch.depth > .02 + Math.min(.09, b.wide * .45)) b.top = shape.maxY
      })
    }
    const e = .35, y = map.heightAt(b.x, b.z)
    if (b.top > y) { b.gx = b.gz = 0; b.gy = 1; b.gd = b.top; b.sx = NaN; return }
    if (Math.abs(b.x - b.sx) + Math.abs(b.z - b.sz) < .2) return
    const sx = (map.heightAt(b.x + e, b.z) - map.heightAt(b.x - e, b.z)) / (2 * e), sz = (map.heightAt(b.x, b.z + e) - map.heightAt(b.x, b.z - e)) / (2 * e)
    // A kerb or the edge of a slab is a step, not a slope.
    const steep = Math.abs(sx) + Math.abs(sz) > 1.6 ? 0 : 1, l = 1 / Math.hypot(sx * steep, 1, sz * steep)
    b.gx = -sx * steep * l; b.gy = l; b.gz = -sz * steep * l; b.gd = b.gx * b.x + b.gy * y + b.gz * b.z; b.sx = b.x; b.sz = b.z
  }
  const touch = { nx: 0, nz: 0, depth: 0 }

  /** Corners against the ground. */
  function ground(b) {
    const { gx, gy, gz, gd, pts, s, info } = b
    if (gx * b.x + gy * b.y + gz * b.z - gd > b.r) return
    let deep = 0
    for (let i = 0, k = 0; i < b.n; i++, k += 3) {
      const px = pts[k] * s, py = pts[k + 1] * s, pz = pts[k + 2] * s
      const rx = b.m0 * px + b.m3 * py + b.m6 * pz, ry = b.m1 * px + b.m4 * py + b.m7 * pz, rz = b.m2 * px + b.m5 * py + b.m8 * pz
      const depth = gd - gx * (b.x + rx) - gy * (b.y + ry) - gz * (b.z + rz)
      if (depth < 0) continue
      if (depth > deep) deep = depth
      b.touching = true
      const ux = b.vx + b.wy * rz - b.wz * ry, uy = b.vy + b.wz * rx - b.wx * rz, uz = b.vz + b.wx * ry - b.wy * rx, closing = -(ux * gx + uy * gy + uz * gz)
      if (closing <= 0) continue
      if (closing > b.hit) b.hit = closing
      const j = closing * (closing > 1.3 ? 1 + info.bounce : 1) / give(b, rx, ry, rz, gx, gy, gz)
      let jx = gx * j, jy = gy * j, jz = gz * j
      const tx = ux + gx * closing, ty = uy + gy * closing, tz = uz + gz * closing, slide = Math.hypot(tx, ty, tz)
      if (slide > 1e-4) { const nx = tx / slide, ny = ty / slide, nz = tz / slide, f = Math.min(info.rub * j, slide / give(b, rx, ry, rz, nx, ny, nz)); jx -= nx * f; jy -= ny * f; jz -= nz * f }
      push(b, rx, ry, rz, jx, jy, jz)
    }
    if (deep > .003) { const lift = Math.min((deep - .003) * .45, .12); b.x += gx * lift; b.y += gy * lift; b.z += gz * lift }
  }
  /** Walls and posts: the body as an upright cylinder. */
  function walls(b) {
    for (const shape of b.near) {
      if (shape.gone || b.y - b.wide > shape.maxY - .03 || b.y + b.wide < shape.minY || shape.maxY <= b.top + .01) continue
      if (!colliders.circleHit(shape, b.x, b.z, b.wide, touch)) continue
      const { nx, nz, depth } = touch, closing = -(b.vx * nx + b.vz * nz)
      b.x += nx * Math.min(depth, .08); b.z += nz * Math.min(depth, .08)
      if (closing > 0) { const k = closing * (1 + b.info.bounce); b.vx += nx * k; b.vz += nz * k; b.vx *= .94; b.vz *= .94; b.wx *= .9; b.wy *= .9; b.wz *= .9 }
    }
  }
  /** Corners of a inside the box of b. The boxes are a little smaller than the chunks: rubble lies closer than boxes would. */
  function corners(a, b) {
    const { pts, s } = a, fit = b.piece ? .98 : .84, h0 = b.h0 * fit, h1 = b.h1 * fit, h2 = b.h2 * fit
    for (let i = 0, k = 0; i < a.n; i++, k += 3) {
      const px = pts[k] * s, py = pts[k + 1] * s, pz = pts[k + 2] * s
      const rx = a.m0 * px + a.m3 * py + a.m6 * pz, ry = a.m1 * px + a.m4 * py + a.m7 * pz, rz = a.m2 * px + a.m5 * py + a.m8 * pz
      const dx = a.x + rx - b.x, dy = a.y + ry - b.y, dz = a.z + rz - b.z
      const q0 = dx * b.m0 + dy * b.m1 + dz * b.m2 - b.o0, d0 = h0 - Math.abs(q0); if (d0 <= 0) continue
      const q1 = dx * b.m3 + dy * b.m4 + dz * b.m5 - b.o1, d1 = h1 - Math.abs(q1); if (d1 <= 0) continue
      const q2 = dx * b.m6 + dy * b.m7 + dz * b.m8 - b.o2, d2 = h2 - Math.abs(q2); if (d2 <= 0) continue
      let nx, ny, nz, depth
      if (d0 < d1 && d0 < d2) { const e = q0 < 0 ? -1 : 1; nx = b.m0 * e; ny = b.m1 * e; nz = b.m2 * e; depth = d0 } else if (d1 < d2) { const e = q1 < 0 ? -1 : 1; nx = b.m3 * e; ny = b.m4 * e; nz = b.m5 * e; depth = d1 } else { const e = q2 < 0 ? -1 : 1; nx = b.m6 * e; ny = b.m7 * e; nz = b.m8 * e; depth = d2 }
      const ux = a.vx + a.wy * rz - a.wz * ry - b.vx - b.wy * dz + b.wz * dy, uy = a.vy + a.wz * rx - a.wx * rz - b.vy - b.wz * dx + b.wx * dz, uz = a.vz + a.wx * ry - a.wy * rx - b.vz - b.wx * dy + b.wy * dx
      const closing = -(ux * nx + uy * ny + uz * nz)
      if (b.asleep && closing > 1.4 && a.mass > b.mass * .2) wake(b)
      if (a.asleep && closing > 1.4 && b.mass > a.mass * .2) wake(a)
      const fixA = a.asleep, fixB = b.asleep
      if (ny > .3) a.touching = true; if (ny < -.3) b.touching = true
      if (closing > 0) {
        const ia = fixA ? 0 : give(a, rx, ry, rz, nx, ny, nz), ib = fixB ? 0 : give(b, dx, dy, dz, nx, ny, nz), j = closing / (ia + ib)
        let jx = nx * j, jy = ny * j, jz = nz * j
        const tx = ux + nx * closing, ty = uy + ny * closing, tz = uz + nz * closing, slide = Math.hypot(tx, ty, tz)
        if (slide > 1e-4) { const f = Math.min(.55 * j, slide / (ia + ib) * .8) / slide; jx -= tx * f; jy -= ty * f; jz -= tz * f }
        if (!fixA) push(a, rx, ry, rz, jx, jy, jz)
        if (!fixB) push(b, dx, dy, dz, -jx, -jy, -jz)
      }
      if (depth > .008) {
        const part = Math.min((depth - .008) * .12, .012), share = fixA ? 0 : fixB ? 1 : a.im / (a.im + b.im)
        a.x += nx * part * share; a.y += ny * part * share; a.z += nz * part * share
        b.x -= nx * part * (1 - share); b.y -= ny * part * (1 - share); b.z -= nz * part * (1 - share)
      }
    }
  }

  const pairs = []
  /** Bodies that may meet during this frame: sorted along x, so only neighbours are compared. */
  function meet(dt) {
    pairs.length = 0
    for (const b of bodies) { const m = b.asleep ? 0 : Math.min(.5, Math.abs(b.vx) * dt); b.left = b.x - b.r - m; b.right = b.x + b.r + m }
    for (let i = 1; i < bodies.length; i++) { const b = bodies[i]; let j = i - 1; while (j >= 0 && bodies[j].left > b.left) { bodies[j + 1] = bodies[j]; j-- } bodies[j + 1] = b }
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]
      if (a.sink) continue
      for (let j = i + 1; j < bodies.length && bodies[j].left < a.right; j++) {
        const b = bodies[j], r = a.r + b.r + .06
        if (b.sink || a.asleep && b.asleep || Math.abs(a.z - b.z) > r + Math.abs(a.vz - b.vz) * dt || Math.abs(a.y - b.y) > r + Math.abs(a.vy - b.vy) * dt) continue
        // Pieces of one thing start inside each other's boxes. They ignore each other until they have come apart.
        if (a.group && a.group === b.group && Math.min(a.age, b.age) < .3) continue
        pairs.push(a, b)
      }
    }
  }
  function step(h) {
    const air = 1 - .06 * h, spin = 1 - .5 * h, roll = 1 - 3.5 * h, drag = 1 - 1.2 * h
    for (const b of bodies) {
      if (b.asleep) continue
      b.vy -= G * h; b.vx *= air; b.vy *= air; b.vz *= air; b.wx *= spin; b.wy *= spin; b.wz *= spin
      const w = Math.hypot(b.wx, b.wy, b.wz); if (w > 24) { const k = 24 / w; b.wx *= k; b.wy *= k; b.wz *= k }
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h
      const x = b.qx, y = b.qy, z = b.qz, q = b.qw, k = h / 2
      b.qx += (b.wx * q + b.wy * z - b.wz * y) * k; b.qy += (b.wy * q + b.wz * x - b.wx * z) * k; b.qz += (b.wz * q + b.wx * y - b.wy * x) * k; b.qw -= (b.wx * x + b.wy * y + b.wz * z) * k
      rotate(b)
      if (b.near.length) walls(b)
      ground(b)
      if (b.touching) { b.wx *= roll; b.wy *= roll; b.wz *= roll; b.vx *= drag; b.vz *= drag }
    }
    for (let i = 0; i < pairs.length; i += 2) {
      const a = pairs[i], b = pairs[i + 1], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, r = a.r + b.r
      if (a.asleep && b.asleep || dx * dx + dy * dy + dz * dz > r * r) continue
      corners(a, b); corners(b, a)
    }
  }

  // ---- whole pieces ----
  const shown = (piece, on) => piece.kit.batch.mesh.setVisibleAt(piece.id, on)
  /** Draws a whole piece where it stands, or where its falling body is. */
  function pose(piece) {
    const c = Math.cos(piece.heading), s = Math.sin(piece.heading), e = matrix.elements
    e[0] = c; e[1] = 0; e[2] = s; e[3] = 0; e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0; e[8] = -s; e[9] = 0; e[10] = c; e[11] = 0; e[12] = piece.x; e[13] = piece.y + piece.size[1] / 2; e[14] = piece.z; e[15] = 1
    piece.kit.batch.mesh.setMatrixAt(piece.id, matrix)
  }
  function block2d(piece) {
    const [w, h, d] = piece.size, b = piece.body
    if (!b) piece.shape = colliders?.addBox({ x: piece.x, z: piece.z, hx: w / 2, hz: d / 2, heading: piece.heading, minY: piece.y, maxY: piece.y + h, tag: 'prop' }) ?? null
    else { // Fallen over: the box round whatever way it lies now.
      const up = (Math.abs(b.m1) * w + Math.abs(b.m4) * h + Math.abs(b.m7) * d) / 2, flat = Math.abs(b.m4) > .9
      piece.shape = colliders?.addBox({ x: b.x, z: b.z, hx: flat ? w / 2 : (Math.abs(b.m0) * w + Math.abs(b.m3) * h + Math.abs(b.m6) * d) / 2, hz: flat ? d / 2 : (Math.abs(b.m2) * w + Math.abs(b.m5) * h + Math.abs(b.m8) * d) / 2, heading: flat ? Math.atan2(b.m2, b.m0) : 0, minY: b.y - up, maxY: b.y + up, tag: 'prop' }) ?? null
    }
    if (piece.shape) { piece.shape.piece = piece; piece.shape.gone = false }
  }
  function release(piece) { if (piece.shape) { piece.shape.gone = true; colliders.remove(piece.shape); piece.shape = null } }

  const local = (piece, x, z) => { const c = Math.cos(piece.heading), s = Math.sin(piece.heading), dx = x - piece.x, dz = z - piece.z; return [dx * c + dz * s, -dx * s + dz * c] }
  /** Where the top of `low` carries `high`, in high's own frame: [x0, z0, x1, z1] or null. */
  function rests(high, low) {
    if (Math.abs(low.y + low.size[1] - high.y) > .07) return null
    const a = high.size[0] / 2, b = high.size[2] / 2, c = Math.cos(low.heading), s = Math.sin(low.heading), box = [9, 9, -9, -9]
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const u = i * low.size[0] / 2, v = j * low.size[2] / 2, [x, z] = local(high, low.x + u * c - v * s, low.z + u * s + v * c); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z) }
    const out = [Math.max(box[0], -a), Math.max(box[1], -b), Math.min(box[2], a), Math.min(box[3], b)]
    return out[2] - out[0] > .01 && out[3] - out[1] > .01 ? out : null
  }
  /** x, z: the middle of the foot. y: the underside (ground when left out). size: across, up, along. Optional: style ('barrier',
   *  'fence', 'target', 'wreck', 'pallet', 'trestle', 'frame', ...) when the kind and the proportions do not say enough, colour (0xrrggbb), and
   *  on: pieces that hold it up besides the ones it stands on (a pane in its frame). */
  function add({ x, z, y = map.heightAt(x, z), heading = 0, size, kind, tag = '', style = styleOf(kind, size, tag), colour, on = [] }) {
    const kit = kitOf(kind, style, size, colour), piece = { x, y, z, heading, size, kind, tag, style, kit, id: kit.batch.take(kit.whole), broken: false, loose: false, shape: null, body: null, below: [], above: [], far: clamp(Math.max(...size) * 240, 160, 900), seen: true }
    const tone = .88 + seeded(pieces.length * 77 + 5)() * .2; kit.batch.mesh.setColorAt(piece.id, hue.setRGB(tone, tone, tone))
    for (const o of pieces) if (Math.abs(o.x - x) + Math.abs(o.z - z) < 12) {
      let at = rests(piece, o); if (at) { piece.below.push({ piece: o, at }); o.above.push(piece) }
      at = rests(o, piece); if (at) { o.below.push({ piece, at }); piece.above.push(o) }
    }
    for (const o of on) { piece.below.push({ piece: o, at: [-size[0] / 2, -size[2] / 2, size[0] / 2, size[2] / 2] }); o.above.push(piece) }
    pose(piece); block2d(piece); pieces.push(piece)
    return piece
  }
  /** Does what is left below still carry it? If not it falls, whole, and breaks where it lands. */
  function check(piece) {
    if (piece.broken || piece.loose || !piece.below.length) return
    let x0 = 9, z0 = 9, x1 = -9, z1 = -9
    for (const { piece: o, at } of piece.below) if (!o.broken && !o.loose) { x0 = Math.min(x0, at[0]); z0 = Math.min(z0, at[1]); x1 = Math.max(x1, at[2]); z1 = Math.max(z1, at[3]) }
    if (x0 < .02 && x1 > -.02 && z0 < .02 && z1 > -.02) return
    const { kit } = piece, b = spawn(piece.kind, kit.batch, null, kit.hull, kit.volume, piece.x, piece.y + piece.size[1] / 2, piece.z)
    release(piece); piece.loose = true; piece.body = b; b.piece = piece; b.id = piece.id
    b.qy = Math.sin(-piece.heading / 2); b.qw = Math.cos(-piece.heading / 2); rotate(b)
    // It tips towards the side that gave way.
    const lean = x1 < x0 ? 0 : .8, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
    const c = Math.cos(piece.heading), s = Math.sin(piece.heading), lx = (random() - .5) * .3 - mz * lean, lz = (random() - .5) * .3 + mx * lean
    b.wx = lx * c - lz * s; b.wz = lx * s + lz * c; b.wy = (random() - .5) * .3
    for (const o of piece.above) check(o)
    // Posts that are left would spear what comes down on them. They give way with it.
    for (const { piece: o } of piece.below) if (!o.broken && (o.style === 'trestle' || o.style === 'beam')) shatterPiece(o, o.x, o.y + o.size[1] * .6, o.z, (x, y, z, small, out) => { out.x = (random() - .5) * 2.4; out.y = random(); out.z = (random() - .5) * 2.4 }, { spin: 3, loud: .5 })
  }

  const speed = { x: 0, y: 0, z: 0 }
  let groups = 0
  const say = (name, x, y, z, volume, rate) => sound(name, { x, y, z, volume: clamp(volume, 0, 1), rate })
  /** Swaps a piece for its broken variant. fling(x, y, z, size, out) gives each chunk its speed. */
  function shatterPiece(piece, px, py, pz, fling, { spin = 6, loud = 1, bits = 0 } = {}) {
    if (piece.broken) return
    const { kit, kind } = piece, b = piece.body, info = KINDS[kind], [w, h, d] = piece.size
    const x = b ? b.x : piece.x, y = b ? b.y : piece.y + h / 2, z = b ? b.z : piece.z
    let m0 = Math.cos(piece.heading), m1 = 0, m2 = Math.sin(piece.heading), m3 = 0, m4 = 1, m5 = 0, m6 = -m2, m7 = 0, m8 = m0, qx = 0, qy = Math.sin(-piece.heading / 2), qz = 0, qw = Math.cos(-piece.heading / 2)
    if (b) ({ m0, m1, m2, m3, m4, m5, m6, m7, m8, qx, qy, qz, qw } = b)
    const bx = b?.vx || 0, by = b?.vy || 0, bz = b?.vz || 0, ox = b?.wx || 0, oy = b?.wy || 0, oz = b?.wz || 0
    // The variant that was struck nearest to the same place.
    const dx = px - x, dy = py - y, dz = pz - z, u = (dx * m0 + dy * m1 + dz * m2) / w + .5, v = (dx * m3 + dy * m4 + dz * m5) / h + .5
    let best = 0, near = 1e9
    FOCI.forEach((f, i) => { const e = (f[0] - u) ** 2 + (f[1] - v) ** 2; if (e < near) { near = e; best = i } })
    const cells = variantOf(kit, best), group = ++groups, tone = .93 + random() * .1
    release(piece); piece.broken = true; piece.loose = false; shown(piece, false); stats.broken++
    if (b) { b.piece = null; b.id = -1; drop(b); piece.body = null }
    for (const cell of cells) {
      const [a, c, e] = cell.centre, rx = m0 * a + m3 * c + m6 * e, ry = m1 * a + m4 * c + m7 * e, rz = m2 * a + m5 * c + m8 * e, chunk = spawn(kind, kit.batch, cell.shape, cell.hull, cell.volume, x + rx, y + ry, z + rz)
      chunk.qx = qx; chunk.qy = qy; chunk.qz = qz; chunk.qw = qw; rotate(chunk); chunk.group = group
      kit.batch.mesh.setColorAt(chunk.id, hue.setRGB(tone, tone, tone))
      speed.x = speed.y = speed.z = 0; fling(chunk.x, chunk.y, chunk.z, cell.size, speed)
      const l = Math.hypot(speed.x, speed.y, speed.z), k = l > 27 ? 27 / l : 1, turn = spin * Math.min(1, l / 7) / (1 + cell.size * 3)
      chunk.vx = bx + oy * rz - oz * ry + speed.x * k; chunk.vy = by + oz * rx - ox * rz + speed.y * k; chunk.vz = bz + ox * ry - oy * rx + speed.z * k
      chunk.wx = ox + (random() - .5) * 2 * turn; chunk.wy = oy + (random() - .5) * 2 * turn; chunk.wz = oz + (random() - .5) * 2 * turn
    }
    const big = Math.cbrt(w * h * d)
    if (bits) debris(px, py, pz, { kind, count: Math.round(bits * detail), speed: 3.5 + loud * 4, size: kind === 'brick' ? .4 : kind === 'glass' ? .1 : .16 })
    for (let i = Math.ceil((2 + big * 4) * info.dusty); i > 0; i--) { const a = (random() - .5) * w * .9, c = (random() - .5) * h * .8; dust(x + m0 * a + m3 * c, y + m1 * a + m4 * c, z + m2 * a + m5 * c, (.5 + big * .6) * (.4 + .6 * info.dusty), info.dust) }
    say(SOUND[kind], x, y, z, .35 + loud * .65, clamp(1.2 - big * .18, .75, 1.25) * (.94 + random() * .12))
    onBreak(piece, x, y, z)
    for (const o of piece.above) check(o)
    wakeNear(x, y, z, Math.max(w, h, d) / 2 + .2)
  }

  /** impulse: direction times speed (m/s) at the point that was struck. */
  function hit(piece, point, impulse) {
    if (!piece || piece.broken) return false
    const power = Math.hypot(impulse.x, impulse.y, impulse.z), size = Math.max(...piece.size), reach = .3 + size * .24, glass = piece.kind === 'glass'
    shatterPiece(piece, point.x, point.y, point.z, (x, y, z, small, out) => {
      const dx = x - point.x, dy = y - point.y, dz = z - point.z, d = Math.hypot(dx, dy, dz) || .01, near = Math.exp(-((d / reach) ** 2)), light = clamp((.16 / small) ** .7, .55, 1.5)
      // Most of it goes on with the blow, some spalls back towards where it came from.
      const back = near > .25 && random() < .16 ? -.3 : 1, go = near * (.35 + random() * .6) * light * back, open = power * (.05 + near * .2 * random()) * light * (glass ? .6 : 1) / d
      out.x = impulse.x * go + dx * open + (random() - .5) * 1.2; out.y = impulse.y * go + dy * open + power * near * .14 * random() + .3 * random(); out.z = impulse.z * go + dz * open + (random() - .5) * 1.2
    }, { spin: 4 + power * .3, loud: clamp(power / 30, .25, 1), bits: piece.kind === 'wood' ? 6 : 14 })
    return true
  }

  function blast(x, y, z, radius, power = 14) {
    const list = pieces.filter(piece => !piece.broken && reachOf(piece, x, y, z) <= radius)
    const fling = (cx, cy, cz, small, out) => {
      const dx = cx - x, dy = cy - y, dz = cz - z, d = Math.hypot(dx, dy, dz) || .01, k = power * (1 - .8 * Math.min(1, d / (radius * 1.15))) * (.55 + random() * .6) * clamp((.2 / small) ** .5, .6, 1.4) / d
      out.x = dx * k; out.y = Math.max(dy, 0) * k + power * (.22 + .45 * random()) * (1 - .75 * Math.min(1, d / radius)); out.z = dz * k
    }
    for (const b of bodies) { // Rubble already lying there flies as well, and whole pieces that are falling.
      const d = Math.hypot(b.x - x, b.y - y, b.z - z)
      if (d > radius * 1.25 || b.sink || b.piece) continue
      wake(b); fling(b.x, b.y, b.z, Math.cbrt(b.mass / b.info.density), speed); b.vx += speed.x * .8; b.vy += speed.y * .8; b.vz += speed.z * .8
      b.wx += (random() - .5) * 12; b.wy += (random() - .5) * 12; b.wz += (random() - .5) * 12
    }
    for (const piece of list) shatterPiece(piece, x, y, z, fling, { spin: 12, loud: clamp(power / 16, .4, 1), bits: list.length > 10 ? 3 : 8 })
    return list.length
  }
  /** Distance from a point to the box of a piece. */
  function reachOf(piece, x, y, z) {
    const b = piece.body, [w, h, d] = piece.size
    if (b) return Math.max(0, Math.hypot(b.x - x, b.y - y, b.z - z) - b.r * .6)
    const [u, v] = local(piece, x, z)
    return Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, piece.y - y, y - piece.y - h), Math.max(0, Math.abs(v) - d / 2))
  }

  /** Call it for every vehicle each frame, BEFORE the vehicle's own update and with the same dt:
   *    const kept = fracture.sweep(body, dt); body.vx *= kept; body.vz *= kept; vehicle.update(dt, ...)
   *  and fracture.update(dt, ...) once, after all vehicles. A vehicle tests `colliders` in its own update and would stop dead at
   *  the wall. This looks at the ground it will cover in this frame and takes the wall away first, so the way is open when it gets there. */
  function sweep(body, dt) {
    const pace = Math.hypot(body.vx, body.vz)
    const heavy = body.mass >= HEAVY
    if (pace < (heavy ? .02 : .15) || !pieces.length && !bodies.length) return 1
    const fx = Math.sin(body.heading), fz = -Math.cos(body.heading), along = body.vx * fx + body.vz * fz, side = -body.vx * fz + body.vz * fx, margin = .08 + Math.min(.3, pace * .02)
    const cx = body.x + body.vx * dt / 2, cz = body.z + body.vz * dt / 2, hl = body.hl + Math.abs(along) * dt / 2 + margin, hw = body.hw + Math.abs(side) * dt / 2 + Math.min(.1, margin), top = body.y + (body.height || 1.4)
    let kept = 1
    const struck = []
    colliders?.query(cx, cz, hl + hw, shape => {
      const { piece } = shape
      if (!piece || shape.maxY < body.y + .12 || shape.minY > top) return
      if (!heavy && pace < KINDS[piece.kind].limit * Math.sqrt(1600 / body.mass)) return
      // Boxes against boxes on the ground plane, by separating axes.
      const dx = shape.x - cx, dz = shape.z - cz, c = Math.abs(shape.cos * fx + shape.sin * fz), s = Math.abs(shape.cos * fz - shape.sin * fx)
      if (Math.abs(dx * fx + dz * fz) > hl + shape.hx * c + shape.hz * s || Math.abs(dz * fx - dx * fz) > hw + shape.hx * s + shape.hz * c) return
      if (Math.abs(dx * shape.cos + dz * shape.sin) > shape.hx + hl * c + hw * s || Math.abs(dz * shape.cos - dx * shape.sin) > shape.hz + hl * s + hw * c) return
      struck.push(piece)
    })
    for (const piece of struck) {
      if (piece.broken) continue
      const info = KINDS[piece.kind], mass = info.density * piece.kit.volume, x = piece.body ? piece.body.x : piece.x, z = piece.body ? piece.body.z : piece.z
      const reach = clamp((x - cx) * fx + (z - cz) * fz, -hl, hl), over = clamp(-(x - cx) * fz + (z - cz) * fx, -hw, hw), py = body.y + Math.min(.7, (top - body.y) * .4)
      kept *= 1 - info.loss * mass / (mass + body.mass)
      shatterPiece(piece, cx + fx * reach - fz * over, py, cz + fz * reach + fx * over, (px, h, pz, small, out) => {
        const off = -(px - cx) * fz + (pz - cz) * fx, level = h < top + .25 ? 1 : .35, go = (.6 + random() * .55) * level, part = (off / hw) * (.14 + random() * .2) * pace * level
        out.x = body.vx * go - fz * part; out.z = body.vz * go + fx * part; out.y = pace * level * (.05 + random() * .17)
      }, { spin: 3 + pace * .4, loud: clamp(pace / 18, .3, 1), bits: 3 })
    }
    // Loose chunks in the way are shoved ahead and aside. Low ones pass under the car, or under the tracks.
    const clear = body.y + (heavy ? .45 : .17)
    let given = 0 // Momentum the chunks take from the vehicle.
    for (const b of bodies) {
      const dx = b.x - cx, dz = b.z - cz, f = dx * fx + dz * fz, r = -dx * fz + dz * fx, e = b.wide
      if (Math.abs(f) > hl + e || Math.abs(r) > hw + e || b.sink || b.y - b.wide > top || b.y + b.wide < clear) continue
      if (b.piece && pace < b.info.limit * .6) continue
      wake(b)
      const df = hl + e - Math.abs(f), dr = hw + e - Math.abs(r), up = top - b.y
      if (up < .35 && b.y > body.y + .5) { b.vy = Math.max(b.vy, 1.2 + random()); b.vx += (body.vx - b.vx) * .15; b.vz += (body.vz - b.vz) * .15; continue } // On the roof or the bonnet.
      const s = r < 0 ? -1 : 1, out = (.15 + random() * .2) * pace + .4
      if (dr < df) { const k = Math.min(dr, .3) * s, v = -b.vx * fz + b.vz * fx, add = s * out - v; b.x -= fz * k; b.z += fx * k; if (add * s > 0) { b.vx -= fz * add; b.vz += fx * add } } else {
        const way = Math.sign(along) || 1, v = b.vx * fx + b.vz * fz, want = along * (1.02 + random() * .12), add = want - v
        if (f * way > 0) { const k = Math.min(df, .4) * way; b.x += fx * k; b.z += fz * k; if (add * way > 0) { given += b.mass * Math.abs(add); b.vx += fx * add; b.vz += fz * add; b.vy += pace * .05 * random(); b.wx += fz * pace * .25 * (random() - .2); b.wz -= fx * pace * .25 * (random() - .2) } }
        b.vx -= fz * s * out * .25; b.vz += fx * s * out * .25
      }
    }
    return Math.max(.35, kept * (1 - Math.min(.15, .2 * given / (body.mass * pace))))
  }

  function debris(x, y, z, { kind = 'concrete', count = 14, speed: v = 9, size = .4 } = {}) {
    const bits = bitsOf(kind), { batch } = kitOf(kind, ...DEBRIS[kind])
    for (let i = 0; i < count; i++) {
      // Most bits are small, a few are as big as asked.
      const bit = bits[Math.floor(random() * bits.length)], s = kind === 'brick' ? .85 + random() * .3 : clamp(size * (.3 + .7 * random() ** 2) / (bit.hull.r * 2), .12, 4), turn = random() * TAU, rise = .25 + random() * .75, k = v * (.35 + random() * .65)
      const b = spawn(kind, batch, bit.shape, bit.hull, bit.volume, x + Math.cos(turn) * .15, y + (random() - .3) * .2, z + Math.sin(turn) * .15, s)
      b.vx = Math.cos(turn) * k * (1 - rise * .5); b.vz = Math.sin(turn) * k * (1 - rise * .5); b.vy = k * rise
      b.qx = random() - .5; b.qy = random() - .5; b.qz = random() - .5; b.qw = random() + .1; rotate(b)
      b.wx = (random() - .5) * 20; b.wy = (random() - .5) * 20; b.wz = (random() - .5) * 20
      batch.mesh.setColorAt(b.id, hue.setRGB(.95, .95, .95))
    }
  }

  // ---- each frame ----
  function settle(dt) {
    for (const b of bodies) {
      if (b.asleep) continue
      b.rest += dt
      if (b.hit > 3.2 && b.mass > 6) { // Heavy chunks thud and raise dust, but not all of them at once.
        if (puffs < 3) { puffs++; dust(b.x, b.y - b.wide, b.z, .3 + Math.min(.8, b.mass * .006) * b.info.dusty, b.info.dust) }
        if (rubble <= 0) { rubble = .07; say('rubble', b.x, b.y, b.z, b.hit * .05 * Math.min(1, b.mass / 60), 1.25 - Math.min(.5, b.mass / 300)) }
      }
      if (b.piece && b.hit > b.info.land) b.smash = b.hit
      b.hit = 0
      const e = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz + (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * b.r * b.r
      // The longer it has been on the move, the sooner it is told to lie still: no endless shivering.
      b.calm = b.touching && e < .03 + .012 * b.rest * b.rest ? b.calm + dt : 0
      if (b.calm > .28 || b.touching && b.rest > 7 || b.rest > 20) { b.asleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.moved = true; if (b.piece) block2d(b.piece) }
      b.touching = false
    }
  }
  function age(dt) {
    let loose = 0
    for (const b of bodies) if (!b.piece && !b.sink) loose++
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; b.age += dt
      if (b.sink) { b.sink += dt; b.y -= dt / SINK * b.r * 2.1; b.moved = true; if (b.sink > SINK) { const { x, y, z, r } = b; drop(b); wakeNear(x, y + r, z, r * .5) } } else if (!b.piece && b.asleep && b.age > LIFE) { b.sink = .001 } else if (b.y < -60 || !Number.isFinite(b.x + b.y + b.z)) drop(b)
    }
    for (let n = loose - limit; n > 0; n--) { let old = null; for (const b of bodies) if (b.asleep && !b.piece && !b.sink && (!old || b.age > old.age)) old = b; if (!old) break; old.sink = .001 }
  }
  /** Between two steps a body is drawn a little further on, so that slow motion stays smooth. */
  function draw(b) {
    const e = matrix.elements, t = b.asleep ? 0 : left, x = b.wx * t, y = b.wy * t, z = b.wz * t, s = b.s
    e[0] = (b.m0 + y * b.m2 - z * b.m1) * s; e[1] = (b.m1 + z * b.m0 - x * b.m2) * s; e[2] = (b.m2 + x * b.m1 - y * b.m0) * s; e[3] = 0
    e[4] = (b.m3 + y * b.m5 - z * b.m4) * s; e[5] = (b.m4 + z * b.m3 - x * b.m5) * s; e[6] = (b.m5 + x * b.m4 - y * b.m3) * s; e[7] = 0
    e[8] = (b.m6 + y * b.m8 - z * b.m7) * s; e[9] = (b.m7 + z * b.m6 - x * b.m8) * s; e[10] = (b.m8 + x * b.m7 - y * b.m6) * s; e[11] = 0
    e[12] = b.x + b.vx * t; e[13] = b.y + b.vy * t; e[14] = b.z + b.vz * t; e[15] = 1
    b.batch.mesh.setMatrixAt(b.id, matrix)
  }
  function update(dt, focus, camera) {
    dt = clamp(dt || 0, 0, .1); rubble -= dt; puffs = 0; tick++
    if (queue.length && tick % 2) variantOf(...queue.shift())
    let busy = false
    for (const b of bodies) if (!b.asleep) { busy = true; feel(b, .12 + Math.min(1.5, (Math.abs(b.vx) + Math.abs(b.vz)) * dt)) }
    if (busy) {
      meet(dt); left += dt
      let done = 0
      while (left >= STEP) { step(STEP); left -= STEP; done += STEP }
      if (done) settle(done)
      for (const b of [...bodies]) if (b.smash && b.live && b.piece) { const v = b.smash; b.smash = 0; shatterPiece(b.piece, b.x, b.y - b.r * .5, b.z, (x, y, z, small, out) => { const dx = x - b.x, dz = z - b.z, k = v * .3 * random(); out.x = dx * k; out.z = dz * k; out.y = v * (.45 + random() * .4) }, { spin: 5, loud: clamp(v / 12, .2, .8) }) }
    } else left = 0
    age(dt)
    stats.active = stats.sleeping = 0
    for (const b of bodies) { if (b.asleep) stats.sleeping++; else stats.active++; if (!b.asleep || b.moved) { b.moved = false; if (b.id >= 0) draw(b) } }
    // Far away a whole piece is only a few pixels.
    const eye = camera?.position || focus
    if (eye && tick % 15 === 1) for (const piece of pieces) if (!piece.broken) { const on = Math.hypot(piece.x - eye.x, piece.y - eye.y, piece.z - eye.z) < piece.far * (quality === 'low' ? .6 : 1); if (on !== piece.seen) { piece.seen = on; shown(piece, on) } }
  }

  function sweepUp() { while (bodies.length) drop(bodies[bodies.length - 1]) }
  function reset() {
    for (const piece of pieces) if (piece.body) { piece.body.piece = null; piece.body.id = -1; piece.body = null }
    sweepUp(); stats.active = stats.sleeping = stats.broken = 0; left = 0
    for (const piece of pieces) { release(piece); piece.broken = piece.loose = false; piece.seen = true; shown(piece, true); pose(piece); block2d(piece) }
  }
  function clear() { reset(); for (const piece of pieces) { release(piece); piece.kit.batch.give(piece.id) } pieces.length = 0 }
  function remove(piece) {
    const i = pieces.indexOf(piece); if (i < 0) return
    if (piece.body) { piece.body.piece = null; piece.body.id = -1; drop(piece.body); piece.body = null }
    release(piece); pieces.splice(i, 1); piece.kit.batch.give(piece.id); if (piece.broken) stats.broken--
    for (const { piece: o } of piece.below) o.above.splice(o.above.indexOf(piece), 1)
    for (const o of piece.above) o.below = o.below.filter(link => link.piece !== piece)
  }
  function setQuality(q) { quality = q; limit = LIMIT[q] || LIMIT.medium }
  function destroy() { clear(); scene.remove(root); for (const { mesh } of [solids, panes]) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose() } for (const texture of skins.values()) texture.dispose() }

  /** The first piece a shot meets: { piece, x, y, z, distance } or null. direction must have length 1. */
  function ray(from, direction, length = 400) {
    let best = null
    for (const piece of pieces) {
      if (piece.broken) continue
      const b = piece.body, c = Math.cos(piece.heading), s = Math.sin(piece.heading), cx = b ? b.x : piece.x, cy = b ? b.y : piece.y + piece.size[1] / 2, cz = b ? b.z : piece.z, axes = b ? [[b.m0, b.m1, b.m2], [b.m3, b.m4, b.m5], [b.m6, b.m7, b.m8]] : [[c, 0, s], [0, 1, 0], [-s, 0, c]]
      let near = 0, far = best ? best.distance : length
      for (let k = 0; k < 3 && near <= far; k++) {
        const [x, y, z] = axes[k], o = (from.x - cx) * x + (from.y - cy) * y + (from.z - cz) * z, v = direction.x * x + direction.y * y + direction.z * z, h = piece.size[k] / 2
        if (Math.abs(v) < 1e-9) { if (Math.abs(o) > h) near = Infinity; continue }
        const t0 = (-h * Math.sign(v) - o) / v, t1 = (h * Math.sign(v) - o) / v; near = Math.max(near, t0); far = Math.min(far, t1)
      }
      if (near <= far && near < (best ? best.distance : length)) best = { piece, distance: near, x: from.x + direction.x * near, y: from.y + direction.y * near, z: from.z + direction.z * near }
    }
    return best
  }

  return {
    add, remove, hit, blast, sweep, debris, ray, reset, update, setQuality, clear, destroy, pieces, stats,
    /** Cuts everything that is still waiting to be cut (loading screens, tests). */
    prepare() { while (queue.length) variantOf(...queue.shift()) },
    /** All loose chunks (tests and cameras). */
    bodies,
    get info() { const count = m => m.geometry.index ? (m._nextIndexStart / 3) : 0; return { kits: kits.size, triangles: count(solids.mesh) + count(panes.mesh) } },
  }
}
