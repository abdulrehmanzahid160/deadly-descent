// The look of the tank: every part is built here in code, with cut edges, and merged by the group it moves with.
//
//   const model = createTankModel({ finish: 0 })      // 0 desert sand, 1 woodland, 2 winter. Contract Group, faces -Z, ground y = 0
//   body.applyTo(model)                               // hull, turret, gun, recoil, tracks, wheels and antennas (userData.pose)
//
// One shader paints everything: camouflage, dust, mud, worn edges and baked contact shadow come from position, normal and a few bytes
// per vertex, so there are no texture files and about eleven draw calls. Beyond 120 m a plain copy of three calls takes over.
import * as THREE from 'three'
import { clamp, lerp, seeded, smoothstep } from '../core/noise.js'
import { RIG, TANK_DIMS } from './sim.js'

export const FINISHES = [
  { name: 'Desert sand', color: '#b39a70', coat: ['#a68e68', '#8b7452', '#6f5f48'], dust: '#bdac8c', mud: '#84725a', ink: '#1c1916' },
  { name: 'Woodland', color: '#4c5838', coat: ['#465239', '#4f3f2e', '#1c1e1d'], dust: '#867c68', mud: '#443a2e', ink: '#e4e1d4' },
  { name: 'Winter white', color: '#dfe2e0', coat: ['#d3d6d4', '#c4c8c7', '#4a5540'], dust: '#eef2f5', mud: '#4b4238', ink: '#15171a' },
]
const PI = Math.PI, AX = [0, 0, -PI / 2], FWD = [-PI / 2, 0, 0]
// c: colour (or the tint of the paint), r: roughness, m: metalness, p: 1 = painted. Roughness below .09 is a label: nothing settles there,
// and it means glass up to .06 and a dark hollow or a part deep inside above that.
const PAINT = { c: [.5, .5, .5], r: .7, m: 0, p: 1 }, STEEL = { c: [.2, .19, .18], r: .46, m: .85, p: 0 }, TRACK = { c: [.12, .108, .096], r: .62, m: .45, p: 0 }
const RUBBER = { c: [.032, .031, .03], r: .86, m: 0, p: 0 }, VOID = { c: [.006, .006, .006], r: .08, m: 0, p: 0 }, GLASS = { c: [.03, .034, .05], r: .05, m: .35, p: 0 }
const KHAKI = { c: [.19, .16, .095], r: .95, m: 0, p: 0 }, OLIVE = { c: [.085, .1, .05], r: .93, m: 0, p: 0 }, CANVAS = { c: [.27, .23, .15], r: .96, m: 0, p: 0 }
const ROPE = { c: [.16, .15, .14], r: .5, m: .7, p: 0 }, WOOD = { c: [.3, .17, .075], r: .7, m: 0, p: 0 }, SOOT = { c: [.03, .026, .022], r: .08, m: 0, p: 0 }, BLADE = { c: [.05, .05, .048], r: .08, m: .4, p: 0 }, BURNT = { ...PAINT, c: [.27, .25, .24] }, GUNMETAL = { c: [.045, .046, .05], r: .38, m: .8, p: 0 }

// ---- Kit ------------------------------------------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const mid = (a, b, t = .5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
/** Normal of a polygon that need not be quite flat. */
const facing = pts => { let n = [0, 0, 0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n = [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])] } return unit(n) }
const place = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)
/** Stands local y on a direction. */
const onto = (p, n) => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n))).setPosition(...p)

class Batch {
  constructor(fine = true, seed = 7) { Object.assign(this, { p: [], n: [], t: [], s: [], d: [], i: [], m: new THREE.Matrix4(), flip: false, fine, random: seeded(seed), tint: 1 }) }
  get count() { return this.p.length / 3 }
  vertex(a, n, mat, edge = 0, u = -1, v = -1) {
    const e = this.m.elements, [x, y, z] = a, k = mat.p ? this.tint : 1
    this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
    this.n.push(e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2])
    this.t.push(mat.c[0] * k, mat.c[1] * k, mat.c[2] * k); this.s.push(mat.r, mat.m, mat.p, edge); this.d.push(u, v)
    return this.count - 1
  }
  tri(a, b, c) { if (this.flip) this.i.push(a, c, b); else this.i.push(a, b, c) }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d) }
  /** Each part gets a slightly different shade of paint, as parts from different batches do. */
  shade() { this.tint = .93 + this.random() * .14 }
  within(matrix, draw) { const m = this.m, flip = this.flip; this.m = m.clone().multiply(matrix); this.flip = this.m.determinant() < 0; draw(); this.m = m; this.flip = flip }
  /** Draws on the right and, mirrored, on the left. */
  both(draw) { draw(1); this.within(new THREE.Matrix4().makeScale(-1, 1, 1), () => draw(-1)) }
  geometry() {
    const g = new THREE.BufferGeometry(), bytes = (list, n, f) => new THREE.BufferAttribute(Uint8Array.from(list, f), n, true)
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.n, v => Math.round(clamp(v, -1, 1) * 127)), 3, true))
    g.setAttribute('aTone', bytes(this.t, 3, v => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255))); g.setAttribute('aSurf', bytes(this.s, 4, v => Math.round(clamp(v, 0, 1) * 255)))
    g.setAttribute('aDecal', new THREE.Float32BufferAttribute(this.d, 2)); g.setIndex(this.i)
    return g
  }
}

/** A solid with cut edges. faces: corner numbers, counter-clockwise from outside. Faces that are left out (hidden undersides) cost nothing.
 *  The cut takes its normals from the faces beside it, so light rolls over the edge although every face stays flat. */
function solid(b, verts, faces, bevel, mat) {
  const n = faces.map(f => facing(f.map(i => verts[i]))), edges = new Map(), key = (a, c) => a * 4096 + c, spot = new Map()
  let shortest = Infinity
  faces.forEach((f, k) => f.forEach((a, i) => { const c = f[(i + 1) % f.length]; edges.set(key(a, c), k); shortest = Math.min(shortest, size(sub(verts[a], verts[c]))) }))
  bevel = b.fine ? Math.min(bevel, shortest * .36) : 0; b.shade()
  const cut = (k, a, c) => { const o = edges.get(key(c, a)); return o === undefined || dot(n[k], n[o]) > .985 ? 0 : bevel }
  const inset = faces.map((f, k) => f.map((v, i) => {
    const p = verts[v], prev = f[(i + f.length - 1) % f.length], next = f[(i + 1) % f.length]; spot.set(key(k, v), i)
    const A = cross(n[k], unit(sub(p, verts[prev]))), B = cross(n[k], unit(sub(verts[next], p))), d1 = cut(k, prev, v), d2 = cut(k, v, next), c = dot(A, B), det = 1 - c * c
    if (det < 1e-3) return add(p, A, Math.max(d1, d2))
    return add(add(p, A, (d1 - c * d2) / det), B, (d2 - c * d1) / det)
  }))
  faces.forEach((f, k) => {
    const pts = inset[k], ids = pts.map(p => b.vertex(p, n[k], mat)), x = unit(sub(pts[1], pts[0])), y = cross(n[k], x)
    const flat = pts.map(p => new THREE.Vector2(dot(p, x), dot(p, y)))
    const round = flat.every((p, i) => { const q = flat[(i + 1) % flat.length], r = flat[(i + 2) % flat.length]; return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > -1e-9 })
    if (round) for (let i = 2; i < ids.length; i++) b.tri(ids[0], ids[i - 1], ids[i])
    else for (const [i, j, l] of THREE.ShapeUtils.triangulateShape(flat, [])) b.tri(ids[i], ids[j], ids[l])
  })
  if (!bevel) return
  const at = (k, v) => inset[k][spot.get(key(k, v))], around = new Map()
  faces.forEach((f, k) => f.forEach((a, i) => {
    const c = f[(i + 1) % f.length], o = edges.get(key(c, a)); if (!around.has(a)) around.set(a, k)
    if (o === undefined || a > c || !cut(k, a, c)) return
    b.quad(b.vertex(at(k, c), n[k], mat, 1), b.vertex(at(k, a), n[k], mat, 1), b.vertex(at(o, a), n[o], mat, 1), b.vertex(at(o, c), n[o], mat, 1))
  }))
  for (const [v, start] of around) {
    const ring = []
    for (let k = start, guard = 0; k !== undefined && guard < 12; guard++) {
      const p = at(k, v); if (!ring.some(r => size(sub(r[0], p)) < 1e-6)) ring.push([p, n[k]])
      const f = faces[k]; k = edges.get(key(f[(spot.get(key(k, v)) + 1) % f.length], v)); if (k === start) break
    }
    if (ring.length < 3) continue
    const ids = ring.reverse().map(([p, normal]) => b.vertex(p, normal, mat, 1))
    for (let i = 2; i < ids.length; i++) b.tri(ids[0], ids[i - 1], ids[i])
  }
}
/** A solid through cross-sections with the same number of corners. side(k, i) and end(0|1) return its faces for plates and markings. */
function loft(b, loops, bevel = .012, mat = PAINT, { ends = [true, true], skip = [] } = {}) {
  const n = loops[0].length, verts = loops.flat(), sides = [], at = (k, i) => k * n + i % n, top = loops.length - 1
  for (let k = 0; k < top; k++) for (let i = 0; i < n; i++) sides.push([at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)])
  const caps = [loops[0].map((_, i) => n - 1 - i), loops[0].map((_, i) => at(top, i))]
  let volume = 0
  for (const f of [...sides, ...caps]) for (let i = 2; i < f.length; i++) volume += dot(verts[f[0]], cross(verts[f[i - 1]], verts[f[i]]))
  if (volume < 0) for (const f of [...sides, ...caps]) f.reverse()
  solid(b, verts, [...sides.filter((_, i) => !skip.includes(i)), ...caps.filter((_, i) => ends[i])], bevel, mat)
  return { side: (k, i) => sides[k * n + i].map(v => verts[v]), end: j => caps[j].map(v => verts[v]) }
}
/** A profile [z, y] drawn out sideways from x0 to x1. */
const slab = (b, x0, x1, profile, bevel, mat, more) => loft(b, [profile.map(([z, y]) => [x0, y, z]), profile.map(([z, y]) => [x1, y, z])], bevel, mat, more)
/** Box round a centre. top: how much narrower and shorter the upper side is. hidden underside: pass under = false. */
function box(b, x, y, z, w, h, d, bevel = .008, mat = PAINT, { top = [1, 1], under = true } = {}) {
  const ring = (Y, kx, kz) => [[x - w / 2 * kx, Y, z - d / 2 * kz], [x + w / 2 * kx, Y, z - d / 2 * kz], [x + w / 2 * kx, Y, z + d / 2 * kz], [x - w / 2 * kx, Y, z + d / 2 * kz]]
  return loft(b, [ring(y - h / 2, 1, 1), ring(y + h / 2, ...top)], bevel, mat, { ends: [under, true] })
}
const shrink = (pts, d) => { const n = facing(pts); return pts.map((p, i) => { const A = cross(n, unit(sub(p, pts[(i + pts.length - 1) % pts.length]))), B = cross(n, unit(sub(pts[(i + 1) % pts.length], p))), c = dot(A, B), k = d / (1 + c); return add(add(p, A, k), B, k) }) }
/** Six-sided bolt head standing on a surface. */
function bolt(b, p, n, r = .013, h = .009, mat = PAINT) {
  if (!b.fine) return
  b.within(onto(p, n), () => {
    const low = [], high = [], lid = []
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, c = Math.cos(a), s = Math.sin(a), q = [c * r, 0, s * r], w = [c, .3, s]; low.push(b.vertex(q, w, mat, .6)); high.push(b.vertex([q[0] * .92, h, q[2] * .92], w, mat, 1)); lid.push(b.vertex([q[0] * .92, h, q[2] * .92], [0, 1, 0], mat, .7)) }
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; b.quad(low[i], high[i], high[j], low[j]) }
    for (let i = 2; i < 6; i++) b.tri(lid[0], lid[i], lid[i - 1])
  })
}
const row = (b, a, c, count, n, r, h, mat) => { for (let i = 0; i < count; i++) bolt(b, mid(a, c, count > 1 ? i / (count - 1) : .5), n, r, h, mat) }
/** A raised plate on a face, a little smaller than it, with bolts in its corners. Returns its upper face. */
function plate(b, face, inset, thick, { bevel = .006, mat = PAINT, bolts = .035, extra = 0, r } = {}) {
  const n = facing(face), base = shrink(face, inset), top = shrink(base, thick * .3).map(p => add(p, n, thick))
  loft(b, [base.map(p => add(p, n, -.004)), top], bevel, mat, { ends: [false, true] })
  if (bolts) { const at = shrink(top, bolts); at.forEach((p, i) => { bolt(b, p, n, r); for (let k = 1; k <= extra; k++) bolt(b, mid(p, at[(i + 1) % at.length], k / (extra + 1)), n, r) }) }
  return top
}
/** Turned part round local y. profile: [radius, height, material from here on]. Corners sharper than 25 degrees are cut by bevel. */
function lathe(b, matrix, profile, seg, mat, { bevel = .004, arc = PI * 2, from = 0 } = {}) {
  const rows = []; let m = mat; b.shade()
  if (!b.fine) { seg = Math.max(7, Math.round(seg * .4)); bevel = 0 }
  const pieces = profile.slice(1).map((q, i) => { const p = profile[i], dr = q[0] - p[0], da = q[1] - p[1], l = Math.hypot(dr, da) || 1; m = p[2] || m; return { p, q, l, n: [da / l, -dr / l], m } })
  pieces.forEach((s, i) => {
    const before = pieces[i - 1], after = pieces[i + 1], soft = (a, c) => a && c && a.n[0] * c.n[0] + a.n[1] * c.n[1] > .9, blend = (a, c) => { const x = a.n[0] + c.n[0], y = a.n[1] + c.n[1], l = Math.hypot(x, y) || 1; return [x / l, y / l] }
    const trim = o => o && !soft(s, o) ? Math.min(bevel, s.l * .35, o.l * .35) : 0, t0 = trim(before), t1 = trim(after), at = t => [lerp(s.p[0], s.q[0], t / s.l), lerp(s.p[1], s.q[1], t / s.l)]
    const a = [at(t0), soft(before, s) ? blend(before, s) : s.n], c = [at(s.l - t1), soft(s, after) ? blend(s, after) : s.n]
    if (t0) rows.push([rows.at(-1)[1], a, s.m, 1])
    rows.push([a, c, s.m, 0])
  })
  b.within(matrix, () => {
    for (const [[p, pn], [q, qn], material, edge] of rows) {
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6) continue
      let last = null
      for (let i = 0; i <= seg; i++) {
        const t = from + arc * i / seg, c = Math.cos(t), s = Math.sin(t)
        const now = [b.vertex([p[0] * c, p[1], p[0] * s], [pn[0] * c, pn[1], pn[0] * s], material, edge), b.vertex([q[0] * c, q[1], q[0] * s], [qn[0] * c, qn[1], qn[0] * s], material, edge)]
        if (last) { if (q[0] > 1e-6) b.tri(last[0], last[1], now[1]); if (p[0] > 1e-6) b.tri(last[0], now[1], now[0]) }
        last = now
      }
    }
  })
}
const disc = (b, matrix, r, h, seg = 14, mat = PAINT, bevel = .004) => lathe(b, matrix, [[r, 0], [r, h], [0, h]], seg, mat, { bevel })
const rod = (b, a, c, r, seg = 8, mat = PAINT) => lathe(b, onto(a, unit(sub(c, a))), [[0, 0], [r, 0], [r, size(sub(c, a))], [0, size(sub(c, a))]], seg, mat, { bevel: r > .03 ? .003 : 0 })
/** Rounds the corners of a path. */
function bend(path, r, steps = 3) {
  const out = [path[0]]
  for (let i = 1; i < path.length - 1; i++) {
    const p = path[i], a = sub(path[i - 1], p), c = sub(path[i + 1], p), k = Math.min(r, size(a) * .45, size(c) * .45), from = add(p, unit(a), k), to = add(p, unit(c), k)
    for (let j = 0; j <= steps; j++) { const t = j / steps; out.push(mid(mid(from, p, t), mid(p, to, t), t)) }
  }
  out.push(path.at(-1)); return out
}
/** A pipe along a path. twist > 0 makes a wire rope: few flat sides that wind round. */
function tube(b, path, r, sides = 6, mat = PAINT, { twist = 0, caps = false } = {}) {
  if (!b.fine) return
  b.shade()
  let up = Math.abs(unit(sub(path[1], path[0]))[1]) > .9 ? [1, 0, 0] : [0, 1, 0], turn = 0, last = null
  const rings = path.map((p, i) => {
    const t = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), x = unit(cross(up, t)); up = cross(t, x)
    if (i) turn += size(sub(p, path[i - 1])) * twist
    return Array.from({ length: sides }, (_, k) => { const a = turn + k / sides * PI * 2, n = add([x[0] * Math.cos(a), x[1] * Math.cos(a), x[2] * Math.cos(a)], up, Math.sin(a)); return [add(p, n, r), n] })
  })
  for (const ring of rings) {
    if (twist) { if (last) for (let k = 0; k < sides; k++) { const j = (k + 1) % sides, n = unit(add(ring[k][1], ring[j][1])); b.quad(...[last[k], ring[k], ring[j], last[j]].reverse().map(q => b.vertex(q[0], n, mat, 0))) } last = ring; continue }
    const ids = ring.map(([p, n]) => b.vertex(p, n, mat, .25)); if (last) for (let k = 0; k < sides; k++) { const j = (k + 1) % sides; b.quad(last[j], ids[j], ids[k], last[k]) } last = ids
  }
  if (caps) for (const end of [0, 1]) { const ring = rings[end ? rings.length - 1 : 0], n = facing(end ? ring.map(q => q[0]) : ring.map(q => q[0]).reverse()), ids = ring.map(q => b.vertex(q[0], n, mat, .4)); for (let k = 2; k < sides; k++) if (end) b.tri(ids[0], ids[k - 1], ids[k]); else b.tri(ids[0], ids[k], ids[k - 1]) }
}
/** The bead a welder leaves: a half-round strip with ripples. */
function weld(b, path, n, r = .008) {
  if (!b.fine) return
  for (let s = 0; s < path.length - 1; s++) {
    const a = path[s], c = path[s + 1], t = unit(sub(c, a)), x = unit(cross(n, t)), count = Math.ceil(size(sub(c, a)) / .045); let last = null
    for (let i = 0; i <= count; i++) {
      const p = mid(a, c, i / count), k = r * (i % 2 ? 1.18 : .8) * (.9 + b.random() * .2), tilt = i % 2 ? .35 : -.35
      const ids = [[-1, 0], [0, .85], [1, 0]].map(([u, v]) => b.vertex(add(add(p, x, u * k), n, v * k), unit(add(add([x[0] * u, x[1] * u, x[2] * u], n, .5 + v), t, tilt)), PAINT, .35))
      if (last) for (let j = 0; j < 2; j++) b.quad(last[j], ids[j], ids[j + 1], last[j + 1])
      last = ids
    }
  }
}
function handle(b, a, c, n, high = .045, r = .007, mat = PAINT) { tube(b, bend([a, add(a, n, high), add(c, n, high), c], high * .5, 2), r, 5, mat) }
function hinge(b, a, c, r = .012, mat = PAINT) { if (b.fine) { for (let i = 0; i < 2; i++) rod(b, mid(a, c, i / 2 + .02), mid(a, c, (i + 1) / 2 - .02), r, 6, mat) } }
/** Seen from the front: a small armoured window. Local: looks to -z, stands on y = 0. */
function periscope(b, matrix, w = .17, h = .1, d = .11) {
  b.within(matrix, () => {
    loft(b, [[[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]], [[-w / 2, h, -d / 2 + .02], [w / 2, h, -d / 2 + .02], [w / 2, h * .8, d / 2], [-w / 2, h * .8, d / 2]]], .007, PAINT, { ends: [false, true] })
    if (b.fine) loft(b, [[[-w * .38, h * .25, -d / 2 - .001], [w * .38, h * .25, -d / 2 - .001], [w * .38, h * .84, -d / 2 + .012], [-w * .38, h * .84, -d / 2 + .012]], [[-w * .38, h * .25, -d / 2 - .006], [w * .38, h * .25, -d / 2 - .006], [w * .38, h * .84, -d / 2 + .007], [-w * .38, h * .84, -d / 2 + .007]]], 0, GLASS, { ends: [false, true] })
  })
}
/** Towing eye with a shackle that hangs from it. Local: sticks out towards -z. */
function shackle(b, matrix, k = 1) {
  b.within(matrix, () => {
    for (const s of [-1, 1]) slab(b, s * .055 * k - .012, s * .055 * k + .012, [[0, -.07 * k], [-.05 * k, -.06 * k], [-.1 * k, -.02 * k], [-.1 * k, .025 * k], [-.05 * k, .06 * k], [0, .07 * k]], .004)
    if (!b.fine) return
    rod(b, [-.095 * k, 0, -.065 * k], [.095 * k, 0, -.065 * k], .019 * k, 8, STEEL)
    const u = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; u.push([Math.cos(a) * .036 * k, -.03 * k - Math.sin(a) * .1 * k, -.065 * k - Math.sin(a) * .05 * k]) }
    tube(b, [[.036 * k, .0, -.065 * k], ...u, [-.036 * k, .0, -.065 * k]], .016 * k, 6, STEEL)
  })
}
/** Soft luggage: a rounded, lumpy block with two straps. */
function bag(b, matrix, w, h, d, mat, seed = 1) {
  const wobble = seeded(seed * 977 + 5), lumps = Array.from({ length: 6 }, () => wobble() * 6.3), nu = b.fine ? 14 : 6, nv = b.fine ? 7 : 4, grid = []
  const e = (v, p) => Math.sign(v) * Math.abs(v) ** p
  b.within(matrix, () => {
    for (let j = 0; j <= nv; j++) { const f = (j / nv - .5) * PI, line = []; for (let i = 0; i <= nu; i++) { const a = i / nu * PI * 2, k = 1 + .045 * Math.sin(a * 3 + lumps[0] + f * 2) + .035 * Math.sin(a * 5 + lumps[1]) * Math.cos(f * 3 + lumps[2]), c = e(Math.cos(f), .42); line.push([e(Math.cos(a), .48) * c * w / 2 * k, e(Math.sin(f), .55) * h / 2 * k + h / 2 - .03 * h * Math.cos(a * 2 + lumps[3]), e(Math.sin(a), .48) * c * d / 2 * k]) } grid.push(line) }
    const normal = (j, i) => { const a = grid[j][(i + nu - 1) % nu], c = grid[j][(i + 1) % nu], p = grid[Math.max(0, j - 1)][i], q = grid[Math.min(nv, j + 1)][i]; return unit(cross(sub(q, p), sub(c, a))) }
    const ids = grid.map((line, j) => line.map((p, i) => b.vertex(p, j === 0 ? [0, -1, 0] : j === nv ? [0, 1, 0] : normal(j, i), mat, .12)))
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) b.quad(ids[j][i], ids[j + 1][i], ids[j + 1][i + 1], ids[j][i + 1])
    if (b.fine) for (const s of [-.27, .27]) { const loop = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI * 2; loop.push([s * w, e(Math.sin(a), .5) * h * .535 + h / 2, e(Math.cos(a), .5) * d * .53]) } tube(b, loop, .01, 3, RUBBER) }
  })
}
function jerrycan(b, matrix, mat = OLIVE) {
  b.within(matrix, () => {
    loft(b, [[[-.17, 0, -.08], [.17, 0, -.08], [.17, 0, .08], [-.17, 0, .08]], [[-.17, .4, -.08], [.17, .4, -.08], [.17, .4, .08], [-.17, .4, .08]], [[-.1, .45, -.07], [.17, .45, -.07], [.17, .45, .07], [-.1, .45, .07]]], .022, mat, { ends: [false, true] })
    if (!b.fine) return
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.within(place(0, .2, s * .081, 0, 0, t * .82), () => box(b, 0, 0, 0, .38, .02, .008, 0, mat))
    for (const s of [-.04, 0, .04]) handle(b, [-.02, .45, s], [.15, .45, s], [0, 1, 0], .05, .008, mat)
    disc(b, place(-.11, .42, 0, 0, 0, .7), .03, .035, 10, STEEL)
  })
}
/** Rolled tarpaulin between two points. */
function roll(b, a, c, r, mat = CANVAS) {
  const l = size(sub(c, a)), parts = b.fine ? 11 : 3
  lathe(b, onto(a, unit(sub(c, a))), [[0, 0], [r * .55, .004], [r * .6, -.012], [r * .96, .004], ...Array.from({ length: parts + 1 }, (_, i) => [r * (1 + .05 * Math.sin(i * 2.1 + r * 40) - (i % 5 === 2 ? .1 : 0)), .02 + (l - .04) * i / parts]), [r * .95, l], [r * .6, l + .012], [0, l]], 12, mat, { bevel: 0 })
  if (b.fine) for (const t of [.17, .5, .83]) { const p = mid(a, c, t), n = unit(sub(c, a)); lathe(b, onto(add(p, n, -.014), n), [[r * .9, 0], [r * 1.05, .002], [r * 1.05, .026], [r * .9, .028]], 12, RUBBER, { bevel: 0 }) }
}
/** Places of the markings in the atlas: x, y, width, height of 1024 x 512. */
const MARKS = { flag: [8, 8, 300, 200], number: [320, 8, 250, 200], serial: [8, 220, 380, 84], chevron: [590, 8, 200, 200], step: [400, 220, 300, 60], lift: [710, 220, 160, 84], warn: [8, 320, 420, 90], class: [810, 8, 200, 200], stripes: [440, 320, 420, 60] }
function decal(b, face, [name, u = .5, v = .5, height = .2], flipUp = false) {
  if (!b.fine) return
  const [x, y, w, h] = MARKS[name], n = facing(face), up = unit(sub([0, 1, 0], [n[0] * n[1], n[1] * n[1], n[2] * n[1]])), U = Math.abs(n[1]) > .97 ? [0, 0, flipUp ? 1 : -1] : up, R = cross(U, n), H = height / 2, W = H * w / h
  const c = add(mid(mid(face[0], face[1], u), mid(face[3], face[2], u), v), n, .0035), ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => b.vertex(add(add(c, R, i * W), U, j * H), n, PAINT, 0, (x + w * (i + 1) / 2) / 1024, 1 - (y + h * (1 - j) / 2) / 512))
  // Mirrored halves would mirror the writing: turn the picture round instead.
  if (b.flip) { const at = b.d.length - 8; const [a, , e] = [b.d[at], 0, b.d[at + 2]]; for (const k of [0, 6]) b.d[at + k] = e; for (const k of [2, 4]) b.d[at + k] = a }
  b.quad(...ids)
}

// ---- Hull -----------------------------------------------------------------------------------------------------------
const DECK = 1.44, SLOPE = Math.atan2(.44, 1.7)
function hull(b) {
  slab(b, -1.08, 1.08, [[-3.05, .47], [-3.58, .68], [-3.79, .86], [-3.72, 1], [-2.02, DECK], [3.66, DECK], [3.74, 1.34], [3.64, .8], [3.3, .47]], .016)
  b.both(() => { // Sponsons over the tracks, and the shelf that carries boxes and skirts.
    slab(b, 1.05, 1.56, [[-2.98, 1.15], [-2.98, 1.19], [-2.02, DECK], [3.58, DECK], [3.68, 1.15]], .022)
    slab(b, 1.07, 1.765, [[-3.62, 1.135], [-3.62, 1.16], [3.66, 1.16], [3.66, 1.135]], .007)
    // Mudguards: a bent plate, and rubber below it.
    slab(b, 1.07, 1.765, [[-3.61, 1.16], [-3.9, .97], [-3.885, .95], [-3.61, 1.13]], .006)
    slab(b, 1.09, 1.75, [[-3.89, .99], [-3.945, .93], [-3.955, .69], [-3.935, .69], [-3.925, .93], [-3.87, .97]], .005, RUBBER)
    slab(b, 1.07, 1.765, [[3.66, 1.16], [3.86, 1.06], [3.85, 1.04], [3.66, 1.135]], .006)
    slab(b, 1.1, 1.74, [[3.84, 1.08], [3.875, 1.02], [3.865, .66], [3.845, .66], [3.85, 1.02], [3.82, 1.06]], .005, RUBBER)
  })
  skirts(b); glacis(b); engineDeck(b); rearPlate(b); sides(b)
  lathe(b, place(0, DECK - .01, RIG.ring[2]), [[1.17, 0], [1.17, .035], [1.1, .052], [1.05, .052]], 36, PAINT)
  if (!b.fine) return
  driver(b); headlights(b)
  row(b, [-.98, DECK, 1.34], [.98, DECK, 1.34], 12, [0, 1, 0])
  b.both(() => {
    weld(b, [[1.075, 1.02, -3.66], [1.075, 1.13, -3.24]], [1, 0, 0]); weld(b, [[1.02, DECK, -1.95], [1.02, DECK, 1.3]], [0, 1, 0]); weld(b, [[1.565, 1.168, -2.9], [1.565, 1.168, 3.6]], [.7, .7, 0], .009)
    weld(b, [[1.03, 1.005, -3.72], [0, 1.005, -3.72]], [0, .5, -.9], .01)
    for (const z of [-1.3, -.55, .3, 1.15]) { bolt(b, [1.3, DECK, z], [0, 1, 0], .022, .014); handle(b, [1.46, DECK, z + .1], [1.46, DECK, z + .27], [0, 1, 0], .04, .007) }
    row(b, [1.735, 1.16, -3.5], [1.735, 1.16, 3.5], 22, [0, 1, 0], .01, .007)
    // Running gear that does not turn: swing arms, bump stops, return rollers, idler arm and final drive.
    for (const z of RIG.hubs) { loft(b, [[[1.06, .66, z + .37], [1.06, .54, z + .42], [1.06, .5, z + .28], [1.06, .62, z + .24]], [[1.22, .5, z + .07], [1.22, .37, z + .08], [1.22, .35, z - .07], [1.22, .49, z - .08]]], 0); disc(b, place(1.05, .59, z + .33, ...AX), .1, .06, 8, PAINT, 0) }
    for (const z of [-2, -.62, .78, 2.1]) lathe(b, place(1.05, .91, z, ...AX), [[.06, 0], [.06, .16, RUBBER], [.088, .17], [.088, .58], [0, .585]], 8, STEEL, { bevel: 0 })
    lathe(b, place(1.04, .745, 3.05, ...AX), [[.27, 0], [.25, .09], [.17, .12], [.17, .2]], 14, PAINT, { bevel: 0 }); lathe(b, place(1.04, .71, -3.1, ...AX), [[.16, 0], [.15, .1], [.09, .12], [.09, .22]], 10, PAINT, { bevel: 0 })
  })
}
function skirts(b) {
  b.both(() => {
    // Three heavy armour blocks in front, each of two halves with a gap; light ribbed panels behind them.
    const blocks = [[-3.44, -2.66], [-2.63, -1.77], [-1.74, -.88]]
    blocks.forEach(([z0, z1], k) => {
      const front = k ? [[z0, .9], [z0, .6]] : [[z0, .96], [z0 + .2, .66]]
      for (const [low, high] of [[front, [[z1, .6], [z1, .9]]], [[[z0, 1.2], k ? [z0, .918] : [z0, .978]], [[z1, .918], [z1, 1.2]]]]) {
        const profile = [low[0], low[1], high[0], high[1]], out = profile.map(([z, y]) => [z + (z < (z0 + z1) / 2 ? .018 : -.018), y + (y < .8 ? .03 : y > 1.1 ? -.03 : 0)])
        const m = loft(b, [profile.map(([z, y]) => [1.715, y, z]), profile.map(([z, y]) => [1.775, y, z]), out.map(([z, y]) => [1.805, y, z])], .007, PAINT, { ends: [false, true] })
        shrink(m.end(1), .045).forEach(p => bolt(b, p, [1, 0, 0], .014, .01))
      }
      if (b.fine) { hinge(b, [1.765, 1.205, z0 + .1], [1.765, 1.205, z0 + .24], .014); hinge(b, [1.765, 1.205, z1 - .24], [1.765, 1.205, z1 - .1], .014); handle(b, [1.805, 1.12, (z0 + z1) / 2 - .08], [1.805, 1.12, (z0 + z1) / 2 + .08], [1, 0, 0], .035, .007) }
    })
    for (let k = 0; k < 5; k++) {
      const z0 = -.85 + k * .872, z1 = z0 + .85, last = k === 4, low = last ? [[z1, .9], [z1 - .28, .68]] : [[z1, .68]]
      const m = loft(b, [1.735, 1.765].map(x => [[x, 1.19, z0], [x, .68, z0], ...low.reverse().map(([z, y]) => [x, y, z]), [x, 1.19, z1]]), .006, PAINT, { ends: [false, true] })
      if (!b.fine) continue
      for (const y of [.8, .93, 1.06]) box(b, 1.768, y, (z0 + z1) / 2 - (last && y < .9 ? .1 : 0), .016, .035, last && y < .9 ? .5 : .68, .006)
      slab(b, 1.738, 1.756, [[z0 + .01, .7], [z0 + .01, .555], [(last ? z1 - .3 : z1) - .01, .555], [(last ? z1 - .3 : z1) - .01, .7]], .004, RUBBER)
      row(b, [1.765, .715, z0 + .06], [1.765, .715, (last ? z1 - .3 : z1) - .06], last ? 4 : 6, [1, 0, 0], .011, .008); row(b, [1.765, 1.155, z0 + .06], [1.765, 1.155, z1 - .06], 5, [1, 0, 0], .011, .008)
      hinge(b, [1.755, 1.195, z0 + .12], [1.755, 1.195, z0 + .25]); hinge(b, [1.755, 1.195, z1 - .25], [1.755, 1.195, z1 - .12])
      if (k === 1) decal(b, m.end(1), ['class', .22, .58, .2])
    }
  })
}
function glacis(b) {
  // Local frame on the slope: -z runs down to the nose.
  b.within(place(0, 1.22, -2.87, -SLOPE), () => {
    const tile = (x0, x1, z0, z1, h = .075) => box(b, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, .014, PAINT, { top: [.985, .985], under: false }).end(1)
    const faces = [[-.335, .335], [-1.045, -.355], [.355, 1.045]].flatMap(([a, c]) => [tile(a, c, -.8, -.11), tile(a, c, -.09, .7)])
    for (const s of [-1, 1]) faces.push(tile(...[s * 1.065, s * 1.55].sort((p, q) => p - q), .0, .7, .06))
    if (!b.fine) return
    for (const f of faces) shrink(f, .05).forEach(p => bolt(b, p, [0, 1, 0], .017, .01))
    decal(b, faces[2], ['serial', .5, .24, .1], true); decal(b, faces[5], ['flag', .5, .5, .24], true)
    // Splash board in front of the driver, and lifting eyes.
    b.both(() => { loft(b, [[[.02, .07, .6], [1, .07, .75], [1, .07, .775], [.02, .07, .625]], [[.02, .15, .6], [1, .13, .75], [1, .13, .765], [.02, .15, .615]]], .005); handle(b, [.86, .075, -.66], [.86, .075, -.5], [0, 1, 0], .06, .013); handle(b, [1.42, .06, .5], [1.42, .06, .64], [0, 1, 0], .055, .012) })
  })
  // Lower nose: a bolted plate, towing eyes, and spare track links in a rack.
  const nose = [[-1.02, .7, -3.6], [-1.02, .855, -3.795], [1.02, .855, -3.795], [1.02, .7, -3.6]]
  plate(b, facing(nose)[2] < 0 ? nose : nose.reverse(), .015, .02, { bolts: .03, extra: 2 })
  b.both(() => shackle(b, place(.78, .8, -3.76, .3), 1.25))
  if (!b.fine) return
  b.within(place(0, .87, -3.8, -PI / 2 + .42), () => { for (const x of [-.44, -.22, 0, .22, .44]) b.within(place(x, .02, 0, 0, PI / 2, 0), () => link(b, .36)); for (const z of [-.16, .16]) { rod(b, [-.58, .055, z], [.6, .055, z], .01, 6, STEEL); for (const x of [-.58, .6]) box(b, x, .025, z, .03, .09, .05, .005) } })
}
function driver(b) {
  const x = .5, z = -1.5
  lathe(b, place(x, DECK, z), [[.33, 0], [.33, .022], [.3, .03]], 28, PAINT); lathe(b, place(x, DECK + .02, z), [[.285, 0], [.285, .03], [.25, .045], [0, .05]], 28, PAINT)
  handle(b, [x - .07, DECK + .065, z - .12], [x + .07, DECK + .065, z - .12], [0, 1, 0], .03); hinge(b, [x + .24, DECK + .05, z + .24], [x + .36, DECK + .05, z + .12], .02)
  for (const [dx, turn] of [[-.25, .5], [0, 0], [.25, -.5]]) periscope(b, place(x + dx, DECK, z - .4 + Math.abs(dx) * .28, 0, turn), .2, .085, .12)
  for (const [fx, fz] of [[-.72, -1.55], [-.4, -1.3]]) { disc(b, place(fx, DECK, fz), .095, .022, 18, PAINT); disc(b, place(fx, DECK + .02, fz), .05, .016, 6, PAINT) }
  const hatch = [[-.86, DECK, -1.15], [-.3, DECK, -1.15], [-.3, DECK, -1.78], [-.86, DECK, -1.78]]; weld(b, [hatch[3], hatch[2]], [0, 1, 0], .006)
}
function headlights(b) {
  b.both(() => {
    b.within(place(1.4, 1.16, -3.36), () => {
      box(b, 0, .1, .02, .42, .17, .13, .016); box(b, 0, .015, 0, .46, .03, .2, .006)
      for (const x of [-.11, .07]) lathe(b, place(x, .105, -.04, ...FWD), [[.068, 0], [.072, .03], [.072, .055], [.062, .06], [.06, .045, VOID], [0, .03]], 20, PAINT)
      lathe(b, place(.175, .125, -.04, ...FWD), [[.026, 0], [.026, .03], [.0, .03]], 10, VOID); box(b, .175, .06, -.045, .04, .05, .012, .003, { ...RUBBER, c: [.5, .16, .02], r: .3 })
      // Guard of bent bars.
      for (const x of [-.225, -.02, .225]) tube(b, bend([[x, 0, .12], [x, .235, .1], [x, .235, -.12], [x, 0, -.17]], .05, 3), .0095, 6)
      tube(b, [[-.225, .235, -.06], [.225, .235, -.06]], .0085, 6); tube(b, [[-.225, .12, -.145], [.225, .12, -.145]], .0085, 6)
    })
    tube(b, bend([[1.3, 1.25, -3.3], [1.25, 1.2, -3.1], [1.18, 1.17, -3.0], [1.1, 1.17, -2.95]], .04), .008, 5, RUBBER)
  })
}
function engineDeck(b) {
  const Y = DECK, panel = (x0, x1, z0, z1, h = .03, more) => { const f = [[x0, Y, z1], [x1, Y, z1], [x1, Y, z0], [x0, Y, z0]]; return plate(b, f, 0, h, { bevel: .007, bolts: .04, ...more }) }
  const centre = panel(-.5, .5, 1.5, 2.3, .035, { extra: 2 }); panel(-.2, .2, 2.34, 3.58, .03, { extra: 1 })
  b.both(() => {
    panel(1.3, 1.53, 2.34, 3.55, .028, { extra: 2, bolts: .03 })
    frame(b, .54, 1.5, 1.5, 2.3, Y, .055)
    if (b.fine) for (let i = 0; i < 11; i++) b.within(place(1.02, Y + .032, 1.575 + i * .065, -.5), () => box(b, 0, 0, 0, .84, .01, .046, 0)); else box(b, 1.02, Y + .02, 1.9, .84, .03, .7, 0, SOOT)
    // Radiator fan: a well with blades under a guard of rings and spokes.
    const x = .76, z = 2.96, r = .5
    lathe(b, place(x, Y, z), [[r + .045, 0], [r + .045, .045], [r + .02, .058], [r, .058], [r - .015, .012]], b.fine ? 36 : 16, PAINT, { bevel: .005 })
    lathe(b, place(x, Y + .006, z), [[r, .002], [0, 0]], 30, VOID, { bevel: 0 })
    if (!b.fine) return
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; b.within(place(x, Y + .022, z, 0, a), () => b.within(place(0, 0, .25, 0, 0, .42), () => box(b, 0, 0, 0, .15, .006, .36, 0, BLADE))) }
    lathe(b, place(x, Y + .01, z), [[.13, 0], [.13, .05], [.1, .065], [0, .068]], 24, PAINT)
    for (const q of [.22, .3, .38, .45]) { const ring = []; for (let i = 0; i <= 32; i++) ring.push([x + Math.cos(i / 16 * PI) * q, Y + .05, z + Math.sin(i / 16 * PI) * q]); tube(b, ring, .006, 3, PAINT) }
    for (let i = 0; i < 16; i++) b.within(place(x, Y + .05, z, 0, i / 16 * PI * 2), () => box(b, 0, 0, .305, .009, .018, .4, 0))
    for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * PI * 2; bolt(b, [x + Math.cos(a) * (r + .022), Y + .056, z + Math.sin(a) * (r + .022)], [0, 1, 0], .011, .007) }
    handle(b, [1.41, Y + .028, 2.75], [1.41, Y + .028, 2.95], [0, 1, 0], .045)
  })
  if (!b.fine) return
  // Middle hatch with a grille of its own, hinges and grips.
  for (let i = 0; i < 7; i++) b.within(place(0, Y + .05, 1.66 + i * .05, -.5), () => box(b, 0, 0, 0, .56, .008, .034, 0))
  box(b, 0, Y + .036, 1.81, .6, .006, .38, 0, VOID)
  for (const s of [-1, 1]) { handle(b, [s * .4, Y + .035, 1.82], [s * .4, Y + .035, 2], [0, 1, 0], .05); hinge(b, [s * .36 - .07, Y + .045, 2.3], [s * .36 + .07, Y + .045, 2.3], .016); disc(b, place(s * .28, Y + .035, 2.12), .035, .012, 8, PAINT) }
  disc(b, place(0, Y + .03, 2.62), .1, .035, 20, PAINT); disc(b, place(0, Y + .06, 2.62), .045, .02, 6, PAINT); disc(b, place(0, Y + .03, 3.2), .075, .03, 16, PAINT); handle(b, [-.09, Y + .03, 2.9], [.09, Y + .03, 2.9], [0, 1, 0], .045)
  decal(b, centre, ['step', .5, .1, .055])
}
/** Four bars round an opening with a dark floor. */
function frame(b, x0, x1, z0, z1, y, h, w = .055) {
  box(b, (x0 + x1) / 2, y + h / 2, z0 + w / 2, x1 - x0, h, w, .007, PAINT, { under: false }); box(b, (x0 + x1) / 2, y + h / 2, z1 - w / 2, x1 - x0, h, w, .007, PAINT, { under: false })
  box(b, x0 + w / 2, y + h / 2, (z0 + z1) / 2, w, h, z1 - z0 - w * 2, .007, PAINT, { under: false }); box(b, x1 - w / 2, y + h / 2, (z0 + z1) / 2, w, h, z1 - z0 - w * 2, .007, PAINT, { under: false })
  if (b.fine) { box(b, (x0 + x1) / 2, y + .003, (z0 + z1) / 2, x1 - x0 - w, .006, z1 - z0 - w, 0, VOID); for (const x of [x0 + w / 2, (x0 + x1) / 2, x1 - w / 2]) for (const z of [z0 + w / 2, z1 - w / 2]) bolt(b, [x, y + h, z], [0, 1, 0], .011, .007) }
}
function rearPlate(b) {
  const lean = Math.atan2(.1, .54) // The plate leans out a little towards the top.
  const at = (x, y, out = 0) => [x, y, 3.64 + (y - .8) * .185 + out]
  b.both(side => {
    // Exhaust: a deep frame with louvres, sooty inside.
    b.within(place(...at(.6, 1.12), -lean), () => {
      for (const y of [-.155, .155]) box(b, 0, y, .05, .72, .045, .12, .009)
      for (const x of [-.34, .34]) box(b, x, 0, .05, .045, .265, .12, .009)
      box(b, 0, 0, .012, .66, .28, .01, 0, SOOT)
      if (b.fine) { for (let i = 0; i < 5; i++) b.within(place(0, -.11 + i * .055, .07, .3), () => box(b, 0, 0, 0, .64, .009, .05, 0, BURNT)); for (const x of [-.34, 0, .34]) for (const y of [-.155, .155]) bolt(b, [x, y, .11], [0, 0, 1], .012, .008) }
    })
    shackle(b, place(...at(.6, .76, .0), 0, PI), 1.25)
    if (!b.fine) return
    // Tail lights in a guarded box.
    b.within(place(1.33, 1.3, 3.66), () => { box(b, 0, 0, .05, .3, .13, .12, .012); for (const x of [-.075, .035]) lathe(b, place(x, 0, .1, PI / 2), [[.046, 0], [.046, .02], [.04, .022], [.038, .012, VOID], [0, .01]], 16, PAINT); box(b, .115, .0, .112, .035, .07, .006, .002, { ...RUBBER, c: [.5, .16, .02], r: .3 }); for (const y of [-.055, .055]) tube(b, bend([[-.155, y, .06], [-.155, y, .165], [.155, y, .165], [.155, y, .06]], .03), .006, 5) })
    if (side > 0) { b.within(place(...at(1.02, .98), -lean), () => { box(b, 0, 0, .06, .1, .2, .1, .012); hinge(b, [-.045, .07, .115], [.045, .07, .115], .01) }); tube(b, bend([at(1.02, .88, .05), at(1.0, .8, .08), at(.9, .76, .03)], .04), .009, 5, RUBBER) }
  })
  if (!b.fine) return
  // Coupling, spare links, towing cable in a loop over the plate.
  box(b, 0, .74, 3.68, .26, .2, .09, .015); lathe(b, place(0, .74, 3.72, PI / 2), [[.055, 0], [.055, .05], [.03, .06], [.03, .12], [.045, .13], [0, .14]], 14, STEEL)
  b.within(place(...at(0, 1.19, .03), PI / 2 - lean), () => { for (const z of [-.095, .095]) b.within(place(0, .012, z), () => link(b, .4)) })
  for (const s of [-1, 1]) rod(b, at(s * .2, 1.02, .02), at(s * .2, 1.34, .02), .01, 6, STEEL)
  row(b, at(-.95, .88, .0), at(.95, .88, .0), 10, [0, -.18, .98], .015, .01)
  const loop = []; for (let i = 0; i <= 56; i++) { const t = i / 28 - 1; loop.push(at(t * .98, .9 - .035 * (1 - t * t) + .012 * Math.sin(t * 11), .062)) }
  tube(b, loop, .017, 4, ROPE, { twist: 22 })
  for (const s of [-1, 1]) { const eye = []; for (let i = 0; i <= 10; i++) { const a = i / 5 * PI; eye.push(at(s * (1.05 - Math.cos(a) * .05), .9 + Math.sin(a) * .035, .062)) } tube(b, eye, .013, 5, STEEL) }
  for (const s of [-1, 1]) box(b, s * .36, .872, 3.72, .035, .06, .05, .006)
  b.within(place(-.97, .99, 3.68, -lean), () => { box(b, 0, 0, .012, .16, .16, .012, .004); for (const t of [-.78, .78]) b.within(place(0, 0, .02, 0, 0, t), () => box(b, 0, 0, 0, .15, .022, .004, 0, { ...PAINT, c: [.8, .8, .76], p: 0 })) })
}
function sides(b) {
  /** Stowage box on the shelf beside the hull, with lid, latches and a grip. */
  const chest = (s, z0, z1, h = .245) => {
    const x = s * 1.655, n = [s, 0, 0], f = s * 1.745
    box(b, x, 1.163 + h * .38, (z0 + z1) / 2, .175, h * .76, z1 - z0 - .012, .01); box(b, x, 1.163 + h * .89, (z0 + z1) / 2, .187, h * .2, z1 - z0, .012)
    if (!b.fine) return
    for (const t of [.2, .8]) { const z = lerp(z0, z1, t); box(b, f + s * .007, 1.163 + h * .72, z, .012, .075, .035, .003, STEEL); hinge(b, [s * 1.565, 1.163 + h * .8, z - .05], [s * 1.565, 1.163 + h * .8, z + .05], .01) }
    handle(b, [f, 1.163 + h * .42, (z0 + z1) / 2 - .07], [f, 1.163 + h * .42, (z0 + z1) / 2 + .07], n, .03, .006)
  }
  chest(1, -2.5, -1.62); chest(1, -1.58, -.5); chest(1, -.46, .3, .2); chest(1, 2.5, 3.5)
  chest(-1, -2.5, -1.3); chest(-1, 1.5, 2.1, .2); chest(-1, 2.14, 3.5)
  if (!b.fine) return
  // Left: shovel, axe and crowbar in clamps. Right: gun cleaning rods in a tube, and the fire extinguisher.
  b.within(new THREE.Matrix4().makeScale(-1, 1, 1), () => {
    const y = 1.3, x = 1.6
    rod(b, [x, y + .06, -1.1], [x, y + .06, .0], .017, 8, WOOD); loft(b, [[[x - .012, y - .04, .0], [x + .012, y - .04, .0], [x + .012, y + .15, .0], [x - .012, y + .15, .0]], [[x - .004, y - .02, .29], [x + .006, y - .02, .29], [x + .006, y + .13, .29], [x - .004, y + .13, .29]]], .005, STEEL)
    rod(b, [x + .03, y - .04, -.9], [x + .03, y - .04, .2], .015, 8, WOOD); loft(b, [[[x + .01, y - .1, .12], [x + .05, y - .1, .12], [x + .05, y - .1, .22], [x + .01, y - .1, .22]], [[x + .015, y + .03, .14], [x + .045, y + .03, .14], [x + .045, y + .03, .2], [x + .015, y + .03, .2]]], .005, STEEL)
    rod(b, [x + .075, y - .1, -1.15], [x + .075, y - .1, .55], .012, 6, STEEL); roll(b, [x + .03, 1.245, .58], [x + .03, 1.245, 1.42], .075)
    for (const z of [-1, -.35, .3]) { box(b, x + .03, y + .1, z, .1, .016, .035, .004, STEEL); box(b, x + .085, y - .01, z, .012, .25, .035, .004, STEEL) }
  })
  lathe(b, place(1.64, 1.3, .36, PI / 2), [[0, 0], [.055, 0], [.055, 1.4], [.062, 1.4], [.062, 1.45], [0, 1.45]], 14, PAINT); for (const z of [.5, 1.05, 1.6]) lathe(b, place(1.64, 1.3, z, PI / 2), [[.056, 0], [.064, .002], [.064, .038], [.056, .04]], 14, STEEL)
  lathe(b, place(1.66, 1.26, 1.92, PI / 2), [[0, 0], [.05, .012], [.065, .04], [.065, .42], [.03, .47], [.03, .5], [0, .5]], 14, { ...PAINT, c: [.2, .018, .014], p: 0, r: .5 })
  // Towing cables along the deck edges, with an eye at each end.
  for (const s of [-1, 1]) {
    const path = []; for (let i = 0; i <= 84; i++) { const z = lerp(-1.72, 1.36, i / 84); path.push([s * (1.5 + .012 * Math.sin(i * .57 + s)), DECK + .018, z]) }
    tube(b, path, .0175, 4, ROPE, { twist: 22 })
    for (const [z, d] of [[-1.72, -1], [1.36, 1]]) { lathe(b, place(s * 1.5, DECK + .018, z, d * PI / 2), [[.018, -.02], [.027, .0], [.027, .1], [.02, .12]], 8, STEEL, { bevel: 0 }); const eye = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI * 2; eye.push([s * 1.5 + Math.sin(a) * .045, DECK + .02, z + d * (.165 - Math.cos(a) * .06)]) } tube(b, eye, .014, 6, STEEL) }
    for (const z of [-1.2, -.3, .6]) box(b, s * 1.5, DECK + .022, z, .075, .04, .03, .005)
  }
}

// ---- Turret. Origin: middle of the ring, y = 0 at RIG.ring ------------------------------------------------------------
const ROOF = .9
function turret(b) {
  const plan = (y, pts) => [...pts.map(([x, z]) => [x, y, z]), ...pts.slice().reverse().map(([x, z]) => [-x, y, z])]
  loft(b, [plan(.045, [[.4, -.98], [1.18, -.5], [1.2, .8], [1.05, 1.32]]), plan(.4, [[.4, -1.02], [1.3, -.5], [1.34, .9], [1.2, 1.36]]), plan(ROOF, [[.4, -.86], [1.2, -.36], [1.22, .9], [1.14, 1.36]])], .018)
  loft(b, [plan(.2, [[1.1, 1.34], [1.08, 2.22]]), plan(.36, [[1.26, 1.34], [1.24, 2.34]]), plan(ROOF - .012, [[1.14, 1.34], [1.12, 2.3]])], .018)
  lathe(b, place(0, -.012, 0), [[1.16, 0], [1.16, .03], [1.2, .06]], 36, PAINT)
  // Front armour: two arrow-shaped wedges each side. Corners of a section: lower back, lower tip, upper tip, upper back.
  const back = [[.415, .06, -1.12], [.415, .31, -2.32], [.415, .385, -2.34], [.415, ROOF - .012, -.93]]
  // A section moved outwards and back along the sweep of the front, so that every face stays flat.
  const moved = (x, sweep, from = back) => from.map(([x0, y, z], i) => [x[i] ?? x[0], y, z + ((x[i] ?? x[0]) - x0) * sweep])
  const inside = moved([.965], .62), middle = moved([.985], .62), outside = moved([1.4, 1.62, 1.62, 1.44], 1.12, middle)
  b.both(() => {
    const inner = loft(b, [back, inside], .018), outer = loft(b, [middle, outside], .018)
    const flanks = [[.06, .62], [.64, 1.3]].map(([z0, z1]) => loft(b, [z0, z1].map(z => [[1.2, .06, z], [1.52, .3, z], [1.6, .4, z], [1.6, .46, z], [1.34, ROOF - .012, z], [1.16, ROOF - .012, z]]), .016))
    const boxes = [[1.32, 1.8], [1.82, 2.3]].map(([z0, z1]) => loft(b, [z0, z1].map(z => [[1.16, .26, z], [1.42, .34, z], [1.45, .42, z], [1.3, ROOF - .03, z], [1.12, ROOF - .03, z]]), .014))
    const faces = [inner.side(0, 2), outer.side(0, 2)], tip = outer.end(1)
    if (!b.fine) return
    const upper = faces.map(f => plate(b, f, .05, .018, { extra: 2, bolts: .03 })); for (const m of [inner, outer]) plate(b, m.side(0, 0), .07, .014)
    decal(b, upper[1], ['flag', .47, .5, .2]); shrink(tip, .05).forEach(p => bolt(b, p, facing(tip), .016, .011))
    for (const [k, m] of flanks.entries()) {
      const f = m.side(0, 3), top = plate(b, f, .04, .016, { extra: 1, bolts: .028 }); plate(b, m.side(0, 1), .03, .01, { bolts: 0 })
      if (k === 0) decal(b, top, ['number', .5, .5, .27]); else { handle(b, mid(top[0], top[1], .3), mid(top[0], top[1], .7), facing(top), .04, .009); decal(b, top, ['warn', .5, .68, .05]) }
      for (const z of [.06, .54]) bolt(b, [1.25, ROOF - .01, m.end(0)[0][2] + z], [0, 1, 0], .02, .014)
    }
    for (const m of boxes) { const f = m.side(0, 2); plate(b, f, .03, .012, { bolts: 0 }); const g = shrink(f, .05), n = facing(f); for (const t of [.22, .78]) b.within(onto(add(mid(g[0], g[3], .1).map((v, i) => v + (mid(g[1], g[2], .1)[i] - v) * t), n, .012), n), () => box(b, 0, .006, 0, .035, .014, .035, .003, STEEL)) }
    smoke(b)
    // Lifting eyes, a cable duct along the roof edge, welds.
    for (const [x, z] of [[1.02, -.22], [1.0, 2.1]]) b.within(place(x, ROOF, z), () => { box(b, 0, .008, 0, .1, .016, .08, .004); handle(b, [-.03, .012, 0], [.03, .012, 0], [0, 1, 0], .065, .014) })
    tube(b, bend([[1.05, ROOF + .012, -.1], [1.05, ROOF + .012, .5], [1.02, ROOF + .012, .75], [1.02, ROOF + .012, 1.9]], .05), .011, 6, PAINT); for (const z of [.1, .45, 1, 1.35, 1.7]) box(b, z > .6 ? 1.02 : 1.05, ROOF + .01, z, .05, .022, .03, .004)
    weld(b, [[.42, ROOF, -.88], [1.18, ROOF, -.38], [1.2, ROOF, .88], [1.13, ROOF, 1.34]], [0, 1, 0], .007)
  })
  if (!b.fine) { box(b, .58, ROOF + .15, -.42, .4, .3, .5, 0); box(b, -.5, ROOF + .2, -.22, .3, .4, .3, 0); box(b, .3, ROOF + .4, 1, .26, .25, .5, 0); box(b, -.3, ROOF + .36, 1.06, .2, .26, .4, 0); box(b, 0, ROOF + .2, 1, .3, .4, .3, 0); box(b, 0, ROOF + .42, .4, .04, .04, 1.2, 0, GUNMETAL); box(b, 0, .5, 2.68, 2.5, .5, .6, 0, CANVAS); return }
  weld(b, [[-1.12, ROOF, 1.35], [1.12, ROOF, 1.35]], [0, 1, 0], .008)
  roof(b); sights(b); station(b, place(0, ROOF, 1.02)); basket(b)
}
function smoke(b) {
  // Two rows of four launchers on a bracket, fanned out.
  b.within(place(1.47, .5, 1.3), () => {
    loft(b, [[[-.1, -.16, -.16], [.05, -.16, -.13], [.05, -.16, .4], [-.1, -.16, .4]], [[-.16, .2, -.16], [-.02, .2, -.13], [-.02, .2, .4], [-.16, .2, .4]]], .01)
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) b.within(place(.03 - j * .05, -.07 + j * .17, -.08 + i * .135, 0, -.55 - i * .24), () => b.within(place(0, 0, 0, FWD[0] + .5), () => {
      lathe(b, place(), [[.044, -.02], [.044, .03], [.039, .034], [.039, .2], [.045, .205], [.045, .225], [.035, .226], [.034, .2, VOID], [0, .19]], 10, PAINT, { bevel: 0 })
    }))
  })
}
function roof(b) {
  // Commander's cupola: ring, lid, and eight periscopes looking all round.
  const [x, z] = [.5, .5]
  lathe(b, place(x, ROOF, z), [[.43, 0], [.43, .03], [.37, .05], [.35, .12], [.3, .125]], 36, PAINT)
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8; b.within(place(x + Math.sin(a) * .375, ROOF + .035, z - Math.cos(a) * .375, 0, -a), () => periscope(b, place(), .19, .1, .1)) }
  lathe(b, place(x, ROOF + .11, z), [[.285, 0], [.285, .035], [.24, .055], [.1, .068], [0, .07]], 32, PAINT); handle(b, [x - .08, ROOF + .17, z - .1], [x + .08, ROOF + .17, z - .1], [0, 1, 0], .035); hinge(b, [x - .12, ROOF + .15, z + .29], [x + .12, ROOF + .15, z + .29], .022)
  // Loader's hatch, flatter, with one turning periscope.
  const [u, w] = [-.52, .56]
  lathe(b, place(u, ROOF, w), [[.35, 0], [.35, .025], [.32, .035]], 32, PAINT); lathe(b, place(u, ROOF + .02, w), [[.3, 0], [.3, .035], [.27, .05], [0, .055]], 32, PAINT); handle(b, [u - .07, ROOF + .07, w - .14], [u + .07, ROOF + .07, w - .14], [0, 1, 0], .035); hinge(b, [u - .1, ROOF + .045, w + .32], [u + .1, ROOF + .045, w + .32], .02)
  disc(b, place(u - .16, ROOF, w - .44), .1, .02, 18, PAINT); periscope(b, place(u - .16, ROOF + .02, w - .44, 0, .2), .18, .11, .12)
  // Blow-out panels over the ammunition, ventilator, filler cap.
  b.both(() => { const f = [[.06, ROOF - .012, 2.22], [1, ROOF - .012, 2.22], [1, ROOF - .012, 1.46], [.06, ROOF - .012, 1.46]]; decal(b, plate(b, f, .01, .022, { extra: 3, bolts: .03, r: .011 }), ['step', .5, .12, .05]) })
  lathe(b, place(-.14, ROOF, .1), [[.17, 0], [.17, .02], [.155, .03], [.15, .055], [.09, .085], [0, .092]], 22, PAINT); disc(b, place(-.1, ROOF, -.48), .07, .025, 18, PAINT); disc(b, place(.1, ROOF, -.3), .035, .05, 10, PAINT)
  row(b, [-1.02, ROOF, -.05], [-1.02, ROOF, 1.25], 8, [0, 1, 0], .014, .009); row(b, [-.34, ROOF, -.72], [.34, ROOF, -.72], 6, [0, 1, 0], .016, .01)
  // Wind sensor on its mast, satellite antenna, warning receivers, antenna feet.
  rod(b, [.35, ROOF, 2.16], [.35, ROOF + .5, 2.16], .014, 8, PAINT); disc(b, place(.35, ROOF, 2.16), .05, .03, 12, PAINT); lathe(b, place(.35, ROOF + .48, 2.16), [[.03, 0], [.034, .02], [.034, .09], [.02, .11], [0, .112]], 12, PAINT); disc(b, place(-.4, ROOF, 2.16), .07, .05, 18, { ...PAINT, c: [.55, .55, .52], p: 0, r: .5 })
  b.both(() => {
    b.within(place(1.14, ROOF - .005, -.2, 0, -.6), () => { box(b, 0, .05, 0, .12, .09, .12, .01); lathe(b, place(0, .055, -.06, ...FWD), [[.03, 0], [.03, .012], [0, .014, GLASS]], 12, PAINT) })
    lathe(b, place(1.0, ROOF - .01, 2.18), [[.06, 0], [.06, .02], [.035, .03], [.03, .07], [.042, .075, RUBBER], [.03, .09], [.042, .105], [.03, .12], [.04, .135], [.024, .16], [.012, .2, GUNMETAL], [.008, .24], [0, .24]], 12, PAINT, { bevel: .002 })
  })
}
function sights(b) {
  // Gunner's sight: an armoured box with two windows, and doors folded open.
  b.within(place(.58, ROOF, -.4), () => {
    loft(b, [[[-.24, -.02, -.3], [.24, -.02, -.3], [.24, -.02, .28], [-.24, -.02, .28]], [[-.22, .27, -.27], [.22, .27, -.27], [.2, .25, .24], [-.2, .25, .24]]], .018)
    box(b, 0, .13, -.292, .4, .19, .03, .006, VOID); box(b, -.07, .13, -.305, .2, .15, .014, .004, GLASS); box(b, .125, .13, -.305, .11, .12, .014, .004, { ...GLASS, c: [.12, .05, .015] })
    for (const s of [-1, 1]) b.within(place(s * .225, .13, -.3, 0, s * -.5), () => box(b, s * .0, 0, -.09, .016, .2, .18, .005)); box(b, 0, .285, -.24, .46, .014, .14, .005)
    row(b, [-.19, .262, .2], [.19, .262, .2], 4, [0, 1, 0]); weld(b, [[-.24, 0, .285], [.24, 0, .285]], [0, .7, .7]); handle(b, [-.06, .262, .02], [.06, .262, .02], [0, 1, 0], .04)
  })
  // Commander's panoramic sight on a turning drum.
  b.within(place(-.52, ROOF, -.2), () => {
    lathe(b, place(), [[.24, -.01], [.24, .04], [.2, .055], [.2, .1], [.185, .11]], 34, PAINT); for (let i = 0; i < 10; i++) { const a = i / 5 * PI; bolt(b, [Math.cos(a) * .22, .05, Math.sin(a) * .22], [0, 1, 0], .012, .008) }
    lathe(b, place(), [[.18, .1], [.18, .15], [.172, .155], [.172, .4], [.15, .43], [0, .44]], 34, PAINT); b.within(place(0, 0, 0, 0, .18), () => {
      loft(b, [[[-.13, .15, -.2], [.13, .15, -.2], [.13, .15, -.05], [-.13, .15, -.05]], [[-.13, .41, -.2], [.13, .41, -.2], [.13, .41, -.05], [-.13, .41, -.05]]], .014); box(b, 0, .28, -.203, .2, .19, .012, .004, VOID); box(b, 0, .28, -.208, .175, .165, .012, .004, GLASS); box(b, 0, .405, -.235, .27, .016, .09, .005)
      disc(b, place(.1, .43, .04), .03, .03, 10, PAINT)
    })
  })
}
/** Remote weapon station with a heavy machine gun. */
function station(b, matrix) {
  b.within(matrix, () => {
    lathe(b, place(), [[.24, -.01], [.24, .035], [.19, .05], [.17, .13], [.19, .14], [.19, .17], [0, .172]], 30, PAINT); for (let i = 0; i < 8; i++) { const a = i / 4 * PI; bolt(b, [Math.cos(a) * .215, .042, Math.sin(a) * .215], [0, 1, 0]) }
    for (const s of [-1, 1]) slab(b, s * .125 - .016, s * .125 + .016, [[-.1, .16], [.16, .16], [.13, .4], [.06, .47], [-.03, .47], [-.08, .4]], .007)
    rod(b, [-.17, .4, .02], [.17, .4, .02], .035, 14)
    // The gun: receiver, cooling jacket, barrel, flash hider.
    box(b, 0, .41, .06, .11, .13, .5, .012, GUNMETAL); box(b, 0, .485, .02, .09, .03, .36, .006, GUNMETAL); box(b, 0, .4, .35, .07, .09, .1, .01, GUNMETAL); box(b, -.0, .33, -.02, .15, .05, .44, .008)
    lathe(b, place(0, .42, -.18, ...FWD), [[.036, 0], [.036, .24], [.03, .25], [.019, .26], [.018, .9], [.027, .91], [.03, 1.02], [.02, 1.03], [.012, 1.0, VOID], [0, .98]], 14, GUNMETAL); for (let i = 0; i < 4; i++) for (const a of [0, 1, 2, 3]) b.within(place(0, .42, -.22 - i * .055, 0, 0, a * PI / 2), () => box(b, .0345, 0, 0, .006, .022, .032, 0, VOID))
    // Ammunition on the left with its belt chute, optics and laser on the right.
    box(b, -.3, .36, .06, .2, .26, .4, .014); box(b, -.3, .5, .06, .21, .022, .41, .006); handle(b, [-.3, .51, -.02], [-.3, .51, .14], [0, 1, 0], .035); hinge(b, [-.405, .49, -.04], [-.405, .49, .16], .01); box(b, -.13, .44, .03, .16, .03, .1, .008, STEEL)
    loft(b, [[[.17, .27, -.26], [.43, .27, -.26], [.43, .27, .22], [.17, .27, .22]], [[.17, .52, -.28], [.43, .52, -.28], [.43, .5, .2], [.17, .5, .2]]], .014)
    for (const [x, y, r, m] of [[.245, .415, .058, GLASS], [.37, .445, .034, { ...GLASS, c: [.12, .05, .015] }], [.37, .34, .034, GLASS]]) lathe(b, place(x, y, -.26, ...FWD), [[r + .012, 0], [r + .012, .05], [r, .05], [r - .003, .03, m], [0, .034]], 18, PAINT)
    box(b, .3, .525, -.25, .28, .014, .14, .005); tube(b, bend([[.3, .3, .22], [.28, .22, .3], [.12, .1, .24], [.1, .02, .2]], .06), .012, 6, RUBBER)
  })
}
function basket(b) {
  // Stowage basket: a tube frame with bar sides, and the crew's luggage in it.
  const X = 1.3, z0 = 2.34, z1 = 2.98, bar = .0125, corners = y => bend([[-X + .03, y, z0], [-X, y, z1], [X, y, z1], [X - .03, y, z0]], .07, 3)
  for (const [y, r] of [[.24, .016], [.38, bar * .8], [.52, bar * .8], [.66, .016]]) tube(b, corners(y), r, 6)
  for (const x of [-1.3, -.87, -.43, 0, .43, .87, 1.3]) { tube(b, [[x, .24, z1], [x, .66, z1]], bar, 6); tube(b, [[x * .99, .24, z0], [x, .24, z1]], bar, 6) }
  for (const s of [-1, 1]) for (const z of [2.52, 2.74]) tube(b, [[s * (X - .012), .24, z], [s * (X - .012), .66, z]], bar, 6)
  for (let i = 0; i < 9; i++) box(b, 0, .235, z0 + .05 + i * .07, 2.5, .008, .022, 0)
  bag(b, place(-.98, .25, 2.64, 0, .1), .54, .42, .5, OLIVE, 1); bag(b, place(-.42, .25, 2.62, 0, -.07), .5, .36, .48, KHAKI, 2); bag(b, place(.13, .25, 2.66, 0, .05), .5, .44, .46, { ...OLIVE, c: [.11, .1, .07] }, 3)
  jerrycan(b, place(.53, .25, 2.6, 0, PI / 2)); jerrycan(b, place(.72, .25, 2.6, 0, PI / 2), { ...KHAKI, r: .6 }); box(b, 1.04, .36, 2.52, .38, .22, .26, .01, OLIVE); box(b, 1.04, .475, 2.52, .39, .03, .27, .006, OLIVE); bag(b, place(1.05, .25, 2.82, 0, .05), .42, .28, .24, KHAKI, 5)
  roll(b, [-.72, .69, 2.56], [.5, .7, 2.6], .085); bag(b, place(1.03, .485, 2.56, 0, .2), .36, .17, .3, CANVAS, 8); bag(b, place(-1.02, .64, 2.64, 0, -.25), .4, .15, .32, CANVAS, 9)
  // The rack's mounting, and a marking on the back of the bustle.
  for (const x of [-.9, 0, .9]) box(b, x, .3, 2.33, .09, .1, .04, .008)
}

// ---- Gun. Origin: trunnion, points to -z ------------------------------------------------------------------------------
function mantlet(b) {
  lathe(b, place(-.375, 0, 0, ...AX), [[0, 0], [.34, 0], [.34, .75], [0, .75]], 32, PAINT, { bevel: .01 })
  const ring = (z, x, lo, hi, c) => [[-x + c, lo, z], [x - c, lo, z], [x, lo + c, z], [x, hi - c, z], [x - c, hi, z], [-x + c, hi, z], [-x, hi - c, z], [-x, lo + c, z]]
  const block = loft(b, [ring(-.05, .375, -.32, .33, .03), ring(-.66, .365, -.285, .31, .06), ring(-.98, .225, -.18, .2, .06)], .012)
  if (!b.fine) return
  plate(b, block.side(0, 4), .035, .016, { extra: 1, bolts: .03 })
  // Weather cover over the root of the barrel, and ports for the coaxial gun and the second sight.
  lathe(b, place(0, 0, -.96, ...FWD), [[.2, 0], [.205, .03, CANVAS], [.19, .06], [.2, .1], [.18, .14], [.185, .18], [.165, .22], [.168, .26], [.15, .3], [.15, .33, STEEL], [.128, .335]], 30, PAINT, { bevel: .003 })
  lathe(b, place(.285, .02, -.74, FWD[0], -.3), [[.04, 0], [.04, .05], [.022, .052], [.02, -.02, VOID], [0, -.02]], 14, PAINT); lathe(b, place(-.285, .06, -.74, FWD[0], .3), [[.05, 0], [.05, .045], [.036, .047], [.034, .02, GLASS], [0, .022]], 16, PAINT)
  for (let i = 0; i < 10; i++) { const a = i / 5 * PI; bolt(b, [Math.cos(a) * .172, Math.sin(a) * .155 + .01, -.985], [0, 0, -1], .013, .01) }
  b.both(() => { weld(b, [[.36, -.24, -.665], [.36, .25, -.665]], [.8, 0, -.6]); handle(b, [.2, .315, -.2], [.2, .315, -.34], [0, 1, 0], .05, .012) })
}
function barrel(b) {
  const end = RIG.muzzle, seg = 26, strap = .012, R = [[1.0, .112], [1.9, .11], [2.8, .106], [3.66, .101], [4.5, .096], [5.3, .091]], clamps = []
  const p = [[.0, .9], [.118, .9], [.118, 1.0]]
  // Thermal sleeve in sections, each ending in a strap; the bore evacuator sits between the second and the third.
  for (let i = 0; i < R.length - 1; i++) {
    const [a, r] = R[i], [c] = R[i + 1]
    if (i === 2) p.push([r, a + .03], [.15, a + .12], [.156, a + .16], [.156, c - .2], [.15, c - .15], [R[3][1], c - .04])
    else { p.push([r, a + .02], [r - .002, c - .02]); clamps.push(c - .05) }
  }
  p.push([.084, 5.32], [.083, end - .1], [.088, end - .095], [.088, end], [.062, end], [.06, end - .04, VOID], [.058, end - .55], [0, end - .55])
  lathe(b, place(0, 0, 0, ...FWD), p, seg, PAINT, { bevel: .004 })
  if (!b.fine) return
  for (const a of [1.05, ...clamps, 2.84, 3.68]) {
    const r = lerp(.112, .09, (a - 1) / 4.3) + strap * .6
    lathe(b, place(0, 0, -a, ...FWD), [[r - strap, -.024], [r, -.018], [r, .018], [r - strap, .024]], seg, PAINT, { bevel: 0 }); b.within(place(0, 0, -a, 0, 0, .5), () => { box(b, r + .012, 0, 0, .034, .03, .036, .004); bolt(b, [r + .012, .015, 0], [0, 1, 0], .009, .01, STEEL) })
  }
  for (const a of [2.96, 3.48]) for (let i = 0; i < 8; i++) { const t = i / 4 * PI; bolt(b, [Math.cos(t) * .153, Math.sin(t) * .153, -a], [Math.cos(t), Math.sin(t), 0], .01, .006) }
  // Muzzle reference: a small armoured mirror on top of the muzzle.
  loft(b, [[[-.032, .078, -end + .03], [.032, .078, -end + .03], [.032, .078, -end + .19], [-.032, .078, -end + .19]], [[-.028, .14, -end + .05], [.028, .14, -end + .05], [.028, .13, -end + .18], [-.028, .13, -end + .18]]], .006); box(b, 0, .115, -end + .187, .036, .03, .006, .002, GLASS)
}

// ---- Running gear -----------------------------------------------------------------------------------------------------
/** One link: z along the track, +y away from the wheels, the pins at both ends. */
function link(b, w = .6) {
  const x = w / 2 - .03
  box(b, 0, -.008, 0, x * 2, .04, .148, 0, TRACK)
  for (const s of [-1, 1]) {
    box(b, s * x * .53, .032, 0, x * .92, .036, .112, .009, RUBBER, { under: false, top: [.96, .9] })
    box(b, s * x, 0, .085, .056, .05, .098, 0, TRACK, { under: false })
  }
  box(b, 0, .002, .085, .05, .046, .09, 0, TRACK, { under: false })
  loft(b, [[[-.034, -.027, -.05], [.034, -.027, -.05], [.034, -.027, .05], [-.034, -.027, .05]], [[-.016, -.1, -.022], [.016, -.1, -.022], [.016, -.1, .022], [-.016, -.1, .022]]], 0, STEEL, { ends: [false, true] })
}
/** Wheels turn round x; their outer side is +x. */
function roadWheel(b) {
  const r = RIG.hub - .08, seg = 24
  lathe(b, place(0, 0, 0, ...AX), [[r - .065, .09, RUBBER], [r - .006, .092], [r, .104], [r, .212], [r - .006, .222], [r - .062, .228, PAINT], [r - .085, .226], [r - .1, .19], [r - .165, .15], [.13, .165], [.12, .21], [.088, .222], [.083, .25], [0, .258]], seg, PAINT, { bevel: 0 })
  lathe(b, place(0, 0, 0, ...AX), [[.1, -.228], [r - .062, -.228, RUBBER], [r, -.216], [r, -.104], [r - .065, -.09, PAINT], [.1, -.075]], 18, PAINT, { bevel: 0 })
  for (let i = 0; i < 8; i++) { const a = i / 4 * PI, q = .158; bolt(b, [.158, Math.cos(a) * q, Math.sin(a) * q], [1, 0, 0], .0125, .012, STEEL) }
}
const TEETH = 12
function sprocket(b) {
  const p = PI * 2 / TEETH, R = .325, outline = []
  for (let i = 0; i < TEETH; i++) for (const [t, r] of [[-.31, R - .045], [-.13, R + .022], [.13, R + .022], [.31, R - .045]]) { const a = (i + t) * p; outline.push([Math.sin(a) * r, Math.cos(a) * r]) }
  for (const x of [-.225, .225]) { slab(b, x - .018, x + .018, outline.map(([y, z]) => [z, y]), 0, STEEL); if (x > 0) for (let i = 0; i < TEETH; i++) { const a = (i + .5) * p; bolt(b, [x + Math.sign(x) * .018, Math.sin(a) * .235, Math.cos(a) * .235], [Math.sign(x), 0, 0], .014, .012, STEEL) } }
  lathe(b, place(0, 0, 0, ...AX), [[.19, -.24], [.2, -.2], [.2, .2], [.2, .25], [.17, .285], [.12, .29], [.11, .315], [0, .32]], 20, PAINT, { bevel: 0 })
}
function idler(b) {
  for (const s of [-1, 1]) lathe(b, place(s < 0 ? -.33 : 0, 0, 0, ...AX), [[.09, .09], [.29, .09, STEEL], [.3, .1], [.3, .23], [.29, .24, PAINT], [.26, .24], [.245, .2], [.12, .185], [.11, .23], [.09, .25], [0, .255]], s < 0 ? 12 : 24, PAINT, { bevel: 0 })
  if (b.fine) for (let i = 0; i < 6; i++) { const a = i / 3 * PI; b.within(place(.2, 0, 0, a), () => box(b, .0, .18, 0, .05, .13, .022, .006)); bolt(b, [.235, Math.cos(a) * .1, Math.sin(a) * .1], [1, 0, 0], .01, .01, STEEL) }
}
/** The way of a track round its wheels, seen from the side: [z, y] by distance, moving backwards along the ground. */
export function createBelt() {
  const h = RIG.hub, r = h - .05, line = [[RIG.hubs[0], h, r], [RIG.hubs.at(-1), h, r], [3.05, .745, .325], [-3.1, .71, .33]], sprocketAt = 2, points = []
  const normals = line.map(([z, y, q], i) => { const [z2, y2, q2] = line[(i + 1) % line.length], L = Math.hypot(z2 - z, y2 - y), u = [(z2 - z) / L, (y2 - y) / L], s = (q - q2) / L, c = Math.sqrt(1 - s * s); return [u[1] * c + u[0] * s, -u[0] * c + u[1] * s] })
  line.forEach(([z, y, q], i) => {
    const a = Math.atan2(normals[(i + 3) % 4][1], normals[(i + 3) % 4][0]); let c = Math.atan2(normals[i][1], normals[i][0]); while (c < a) c += PI * 2
    const steps = Math.max(2, Math.ceil((c - a) / .05)); for (let k = 0; k <= steps; k++) { const t = lerp(a, c, k / steps); points.push([z + Math.cos(t) * q, y + Math.sin(t) * q]) }
    if (i === 2) { const [p, n] = [points.at(-1), line[3]], e = [n[0] + normals[2][0] * n[2], n[1] + normals[2][1] * n[2]]; for (let k = 1; k < 48; k++) points.push([lerp(p[0], e[0], k / 48), lerp(p[1], e[1], k / 48) - .022 * Math.abs(Math.sin(k / 48 * PI * 4))]) } // The upper run sags between the rollers.
  })
  const at = [0]; for (let i = 1; i <= points.length; i++) { const a = points[i - 1], c = points[i % points.length]; at.push(at[i - 1] + Math.hypot(c[0] - a[0], c[1] - a[1])) }
  const length = at.at(-1), count = Math.round(length / RIG.pitch), N = 2048, table = new Float32Array((N + 1) * 2)
  for (let k = 0, i = 0; k <= N; k++) { const s = Math.min(length, k / N * length); while (i < points.length - 1 && at[i + 1] < s) i++; const t = (s - at[i]) / Math.max(1e-9, at[i + 1] - at[i]), a = points[i], c = points[(i + 1) % points.length]; table[k * 2] = lerp(a[0], c[0], t); table[k * 2 + 1] = lerp(a[1], c[1], t) }
  const point = (s, out) => { const f = ((s / length) % 1 + 1) % 1 * N, k = Math.floor(f), t = f - k; out[0] = lerp(table[k * 2], table[k * 2 + 2], t); out[1] = lerp(table[k * 2 + 1], table[k * 2 + 3], t); return out }
  // Angle of a link that lies on the sprocket while the track has not moved: a tooth has to meet it there.
  let tooth = 0; const p = [0, 0], [sz, sy] = line[sprocketAt]
  for (let i = 0; i < count; i++) { point(i * length / count, p); if (p[0] > sz + .2) { tooth = Math.atan2(p[1] - sy, p[0] - sz); break } }
  return { length, count, pitch: length / count, point, tooth, radius: .325, sprocket: line[2], idler: line[3], points }
}

// ---- Shading ----------------------------------------------------------------------------------------------------------
/** How open each spot round a part is, on a coarse grid: contact shadow without extra vertices, and the places where dirt gathers. */
function openness(batches, min, max, cell, block) {
  const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / cell)), [nx, ny, nz] = n, full = new Uint8Array(nx * ny * nz), near = new Uint8Array(full.length), out = new Uint8Array(full.length).fill(255), at = (x, y, z) => x + nx * (y + ny * z)
  const mark = (x, y, z) => { const i = Math.floor((x - min[0]) / cell), j = Math.floor((y - min[1]) / cell), k = Math.floor((z - min[2]) / cell); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) full[at(i, j, k)] = 1 }
  for (const b of batches) for (let t = 0; t < b.i.length; t += 3) {
    const [a, c, d] = [b.i[t] * 3, b.i[t + 1] * 3, b.i[t + 2] * 3], P = b.p, side = Math.max(Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]), Math.hypot(P[a] - P[d], P[a + 1] - P[d + 1], P[a + 2] - P[d + 2]), Math.hypot(P[c] - P[d], P[c + 1] - P[d + 1], P[c + 2] - P[d + 2])), s = Math.max(1, Math.ceil(side / cell / .7))
    for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, w = 1 - u - v; mark(P[a] * w + P[c] * u + P[d] * v, P[a + 1] * w + P[c + 1] * u + P[d + 1] * v, P[a + 2] * w + P[c + 2] * u + P[d + 2] * v) }
  }
  if (block) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (block(min[0] + (i + .5) * cell, min[1] + (j + .5) * cell, min[2] + (k + .5) * cell)) full[at(i, j, k)] = 1
  const ways = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) ways.push([x, y, z])
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (full[at(x, y, z)]) for (let k = Math.max(0, z - 2); k <= Math.min(nz - 1, z + 2); k++) for (let j = Math.max(0, y - 2); j <= Math.min(ny - 1, y + 2); j++) near.fill(1, at(Math.max(0, x - 2), j, k), at(Math.min(nx - 1, x + 2), j, k) + 1)
  const reach = 8
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const c = at(x, y, z); if (!near[c] || full[c]) continue
    let open = 0
    for (const [dx, dy, dz] of ways) {
      let i = x, j = y, k = z, s = 1, seen = 1
      for (; s <= reach; s++) { i += dx; j += dy; k += dz; if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break; if (full[at(i, j, k)]) { seen = (s - 1) / reach * .8; break } }
      open += seen
    }
    out[c] = clamp((open / 26 - .1) / .54, 0, 1) * 255
  }
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (full[at(x, y, z)]) { // Inside walls: take over what lies next to them.
    let sum = 0, many = 0
    for (const [dx, dy, dz] of ways) { const i = x + dx, j = y + dy, k = z + dz; if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && !full[at(i, j, k)]) { sum += out[at(i, j, k)]; many++ } }
    out[at(x, y, z)] = many ? sum / many : 90
  }
  const texture = new THREE.Data3DTexture(out, nx, ny, nz); texture.format = THREE.RedFormat; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.unpackAlignment = 1; texture.needsUpdate = true
  return { texture, min: new THREE.Vector3(...min), size: new THREE.Vector3(...n).multiplyScalar(cell) }
}
function noiseBlock() {
  const n = 32, random = seeded(4711), data = new Uint8Array(n * n * n * 4); for (let i = 0; i < data.length; i++) data[i] = random() * 256
  const texture = new THREE.Data3DTexture(data, n, n, n); texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true
  return texture
}
/** Markings of the invented country: flag, number, and the small print. */
function markings(ink) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 512
  const text = ([x, y, w, h], words, font, fill = ink) => { g.fillStyle = fill; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, x + w / 2, y + h / 2 + 4, w - 8) }
  const [fx, fy, fw, fh] = MARKS.flag; ['#1d3a6e', '#f4f1e8', '#c89b3c'].forEach((c, i) => { g.fillStyle = c; g.fillRect(fx + 6 + i * (fw - 12) / 3, fy + 6, (fw - 12) / 3 + .5, fh - 12) })
  text(MARKS.number, '01', '900 210px "Arial Black", Impact, sans-serif'); const [nx, ny, nw, nh] = MARKS.number
  g.globalCompositeOperation = 'destination-out'; for (const k of [.265, .735]) g.fillRect(nx + nw * k - 5, ny, 10, nh); g.globalCompositeOperation = 'source-over' // Bridges of the stencil.
  text(MARKS.serial, 'FA 01-0427', '800 66px "Arial Narrow", Arial, sans-serif'); text(MARKS.step, 'NO STEP', '800 46px "Arial Narrow", Arial, sans-serif'); text(MARKS.lift, 'LIFT', '800 54px Arial, sans-serif')
  text([8, 312, 420, 50], 'CAUTION  LASER', '800 42px "Arial Narrow", Arial, sans-serif'); text([8, 360, 420, 50], 'DO NOT LOOK INTO SIGHT', '700 30px "Arial Narrow", Arial, sans-serif')
  const [cx, cy, cw] = MARKS.class; g.fillStyle = '#c8a02c'; g.beginPath(); g.arc(cx + cw / 2, cy + cw / 2, cw / 2 - 8, 0, 7); g.fill(); text([cx, cy, cw, cw], '60', '800 104px Arial, sans-serif', '#15130f')
  const [vx, vy, vw, vh] = MARKS.chevron; g.strokeStyle = ink; g.lineWidth = 30; g.beginPath(); g.moveTo(vx + 20, vy + vh - 30); g.lineTo(vx + vw / 2, vy + 30); g.lineTo(vx + vw - 20, vy + vh - 30); g.stroke()
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  return texture
}

const VERTEX_HEAD = /* glsl */`
attribute vec3 aTone; attribute vec4 aSurf; attribute vec2 aDecal;
varying vec3 vSpot, vFace, vHull, vTone; varying vec4 vSurf; varying vec2 vMark;
#include <common>`
const VERTEX = /* glsl */`
#include <begin_vertex>
vTone = aTone * aTone; vSurf = aSurf; vMark = aDecal; vFace = normal; vSpot = position; vHull = position + normal * .085;
#ifdef USE_INSTANCING
  vHull = (instanceMatrix * vec4(position, 1.)).xyz + mat3(instanceMatrix) * normal * .05; vSpot += float(gl_InstanceID) * vec3(3.7, 1.9, 5.3);
#endif`
const FRAGMENT_HEAD = /* glsl */`
#include <common>
uniform sampler3D uNoise, uOpen; uniform sampler2D uMarks;
uniform vec3 uCoatA, uCoatB, uCoatC, uDust, uMud, uOpenMin, uOpenSize, uShift; uniform float uFinish, uBase, uWet;
varying vec3 vSpot, vFace, vHull, vTone; varying vec4 vSurf; varying vec2 vMark;
vec4 cloud(vec3 p) { vec3 i = floor(p), f = fract(p); return texture(uNoise, (i + f * f * (3. - 2. * f) + .5) / 32.); }
float tankOpen = 1., tankRough = .7, tankMetal = 0., tankHigh = 0.;`
const COLOUR = /* glsl */`
#include <color_fragment>
{
  vec3 p = vSpot, up = normalize(vFace); float px = length(fwidth(p)), h = vHull.y + uBase, painted = vSurf.z, edge = vSurf.w, glass = step(vSurf.x, .09), hollow = glass * step(.065, vSurf.x);
  // Each octave is turned and bent by the one before it, otherwise the lattice shows as little squares.
  const mat3 turn = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6); vec3 t = turn * p;
  vec4 b = cloud(t * 2.3 + 3.1), c = mix(vec4(.5), cloud(p * 9. + b.xyz * 2.6), smoothstep(.16, .04, px)), d = mix(vec4(.5), cloud(t * 39. + c.xyz * 2.4), smoothstep(.035, .008, px)), e = mix(vec4(.5), cloud(p * 173. + d.xyz), smoothstep(.0085, .002, px));
  tankOpen = texture(uOpen, (vHull + uShift - uOpenMin) / uOpenSize).r;
  // Camouflage: large bent patches with a hard edge; whitewash instead wears off where hands and boots go.
  vec3 q = p * vec3(.8, 1., .8) + (b.xyz - .5) * .75; vec4 a = cloud(q * 1.25 + 9.7); float soft = .012 + px * 2.;
  float f1 = a.x * .72 + b.w * .28, f2 = a.y * .74 + b.x * .26;
  vec3 coat = uCoatA; float rubbed = 0.;
  if (uFinish < .5) { coat = mix(coat, uCoatB, smoothstep(.53, .6, f1) * .75); coat = mix(coat, uCoatC, smoothstep(.64, .68, f2) * .55); }
  else if (uFinish < 1.5) { coat = mix(coat, uCoatB, smoothstep(-soft, soft, f1 - .535)); coat = mix(coat, uCoatC, smoothstep(-soft, soft, f2 - .6)); }
  else { rubbed = smoothstep(.5, .62, edge * .2 + c.x * .42 + b.y * .36 + d.x * .14 - .06 * up.y); coat = mix(mix(coat, uCoatB, smoothstep(.4, .7, f1)), uCoatC, rubbed * .9); }
  vec3 colour = mix(vTone, coat * vTone.r * 2., painted);
  float mark = 0.;
  if (vMark.x >= 0.) { vec4 m = texture2D(uMarks, vMark); mark = m.a * smoothstep(.12, .24, c.w * .55 + d.y * .45); colour = mix(colour, m.rgb, mark * .95); }
  tankRough = mix(vSurf.x, .8, hollow); tankMetal = vSurf.y;
  // Uneven tone: sun on top, rain streaks down the sides, grime in corners.
  float wall = 1. - abs(up.y), streak = mix(.5, cloud(vec3(p.x * 19., p.y * 1.3, p.z * 19.)).z, smoothstep(.06, .01, px));
  colour *= 1. + ((b.y - .5) * .22 + (c.y - .5) * .12 + (d.w - .5) * .1 + up.y * .05) * (1. - glass);
  colour *= 1. - .34 * wall * smoothstep(.62, .9, streak) * painted;
  float corner = (1. - smoothstep(.25, .95, tankOpen)) * (1. - glass); colour *= 1. - corner * .42 * (.6 + .8 * c.z);
  tankRough += ((b.z - .5) * .16 + (d.z - .5) * .14) * (1. - glass);
  // Edges: paint knocked off to the primer, bare steel in the middle of it.
  float knock = edge * .46 + c.y * .3 + d.x * .2 + b.w * .14, worn = smoothstep(.74, .78, knock) * painted, bare = smoothstep(.8, .86, knock) * painted;
  float chips = smoothstep(.765, .795, d.x * .56 + c.w * .28 + b.z * .16) * painted; worn = max(worn, chips * .85); bare = max(bare, chips * .25);
  colour = mix(colour, vec3(.075, .062, .052), worn * .8); colour = mix(colour, vec3(.34, .32, .3), bare * .75); tankMetal = mix(tankMetal, .8, bare); tankRough = mix(tankRough, .42, bare);
  if (painted < .5) { float polish = edge * smoothstep(.35, .7, c.y * .5 + d.x * .5) * vSurf.y; colour = mix(colour, vec3(.27, .26, .25), polish * .7); tankRough = mix(tankRough, .4, polish * .7); }
  // Dust lies on top and in corners. Mud climbs from below, in splashes.
  float snow = step(1.5, uFinish), dust = smoothstep(.1, .95, up.y) * (.2 + .5 * smoothstep(.3, .75, b.x * .6 + c.z * .4)) + corner * .34 + wall * smoothstep(.6, .85, streak) * .1;
  dust += smoothstep(1.35, .55, h) * .3 * painted; dust = clamp(dust * mix(1., .8, snow) * mix(.62, 1., painted) * (1. - glass * .92), 0., .9); dust *= (.8 + .4 * d.y) * (1. - mark * .65);
  colour = mix(colour, uDust * (.9 + .2 * c.x), dust * .72); tankRough = mix(tankRough, .95, dust); tankMetal *= 1. - dust * .85;
  float splash = smoothstep(1.22, .3, h) * mix(.34, .7, painted) + (1. - painted) * corner * .12 + (b.y - .5) * .5 + (c.x - .5) * .34 + (d.w - .5) * .22 + corner * .1, mud = smoothstep(.42, .62, splash) * (1. - glass) * (1. - edge * (1. - painted) * .75);
  float drops = smoothstep(.72, .78, d.y * .55 + c.z * .45) * smoothstep(1.55, .7, h) * .8; mud = max(mud, drops * (1. - glass));
  colour = mix(colour, uMud * (.55 + .5 * c.y + .25 * d.x), mud * .88); tankRough = mix(tankRough, .93, mud); tankMetal *= 1. - mud * .95;
  float soaked = uWet * (.55 + .45 * max(up.y, 0.)); colour *= 1. - soaked * .42 * step(.3, tankRough); tankRough = mix(tankRough, .16 + .2 * mud, soaked * .85);
  diffuseColor.rgb = colour;
  // Height of the surface in metres: cast and anti-slip grain, chips, and mud lying on top.
  tankHigh = ((e.x - .5) * .0011 * (1. + 1.6 * smoothstep(.8, 1., up.y)) + (d.z - .5) * .0013 + (c.w - .5) * .0016) * (1. - glass) - worn * .0006 + mud * (.0012 + .004 * d.x) + dust * d.y * .0006;
}`
const BUMP = /* glsl */`
#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(tankHigh) * r1 + dFdy(tankHigh) * r2));
}`
const SHADE = /* glsl */`
#include <aomap_fragment>
{ float open = .16 + .84 * tankOpen; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= .6 + .4 * tankOpen; reflectedLight.directSpecular *= .4 + .6 * tankOpen; }`

function coatMaterial(shared, open, shift, base) {
  const material = new THREE.MeshStandardMaterial({ name: 'tank', color: 0xffffff })
  const own = { uOpen: { value: open.texture }, uOpenMin: { value: open.min }, uOpenSize: { value: open.size }, uShift: { value: new THREE.Vector3(...shift) }, uBase: { value: base } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, own)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_HEAD).replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(tankRough, .04, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(tankMetal, 0., 1.);')
      .replace('#include <normal_fragment_maps>', BUMP).replace('#include <aomap_fragment>', SHADE)
  }
  material.customProgramCacheKey = () => 'tank'
  return material
}

// ---- Assembly ---------------------------------------------------------------------------------------------------------
let parts = null, users = 0
/** Geometry is built once and shared by all tanks. */
function build() {
  if (parts) return parts
  const make = (draw, fine = true, seed = 7) => { const b = new Batch(fine, seed); draw(b); return b }, belt = createBelt()
  const H = make(hull), T = make(turret, true, 11), M = make(mantlet, true, 13), B = make(barrel, true, 17)
  const trunnion = place(...RIG.trunnion)
  const low = make(b => {
    hull(b)
    b.both(() => { for (const z of RIG.hubs) { disc(b, place(RIG.line - .2, RIG.hub, z, ...AX), .35, .42, 26, RUBBER); disc(b, place(RIG.line + .2, RIG.hub, z, ...AX), .24, .03, 22, PAINT) } const pts = belt.points.filter((_, i) => i % 7 === 0), at = d => pts.map(([z, y]) => { const a = Math.atan2(y - .55, z); return [z + Math.cos(a) * d, Math.max(.01, y + Math.sin(a) * d)] }); slab(b, 1.13, 1.71, at(.02), 0, TRACK) })
  }, false), lowTop = make(b => { turret(b); b.within(trunnion, () => { mantlet(b); barrel(b) }) }, false)
  const within = (b, m) => { const c = new Batch(); c.m = m; b.p.forEach((_, i) => { if (i % 3 === 0) c.vertex([b.p[i], b.p[i + 1], b.p[i + 2]], [0, 1, 0], PAINT) }); c.i = b.i; return c }
  // In the hull's grid the turret is a plain disc, because it turns.
  const openHull = openness([H], [-2.1, -.1, -4.2], [2.1, 1.95, 4.2], .085, (x, y, z) => y > 1.58 && y < 1.7 && Math.hypot(x, z - RIG.ring[2]) < 1.3 || y < 0), openTop = openness([T, within(M, trunnion)], [-2, -.3, -2.9], [2, 1.9, 3.3], .085, (x, y) => y < -.05)
  const lens = (draw, mat = PAINT) => { const b = make(c => c.both(() => draw(c, mat))), g = b.geometry(); g.deleteAttribute('aTone'); g.deleteAttribute('aSurf'); g.deleteAttribute('aDecal'); return g }
  const head = lens(b => { for (const x of [-.11, .07]) lathe(b, place(1.4 + x, 1.265, -3.4, ...FWD), [[.06, .03], [.05, .05], [.025, .058], [0, .06]], 20, PAINT, { bevel: 0 }) })
  const tail = lens(b => { for (const x of [-.075, .035]) lathe(b, place(1.33 + x, 1.3, 3.76, PI / 2), [[.039, .01], [.03, .022], [0, .026]], 16, PAINT, { bevel: 0 }) })
  const whip = make(b => { for (const s of [-1, 1]) lathe(b, place(s, ROOF + .2, 2.18), Array.from({ length: 13 }, (_, i) => [lerp(.0085, .003, i / 12), i / 12 * (s > 0 ? 2.5 : 2.1)]), 6, GUNMETAL, { bevel: 0 }) }).geometry()
  for (const name of ['aTone', 'aSurf', 'aDecal']) whip.deleteAttribute(name)
  parts = {
    belt, openHull, openTop, noise: noiseBlock(), hull: H.geometry(), turret: T.geometry(), mantlet: M.geometry(), barrel: B.geometry(), link: make(b => link(b)).geometry(), wheel: make(roadWheel).geometry(), sprocket: make(sprocket).geometry(), idler: make(idler).geometry(),
    low: low.geometry(), lowTop: lowTop.geometry(), head, tail, whip,
  }
  return parts
}

/** Contract Group. userData: dims, paint (paint.color.set(colour of a finish) changes the finish), headLights, brakeLights, seat, door,
 *  turret, gun, muzzle (Object3D at the mouth of the barrel, looks along -z), pose(body), setFinish(i), setNight(0..1), setWet(0..1), dispose(). */
export function createTankModel({ finish = 0 } = {}) {
  const P = build(), group = new THREE.Group(), colour = () => ({ value: new THREE.Color() }), owned = []
  users++
  const shared = { uNoise: { value: P.noise }, uMarks: { value: null }, uCoatA: colour(), uCoatB: colour(), uCoatC: colour(), uDust: colour(), uMud: colour(), uFinish: { value: 0 }, uWet: { value: 0 } }, own = item => { owned.push(item); return item }
  const [rx, ry, rz] = RIG.ring, [, ty, tz] = RIG.trunnion
  const skin = { hull: own(coatMaterial(shared, P.openHull, [0, 0, 0], 0)), turret: own(coatMaterial(shared, P.openTop, [0, 0, 0], ry)), gun: own(coatMaterial(shared, P.openTop, [0, ty, tz], ry + ty)) }
  const headLights = own(new THREE.MeshStandardMaterial({ name: 'head', color: 0xe8eef2, emissive: 0xe6f0ff, emissiveIntensity: .15, roughness: .34 })), brakeLights = own(new THREE.MeshStandardMaterial({ name: 'brake', color: 0x7c0a12, emissive: 0xff0a12, emissiveIntensity: .9, roughness: .2 }))
  const sway = { value: new THREE.Vector2() }, wire = own(new THREE.MeshStandardMaterial({ name: 'antenna', color: 0x15171a, roughness: .5, metalness: .3 }))
  wire.onBeforeCompile = shader => { shader.uniforms.uSway = sway; shader.vertexShader = shader.vertexShader.replace('#include <common>', 'uniform vec2 uSway;\n#include <common>').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float t = max(0., position.y - ${(ROOF + .2).toFixed(2)}); transformed.xz += uSway * t * t; transformed.y -= dot(uSway, uSway) * t * t * t * .6; }`) }
  const mesh = (parent, geometry, material, name, cast = true) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m }

  const lod = new THREE.LOD(), near = new THREE.Group(), far = new THREE.Group(), turret_ = new THREE.Group(), gun = new THREE.Group(), slide = new THREE.Group(), muzzle = new THREE.Object3D(), farTop = new THREE.Group()
  near.name = 'tank'; far.name = 'tank, far'; turret_.name = 'turret'; gun.name = 'gun'
  lod.addLevel(near, 0); lod.addLevel(far, 120, .05); group.add(lod)
  turret_.position.set(rx, ry, rz); farTop.position.copy(turret_.position); gun.position.set(0, ty, tz); muzzle.position.z = -RIG.muzzle
  near.add(turret_); turret_.add(gun); gun.add(slide, muzzle); far.add(farTop)
  mesh(near, P.hull, skin.hull, 'hull'); mesh(turret_, P.turret, skin.turret, 'turret body'); mesh(gun, P.mantlet, skin.gun, 'mantlet'); mesh(slide, P.barrel, skin.gun, 'barrel')
  mesh(near, P.head, headLights, 'head lights', false); mesh(near, P.tail, brakeLights, 'tail lights', false); mesh(turret_, P.whip, wire, 'antennas', false).frustumCulled = false
  mesh(far, P.low, skin.hull, 'hull, far'); mesh(farTop, P.lowTop, skin.turret, 'turret, far')
  const many = (geometry, count, name, cast = true) => { const m = new THREE.InstancedMesh(geometry, skin.hull, count); m.name = name; m.castShadow = cast; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .6, 0), 4.2); near.add(m); own(m); return m }
  const { belt } = P, n = RIG.hubs.length, links = many(P.link, belt.count * 2, 'track links'), wheels = many(P.wheel, n * 2, 'road wheels'), sprockets = many(P.sprocket, 2, 'sprockets', false), idlers = many(P.idler, 2, 'idlers', false)

  /** Writes a wheel: turned by a round x, its outer side to the right (side 1) or left. */
  function setWheel(m, k, side, y, z, a) {
    const e = m.instanceMatrix.array, o = k * 16, c = Math.cos(a), s = Math.sin(a)
    e[o] = side; e[o + 1] = e[o + 2] = e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = c; e[o + 6] = s; e[o + 7] = 0; e[o + 8] = 0; e[o + 9] = -s * side; e[o + 10] = c * side; e[o + 11] = 0; e[o + 12] = side * RIG.line; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1
  }
  const pin = [0, 0], first = RIG.hubs[0], gapZ = RIG.hubs[1] - first
  /** A point of the track, moved with the road wheels where it lies on the ground. */
  function pinAt(s, lifts, row) {
    belt.point(s, pin)
    const low = 1 - smoothstep(.06, .5, pin[1])
    if (low > 0) { const f = clamp((pin[0] - first) / gapZ, 0, n - 1), i = Math.min(n - 2, Math.floor(f)); pin[1] += lerp(lifts[row * n + i], lifts[row * n + i + 1], f - i) * low }
    return pin
  }
  const shown = { l: NaN, r: NaN, sum: NaN }, still = new Float32Array(n * 2)
  function runTracks(belts, lifts) {
    let sum = 0; for (let i = 0; i < n * 2; i++) sum += lifts[i] * (i + 1.37)
    if (Math.abs(belts[0].travel - shown.l) < 1e-4 && Math.abs(belts[1].travel - shown.r) < 1e-4 && Math.abs(sum - shown.sum) < 1e-4) return // Parked.
    shown.l = belts[0].travel; shown.r = belts[1].travel; shown.sum = sum
    const e = links.instanceMatrix.array
    for (let row = 0; row < 2; row++) {
      const side = row ? 1 : -1, travel = belts[row].travel, shift = travel % belt.pitch, N = belt.count
      // Links carry on from one place to the next, so each instance keeps its own dirt.
      const jump = ((Math.round((travel - shift) / belt.pitch) % N) + N) % N
      let [z0, y0] = pinAt(shift - belt.pitch / 2, lifts, row)
      for (let i = 0; i < N; i++) {
        const [z1, y1] = pinAt(shift + (i + .5) * belt.pitch, lifts, row), l = Math.hypot(z1 - z0, y1 - y0) || 1, tz_ = (z1 - z0) / l, ty_ = (y1 - y0) / l, o = (row * N + (i - jump + N) % N) * 16
        e[o] = -1; e[o + 1] = e[o + 2] = e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = -tz_; e[o + 6] = ty_; e[o + 7] = 0; e[o + 8] = 0; e[o + 9] = ty_; e[o + 10] = tz_; e[o + 11] = 0
        e[o + 12] = side * RIG.line; e[o + 13] = (y0 + y1) / 2; e[o + 14] = (z0 + z1) / 2; e[o + 15] = 1
        z0 = z1; y0 = y1
      }
      for (let i = 0; i < n; i++) setWheel(wheels, row * n + i, side, RIG.hub + lifts[row * n + i], RIG.hubs[i], -(travel / (RIG.hub - .05) + i * 1.3))
      setWheel(sprockets, row, side, belt.sprocket[1], belt.sprocket[0], -(belt.tooth + travel / belt.radius)); setWheel(idlers, row, side, belt.idler[1], belt.idler[0], -travel / belt.idler[2])
    }
    for (const m of [links, wheels, sprockets, idlers]) m.instanceMatrix.needsUpdate = true
  }

  // The whips lag behind whatever the hull does.
  const whip = { x: 0, z: 0, vx: 0, vz: 0 }, before = { vx: 0, vz: 0, pitch: 0, roll: 0, clock: 0 }
  function swing(body) {
    const dt = clamp(body.clock - before.clock, 0, .1); before.clock = body.clock
    if (!dt) return
    const a = body.heading + body.turret, c = Math.cos(a), s = Math.sin(a), pitch = body.pitch + body.bodyPitch, roll = body.roll + body.bodyRoll
    const ax = clamp((body.vx - before.vx) / dt, -30, 30) , az = clamp((body.vz - before.vz) / dt, -30, 30), tipping = clamp((pitch - before.pitch) / dt, -2, 2) * 9, leaning = clamp((roll - before.roll) / dt, -2, 2) * 9
    Object.assign(before, { vx: body.vx, vz: body.vz, pitch, roll })
    const ct = Math.cos(body.turret), st = Math.sin(body.turret), wind = .25 + Math.hypot(body.vx, body.vz) * .05
    const px = -(ax * c + az * s) - leaning * ct - tipping * st + Math.sin(body.clock * 2.3) * wind, pz = -(-ax * s + az * c) + tipping * ct * -1 - leaning * st * -1 + Math.sin(body.clock * 1.7 + 1) * wind
    for (let t = dt; t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); whip.vx += (px * 1.1 - 90 * whip.x - 2.6 * whip.vx) * h; whip.vz += (pz * 1.1 - 90 * whip.z - 2.6 * whip.vz) * h; whip.x += whip.vx * h; whip.z += whip.vz * h }
    sway.value.set(clamp(whip.x, -.22, .22), clamp(whip.z, -.22, .22))
  }
  const idle = { turret: 0, gun: 0, recoil: 0, belts: [{ travel: 0 }, { travel: 0 }], lifts: still }
  function pose(body = idle) {
    turret_.rotation.y = farTop.rotation.y = -body.turret; gun.rotation.x = body.gun; slide.position.z = body.recoil * RIG.recoil
    if (lod.getCurrentLevel() === 0) { runTracks(body.belts, body.lifts); if (body.clock) swing(body) }
  }
  const inks = []
  function setFinish(i) {
    const f = FINISHES[i] || FINISHES[0], k = FINISHES.indexOf(f)
    shared.uFinish.value = k; shared.uMarks.value = inks[k] ||= markings(f.ink)
    ;[shared.uCoatA, shared.uCoatB, shared.uCoatC].forEach((u, j) => u.value.set(f.coat[j])); shared.uDust.value.set(f.dust); shared.uMud.value.set(f.mud)
  }
  setFinish(finish); pose()
  group.userData = {
    dims: TANK_DIMS, detailed: true, wheels: [], steeringWheel: null, reverseLights: null, headLights, brakeLights, seat: { x: .5, y: 1.6, z: -2.12 }, door: { x: -2.35, z: -1.5 },
    // The garage sets a colour: here it picks the finish of that colour.
    paint: { color: { set(value) { const i = FINISHES.findIndex(f => f.color === value); if (i >= 0) setFinish(i); return this } } },
    turret: turret_, gun, muzzle, pose, setFinish, setWet(w) { shared.uWet.value = clamp(w, 0, 1) }, setNight(v) { headLights.emissiveIntensity = .15 + v * 6 },
    dispose() {
      group.removeFromParent(); for (const item of owned) item.dispose(); for (const t of inks) t?.dispose()
      if (--users || !parts) return
      for (const item of Object.values(parts)) (item.texture || item).dispose?.()
      parts = null
    },
  }
  return group
}

/** Glowing streaks for shells in flight: one draw call. update(shells.list) after shells.update(). */
export function createTracers({ scene, count = 12 }) {
  const shape = new THREE.CylinderGeometry(1, .15, 1, 8, 4, true).rotateX(-PI / 2), tone = [], at = shape.attributes.position, white = new THREE.Color(0xfff0c8), red = new THREE.Color(0xff5a14)
  for (let i = 0; i < at.count; i++) { const t = .5 - at.getZ(i), c = red.clone().lerp(white, t ** 3).multiplyScalar(t * t * 2.6); tone.push(c.r, c.g, c.b) } // Bright head in front, a tail that dies away.
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3))
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })
  const mesh = new THREE.InstancedMesh(shape, material, count), dummy = new THREE.Object3D(); mesh.frustumCulled = false; mesh.count = 0; mesh.name = 'tracers'; scene.add(mesh)
  return {
    mesh,
    update(list) {
      mesh.count = Math.min(count, list.length)
      for (let i = 0; i < mesh.count; i++) {
        const s = list[i], v = Math.hypot(s.vx, s.vy, s.vz) || 1, l = Math.min(9, s.way + .3)
        dummy.position.set(s.x - s.vx / v * l / 2, s.y - s.vy / v * l / 2, s.z - s.vz / v * l / 2); dummy.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz); dummy.rotateY(PI); dummy.scale.set(.085, .085, l); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix)
      }
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true
    },
    dispose() { scene.remove(mesh); shape.dispose(); material.dispose(); mesh.dispose() },
  }
}
