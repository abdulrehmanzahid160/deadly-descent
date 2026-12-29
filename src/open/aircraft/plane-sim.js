// Light tail-dragger. Real forces (lift, drag, thrust, sideslip) with an autopilot under the keys: it coordinates turns,
// levels out when the keys are released, will not stall on its own and softens the last metres of a landing.
import { clamp, lerp, smoothstep, wrapAngle } from '../core/noise.js'
import { createAirframe, axis, approach, G } from './airframe.js'

const STEP = 1 / 120
const KL = .0135, CL0 = .25, CLA = 4.77, STALL = .262 // Lift per kg at 1 m/s, and the lift curve up to the stall angle.
const CD0 = .025, KI = .055, IDLE_DRAG = .02
const V_STALL = 22, V_SAFE = 32
const CG = 1.05, MAIN = .35, TRACK = 1.29, TAIL = 5.02, REST = .16 // Gear geometry: height of the centre of mass, main wheels ahead of it, half track, wheelbase, parked attitude.
const SIT = CG * Math.cos(REST) - MAIN * Math.sin(REST) // Height of the centre of mass above y when parked.
const TRAVEL = .11, SPRING = G / TRAVEL, DAMP = 5.2
const TIP = 4.38, MAX_BANK = 1.13, CEILING = 950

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
  let rollRate = 0, hold = null, drop = 0, wasDown = true, side = 1, climbOut = false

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
    const manned = !!input, from = input || {}
    const P = manned ? axis(from.pitch) : 0, Q = manned ? axis(from.roll) : 0, rud = manned ? axis(from.rudder) : 0
    const brake = manned ? Math.max(0, axis(from.brake)) : 1
    body.engine = approach(body.engine, manned ? 1 : 0, dt / (manned ? 2.2 : 3.5))
    body.throttle = manned ? clamp(body.throttle + axis(from.throttle) * .55 * dt, 0, 1) : approach(body.throttle, 0, dt)
    const c = body.controls, ease = 1 - Math.exp(-dt * 10)
    c.pitch += (P - c.pitch) * ease; c.roll += (Q - c.roll) * ease; c.rudder += (clamp(rud + (body.onGround ? Q : 0), -1, 1) - c.rudder) * ease

    axes()
    const { vx, vy, vz } = body, v = Math.hypot(vx, vy, vz), vh = Math.hypot(vx, vz)
    const vf = vx * F[0] + vy * F[1] + vz * F[2], vr = vx * R[0] + vy * R[1] + vz * R[2], vu = vx * U[0] + vy * U[1] + vz * U[2]
    const fast = Math.max(v, .01), alpha = v > 2 ? clamp(Math.atan2(-vu, Math.abs(vf)), -.6, .9) : 0, beta = v > 2 ? clamp(Math.atan2(vr, Math.abs(vf)), -.8, .8) : 0
    const climbAngle = v > 3 ? Math.atan2(vy, Math.max(vh, .1)) : body.pitch
    const floor = air.floorAt(body.x, body.z, body.y, body.altitude < 8), height = body.y - floor.y
    const q = KL * v * v, flying = smoothstep(9, 24, v)

    // ---- forces per kg
    const cl = lift(alpha), stalled = body.onGround ? 0 : smoothstep(STALL - .02, STALL + .05, alpha) * smoothstep(4, 10, v)
    body.stall = body.onGround ? 0 : Math.max(stalled, drop > 0 ? .75 : 0, P > .3 ? smoothstep(V_STALL * 1.22, V_STALL * .98, v) * .7 : 0)
    const L = q * cl, D = q * (CD0 + KI * cl * cl + IDLE_DRAG * (1 - body.throttle) ** 2 + stalled * .1 + beta * beta * .5)
    const power = body.throttle ** 1.7 * body.engine
    // A little extra push at walking pace makes taxiing painless.
    const T = power * pull(v) + (body.onGround ? Math.min(1, body.throttle * 2.6) * body.engine * .75 * smoothstep(9, 2, v) : 0)
    const ceiling = smoothstep(CEILING + 60, CEILING - 60, body.y)
    // Lift acts square to the flight path, in the plane of the fin.
    let lx = U[0] - vu * vx / (fast * fast), ly = U[1] - vu * vy / (fast * fast), lz = U[2] - vu * vz / (fast * fast)
    const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll
    const Y = -beta * q * 1.1
    let ax = lx * L - vx / fast * D + F[0] * T + R[0] * Y, ay = ly * L - vy / fast * D + F[1] * T + R[1] * Y - G, az = lz * L - vz / fast * D + F[2] * T + R[2] * Y

    // ---- landing gear
    const wheels = body.y + SIT + MAIN * Math.sin(body.pitch) - CG * Math.cos(body.pitch) * Math.cos(body.roll) - TRACK * Math.abs(Math.sin(body.roll))
    const squash = floor.y + TRAVEL - wheels, down = squash > 0
    if (down) {
      if (floor.water) { air.splash(); return }
      const slope = -(vx * floor.nx + vz * floor.nz) / floor.ny, into = slope - vy
      if (!wasDown) {
        // First touch: how hard, how crooked, and which part first.
        const nose = body.pitch < -.16 ? 4 : 0, tilt = Math.max(0, Math.abs(body.roll) - .3) * 9, skid = Math.max(0, Math.abs(vr) - 7) * .4
        air.strike(into * floor.ny + nose + tilt + skid, 3.6, 9, floor.nx, floor.nz)
        if (body.crashed) return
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
      hold = null; drop = 0
    } else {
      // ---- in the air: fly by rates about the body axes
      if (wasDown) climbOut = body.throttle > .6 && v > 20
      else if (height > 45 || body.throttle < .5 || P < -.3) climbOut = false
      const n0 = G * Math.cos(climbAngle), cb = Math.max(Math.cos(body.roll), .42)
      let accel = n0 / cb, limit = STALL - .05
      const edge = air.edgeTurn(v, .17)
      if (Math.abs(P) > .02 && !(edge && P < 0)) {
        // Near the ground after take-off the elevator eases off before the wing gives up.
        const guard = height < 45 && P > 0 && body.throttle > .4 ? smoothstep(V_STALL * 1.1, V_STALL * 1.45, v) : 1
        const room = P > 0 ? smoothstep(1.02, .72, body.pitch) * ceiling : smoothstep(-.95, -.65, body.pitch)
        accel += P * guard * room * (P > 0 ? 22 : 15)
        if (P > .3 && guard === 1) limit = STALL + .1
        hold = null
      } else {
        // Hands off: hold the height, or glide at a safe speed when there is not enough power for that.
        if (hold === null && Math.abs(climbAngle) < .05) hold = body.y
        let path = hold === null ? 0 : clamp((hold - body.y) * .012, -.07, .09)
        // After a take-off without touching the elevator, climb away gently.
        if (climbOut) { path = .1; hold = null }
        if (v < V_SAFE) { path = Math.min(path, -(V_SAFE - v) * .034); hold = null }
        path = Math.max(path, -.16)
        if (body.throttle > .35 && v > 28 && height > 6) for (let t = 1.5; t < 7; t += 1.5) {
          const rise = map.heightAt(clamp(body.x + vx * t, -2040, 2040), clamp(body.z + vz * t, -2040, 2040)) + 16 - body.y
          if (rise > 0) { path = Math.max(path, Math.min(.42, rise / (vh * t) * 1.3)); hold = null }
        }
        if (height < 9) path = Math.max(path, -(.55 + height * .2) / Math.max(v, 12)) // Flare.
        accel += clamp((path - climbAngle) * v * 1.1, -6, 9)
      }
      accel = Math.min(accel, 4.3 * G)
      if (stalled > .85) drop = .8
      drop = Math.max(0, drop - dt)
      const ask = clamp((accel / Math.max(q, .5) - CL0) / CLA, -.15, drop > 0 ? STALL - .16 : limit)
      const pitchRate = clamp((ask - alpha) * 5.5, -1.5, 1.5) * flying + (L - G * U[1]) / Math.max(v, 12) - (1 - flying) * .5 * smoothstep(-.7, -.2, body.pitch) - (drop > 0 ? .32 : 0)
      const yawRate = beta * 3.2 * flying + (Y - G * R[1]) / Math.max(v, 12) + rud * .32 * flying
      const bank = edge && Math.abs(edge) > 0 ? clamp(Math.atan(v * edge / G), -1.1, 1.1) : null
      let ask2
      if (bank !== null) ask2 = clamp((bank - body.roll) * 2.4, -1.6, 1.6)
      else if (Math.abs(Q) > .02) ask2 = Q * 1.75 * clamp((MAX_BANK - body.roll * Math.sign(Q)) / .35, -.5, 1)
      else ask2 = clamp(-body.roll * .95, -.65, .65)
      if (drop > 0) ask2 += .3 * side
      rollRate += (ask2 * flying - rollRate) * (1 - Math.exp(-dt * 7.5))
      const sr = Math.sin(body.roll), cr = Math.cos(body.roll), cp = Math.max(.3, Math.cos(body.pitch))
      let turn = (pitchRate * sr + yawRate * cr) / cp
      if (bank !== null) {
        // The turn-back is exact: heading and flight path swing round together.
        const extra = edge - turn; turn = edge
        const s = Math.sin(extra * dt), k = Math.cos(extra * dt), ox = body.vx; body.vx = ox * k - body.vz * s; body.vz = body.vz * k + ox * s
      }
      body.yawRate = turn
      body.heading += turn * dt
      body.pitch = clamp(body.pitch + (pitchRate * cr - yawRate * sr) * dt, -1.25, 1.25)
      body.roll = clamp(body.roll + (rollRate + turn * Math.sin(body.pitch)) * dt, -1.5, 1.5)
      if (drop === 0) side = body.roll < 0 ? -1 : 1
    }
    wasDown = down; body.onGround = down
    body.gear = clamp(TRAVEL - Math.max(0, squash), -.08, TRAVEL)
    body.vx += ax * dt; body.vy += ay * dt; body.vz += az * dt
    if (down && !manned && Math.hypot(body.vx, body.vz) < .06) body.vx = body.vz = 0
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
    body.throttle = 0; body.stall = 0; body.gear = 0; rollRate = 0; hold = null; drop = 0; wasDown = true; climbOut = false
    body.pitch = REST + Math.atan2(-(f.nx * sh - f.nz * ch), f.ny); body.roll = Math.atan2(f.nx * ch + f.nz * sh, f.ny)
    air.measure()
  }
  body.repair = () => {
    if (body.crashed) body.place(body.x, body.z, body.heading)
    body.health = 1
  }
  return body
}
