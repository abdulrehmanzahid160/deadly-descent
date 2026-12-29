// How a police unit drives: which side of the road to use, which arc to steer, how hard to push, and what happens on
// contact. Where it wants to go is decided in police-tactics.js.
import { bodyOverlap, resolveContact } from '../core/dynamics.js'
import { clamp } from '../core/noise.js'
import { moveBody, steerBody } from './vehicle.js'

/** Skill by wanted level. top: m/s. skill: share of the fastest possible bend speed. evade: seconds out of sight to escape. */
export const LEVELS = [
  { units: 0, power: 250e3, top: 58, skill: .8, grip: 10, evade: 12 },
  { units: 1, power: 290e3, top: 62, skill: .86, grip: 10, evade: 12 },
  { units: 2, power: 310e3, top: 65, skill: .9, grip: 10.3, evade: 15 },
  { units: 4, power: 340e3, top: 68, skill: .93, grip: 10.6, evade: 18 },
  { units: 5, power: 370e3, top: 71, skill: .96, grip: 11, evade: 22 },
  { units: 6, power: 400e3, top: 74, skill: .98, grip: 11.4, evade: 25 },
]
export const UNIT = { hl: 2.42, hw: .97, height: 1.5, wheelbase: 2.9, mass: 1900, maxSteer: .64 }

const FAN = [0, -.18, .18, -.4, .4, -.75, .75, -1.2, 1.2, -2, 2]
const STEPS = 6
const near = [], touch = { nx: 0, nz: 0, depth: 0 }, ground = {}

/** Looks along a fan of arcs towards u.tx, u.tz. Sets u.curve (1 / radius, right positive), u.free (clear metres along it)
 *  and u.freeV (speed of what is in the way). prey may be touched when u.ram is set. */
export function planPath(u, { map, colliders, bodies, prey }) {
  const sin = Math.sin(u.heading), cos = Math.cos(u.heading), speed = Math.max(4, Math.abs(u.speed)), grip = u.skill.grip
  const dx = u.tx - u.x, dz = u.tz - u.z, on = dx * sin - dz * cos, right = dx * cos + dz * sin
  const most = Math.min(Math.tan(u.maxSteer) / u.wheelbase, grip * .95 / (speed * speed))
  const aim = on < 0 ? (right < 0 ? -most : most) : clamp(2 * right / Math.max(9, dx * dx + dz * dz), -most, most)
  u.aim = on < 0 ? Math.sign(right || 1) * .3 : 2 * right / Math.max(9, dx * dx + dz * dz)
  const length = Math.max(u.hl + 6.5, speed * 1.2 + u.hl), ds = length / STEPS
  near.length = 0
  for (const o of bodies) {
    if (o === u || (o === prey && u.ram)) continue
    const ox = o.x - u.x, oz = o.z - u.z, r = length + o.hl + 4 + Math.hypot(o.vx, o.vz) * 1.2
    if (ox * ox + oz * oz < r * r && Math.abs(o.y - u.y) < 5 && ox * sin - oz * cos > -o.hl - u.hl) near.push(o)
  }
  let best = Infinity, last = NaN
  for (const f of FAN) {
    const k = clamp(aim + f * most, -most, most)
    if (k === last) continue
    last = k
    let cost = Math.abs(k - aim) / most * 1.8 + Math.abs(k - u.curve) / most * .35, x = u.x, z = u.z, h = u.heading, y = u.y, free = Infinity, freeV = 0
    for (let i = 1; i <= STEPS && free === Infinity; i++) {
      const mid = h + k * ds / 2, fx = Math.sin(mid), fz = -Math.cos(mid), t = i * ds / speed
      x += fx * ds; z += fz * ds; h += k * ds
      for (const o of near) {
        const ox = x - o.x - o.vx * t, oz = z - o.z - o.vz * t, os = Math.sin(o.heading), oc = Math.cos(o.heading)
        const flat = Math.abs(fx * os - fz * oc), turn = Math.sqrt(Math.max(0, 1 - flat * flat)), pad = o === prey ? .12 : o.kind === 'person' ? 1 : .4
        if (Math.abs(ox * os - oz * oc) < o.hl + u.hw * turn + ds * .5 * flat + pad && Math.abs(ox * oc + oz * os) < o.hw + u.hw * flat + u.hl * turn * .6 + pad) {
          free = (i - .5) * ds; freeV = Math.max(0, o.vx * fx + o.vz * fz); cost += (o === prey ? 4 : 9) * (1.25 - i / STEPS); break
        }
      }
      if (free !== Infinity) break
      let wall = false
      colliders.query(x, z, u.hw + .3, shape => {
        if (y + 1.2 < shape.minY || y > shape.maxY - .05) return
        if (colliders.circleHit(shape, x, z, u.hw + .25, touch)) { wall = true; return true }
      })
      if (wall) { free = (i - .5) * ds; cost += 14 * (1.25 - i / STEPS); break }
      const road = map.quickRoad(x, z), out = road ? road.dist - road.road.halfWidth + u.hw : 9
      if (out > 0) {
        if (u.stray) cost += Math.min(out, 6) * u.stray * (1.3 - i / STEPS)
        // Off the road: not down a cliff, not into the lake.
        map.groundAt(x, z, ground)
        if (Math.abs(ground.y - y) / ds > .55 || ground.surface === 'water') { free = (i - .5) * ds; cost += 12 * (1.25 - i / STEPS) }
        y = ground.y
      } else y = road.road.ys[road.i]
    }
    if (cost < best) { best = cost; u.curve = k; u.free = free; u.freeV = freeV }
  }
}

const at = { s: 0, lat: 0, heading: 0, y: 0 }
const around = [] // Flat list of what is on the road ahead: distance, sideways place, speed, half width.

/** Picks the sideways place (travel frame, right positive) with the clearest road ahead, near the wished one. Sets u.line and u.lineV,
 *  the speed allowed by whatever is still in front on that line. */
export function chooseLine(u, road, dir, wish, { bodies, network, map, prey }) {
  const v = Math.max(6, Math.abs(u.speed)), look = clamp(v * 3.4, 40, 170), edge = road.halfWidth - u.hw + .2
  around.length = 0
  for (const o of bodies) {
    if (o === u || o === prey) continue
    let d, lat, ov
    if (o.mode === 'lane' && o.road === road) {
      d = (o.s - u.s) * dir
      if (road.closed) { const l = road.length; d = ((d % l) + l * 1.5) % l - l / 2 }
      lat = o.t * o.dir * dir; ov = o.v * o.dir * dir
    } else {
      const ox = o.x - u.x, oz = o.z - u.z
      if (ox * ox + oz * oz > look * look || Math.abs(o.y - u.y) > 12) continue
      const guess = (ox * Math.sin(u.heading) - oz * Math.cos(u.heading)) * (Math.cos(u.heading - u.roadHeading) * dir > 0 ? 1 : -1)
      if (guess < 0 || !network.project(road, u.s + guess * dir, o.x, o.z, at)) continue
      const h = at.heading + (dir < 0 ? Math.PI : 0)
      d = (at.s - u.s) * dir; lat = at.lat * dir; ov = o.vx * Math.sin(h) - o.vz * Math.cos(h)
    }
    if (d < -4 || d > look) continue
    around.push(d - o.hl - u.hl, lat, ov, Math.abs(Math.sin(o.heading - u.heading)) > .5 && Math.abs(ov) < 3 ? o.hl : o.hw)
  }
  let best = Infinity, pick = wish, limit = Infinity
  const mine = u.lat * dir
  const test = lat => {
    lat = clamp(lat, -edge, edge)
    let cost = Math.abs(lat - wish) * .3 + Math.abs(lat - mine) * .1 + Math.abs(lat - u.line) * .25 + (lat < 0 ? .8 : 0), most = Infinity
    for (let i = 0; i < around.length; i += 4) {
      const gap = around[i], ov = around[i + 2]
      if (Math.abs(around[i + 1] - lat) > around[i + 3] + u.hw + .35) continue
      const time = Math.max(0, gap) / Math.max(1, v - ov)
      if (ov < -1) cost += time < 4 ? 14 - 3 * time : 0
      else if (v > ov - 1) cost += Math.max(0, 5 - time) * 1.4
      most = Math.min(most, Math.sqrt(Math.max(0, ov) ** 2 + 14 * Math.max(0, gap - 2.5)))
    }
    if (cost < best) { best = cost; pick = lat; limit = most }
  }
  test(wish); test(u.line)
  for (let lane = 0; lane < road.lanes; lane++) { const l = Math.abs(map.laneOffset(road, lane, 1)); test(l); test(-l) }
  test(0); test(edge)
  u.line = pick; u.lineV = limit
}

function roomBehind(u, { bodies, colliders }) {
  const x = u.x - Math.sin(u.heading) * (u.hl + 1.4), z = u.z + Math.cos(u.heading) * (u.hl + 1.4)
  for (const o of bodies) if (o !== u && (o.x - x) ** 2 + (o.z - z) ** 2 < (o.hl + .7) ** 2 && Math.abs(o.y - u.y) < 3) return false
  let free = true
  colliders.query(x, z, 1, shape => { if (u.y + 1 > shape.minY && u.y < shape.maxY - .05 && colliders.circleHit(shape, x, z, .8, touch)) { free = false; return true } })
  return free
}

/** Turns u.want, u.curve and u.free into motion. */
export function driveUnit(u, dt, ctx) {
  const { skill } = u, speed = Math.abs(u.speed)
  let want = Math.min(u.want, skill.top)
  if (want > 0) {
    // Never faster than the arc, or what is on it, allows.
    want = Math.min(want, Math.max(4.5, Math.sqrt(skill.grip * .92 / Math.max(1e-4, Math.abs(u.aim)))))
    if (u.free < Infinity) want = Math.min(want, Math.sqrt(u.freeV ** 2 + 15 * Math.max(0, u.free - u.hl - 1)))
  }
  if (want < 0 && !roomBehind(u, ctx)) want = 0
  u.reverseT -= dt
  if (u.reverseT <= 0) {
    u.held = speed < .5 && u.want > 1.5 ? u.held + dt : Math.max(0, u.held - dt * 2)
    if (u.held > .7) { u.held = 0; u.reverseT = 1.1 + (u.tries % 3) * .5; u.tries++; u.back = Math.sign(u.aim || 1) }
  }
  if (speed > 6) u.tries = 0
  let steer = u.curve
  if (u.reverseT > 0) {
    if (roomBehind(u, ctx)) { want = -5.5; steer = -u.back * .24 } else { u.reverseT = 0; want = Math.max(want, 1.2); steer = u.tries % 2 ? u.curve : -u.curve }
  }
  const curve = u.curve
  u.curve = steer; steerBody(u, dt); u.curve = curve
  const drag = skill.power / u.mass / skill.top ** 3 * speed * speed, power = want < 0 ? 4 : Math.max(.2, Math.min(6.4, skill.power / u.mass / Math.max(speed, 5)) - drag)
  u.braking = want >= 0 && want < speed - .6; u.reversing = want < 0
  moveBody(u, dt, ctx.map, { want, power, brake: 9, grip: skill.grip })
}

/** A stopped or wrecked unit. */
export function coastUnit(u, dt, map, locked) {
  u.braking = !locked; u.reversing = false; u.curve = 0
  moveBody(u, dt, map, { want: 0, brake: locked ? 4.6 : 8, grip: locked ? 7.6 : 10, locked })
}

export function hitWalls(u, colliders, emit) {
  const wall = colliders.bodyContact(u)
  if (!wall) return 0
  const speed = resolveContact(u, null, wall)
  if (speed > 1.5) emit('impact', { x: wall.px, y: u.y + .5, z: wall.pz, speed, nx: wall.nx, nz: wall.nz, kind: 'static', body: u, other: null })
  return speed
}

/** Contact of a unit with another body, also tested along the way so that fast pairs cannot pass through each other.
 *  Returns the closing speed, or -1 without contact. */
export function collide(u, o, dt, emit) {
  const travel = Math.hypot(u.vx - o.vx, u.vz - o.vz) * dt, dx = u.x - o.x, dz = u.z - o.z
  if (dx * dx + dz * dz > (u.hl + o.hl + 1 + travel) ** 2) return -1
  const steps = Math.ceil(travel / 1.2) || 1
  for (let k = steps - 1; k >= 0; k--) {
    const back = dt * k / steps, ux = u.x, uz = u.z, ox = o.x, oz = o.z
    if (k) { u.x -= u.vx * back; u.z -= u.vz * back; o.x -= o.vx * back; o.z -= o.vz * back }
    const hit = bodyOverlap(o, u)
    if (!hit) { u.x = ux; u.z = uz; o.x = ox; o.z = oz; continue }
    const speed = resolveContact(o, u, hit)
    if (speed > .8) emit('impact', { x: hit.px, y: u.y + .55, z: hit.pz, speed, nx: hit.nx, nz: hit.nz, kind: 'vehicle', body: o, other: u })
    return speed
  }
  return -1
}
