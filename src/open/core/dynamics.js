// 2D (ground plane) contacts between moving vehicles. A body is
// { x, y, z, heading, hl (half length), hw (half width), height, vx, vz, yawRate, mass }.
// yawRate > 0 turns towards larger heading (to the right).

/** Box against box. Returns { nx, nz, depth, px, pz } with n pointing from b to a, or null. */
export function bodyOverlap(a, b) {
  if (Math.abs(a.y - b.y) > Math.max(a.height || 1.4, b.height || 1.4)) return null
  const dx = a.x - b.x, dz = a.z - b.z, far = a.hl + b.hl + 1
  if (dx * dx + dz * dz > far * far) return null
  const af = [Math.sin(a.heading), -Math.cos(a.heading)], bf = [Math.sin(b.heading), -Math.cos(b.heading)]
  const ar = [-af[1], af[0]], br = [-bf[1], bf[0]]
  let depth = Infinity, nx = 0, nz = 0
  for (const [x, z] of [af, ar, bf, br]) {
    const ra = a.hl * Math.abs(af[0] * x + af[1] * z) + a.hw * Math.abs(ar[0] * x + ar[1] * z)
    const rb = b.hl * Math.abs(bf[0] * x + bf[1] * z) + b.hw * Math.abs(br[0] * x + br[1] * z)
    const d = dx * x + dz * z, o = ra + rb - Math.abs(d)
    if (o <= 0) return null
    if (o < depth) { depth = o; const sign = d < 0 ? -1 : 1; nx = x * sign; nz = z * sign }
  }
  // Contact point: average of the corners of each box that are inside the other.
  let px = 0, pz = 0, count = 0
  const corners = (p, pf, pr, q, qf, qr) => {
    for (const sf of [-1, 1]) for (const sr of [-1, 1]) {
      const x = p.x + pf[0] * p.hl * sf + pr[0] * p.hw * sr, z = p.z + pf[1] * p.hl * sf + pr[1] * p.hw * sr
      const ex = x - q.x, ez = z - q.z
      if (Math.abs(ex * qf[0] + ez * qf[1]) <= q.hl + .02 && Math.abs(ex * qr[0] + ez * qr[1]) <= q.hw + .02) { px += x; pz += z; count++ }
    }
  }
  corners(a, af, ar, b, bf, br); corners(b, bf, br, a, af, ar)
  return { nx, nz, depth, px: count ? px / count : (a.x + b.x) / 2, pz: count ? pz / count : (a.z + b.z) / 2 }
}

const inertia = body => body.mass * ((body.hl * 2) ** 2 + (body.hw * 2) ** 2) / 12

/** Applies the collision to a (and to b, unless b is null = immovable world). Separates them, changes vx, vz, yawRate.
 *  Returns the closing speed in m/s (0 when already separating): use it for damage, sound and sparks. */
export function resolveContact(a, b, contact, { bounce = .18, friction = .35 } = {}) {
  const { nx, nz, depth, px, pz } = contact
  const ia = 1 / a.mass, ib = b ? 1 / b.mass : 0, share = ia / (ia + ib)
  a.x += nx * depth * share; a.z += nz * depth * share
  if (b) { b.x -= nx * depth * (1 - share); b.z -= nz * depth * (1 - share) }
  const rax = px - a.x, raz = pz - a.z, rbx = b ? px - b.x : 0, rbz = b ? pz - b.z : 0
  // Velocity of a point on a body: v + yawRate x r, with heading measured clockwise from north.
  const wa = a.yawRate || 0, wb = b?.yawRate || 0
  const vx = a.vx - raz * wa - (b ? b.vx - rbz * wb : 0), vz = a.vz + rax * wa - (b ? b.vz + rbx * wb : 0)
  const closing = -(vx * nx + vz * nz)
  if (closing <= 0) return 0
  const ja = 1 / inertia(a), jb = b ? 1 / inertia(b) : 0
  const armA = rax * nz - raz * nx, armB = rbx * nz - rbz * nx
  const jn = (1 + bounce) * closing / (ia + ib + armA * armA * ja + armB * armB * jb)
  const tx = -nz, tz = nx, slide = vx * tx + vz * tz
  const tA = rax * tz - raz * tx, tB = rbx * tz - rbz * tx
  const jt = Math.max(-friction * jn, Math.min(friction * jn, -slide / (ia + ib + tA * tA * ja + tB * tB * jb)))
  const ix = nx * jn + tx * jt, iz = nz * jn + tz * jt
  a.vx += ix * ia; a.vz += iz * ia; a.yawRate = wa + (rax * iz - raz * ix) * ja
  if (b) { b.vx -= ix * ib; b.vz -= iz * ib; b.yawRate = wb - (rbx * iz - rbz * ix) * jb }
  return closing
}
