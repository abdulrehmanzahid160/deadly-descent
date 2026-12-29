// Assisted helicopter: the keys ask for a speed, the autopilot tilts the machine to get it, and everything has weight.
import { clamp, smoothstep } from '../core/noise.js'
import { createAirframe, axis, approach, G } from './airframe.js'

const STEP = 1 / 60
const TOP = 62, BACK = 15, SIDE = 15, CLIMB = 10, SINK = 8, HOP = 17 // m/s; HOP = climb when the ground rises ahead
const CEILING = 700
const drag = v => v * (.012 + .00062 * Math.abs(v))

export function createHeliSim({ map, colliders, emit }) {
  const air = createAirframe({
    kind: 'heli', map, colliders, emit,
    dims: { hl: 5.1, hw: 1.1, height: 3.4, mass: 2400 },
    probes: [
      { f: 2.2, r: 0, radius: .85, y0: .3, y1: 2.3 }, { f: .6, r: 0, radius: 1.05, y0: 0, y1: 2.9 }, { f: -1.2, r: 0, radius: 1, y0: 0, y1: 2.9 },
      { f: -3.6, r: 0, radius: .5, y0: 1.5, y1: 2.5 }, { f: -6.1, r: 0, radius: .75, y0: 1, y1: 3.8 }, { f: 0, r: 0, radius: 4.7, y0: 2.8, y1: 3.4, air: true },
    ],
  })
  const { body } = air
  // Tilt of the rotor disc and how fast it is changing; the fuselage follows most of it.
  let tiltF = 0, tiltFv = 0, tiltS = 0, tiltSv = 0, hold = null, time = 0
  body.controls = { forward: 0, side: 0, turn: 0, lift: 0 }

  // What the ground ahead asks for: a climb rate, and a speed at which that climb is enough.
  const ahead = { climb: 0, speed: TOP }
  function lookAhead(speed) {
    ahead.climb = 0; ahead.speed = TOP
    if (speed < 3) return
    const dx = body.vx / speed, dz = body.vz / speed
    for (let d = 14; d < 400; d *= 1.32) {
      const rise = map.heightAt(clamp(body.x + dx * d, -2040, 2040), clamp(body.z + dz * d, -2040, 2040)) + 9 - body.y
      if (rise <= 0) continue
      ahead.climb = Math.max(ahead.climb, Math.min(HOP, rise / d * speed * 1.25))
      ahead.speed = Math.min(ahead.speed, Math.max(5, HOP * .8 * d / rise))
    }
  }

  function fly(dt, input, manned) {
    const f = axis(input.forward), s = axis(input.strafe), turn = axis(input.turn), lift = manned ? axis(input.lift) : 0
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading), vf = body.vx * sh - body.vz * ch, vs = body.vx * ch + body.vz * sh
    const speed = Math.hypot(vf, vs), floor = air.floorAt(body.x, body.z, body.y), height = body.y - floor.y
    const power = smoothstep(.55, .92, body.engine)

    // Turning: quick in the hover, wide at speed. The disc banks to carry the machine round.
    const edge = air.edgeTurn(speed, .16)
    const rate = edge && speed > 8 ? edge : turn * Math.min(1.35, 14.5 / Math.max(1, Math.abs(vf)))
    body.yawRate += (rate - body.yawRate) * (1 - Math.exp(-dt * 3.4))
    body.heading += body.yawRate * dt

    // Rising ground: fly over it, slower where it is steep. Holding the down key switches this help off.
    const guard = manned && lift >= 0
    if (guard) lookAhead(speed)
    const wantF = f > 0 ? Math.min(f * TOP, guard ? ahead.speed : TOP) : f * BACK
    const askF = clamp((wantF - vf) * .55, -7.6, 6.4) + drag(vf)
    const askS = (vf * body.yawRate + clamp((s * SIDE - vs) * .95, -6.5, 6.5)) / 1.6 + drag(vs)
    const spring = (value, speedNow, target) => (target - value) * 17 - speedNow * 7.2
    tiltFv += spring(tiltF, tiltFv, clamp(Math.atan(askF / G), -.6, .6)) * dt; tiltF += tiltFv * dt
    tiltSv += spring(tiltS, tiltSv, clamp(Math.atan(askS / G), -.75, .75)) * dt; tiltS += tiltSv * dt
    const af = (G * Math.tan(tiltF) - drag(vf)) * power, as = (G * Math.tan(tiltS) * 1.6 - drag(vs) * 1.6) * power
    body.vx += (sh * af + ch * as) * dt; body.vz += (-ch * af + sh * as) * dt

    // Height: keys climb or sink, otherwise it holds. Close to the ground the air cushion slows the last metres.
    let climb
    if (!manned) { climb = -Math.min(6, .7 + height * .4); hold = null }
    else if (Math.abs(lift) > .02) { climb = lift > 0 ? lift * CLIMB : lift * SINK; hold = null }
    else { hold ??= body.y + body.vy * .8; climb = clamp((hold - body.y) * 1.4, -4, 4) }
    if (guard && ahead.climb > climb) { climb = ahead.climb; hold = null }
    if (climb > 0) climb *= smoothstep(CEILING + 12, CEILING - 70, body.y)
    if (body.y > CEILING + 12) climb = Math.min(climb, -(body.y - CEILING - 12) * .3)
    if (climb < 0) climb = Math.max(climb, -(1.5 + height * .55))
    const push = clamp((climb - body.vy) * 2.7, -7, 8)
    body.vy += (push * power - (manned ? G : 0) * (1 - power) + (manned ? 0 : push * (1 - power))) * dt

    body.x += body.vx * dt; body.y += body.vy * dt; body.z += body.vz * dt
    // The hover is never perfectly still.
    const calm = 1 / (1 + speed * .12)
    body.pitch = -tiltF * .62 + Math.sin(time * 1.3) * .007 * calm
    body.roll = tiltS * .92 + Math.sin(time * 1.7 + 1) * .009 * calm
    touch(manned)
  }

  function touch(manned) {
    const floor = air.floorAt(body.x, body.z, body.y, true)
    if (body.y > floor.y) return
    if (floor.water) { air.splash(); return }
    const { nx, ny, nz } = floor, into = -(body.vx * nx + body.vy * ny + body.vz * nz), across = Math.hypot(body.vx, body.vz)
    // Skids forgive a firm arrival. Sliding on at speed or flying into a slope does not end well.
    air.strike(into + Math.max(0, across - 5) * .3, 4.2, 12, nx, nz)
    body.y = floor.y
    if (into > 0) { body.vx += nx * into; body.vz += nz * into; body.vy = into > 3 ? into * .22 : 0 }
    if (into <= 3 || !manned) { body.onGround = true; hold = null }
  }

  function sit(dt, input, manned) {
    const floor = air.floorAt(body.x, body.z, body.y, true)
    if (body.y > floor.y + .2) { body.onGround = false; hold = null; return }
    const speed = Math.hypot(body.vx, body.vz), grip = Math.max(0, 1 - (5 + floor.rough * 2) * dt / Math.max(speed, .01))
    body.vx *= grip; body.vz *= grip; body.vy = 0; body.y = floor.y
    if (floor.ny < .88) { body.vx += floor.nx * 6 * dt; body.vz += floor.nz * 6 * dt } // Too steep to stand on.
    body.x += body.vx * dt; body.z += body.vz * dt
    body.yawRate *= Math.exp(-dt * 8); body.heading += body.yawRate * dt
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading), ease = 1 - Math.exp(-dt * 7)
    body.pitch += (Math.atan2(-(floor.nx * sh - floor.nz * ch), floor.ny) - body.pitch) * ease
    body.roll += (Math.atan2(floor.nx * ch + floor.nz * sh, floor.ny) - body.roll) * ease
    tiltF = tiltS = tiltFv = tiltSv = 0
    if (manned && axis(input.lift) > .05 && body.engine > .8) { body.onGround = false; hold = null; body.vy = .4 }
  }

  const IDLE = {}
  function step(dt, input) {
    time += dt
    if (body.crashed) { air.wreck(dt); air.keepInside(); return }
    const manned = !!input
    // With nobody aboard in the air the rotor keeps turning until it is down. On the ground it is braked to a stop
    // within 3 s, because the game stops updating a parked aircraft after that.
    body.engine = manned ? approach(body.engine, 1, dt / 3.6) : approach(body.engine, body.onGround ? 0 : .4, dt / (body.onGround ? 2.7 : 8))
    const c = body.controls, k = 1 - Math.exp(-dt * 9), from = input || IDLE
    c.forward += (axis(from.forward) - c.forward) * k; c.side += (axis(from.strafe) - c.side) * k; c.turn += (axis(from.turn) - c.turn) * k; c.lift += (axis(from.lift) - c.lift) * k
    if (body.onGround) sit(dt, from, manned); else fly(dt, from, manned)
    air.hitObstacles(2.6, 12)
    air.keepInside()
  }

  body.update = (dt, input) => {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, .1)
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6))
    if (dt > 0) for (let i = 0; i < n; i++) step(dt / n, input)
    air.measure()
  }
  body.place = (x, z, heading = 0) => {
    air.reset(x, z, heading); tiltF = tiltFv = tiltS = tiltSv = 0; hold = null
    sit(1, IDLE, false); air.measure()
  }
  body.repair = () => {
    if (body.crashed) body.place(body.x, body.z, body.heading)
    body.health = 1
  }
  return body
}
