// Static obstacles (buildings, trees, poles, rails) in a 2D grid with height ranges.
const CELL = 24
const key = (i, j) => (i + 512) * 2048 + (j + 512)

export function createColliders() {
  const grid = new Map(), all = new Set()
  let stamp = 0
  function cells(shape, visit) {
    const ex = shape.kind === 'circle' ? shape.r : Math.abs(shape.cos) * shape.hx + Math.abs(shape.sin) * shape.hz
    const ez = shape.kind === 'circle' ? shape.r : Math.abs(shape.sin) * shape.hx + Math.abs(shape.cos) * shape.hz
    for (let i = Math.floor((shape.x - ex) / CELL); i <= Math.floor((shape.x + ex) / CELL); i++)
      for (let j = Math.floor((shape.z - ez) / CELL); j <= Math.floor((shape.z + ez) / CELL); j++) visit(key(i, j))
  }
  function insert(shape) {
    shape.stamp = 0; all.add(shape)
    cells(shape, k => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(shape) })
    return shape
  }
  /** heading: same convention as the map. hx is half the size across (local right), hz half the size along (local forward).
   *  tag examples: 'building', 'rail', 'tree', 'pole', 'sign'. landable: a helicopter may stand on top (at maxY). */
  const addBox = ({ x, z, hx, hz, heading = 0, minY = -1e4, maxY = 1e4, tag = 'building', landable = false }) =>
    insert({ kind: 'box', x, z, hx, hz, heading, cos: Math.cos(heading), sin: Math.sin(heading), minY, maxY, tag, landable })
  const addCircle = ({ x, z, r, minY = -1e4, maxY = 1e4, tag = 'pole' }) => insert({ kind: 'circle', x, z, r, minY, maxY, tag })
  function remove(shape) {
    if (!all.delete(shape)) return
    cells(shape, k => { const list = grid.get(k), i = list?.indexOf(shape) ?? -1; if (i >= 0) list.splice(i, 1) })
  }
  /** Calls visit(shape) once for each shape whose cell is within r of x, z. Return true from visit to stop. */
  function query(x, z, r, visit) {
    const now = ++stamp
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const list = grid.get(key(i, j))
        if (list) for (const shape of list) if (shape.stamp !== now) { shape.stamp = now; if (visit(shape)) return }
      }
  }
  /** Separation of a circle from one shape: fills out {nx, nz, depth} pointing away from the shape, or returns false. */
  function circleHit(shape, x, z, r, out) {
    const dx = x - shape.x, dz = z - shape.z
    if (shape.kind === 'circle') {
      const d = Math.hypot(dx, dz), depth = r + shape.r - d
      if (depth <= 0) return false
      out.nx = d > 1e-5 ? dx / d : 1; out.nz = d > 1e-5 ? dz / d : 0; out.depth = depth
      return true
    }
    const lx = dx * shape.cos + dz * shape.sin, lz = -dx * shape.sin + dz * shape.cos
    const qx = Math.max(-shape.hx, Math.min(shape.hx, lx)), qz = Math.max(-shape.hz, Math.min(shape.hz, lz))
    let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz)
    if (d >= r) return false
    if (d > 1e-5) { nx /= d; nz /= d; out.depth = r - d } else {
      const px = shape.hx - Math.abs(lx), pz = shape.hz - Math.abs(lz)
      if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; out.depth = r + px } else { nx = 0; nz = Math.sign(lz) || 1; out.depth = r + pz }
    }
    out.nx = nx * shape.cos - nz * shape.sin; out.nz = nx * shape.sin + nz * shape.cos
    return true
  }
  const hit = { nx: 0, nz: 0, depth: 0 }
  /** Pushes a standing circle (a person) out of everything. Changes pos.x and pos.z; returns true if it touched something. */
  function pushCircle(pos, r, height = 1.8) {
    let touched = false
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      query(pos.x, pos.z, r, shape => {
        if (pos.y + height < shape.minY || pos.y > shape.maxY - .05 || shape.step && shape.maxY < pos.y + .62) return // step: one walks up onto it.
        if (circleHit(shape, pos.x, pos.z, r, hit)) { pos.x += hit.nx * hit.depth; pos.z += hit.nz * hit.depth; moved = touched = true }
      })
      if (!moved) break
    }
    return touched
  }
  /** Deepest contact of a vehicle body {x,y,z,heading,hl,hw,height} with static shapes, or null.
   *  Contact: { nx, nz (push the body this way), depth, px, pz (contact point), shape }. The body is three to five circles along its length. */
  function bodyContact(body) {
    let best = null
    const r = body.hw, reach = Math.max(0, body.hl - r), count = Math.max(2, Math.ceil(reach / r) + 1)
    const fx = Math.sin(body.heading), fz = -Math.cos(body.heading)
    query(body.x, body.z, body.hl + 1, shape => {
      if (body.y + (body.height || 1.4) < shape.minY || body.y > shape.maxY - .05) return
      for (let i = 0; i < count; i++) {
        const o = reach * (i / (count - 1) * 2 - 1), cx = body.x + fx * o, cz = body.z + fz * o
        if (circleHit(shape, cx, cz, r, hit) && (!best || hit.depth > best.depth)) best = { nx: hit.nx, nz: hit.nz, depth: hit.depth, px: cx - hit.nx * r, pz: cz - hit.nz * r, shape }
      }
    })
    return best
  }
  /** True when something taller than y stands between two points (police line of sight). */
  function lineBlocked(x1, z1, x2, z2, y) {
    const d = Math.hypot(x2 - x1, z2 - z1), steps = Math.ceil(d / 6)
    let blocked = false
    for (let i = 1; i < steps && !blocked; i++) {
      const x = x1 + (x2 - x1) * i / steps, z = z1 + (z2 - z1) * i / steps
      query(x, z, .5, shape => { if (shape.tag === 'building' && y < shape.maxY && y > shape.minY - 3 && circleHit(shape, x, z, .5, hit)) { blocked = true; return true } })
    }
    return blocked
  }
  /** Highest landable roof under a point that is not above y + 1, or null. */
  /** radius: how much room what stands there takes; a foot needs less than a person. */
  function roofAt(x, z, y, radius = .3) {
    let top = null
    query(x, z, .5, shape => { if (shape.landable && shape.maxY <= y + 1 && (top === null || shape.maxY > top) && circleHit(shape, x, z, radius, hit)) top = shape.maxY })
    return top
  }
  return { addBox, addCircle, remove, query, circleHit, pushCircle, bodyContact, lineBlocked, roofAt, get count() { return all.size } }
}
