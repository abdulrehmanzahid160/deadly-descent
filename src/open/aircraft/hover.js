// How a helicopter with a pilot of its own flies: it leans into where it wants to go, slows down in time and stays clear of the ground.
import { clamp, wrapAngle } from '../core/noise.js'

const CLEAR = 20, G = 9.81

/** goal: { x, y, z, vx, vz, heading }. heading is used once it is slow. low: it may come right down to the ground (a landing). */
export function flyHelicopter(body, dt, goal, map, { top = 62, pull = 9, climb = 14, low = false } = {}) {
  const dx = goal.x - body.x, dz = goal.z - body.z, d = Math.hypot(dx, dz), v = Math.min(top, d * .85, Math.sqrt(pull * 1.1 * d)), k = d > .01 ? v / d : 0
  let ax = ((goal.vx || 0) + dx * k - body.vx) * 1.7, az = ((goal.vz || 0) + dz * k - body.vz) * 1.7
  const a = Math.hypot(ax, az), limit = Math.min(1, pull / Math.max(a, .001)); ax *= limit; az *= limit
  body.vx += ax * dt; body.vz += az * dt
  let want = goal.y
  if (!low) for (let t = 0; t <= 3; t += .5) want = Math.max(want, map.heightAt(body.x + body.vx * t, body.z + body.vz * t) + CLEAR)
  const lift = clamp((want - body.y) * (low ? .7 : .9), low ? -5.5 : -climb, climb)
  body.vy += clamp(lift - body.vy, -12 * dt, 12 * dt)
  body.x += body.vx * dt; body.y += body.vy * dt; body.z += body.vz * dt
  const floor = map.heightAt(body.x, body.z), least = low ? floor : floor + 8; if (body.y < least) { body.y = least; body.vy = Math.max(0, body.vy) }
  const speed = Math.hypot(body.vx, body.vz), heading = speed > 7 ? Math.atan2(body.vx, -body.vz) : goal.heading ?? body.heading
  body.heading = wrapAngle(body.heading + clamp(wrapAngle(heading - body.heading) * 1.6, -1.1, 1.1) * dt)
  const s = Math.sin(body.heading), c = Math.cos(body.heading), ahead = ax * s - az * c, side = ax * c + az * s, ease = 1 - Math.exp(-3.2 * dt)
  body.pitch += (clamp(-Math.atan2(ahead, G) * .8 - speed * .0022, -.42, .32) - body.pitch) * ease
  body.roll += (clamp(Math.atan2(side, G) * .9, -.5, .5) - body.roll) * ease
  Object.assign(body, { altitude: body.y - floor, speed, airspeed: speed, verticalSpeed: body.vy, onGround: false, engine: 1 })
  return d
}
