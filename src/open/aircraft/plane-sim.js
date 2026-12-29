import { clamp, lerp, smoothstep, wrapAngle } from '../core/noise.js'
import { createAirframe, axis, approach, G } from './airframe.js'
import { onRunway, speedChange, terrainPath } from './flight-assist.js'
import { LIGHT_PLANE } from './jet-types.js'

const STEP = 1 / 120
const KL = .0135, CL0 = .25, CLA = 4.77, STALL = .262 // Lift per kg at 1 m/s, and the lift curve up to the stall angle.
const CD0 = .025, KI = .055, IDLE_DRAG = .02
const CG = 1.05, MAIN = .35, TRACK = 1.29, TAIL = 5.02, REST = .16 // Gear geometry: height of the centre of mass, main wheels ahead of it, half track, wheelbase, parked attitude.
const SIT = CG * Math.cos(REST) - MAIN * Math.sin(REST) // Height of the centre of mass above y when parked.
const TRAVEL = .11, SPRING = G / TRAVEL, DAMP = 5.2
const TIP = 4.38, CEILING = 950

const lift = a => a <= STALL ? Math.max(-.7, CL0 + CLA * a) : lerp(1.5, .85, smoothstep(STALL, STALL + .16, a))
/** Thrust per kg at full power: strong enough to climb well, falling away towards top speed. */
const pull = v => lerp(1.8, 3.2, smoothstep(20, 44, v)) - Math.max(0, v - 44) * .0255

export function createPlaneSim({ map, colliders, emit }) {
  const wing = r => ({ f: .1, r, radius: .55, y0: .75, y1: 1.2 })
  const air = createAirframe({
    kind: 'plane', map, colliders, emit,
    dims: { hl: 3.9, hw: .8, height: 2.3, mass: 900 },
    probes: [{ f: 2.6, r: 0, radius: .5, y0: .2, y1: 1.7 }, { f: .7, r: 0, radius: .62, y0: .2, y1: 1.9 }, { f: -1.4, r: 0, radius: .5, y0: .6, y1: 1.9 }, { f: -3.9, r: 0, radius: .6, y0: .9, y1: 2.3 }, ...[-3.9, -2.6, -1.4, 1.4, 2.6, 3.9].map(wing)],
  })
  const { body } = air
  body.throttle = 0; body.stall = 0; body.massHeight = CG; body.standHeight = SIT
  body.gear = 0 // How far the wheels hang below their parked position (m), for the model.
  body.controls = { pitch: 0, roll: 0, rudder: 0 }
  let rollRate = 0, hold = null, wasDown = true, climbOut = false

  // Body axes from heading, pitch and roll: forward, right, up.
  const F = [0, 0, 0], R = [0, 0, 0], U = [0, 0, 0]
  function axes() {
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading), sp = Math.sin(body.pitch), cp = Math.cos(body.pitch), sr = Math.sin(body.roll), cr = Math.cos(body.roll)
    F[0] = sh * cp; F[1] = sp; F[2] = -ch * cp
    R[0] = ch * cr + sh * sp * sr; R[1] = -cp * sr; R[2] = sh * cr - ch * sp * sr
    U[0] = ch * sr - sh * sp * cr; U[1] = cp * cr; U[2] = sh * sr + ch * sp * cr
  }

  function step(dt, input) {
    if (body.crashed) { air.wreck(dt); body.throttle = 0; body.stall = 0; air.keepInside(); return }
    const manned = !!input, command = axis(input?.throttle), brake = manned ? Math.max(0, axis(input.brake)) : 1
    body.engine = approach(body.engine, manned ? 1 : 0, dt / (manned ? 2.2 : 3.5))
    const c = body.controls, ease = 1 - Math.exp(-dt * 3.8)
    c.pitch = lerp(c.pitch, axis(input?.pitch), ease)
    c.roll = lerp(c.roll, axis(input?.roll), ease)
    c.rudder = lerp(c.rudder, axis(input?.rudder), ease)
    const { vx, vy, vz } = body, v = Math.hypot(vx, vy, vz), vh = Math.hypot(vx, vz)
    const floor = air.floorAt(body.x, body.z, body.y, body.altitude < 8), height = body.y - floor.y

    // ---- landing gear
    const wheels = body.y + SIT + MAIN * Math.sin(body.pitch) - CG * Math.cos(body.pitch) * Math.cos(body.roll) - TRACK * Math.abs(Math.sin(body.roll))
    const squash = floor.y + TRAVEL - wheels, down = squash > 0
    if (down) {
      const P = axis(input?.pitch), Q = axis(input?.roll), rud = axis(input?.rudder)
      body.throttle = clamp(body.throttle + (manned ? command * .55 : -1) * dt, 0, 1)
      body.stall = 0
      axes()
      const vf = vx * F[0] + vy * F[1] + vz * F[2], vr = vx * R[0] + vy * R[1] + vz * R[2], vu = vx * U[0] + vy * U[1] + vz * U[2]
      const fast = Math.max(v, .01), alpha = v > 2 ? clamp(Math.atan2(-vu, Math.abs(vf)), -.6, .9) : 0
      const beta = v > 2 ? clamp(Math.atan2(vr, Math.abs(vf)), -.8, .8) : 0
      const q = KL * v * v, cl = lift(alpha), L = q * cl
      const D = q * (CD0 + KI * cl * cl + IDLE_DRAG * (1 - body.throttle) ** 2 + beta * beta * .5)
      const T = body.throttle ** 1.7 * body.engine * pull(v) + Math.min(1, body.throttle * 2.6) * body.engine * .75 * smoothstep(9, 2, v)
      const lx = U[0] - vu * vx / (fast * fast), ly = U[1] - vu * vy / (fast * fast), lz = U[2] - vu * vz / (fast * fast)
      const ll = Math.hypot(lx, ly, lz) || 1, Y = -beta * q * 1.1
      let ax = lx / ll * L - vx / fast * D + F[0] * T + R[0] * Y
      let ay = ly / ll * L - vy / fast * D + F[1] * T + R[1] * Y - G
      let az = lz / ll * L - vz / fast * D + F[2] * T + R[2] * Y
      if (floor.water) { air.splash(); return }
      const slope = -(vx * floor.nx + vz * floor.nz) / floor.ny, into = slope - vy
      if (!wasDown) {
        // First touch: how hard, how crooked, and which part first.
        const nose = body.pitch < -.16 ? 4 : 0, tilt = Math.max(0, Math.abs(body.roll) - .3) * 9, skid = Math.max(0, Math.abs(vr) - 7) * .4
        air.strike(into * floor.ny + nose + tilt + skid, onRunway(body.x, body.z, body.heading) ? 4.6 : 3.6, 9, floor.nx, floor.nz)
        if (body.crashed) return
        body.throttle = 0
      } else if (into > 9.5) { air.strike(into, 3.6, 9, floor.nx, floor.nz); if (body.crashed) return }
      const load = Math.max(0, SPRING * squash + DAMP * into), grip = Math.min(1.4, load / G)
      ay += load
      if (squash > .3) { body.y += squash - .3; if (body.vy < slope) body.vy = slope }
      const forward = vx * Math.sin(body.heading) - vz * Math.cos(body.heading), sideways = vx * Math.cos(body.heading) + vz * Math.sin(body.heading)
      const roll = (.016 + floor.rough * .03 + brake * .5) * G * grip, stop = Math.min(Math.abs(forward) / dt, roll) * Math.sign(forward)
      const slip = clamp(sideways * 9, -8, 8) * grip
      const sh = Math.sin(body.heading), ch = Math.cos(body.heading)
      ax -= sh * stop + ch * slip; az -= -ch * stop + sh * slip
      // Steer with the tail wheel: tight at walking pace, gentle on the take-off roll.
      const steer = clamp(rud + Q, -1, 1), angle = steer * lerp(.92, .035, smoothstep(0, 24, Math.abs(forward)))
      const creep = manned && body.throttle > .1 && brake < .5 ? 1.6 : 0
      const rate = clamp(Math.max(Math.abs(forward), creep) * Math.tan(angle) / TAIL, -.95, .95)
      body.yawRate += (rate - body.yawRate) * (1 - Math.exp(-dt * 7))
      body.heading += body.yawRate * dt
      // The tail comes up by itself, and at flying speed the nose rises enough to lift off without any key.
      const uphill = Math.atan2(-(floor.nx * sh - floor.nz * ch), floor.ny), across = Math.atan2(floor.nx * ch + floor.nz * sh, floor.ny)
      let want = lerp(REST, .035, smoothstep(12, 20, v)) + smoothstep(30.5, 33, v) * .09 * smoothstep(.45, .7, body.throttle)
      if (P > 0) want = Math.max(want, lerp(want, .175, P * smoothstep(20, 26, v)))
      if (P < 0) want += P * .03
      body.pitch += clamp((uphill + want - body.pitch) * 4, -.6, .6) * dt
      body.roll += (across - body.roll) * (1 - Math.exp(-dt * 6 * grip)); rollRate = 0
      hold = null
      body.vx += ax * dt; body.vy += ay * dt; body.vz += az * dt
      if (Math.hypot(body.vx, body.vz) < .06 && (!manned || brake)) body.vx = body.vz = 0
    } else {
      if (wasDown) climbOut = v > 20 && command > .3 && height < 10
      if (height > 42 || Math.abs(c.pitch) > .12 || command < 0) climbOut = false
      const spec = LIGHT_PLANE, slow = smoothstep(spec.rotate * 1.04, spec.rotate * .78, v)
      body.stall = lerp(body.stall, slow, ease)
      body.throttle = lerp(body.throttle, manned ? Math.max(command, .15, slow) : 0, ease)
      hold ??= body.y
      let target = clamp((hold - body.y) * .013, -.12, .12)
      if (climbOut) { target = .11; hold = body.y }
      if (Math.abs(c.pitch) > .012) { target = c.pitch * spec.pull; hold = body.y }
      target = manned ? lerp(target, -.12, slow) : -.045
      target = terrainPath(map, body, height, v, c.pitch, target)
      if (height < 7 && c.pitch > -.72 && v < spec.rotate * 1.33) target = Math.max(target, -(2.6 + height * .32) / Math.max(v, 10))
      const path = lerp(Math.atan2(vy, vh), Math.min(target, (CEILING - body.y) * .015), 1 - Math.exp(-dt * 2.5))
      const edge = air.edgeTurn(vh, spec.turn * .61, true)
      const askBank = edge ? Math.sign(edge) * spec.bank : clamp(c.roll + c.rudder * .23, -1, 1) * spec.bank * (1 - slow * .75)
      rollRate = clamp((askBank - body.roll) * 2.7, -spec.rollRate, spec.rollRate)
      body.roll += rollRate * dt
      body.yawRate = edge || (Math.sin(body.roll) * spec.turn + c.rudder * .08) * smoothstep(spec.rotate * .55, spec.rotate, v)
      const course = wrapAngle((vh > 1 ? Math.atan2(vx, -vz) : body.heading) + body.yawRate * dt)
      const speed = Math.max(0, v + speedChange(spec, v, manned ? command : -.25, manned ? brake : 0, manned ? body.engine : .8) * dt)
      body.heading = course
      body.pitch = path + lerp(.115, .024, smoothstep(spec.rotate, 60, v))
      body.vx = Math.sin(course) * speed * Math.cos(path)
      body.vy = speed * Math.sin(path)
      body.vz = -Math.cos(course) * speed * Math.cos(path)
    }
    wasDown = down; body.onGround = down
    body.gear = clamp(TRAVEL - Math.max(0, squash), -.08, TRAVEL)
    body.x += body.vx * dt; body.y += body.vy * dt; body.z += body.vz * dt
    if (height < 7) scrape(v)
    air.hitObstacles(3, 11)
    air.keepInside()
  }

  /** Wing tips, propeller and belly against the ground. */
  function scrape(v) {
    if (body.crashed) return
    const cg = body.y + SIT, sr = Math.sin(body.roll), ch = Math.cos(body.heading), sh = Math.sin(body.heading)
    if (Math.abs(sr) > .12) {
      const s = Math.sign(sr), tip = cg + .08 - TIP * Math.abs(sr), under = map.heightAt(body.x + ch * TIP * s, body.z + sh * TIP * s) - tip
      if (under > 0) {
        const hard = Math.abs(body.roll) > .62 && v > 18
        if (hard || Math.abs(rollRate) > .4) air.strike(hard ? 10 : 4.2, 3.6, 9)
        body.roll -= s * Math.min(.05, under / TIP); rollRate = -s * .3
      }
    }
    const nose = cg - .75 + Math.sin(body.pitch) * 3.1, ahead = map.heightAt(body.x + sh * 3.1, body.z - ch * 3.1)
    if (ahead > nose && v > 6) air.strike(v * .45, 3, 9)
  }

  body.update = (dt, input) => {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, .1)
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6))
    if (dt > 0) for (let i = 0; i < n; i++) step(dt / n, input)
    body.heading = wrapAngle(body.heading)
    air.measure()
  }
  body.place = (x, z, heading = 0) => {
    const f = air.reset(x, z, heading), sh = Math.sin(heading), ch = Math.cos(heading)
    body.throttle = 0; body.stall = 0; body.gear = 0; rollRate = 0; hold = null; wasDown = true; climbOut = false
    body.controls.pitch = body.controls.roll = body.controls.rudder = 0
    body.pitch = REST + Math.atan2(-(f.nx * sh - f.nz * ch), f.ny); body.roll = Math.atan2(f.nx * ch + f.nz * sh, f.ny)
    air.measure()
  }
  body.repair = () => {
    if (body.crashed) body.place(body.x, body.z, body.heading)
    body.health = 1
  }
  return body
}
