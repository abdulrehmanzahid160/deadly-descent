// The president's planes come when they are called: down the approach, along the runway, off it and up to the stand. The captain flies,
// so this is a path in space and time; the flight model takes over again once the aircraft stands.
import { clamp, wrapAngle } from '../core/noise.js'

const AIR = 950, GLIDE = .075, FAST = 66, TAXI = 9, CURVE = 24, FLARE = 160, ROLL = 430 // Metres before the runway, slope, m/s, m/s, metres, metres, longest landing roll.

/** Way of an arrival. runway: { x, z, length, heading }. stop: { x, z }. It comes in from the far end and turns off right in front of the stand.
 *  Everything is worked out in the runway's own frame, x along it and z to its right, and turned into the world at the end. */
export function planArrival(runway, stop) {
  const { heading = Math.PI / 2 } = runway, sin = Math.sin(heading), cos = Math.cos(heading), away = { x: stop.x - runway.x, z: stop.z - runway.z }, stand = { x: away.x * sin - away.z * cos, z: away.x * cos + away.z * sin }
  const dir = stand.x < 0 ? -1 : 1, up = Math.sign(stand.z) || -1, turn = stand.x - dir * CURVE, first = -dir * (runway.length / 2 - 45), touch = Math.abs(turn - first) > ROLL ? turn - dir * ROLL : first
  const roll = Math.abs(turn - touch), arc = CURVE * Math.PI / 2, last = Math.max(0, Math.abs(stand.z) - CURVE), total = AIR + roll + arc + last
  /** Position d metres along the way. */
  function at(d, out = {}) {
    along(d, out)
    const { x, z } = out; out.x = runway.x + x * sin + z * cos; out.z = runway.z - x * cos + z * sin; out.heading = wrapAngle(out.heading + heading - Math.PI / 2)
    return out
  }
  function along(d, out) {
    if (d < AIR + roll) { out.x = touch + dir * (d - AIR); out.z = 0; out.heading = dir * Math.PI / 2; const left = AIR - d; out.up = left <= 0 ? 0 : left < FLARE ? left * left / FLARE * GLIDE * .5 : (left - FLARE / 2) * GLIDE; out.pitch = left > 0 ? .02 + .07 * clamp(1 - left / (FLARE * 1.6), 0, 1) : .09 * clamp(1 + left / 70, 0, 1) } else if (d < AIR + roll + arc) {
      const a = (d - AIR - roll) / CURVE; out.x = turn + dir * Math.sin(a) * CURVE; out.z = up * (1 - Math.cos(a)) * CURVE; out.heading = dir * (Math.PI / 2 + (up > 0 ? a : -a)); out.up = 0; out.pitch = 0
    } else { out.x = stand.x; out.z = up * (CURVE + d - AIR - roll - arc); out.heading = up > 0 ? Math.PI : 0; out.up = 0; out.pitch = 0 }
  }
  /** Speed at d: down to walking pace over the whole length of the landing roll. */
  function speed(d) { if (d < AIR) return FAST; if (d < AIR + roll) { const k = (d - AIR) / Math.max(1, roll - 30); return Math.sqrt(Math.max(TAXI * TAXI, FAST * FAST - (FAST * FAST - TAXI * TAXI) * k)) } return Math.max(.8, Math.min(TAXI, Math.sqrt(Math.max(0, total - d) * 2.4))) }
  return { total, at, speed, touch: AIR }
}

export function createShuttle({ map, pose, play = () => {} }) {
  const flying = new Map(), p = {}
  return {
    has: vehicle => flying.has(vehicle),
    /** done(): called once the aircraft stands. */
    send(vehicle, runway, stop, done = () => {}) { const { body } = vehicle; body.place(stop.x, stop.z, 0); body.repair(); flying.set(vehicle, { way: planArrival(runway, stop), d: 0, stop, done, landed: false, passed: false }); this.step(vehicle, 0); for (let i = 0; i < 20; i++) body.idle?.(.1) }, // The door is shut and the stairs are up before anybody sees it.
    step(vehicle, dt) {
      const trip = flying.get(vehicle), { body } = vehicle, { way } = trip, v = way.speed(trip.d); trip.d = Math.min(way.total, trip.d + v * dt); way.at(trip.d, p)
      const y = map.heightAt(p.x, p.z), base = p.up > 0 ? Math.max(y, map.heightAt(trip.stop.x, trip.stop.z)) : y
      Object.assign(body, { x: p.x, z: p.z, y: base + p.up, heading: p.heading, pitch: p.pitch, roll: 0, vx: Math.sin(p.heading) * v, vz: -Math.cos(p.heading) * v, vy: 0, altitude: p.up, airspeed: v, onGround: p.up < .05, gearDown: 1, engine: .7, throttle: p.up < .05 ? .15 : .4 })
      body.idle?.(dt); pose(vehicle)
      if (!trip.passed && trip.d > AIR * .3) { trip.passed = true; play('flyby', { volume: .5, rate: .7 }) } if (!trip.landed && trip.d > AIR) { trip.landed = true; play('scrape', { volume: .25 }) }
      if (trip.d >= way.total - .05) { flying.delete(vehicle); body.place(trip.stop.x, trip.stop.z, p.heading); vehicle.awake = 1.5; pose(vehicle); trip.done() }
    },
    cancel(vehicle) { flying.delete(vehicle) }, clear() { flying.clear() },
  }
}
