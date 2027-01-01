// Cars that move under their own power off the rails: police units, and traffic that was hit and has to find its way
// back. moveBody is the physics, planSteer looks at a fan of arcs ahead and picks the best free one.
import { clamp } from '../core/noise.js'

const GRIP = { asphalt: 1, concrete: 1, paving: .95, gravel: .72, sand: .55, grass: .6, snow: .45, water: .2 }
const G = 9.81
const ground = {}

/** Mass from the outside size: about 1400 kg for a saloon, 6 t for a lorry. */
export const massOf = dims => clamp(dims.length * dims.width * dims.height * 115, 900, 9000)

/** One physics step. Needs body.steer (radians, right positive), body.wheelbase and body.surface.
 *  want: speed asked for (negative = reverse). power: strongest acceleration. brake: strongest braking. locked: a wreck sliding. */
export function moveBody(b, dt, map, { want = 0, power = 4, brake = 8, grip = 10, locked = false }) {
  const sin = Math.sin(b.heading), cos = Math.cos(b.heading)
  let u = b.vx * sin - b.vz * cos, w = b.vx * cos + b.vz * sin
  if (b.y - (b.groundY ?? b.y) < .15) {
    const hold = grip * (GRIP[b.surface] || .6), gain = want - u
    // Pulling away or slowing down; gravity helps or hurts on a slope.
    const push = gain * want > 0 && Math.abs(want) > Math.abs(u) ? Math.min(power, hold) : Math.min(brake, hold)
    const du = clamp(gain, -push * dt, push * dt)
    u += du
    if (Math.abs(want) > .1) u -= G * Math.sin(b.pitch) * dt * .6
    // What the tyres spend along the car is missing across it.
    const used = Math.abs(du) / dt, side = Math.sqrt(Math.max(hold * hold * .3, hold * hold - used * used)) * dt
    w -= clamp(w, -side, side)
    const speed = Math.max(.5, Math.abs(u)), turn = locked ? 0 : clamp(u * Math.tan(b.steer) / b.wheelbase, -hold / speed, hold / speed)
    const bite = (locked ? 3.2 : 9) * dt
    b.yawRate += clamp(turn - b.yawRate, -bite, bite)
  }
  b.yawRate = clamp(b.yawRate, -7, 7)
  b.vx = sin * u + cos * w; b.vz = -cos * u + sin * w
  b.heading += b.yawRate * dt
  b.x += b.vx * dt; b.z += b.vz * dt
  b.speed = u
  const { y } = map.groundAt(b.x, b.z, ground)
  b.surface = ground.surface; b.groundY = y
  const fall = b.vy - G * dt, fly = b.y + fall * dt
  if (fly > y + .01) { b.y = fly; b.vy = fall } else { const rise = y - b.y; b.vy = rise > .02 + Math.hypot(b.vx, b.vz) * dt * .5 ? 0 : clamp(rise / dt, -14, 9); b.y = y } // A kerb is a step, not a ramp: it throws nobody into the air.
  // Sit on the slope under the four wheels.
  const s2 = Math.sin(b.heading), c2 = Math.cos(b.heading), l = b.wheelbase / 2, t = b.hw * .8
  const pitch = Math.atan2(map.heightAt(b.x + s2 * l, b.z - c2 * l) - map.heightAt(b.x - s2 * l, b.z + c2 * l), l * 2)
  const roll = Math.atan2(map.heightAt(b.x - c2 * t, b.z - s2 * t) - map.heightAt(b.x + c2 * t, b.z + s2 * t), t * 2)
  const ease = Math.min(1, dt * 12)
  b.pitch += (pitch - b.pitch) * ease; b.roll += (roll - b.roll) * ease
}

const FAN = [0, -.2, .2, -.45, .45, -.8, .8, -1.3, 1.3]
const STEPS = 6
const near = [], touch = { nx: 0, nz: 0, depth: 0 }

/** Chooses body.curve (1 / turning radius, right positive) towards tx, tz, body.free, the clear distance along it, and body.freeV, the
 *  speed of whatever is there.
 *  bodies: everything that moves. prey: a body that may be touched when ram is set. stray: cost per metre off the tarmac. */
export function planSteer(b, tx, tz, { map, colliders, bodies, grip = 10, prey = null, ram = false, stray = .4, pad = .45 }) {
  const sin = Math.sin(b.heading), cos = Math.cos(b.heading), speed = Math.max(2.5, Math.abs(b.speed))
  const dx = tx - b.x, dz = tz - b.z, on = dx * sin - dz * cos, right = dx * cos + dz * sin
  const most = Math.min(Math.tan(b.maxSteer) / b.wheelbase, grip * .95 / (speed * speed))
  const aim = on < 0 ? (right < 0 ? -most : most) : clamp(2 * right / Math.max(4, dx * dx + dz * dz), -most, most)
  const length = Math.max(b.hl + 6, speed * 1.25 + b.hl), ds = length / STEPS
  near.length = 0
  for (const o of bodies) {
    if (o === b) continue
    const ox = o.x - b.x, oz = o.z - b.z, r = length + o.hl + 4 + Math.hypot(o.vx, o.vz) * 1.3
    if (ox * ox + oz * oz < r * r && Math.abs(o.y - b.y) < 5 && (ox * sin - oz * cos > -o.hl - b.hl)) near.push(o)
  }
  let best = Infinity, last = NaN
  for (const f of FAN) {
    const k = clamp(aim + f * most, -most, most)
    if (k === last) continue
    last = k
    let cost = Math.abs(k - aim) / most * 1.7 + Math.abs(k - b.curve) / most * .5, x = b.x, z = b.z, h = b.heading, y = b.y, free = Infinity, hitV = 0
    for (let i = 1; i <= STEPS && free === Infinity; i++) {
      const mid = h + k * ds / 2, fx = Math.sin(mid), fz = -Math.cos(mid), t = i * ds / speed
      x += fx * ds; z += fz * ds; h += k * ds
      for (const o of near) {
        const ox = x - o.x - o.vx * t, oz = z - o.z - o.vz * t, os = Math.sin(o.heading), oc = Math.cos(o.heading)
        const turn = Math.abs(fx * os - fz * oc), side = Math.sqrt(Math.max(0, 1 - turn * turn)), gap = o === prey ? .1 : pad
        if (Math.abs(ox * os - oz * oc) < o.hl + b.hw * side + ds * .5 * turn + gap && Math.abs(ox * oc + oz * os) < o.hw + b.hw * turn + b.hl * side * .5 + gap) {
          if (o === prey && ram) continue
          free = (i - .5) * ds; hitV = Math.max(0, o.vx * fx + o.vz * fz); cost += (o === prey ? 3 : 9) * (1.25 - i / STEPS); break
        }
      }
      if (free !== Infinity) break
      let wall = false
      colliders.query(x, z, b.hw + .35, shape => {
        if (y + 1.2 < shape.minY || y > shape.maxY - .05) return
        if (colliders.circleHit(shape, x, z, b.hw + .3, touch)) { wall = true; return true }
      })
      if (wall) { free = (i - .5) * ds; cost += 14 * (1.25 - i / STEPS); break }
      const road = map.quickRoad(x, z), out = road ? road.dist - road.road.halfWidth + b.hw : 9
      if (out > 0) {
        if (stray) cost += Math.min(out, 6) * stray * (1.3 - i / STEPS)
        // Off the road: not down a cliff, not into the lake.
        map.groundAt(x, z, ground)
        const steep = Math.abs(ground.y - y) / ds
        if (steep > .55 || ground.surface === 'water') { free = (i - .5) * ds; cost += 12 * (1.25 - i / STEPS) }
        y = ground.y
      } else y = road.road.ys[road.i]
    }
    if (cost < best) { best = cost; b.curve = k; b.free = free; b.freeV = hitV }
  }
}

/** Turns the wheels towards the planned curve. */
export function steerBody(b, dt) {
  const want = clamp(Math.atan(b.curve * b.wheelbase), -b.maxSteer, b.maxSteer), rate = 2.6 * dt
  b.steer += clamp(want - b.steer, -rate, rate)
}
