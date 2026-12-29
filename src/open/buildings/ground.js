// Raised paving that is not in the map: town pavements, terraces, steps. The map does not know these, so surfaceAt() reports
// their height, and extendGround() (called by the integrator) makes the whole game stand on them.
const CELL = 16

export function createGround() {
  const cells = new Map(), key = (i, j) => i * 4096 + j
  /** test(x, z) -> height or null, inside the given bounds. */
  function add(x0, z0, x1, z1, test, surface = 'paving') {
    const item = { x0, z0, x1, z1, test, surface }
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(item) }
  }
  /** Level rectangle, turned by heading. */
  function slab({ x, z, hx, hz, heading = 0, y, surface }) {
    const c = Math.cos(heading), s = Math.sin(heading), ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz
    add(x - ex, z - ez, x + ex, z + ez, (px, pz) => { const dx = px - x, dz = pz - z; return Math.abs(dx * c + dz * s) <= hx && Math.abs(-dx * s + dz * c) <= hz ? y : null }, surface)
  }
  /** Level polygon [[x, z], ...] with optional holes. */
  function polygon(points, y, holes = [], surface) {
    const inside = (ring, x, z) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd } return odd }
    const xs = points.map(p => p[0]), zs = points.map(p => p[1])
    add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => inside(points, x, z) && !holes.some(h => inside(h, x, z)) ? y : null, surface)
  }
  const found = { y: 0, surface: 'paving' }
  /** Highest extra surface under a point: { y, surface } (shared object) or null. */
  function surfaceAt(x, z) {
    const list = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))
    if (!list) return null
    let hit = null
    for (const item of list) if (x >= item.x0 && x <= item.x1 && z >= item.z0 && z <= item.z1) { const y = item.test(x, z); if (y !== null && (!hit || y > found.y)) { found.y = y; found.surface = item.surface || 'paving'; hit = found } }
    return hit
  }
  return { slab, polygon, surfaceAt }
}

/** Makes map.groundAt, heightAt and normalAt include the extra paving. Call once, right after createBuildings. */
export function extendGround(map, surfaceAt) {
  const base = map.groundAt, scratch = {}
  map.groundAt = (x, z, out = {}) => {
    base(x, z, out)
    if (out.road) return out
    const extra = surfaceAt(x, z)
    if (extra && extra.y > out.y) { out.y = extra.y; out.surface = extra.surface }
    return out
  }
  map.heightAt = (x, z) => map.groundAt(x, z, scratch).y
  map.normalAt = (x, z, out = { x: 0, y: 1, z: 0 }, e = .8) => {
    const nx = map.heightAt(x - e, z) - map.heightAt(x + e, z), nz = map.heightAt(x, z - e) - map.heightAt(x, z + e), l = Math.hypot(nx, 2 * e, nz)
    out.x = nx / l; out.y = 2 * e / l; out.z = nz / l
    return out
  }
}
