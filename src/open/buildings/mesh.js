// Geometry writer. Everything static is written into a few growable buffers per zone, so a whole block is one or two draw calls.
// A zone holds: solid (tiled surfaces), marks (flat paint on slabs), atlas (windows, signs), glass, wire (fences), pool (additive
// light decals), far (the cheap stand-in seen from a distance). This file is pure logic and runs in Node.
import { clamp } from '../core/noise.js'

const srgb = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]

/** glow 0..8 (emission strength), mode: see GLOW, rough: multiplier on the texture roughness, scale: metres per texture tile. */
export function mat(set, layer, color = 0xffffff, { scale = 2, glow = 0, mode = 0, rough = 1 } = {}) {
  const [r, g, b] = srgb(color)
  return Object.freeze({ set, layer, r, g, b, scale, glow: Math.round(Math.sqrt(clamp(glow / 8, 0, 1)) * 255), mode, rough: clamp(Math.round(rough * 128), 1, 255) })
}
/** How a glowing surface behaves over the day. */
export const GLOW = { night: 0, always: 1, blink: 2, window: 3, interior: 4, strobe: 5 }

export class Geo {
  constructor() { this.v = 0; this.cap = 0; this.cast = []; this.rest = []; this.grow(512) }
  grow(cap) {
    const next = { pos: new Float32Array(cap * 3), nor: new Int8Array(cap * 4), uv: new Float32Array(cap * 2), tint: new Uint8Array(cap * 4), aux: new Uint8Array(cap * 4) }
    for (const key in next) { if (this[key]) next[key].set(this[key]); this[key] = next[key] }
    this.cap = cap
  }
  vert(x, y, z, nx, ny, nz, u, v, m, shade = 1) {
    if (this.v === this.cap) this.grow(this.cap * 2)
    const i = this.v++, a = i * 3, b = i * 4, c = i * 2
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z
    this.nor[b] = Math.round(nx * 127); this.nor[b + 1] = Math.round(ny * 127); this.nor[b + 2] = Math.round(nz * 127)
    this.uv[c] = u; this.uv[c + 1] = v
    this.tint[b] = m.r * shade; this.tint[b + 1] = m.g * shade; this.tint[b + 2] = m.b * shade; this.tint[b + 3] = 255
    this.aux[b] = m.layer; this.aux[b + 1] = m.glow; this.aux[b + 2] = m.mode; this.aux[b + 3] = m.rough
    return i
  }
  get triangles() { return (this.cast.length + this.rest.length) / 3 }
}

const SETS = ['solid', 'marks', 'atlas', 'glass', 'wire', 'pool', 'far']

/** The plan collects zones, glow points and moving parts. Colliders go straight into the shared set. */
export function createPlan({ map, colliders }) {
  const zones = new Map(), owned = [], plan = { map, colliders, zones, owned, region: '' }
  /** Get or create a zone centred at x, z. near/far: distances to its edge up to which it shows in full, or at all. */
  plan.zone = function zone(id, { x, z, near = 200, far = 2600, shadow = true }) {
    if (!zones.has(id)) zones.set(id, { id, x, y: map.heightAt(x, z), z, near, far, shadow, sets: Object.fromEntries(SETS.map(s => [s, null])), glows: [], region: plan.region })
    return zones.get(id)
  }
  return plan
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]

/** Writes shapes through a transform stack. Local axes: x right, y up, z back (a building's front faces -z), like the car models. */
export class Writer {
  constructor(plan) { this.plan = plan; this.m = IDENTITY; this.yaw = 0; this.stack = []; this.zone = null; this.far = false; this.casts = true }
  /** Start an object in the world. */
  at(zone, x, y, z, heading, fn) { const old = this.zone; this.zone = zone; this.in(x, y, z, heading, fn); this.zone = old }
  /** Nested frame. yaw turns clockwise seen from above (a heading), pitch lifts the front, roll drops the right side. */
  in(x, y, z, yaw, fn, pitch = 0, roll = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll)
    // Columns: right, up, back. R = Ry(-yaw) * Rx(pitch) * Rz(-roll)
    const right = [cy * cr + sy * sr * sp, -sr * cp, sy * cr - cy * sr * sp]
    const up = [cy * sr - sy * cr * sp, cr * cp, sy * sr + cy * cr * sp]
    const back = [-sy * cp, -sp, cy * cp]
    this.frame(right, up, back, x, y, z, yaw, fn)
  }
  frame(X, Y, Z, x, y, z, yaw, fn) {
    const p = this.m, t = v => [p[0] * v[0] + p[3] * v[1] + p[6] * v[2], p[1] * v[0] + p[4] * v[1] + p[7] * v[2], p[2] * v[0] + p[5] * v[1] + p[8] * v[2]]
    const o = t([x, y, z])
    this.stack.push(this.m, this.yaw)
    this.m = [...t(X), ...t(Y), ...t(Z), o[0] + p[9], o[1] + p[10], o[2] + p[11]]; this.yaw += yaw
    fn()
    this.yaw = this.stack.pop(); this.m = this.stack.pop()
  }
  /** Wall frame from a to b (left to right as seen from outside): x along the wall, y up, z out of the wall. */
  wall(ax, az, bx, bz, fn, y = 0) {
    const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l
    this.frame([dx, 0, dz], [0, 1, 0], [-dz, 0, dx], ax, y, az, Math.atan2(dz, dx), () => fn(l))
  }
  world(x, y, z) { const m = this.m; return { x: m[0] * x + m[3] * y + m[6] * z + m[9], y: m[1] * x + m[4] * y + m[7] * z + m[10], z: m[2] * x + m[5] * y + m[8] * z + m[11] } }
  geo(set) { const s = this.far ? 'far' : set; return this.zone.sets[s] ||= new Geo() }
  /** Also write into the distant stand-in. */
  both(fn) { fn(); this.farOnly(fn) }
  farOnly(fn) { const old = this.far; this.far = true; fn(); this.far = old }
  /** Small parts that need no shadow. */
  noCast(fn) { const old = this.casts; this.casts = false; fn(); this.casts = old }

  point(g, m, p, n, u, v, shade) {
    const t = this.m, o = this.zone
    return g.vert(t[0] * p[0] + t[3] * p[1] + t[6] * p[2] + t[9] - o.x, t[1] * p[0] + t[4] * p[1] + t[7] * p[2] + t[10] - o.y, t[2] * p[0] + t[5] * p[1] + t[8] * p[2] + t[11] - o.z,
      t[0] * n[0] + t[3] * n[1] + t[6] * n[2], t[1] * n[0] + t[4] * n[1] + t[7] * n[2], t[2] * n[0] + t[5] * n[1] + t[8] * n[2], u, v, m, shade)
  }
  /** Counter-clockwise seen from the front: a bottom left, b bottom right, c top right, d top left.
   *  uv: [u0, v0, u1, v1] maps the corners; otherwise the texture tiles in metres. shade: one number or one per corner. */
  quad(m, a, b, c, d, { uv, shade = 1, n } = {}) {
    if (this.far && m.set !== 'solid') return
    const g = this.geo(m.set)
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    if (!n) {
      const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], h = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]
      n = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]]
      const l = Math.hypot(...n); if (l < 1e-9) return
      n = n.map(v => v / l)
    }
    let corner
    if (uv) corner = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]
    else {
      let l = Math.hypot(...e1), t = e1
      if (l < 1e-6) { t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; l = Math.hypot(...t) }
      t = t.map(v => v / l)
      const s = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]
      corner = [a, b, c, d].map(p => [(p[0] * t[0] + p[1] * t[1] + p[2] * t[2]) / m.scale, (p[0] * s[0] + p[1] * s[1] + p[2] * s[2]) / m.scale])
    }
    const sh = i => typeof shade === 'number' ? shade : shade[i]
    const i = this.point(g, m, a, n, corner[0][0], corner[0][1], sh(0))
    this.point(g, m, b, n, corner[1][0], corner[1][1], sh(1)); this.point(g, m, c, n, corner[2][0], corner[2][1], sh(2)); this.point(g, m, d, n, corner[3][0], corner[3][1], sh(3))
    ;(this.casts ? g.cast : g.rest).push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** Upright rectangle in a wall frame. */
  pane(m, x0, y0, x1, y1, z = 0, opt) { this.quad(m, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], opt) }
  /** Level rectangle facing up. */
  flat(m, x0, z0, x1, z1, y, opt) { this.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], opt) }
  /** Box between two corners. skip lists the faces to leave out: n(-z) s(+z) e(+x) w(-x) t b. */
  box(m, x0, y0, z0, x1, y1, z1, skip = 'b', shade = 1) {
    const base = shade, side = [base, base, base, base]
    if (!skip.includes('n')) this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], { shade: side, n: [0, 0, -1] })
    if (!skip.includes('s')) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], { shade: side, n: [0, 0, 1] })
    if (!skip.includes('e')) this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], { shade: side, n: [1, 0, 0] })
    if (!skip.includes('w')) this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], { shade: side, n: [-1, 0, 0] })
    if (!skip.includes('t')) this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], { shade: base, n: [0, 1, 0] })
    if (!skip.includes('b')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], { shade: base * .8, n: [0, -1, 0] })
  }
  /** Box given by its centre on the ground and its size. */
  block(m, x, y, z, sx, sy, sz, skip, shade) { this.box(m, x - sx / 2, y, z - sz / 2, x + sx / 2, y + sy, z + sz / 2, skip, shade) }
  /** Smooth shape from rings of points [{ c: [x, y, z], ring: [[x, y, z] offsets] }]; used for poles, hulls and lanterns. */
  loft(m, rings, { uvScale, shade = 1, close = true } = {}) {
    const g = this.geo(m.set); if (this.far && m.set !== 'solid') return
    const count = rings[0].length, k = count + (close ? 1 : 0), first = g.v, s = uvScale || m.scale
    let along = 0
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r], prev = rings[Math.max(0, r - 1)], next = rings[Math.min(rings.length - 1, r + 1)]
      if (r) along += Math.hypot(ring[0][0] - prev[0][0], ring[0][1] - prev[0][1], ring[0][2] - prev[0][2])
      let around = 0
      for (let i = 0; i < k; i++) {
        const p = ring[i % count], a = ring[(i + count - 1) % count], b = ring[(i + 1) % count], q0 = prev[i % count], q1 = next[i % count]
        if (i) { const o = ring[(i - 1) % count]; around += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) }
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
        const l = Math.hypot(...n)
        // A collapsed ring (a pointed end) takes the direction of its neighbour.
        if (l < 1e-9) { const o = r ? prev : next, c = o.reduce((t, v) => [t[0] + v[0] / count, t[1] + v[1] / count, t[2] + v[2] / count], [0, 0, 0]); n = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; const h = Math.hypot(...n) || 1; n = n.map(v => v / h) } else n = n.map(v => v / l)
        this.point(g, m, p, n, around / s, along / s, shade)
      }
    }
    const list = this.casts ? g.cast : g.rest
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < k - 1; i++) {
      const a = first + r * k + i, b = a + 1, c = a + k, d = c + 1
      list.push(a, b, d, a, d, c)
    }
  }
  /** Fan that closes a ring. up: which way it faces along the ring's own winding. */
  cap(m, ring, flip = false, shade = 1) {
    const g = this.geo(m.set); if (this.far && m.set !== 'solid') return
    const pts = flip ? [...ring].reverse() : ring
    let n = [0, 0, 0]
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]) }
    const l = Math.hypot(...n) || 1; n = n.map(v => v / l)
    const flatY = Math.abs(n[1]) > .7, first = g.v
    for (const p of pts) this.point(g, m, p, n, (flatY ? p[0] : p[0] + p[2]) / m.scale, (flatY ? p[2] : p[1]) / m.scale, shade)
    const list = this.casts ? g.cast : g.rest
    for (let i = 1; i < pts.length - 1; i++) list.push(first, first + i, first + i + 1)
  }
  ring(x, y, z, rx, rz, seg, phase = 0) { return Array.from({ length: seg }, (_, i) => { const a = -i / seg * Math.PI * 2 + phase; return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz] }) }
  /** Upright cylinder or cone. */
  cyl(m, x, y0, y1, z, r0, r1 = r0, seg = 8, top = true, shade = 1) {
    const a = this.ring(x, y0, z, r0, r0, seg), b = this.ring(x, y1, z, r1, r1, seg)
    this.loft(m, [a, b], { shade })
    if (top && r1 > .001) this.cap(m, b, false, shade)
  }
  /** Turned shape: profile = [[radius, y], ...] from bottom to top. */
  lathe(m, x, z, profile, seg = 12, shade = 1) { this.loft(m, profile.map(([r, y]) => this.ring(x, y, z, Math.max(r, .0005), Math.max(r, .0005), seg)), { shade }) }
  /** Round bar between two points. */
  bar(m, a, b, r, seg = 5, shade = 1) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), f = d.map(v => v / l)
    const h = Math.abs(f[1]) > .9 ? [1, 0, 0] : [0, 1, 0]
    let u = [h[1] * f[2] - h[2] * f[1], h[2] * f[0] - h[0] * f[2], h[0] * f[1] - h[1] * f[0]]; const ul = Math.hypot(...u); u = u.map(v => v / ul)
    const v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]
    const ring = p => Array.from({ length: seg }, (_, i) => { const t = i / seg * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s] })
    this.loft(m, [ring(a), ring(b)], { shade })
  }
  /** Extruded outline: points [[x, z], ...] counter-clockwise seen from above. */
  prism(m, points, y0, y1, { top = m, sides = true, shade = 1 } = {}) {
    if (sides) for (let i = 0; i < points.length; i++) { const p = points[i], q = points[(i + 1) % points.length]; this.quad(m, [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], { shade }) }
    if (top) this.cap(top, points.map(p => [p[0], y1, p[1]]), false, shade)
  }
  /** Rough ball (hedges, topiary, boulders): r = [rx, ry, rz], jitter shapes it. */
  blob(m, x, y, z, r, { seg = 8, rows = 5, jitter = 0, random = Math.random, shade = 1 } = {}) {
    const rings = []
    for (let j = 0; j <= rows; j++) {
      const t = j / rows * Math.PI - Math.PI / 2, c = Math.cos(t), s = Math.sin(t)
      rings.push(Array.from({ length: seg }, (_, i) => { const a = -i / seg * Math.PI * 2, k = 1 + (random() - .5) * jitter * (c > .1 ? 1 : 0); return [x + Math.cos(a) * r[0] * Math.max(c, .001) * k, y + s * r[1] * (1 + (random() - .5) * jitter * .5), z + Math.sin(a) * r[2] * Math.max(c, .001) * k] }))
    }
    this.loft(m, rings, { shade })
  }

  // ---- things that are not triangles ----
  /** Solid box in the current frame, given by two corners. */
  solid(x0, z0, x1, z1, y0, y1, tag = 'building', landable = false) {
    const c = this.world((x0 + x1) / 2, 0, (z0 + z1) / 2), base = this.m[10]
    const shape = this.plan.colliders.addBox({ x: c.x, z: c.z, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, heading: this.yaw, minY: base + y0, maxY: base + y1, tag, landable })
    this.plan.owned.push(shape); return shape
  }
  post(x, z, r, y1, tag = 'pole') { const c = this.world(x, 0, z); this.plan.owned.push(this.plan.colliders.addCircle({ x: c.x, z: c.z, r, minY: c.y - 1, maxY: c.y + y1, tag })) }
  /** Glow sprite. size in metres; always: also shown by day; blink: 0 steady, 1 slow blink, 2 strobe. */
  glow(x, y, z, size, color, { blink = 0, always = false } = {}) { const c = this.world(x, y, z), [r, g, b] = srgb(color); this.zone.glows.push({ ...c, size, r: r / 255, g: g / 255, b: b / 255, blink, always }) }
}
