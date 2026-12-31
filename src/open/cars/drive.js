// The player's car: a rigid body on four sprung wheels. Pure logic, runs in Node.
// Inside this file angular velocity (wx, wy, wz) is right-handed about the world axes; the public yawRate is -wy.
import { PLAY_LIMIT } from '../core/mapData.js'
import { clamp, lerp, smoothstep } from '../core/noise.js'
import { resolveContact } from '../core/dynamics.js'
import { DEFAULT_DIMS, SURFACES, TUNINGS } from './drive-tunings.js'
import { poseModel } from './drive-pose.js'

export { TUNINGS }

const G = 9.81, STEP = 1 / 120, MAX_DT = .1
const SLOW = 4 // Slip is measured against at least this speed (m/s), which keeps the tyres calm near standstill.
const CURVE = 1.4, BEND = Math.tan(Math.PI / 2 / CURVE) // Tyre curve sin(C atan(B x)): 1 at x = 1, then it falls.
const tyreCurve = x => Math.sin(CURVE * Math.atan(BEND * x))
/** Slip (as a share of the peak) that gives this share of the peak force. */
const slipFor = force => Math.tan(Math.asin(clamp(force, -.985, .985)) / CURVE) / BEND
const approach = (v, target, step) => v < target ? Math.min(target, v + step) : Math.max(target, v - step)
const num = (v, a, b) => Number.isFinite(v) ? clamp(v, a, b) : 0
/** Engine torque over rev share (1 = red line). */
const torqueAt = n => n > 1.03 ? 0 : (.72 + 1.12 * n - .92 * n * n) * (n > 1 ? (1.03 - n) / .03 : 1)
const PEAK_POWER = Math.max(...Array.from({ length: 101 }, (_, i) => torqueAt(i / 100) * i / 100))

export function createCar({ map, colliders = null, emit = () => {}, dims, tuning = TUNINGS.super }) {
  const T = typeof tuning === 'string' ? TUNINGS[tuning] : tuning, D = { ...DEFAULT_DIMS, ...dims }
  const mass = T.mass, L = D.wheelbase, half = D.track / 2, radius = D.wheelRadius, cgBack = L * (T.rearLoad - .5)
  const inertiaX = mass * ((D.length * .82) ** 2 + 1.2) / 12, inertiaY = mass * (D.length ** 2 + D.width ** 2) / 12 * .92, inertiaZ = mass * (D.width ** 2 + 1.6) / 12 * 1.15
  const gears = T.gears.map(v => v / 3.6), top = T.top / 3.6, topGear = gears.findIndex(v => v > top * 1.005)
  const enginePush = (gear, n) => T.power / PEAK_POWER * torqueAt(n) / gears[gear]
  // Air drag is chosen so that the engine runs out of push exactly at the tuned top speed.
  const drag = (Math.max(...gears.slice(Math.max(0, topGear)).map((v, i) => enginePush(Math.max(0, topGear) + i, top / v))) - SURFACES.asphalt.roll * mass * G) / top ** 2

  const wheels = [[-1, 1], [1, 1], [-1, 0], [1, 0]].map(([side, front]) => {
    const share = front ? 1 - T.rearLoad : T.rearLoad, f = T.spring[front ? 0 : 1] * Math.PI * 2, load = mass * G * share / 2
    return {
      x: side * half, z: front ? -L / 2 : L / 2, front: !!front, left: side < 0, compression: 0, spin: 0, sliding: 0, wx: 0, wy: 0, wz: 0, surface: 'asphalt', load, grounded: true,
      still: load, k: mass * share / 2 * f * f, c: 2 * T.damping * f * mass * share / 2, sag: G / (f * f), bar: T.roll[front ? 0 : 1], grip: T.grip[front ? 0 : 1],
      omega: 0, side: 0, squash: 0, force: 0, mx: 0, my: 0, mz: 0, gy: 0, ground: {},
    }
  })
  const car = {
    kind: 'car', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0,
    hl: D.length / 2, hw: D.width / 2, height: D.height, mass, dims: D, tuning: T, wheels,
    engineOn: true, flooded: false, speed: 0, slip: 0, drift: 0, gear: 'N', rpm: 0, boost: 1, boosting: false, health: 100, airborne: false, airTime: 0, landing: 0,
    surface: 'asphalt', upsideDown: false, steerAngle: 0, steer: 0, throttle: 0, braking: 0, reversing: false, bodyPitch: 0, bodyRoll: 0, lift: 0,
    update, place, stop, repair, damage, applyTo: group => poseModel(group, car),
  }

  // Centre of mass, orientation (quaternion and its axes: right R, up U, forward F), angular velocity.
  let cx = 0, cy = 0, cz = 0, qx = 0, qy = 0, qz = 0, qw = 1, wx = 0, wy = 0, wz = 0
  let Rx = 1, Ry = 0, Rz = 0, Ux = 0, Uy = 1, Uz = 0, Fx = 0, Fy = 0, Fz = -1
  let nx = 0, ny = 1, nz = 0 // Ground plane under the wheels.
  let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0 // Force and torque of this step.
  let gear = 0, shifting = 0, revs = .12, reverseWait = 0, boostRest = 0, scrapeRest = 0, stuckTime = 0, pathRate = 0, pedal = 0, flip = false, tumble = 0
  const seen = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vy: 0, vz: 0, yawRate: 0 }
  const good = { x: 0, z: 0, heading: 0 }, scratch = {}, normal = { x: 0, y: 1, z: 0 }

  function axes() {
    const l = 1 / Math.hypot(qx, qy, qz, qw); qx *= l; qy *= l; qz *= l; qw *= l
    Rx = 1 - 2 * (qy * qy + qz * qz); Ry = 2 * (qx * qy + qw * qz); Rz = 2 * (qx * qz - qw * qy)
    Ux = 2 * (qx * qy - qw * qz); Uy = 1 - 2 * (qx * qx + qz * qz); Uz = 2 * (qy * qz + qw * qx)
    Fx = -2 * (qx * qz + qw * qy); Fy = -2 * (qy * qz - qw * qx); Fz = -(1 - 2 * (qx * qx + qy * qy))
  }
  function orient(heading, pitch, roll) {
    const a = Math.cos(-heading / 2), b = Math.sin(-heading / 2), c = Math.cos(pitch / 2), d = Math.sin(pitch / 2), e = Math.cos(-roll / 2), f = Math.sin(-roll / 2)
    qx = a * d * e + b * c * f; qy = b * c * e - a * d * f; qz = a * c * f - b * d * e; qw = a * c * e + b * d * f
    axes()
  }
  const force = (px, py, pz, x, y, z) => {
    fx += x; fy += y; fz += z
    tx += py * z - pz * y; ty += pz * x - px * z; tz += px * y - py * x
  }
  /** World torque (or angular impulse) to a change of angular velocity. */
  function twist(x, y, z) {
    const a = (x * Rx + y * Ry + z * Rz) / inertiaX, b = (x * Ux + y * Uy + z * Uz) / inertiaY, c = (x * Fx + y * Fy + z * Fz) / inertiaZ
    wx += Rx * a + Ux * b + Fx * c; wy += Ry * a + Uy * b + Fy * c; wz += Rz * a + Uz * b + Fz * c
  }
  function pointMass(px, py, pz, x, y, z) {
    const a = py * z - pz * y, b = pz * x - px * z, c = px * y - py * x
    return 1 / (1 / mass + (a * Rx + b * Ry + c * Rz) ** 2 / inertiaX + (a * Ux + b * Uy + c * Uz) ** 2 / inertiaY + (a * Fx + b * Fy + c * Fz) ** 2 / inertiaZ)
  }
  /** Stops a point of the body from moving into the ground. Returns the closing speed. */
  function strike(px, py, pz, x, y, z, bounce, rub) {
    const ux = car.vx + wy * pz - wz * py, uy = car.vy + wz * px - wx * pz, uz = car.vz + wx * py - wy * px, closing = -(ux * x + uy * y + uz * z)
    if (closing <= 0) return 0
    const j = closing * (1 + bounce) * pointMass(px, py, pz, x, y, z)
    let jx = x * j, jy = y * j, jz = z * j
    const sx = ux + x * closing, sy = uy + y * closing, sz = uz + z * closing, s = Math.hypot(sx, sy, sz)
    if (rub && s > .01) { const k = Math.min(rub * j, s * mass * .25) / s; jx -= sx * k; jy -= sy * k; jz -= sz * k }
    car.vx += jx / mass; car.vy += jy / mass; car.vz += jz / mass
    twist(py * jz - pz * jy, pz * jx - px * jz, px * jy - py * jx)
    return closing
  }

  function publish() {
    const ox = cx - Ux * T.cg + Fx * cgBack, oy = cy - Uy * T.cg + Fy * cgBack, oz = cz - Uz * T.cg + Fz * cgBack
    const [a, b, c, d] = wheels, seat = (a.compression + b.compression + c.compression + d.compression) / 4
    car.x = ox; car.z = oz
    if (Math.hypot(Fx, Fz) > .02) car.heading = Math.atan2(Fx, -Fz)
    const pitch = Math.asin(clamp(Fy, -1, 1)), roll = Math.atan2(-Ry, Uy)
    // The wheels touch the slope; the difference between that plane and the body is the suspension lean.
    car.bodyPitch = Uy > .5 ? -Math.atan((a.compression + b.compression - c.compression - d.compression) / 2 / L) : 0
    car.bodyRoll = Uy > .5 ? Math.atan((b.compression + d.compression - a.compression - c.compression) / 2 / D.track) : 0
    car.pitch = pitch - car.bodyPitch; car.roll = roll - car.bodyRoll
    // y is where the tyres touch, or the lowest part of the body after a roll, so low rails still stop a tumbling car.
    const lowest = Math.min(.17 * Uy - car.hw * .94 * Math.abs(Ry), D.height * Uy - car.hw * .7 * Math.abs(Ry))
    car.y = oy + lerp(seat * Uy, lowest, smoothstep(.5, .2, Uy)); car.lift = oy - car.y
    car.yawRate = -wy
    seen.x = car.x; seen.y = car.y; seen.z = car.z; seen.heading = car.heading; seen.vx = car.vx; seen.vy = car.vy; seen.vz = car.vz; seen.yawRate = car.yawRate
  }
  /** Takes over changes made from outside (contacts with walls and other vehicles write to x, z, vx, vz and yawRate). */
  function absorb() {
    cx += num(car.x - seen.x, -50, 50); cy += num(car.y - seen.y, -50, 50); cz += num(car.z - seen.z, -50, 50)
    car.vx = Number.isFinite(car.vx) ? car.vx : seen.vx; car.vy = Number.isFinite(car.vy) ? car.vy : seen.vy; car.vz = Number.isFinite(car.vz) ? car.vz : seen.vz
    const spin = -num(car.yawRate - seen.yawRate, -8, 8), turn = num(car.heading - seen.heading, -7, 7)
    if (spin) { wx += Ux * spin; wy += Uy * spin; wz += Uz * spin }
    if (turn) {
      const s = Math.sin(-turn / 2), c = Math.cos(-turn / 2), x = qx, y = qy, z = qz, w = qw
      qx = c * x + s * z; qy = c * y + s * w; qz = c * z - s * x; qw = c * w - s * y; axes()
    }
    return Math.hypot(car.vx - seen.vx, car.vz - seen.vz)
  }

  function damage(speed) {
    if (!(speed > 2.5) || car.health <= 0) return
    car.health = Math.max(0, car.health - .048 * (speed - 1.5) ** 2 * T.tough)
    if (car.health < .5) { car.health = 0; car.engineOn = false; emit('crashed', { kind: 'car' }) }
  }
  function calm() {
    car.vx = car.vy = car.vz = wx = wy = wz = 0
    for (const w of wheels) { w.omega = 0; w.side = 0; w.sliding = 0 }
    Object.assign(car, { speed: 0, slip: 0, drift: 0, gear: 'N', rpm: 0, boosting: false, airborne: false, airTime: 0, landing: 0, steer: 0, steerAngle: 0, throttle: 0, braking: 0, reversing: false })
    gear = 0; shifting = 0; revs = .12; reverseWait = 0; stuckTime = 0; pathRate = 0; pedal = 0; tumble = 0
  }
  /** Puts the car on the ground at a spot, upright. speed (m/s) starts it already rolling, in the right gear. */
  function place(x, z, heading = 0, speed = 0) {
    calm()
    const fX = Math.sin(heading), fZ = -Math.cos(heading), rX = -fZ, rZ = fX
    for (const w of wheels) { w.compression = w.squash = 0; w.gy = map.groundAt(x + rX * w.x - fX * w.z, z + rZ * w.x - fZ * w.z, w.ground).y }
    const [a, b, c, d] = wheels, pitch = Math.atan2((a.gy + b.gy - c.gy - d.gy) / 2, L), roll = Math.atan2((a.gy + c.gy - b.gy - d.gy) / 2 * Math.cos(pitch), D.track)
    orient(heading, pitch, roll)
    cx = x + Ux * T.cg - Fx * cgBack; cy = (a.gy + b.gy + c.gy + d.gy) / 4 + Uy * T.cg - Fy * cgBack; cz = z + Uz * T.cg - Fz * cgBack
    nx = Ux; ny = Uy; nz = Uz
    car.flooded = false; car.engineOn = car.health > 0; car.upsideDown = false
    car.surface = map.groundAt(x, z, scratch).surface
    if (speed) {
      car.vx = Fx * speed; car.vy = Fy * speed; car.vz = Fz * speed; car.speed = speed
      for (const w of wheels) w.omega = speed / radius
      while (gear < gears.length - 1 && speed > gears[gear] * .8) gear++
    }
    publish(); touchPoints(); Object.assign(good, { x, z, heading })
    return car
  }
  /** Halts the car and switches it off (getting out). The next press of the throttle starts it again. */
  function stop() { calm(); car.engineOn = false; publish() }
  function repair() { car.health = 100; car.flooded = false; car.engineOn = true }

  function touchPoints() {
    for (const w of wheels) { w.wx = w.mx + Ux * w.compression; w.wy = w.my + Uy * w.compression; w.wz = w.mz + Uz * w.compression }
  }
  /** Ground under each wheel, the plane through it, and the spring loads. */
  function suspension(h) {
    for (const w of wheels) {
      const lz = w.z - cgBack
      w.mx = cx + Rx * w.x - Ux * T.cg - Fx * lz; w.my = cy + Ry * w.x - Uy * T.cg - Fy * lz; w.mz = cz + Rz * w.x - Uz * T.cg - Fz * lz
      w.gy = map.groundAt(w.mx, w.mz, w.ground).y; w.surface = w.ground.surface
    }
    const [a, b, c, d] = wheels
    const ex = a.mx + b.mx - c.mx - d.mx, ey = a.gy + b.gy - c.gy - d.gy, ez = a.mz + b.mz - c.mz - d.mz
    const gx = b.mx + d.mx - a.mx - c.mx, gy = b.gy + d.gy - a.gy - c.gy, gz = b.mz + d.mz - a.mz - c.mz
    nx = gy * ez - gz * ey; ny = gz * ex - gx * ez; nz = gx * ey - gy * ex
    const l = Math.hypot(nx, ny, nz)
    if (Uy > .4 && ny > l * .3) { nx /= l; ny /= l; nz /= l } else { map.normalAt(cx, cz, normal); nx = normal.x; ny = normal.y; nz = normal.z }
    const facing = Ux * nx + Uy * ny + Uz * nz
    for (const w of wheels) {
      const gap = facing > .35 ? (w.gy - w.my) * ny / facing : -1, rate = clamp((gap - w.squash) / h, -2.5, 2.5)
      w.squash = gap
      w.compression = clamp(gap, -w.sag, T.travel)
      const s = SURFACES[w.surface], bump = s.bump ? s.bump * (1 - T.offroad * .5) * (Math.sin(w.mx * 2.3 + w.mz * .9) + Math.sin(w.mz * 3.1 - w.mx * 1.3)) : 0
      const travel = gap + w.sag + bump
      w.load = travel > 0 ? Math.max(0, w.k * travel + (gap > T.travel * .5 ? w.k * 2.5 * (gap - T.travel * .5) : 0) + w.c * rate) : 0
    }
    for (let i = 0; i < 4; i += 2) {
      const left = wheels[i], right = wheels[i + 1], lean = (left.compression - right.compression) * left.k * left.bar
      if (left.load > 0) left.load = Math.max(0, left.load + lean)
      if (right.load > 0) right.load = Math.max(0, right.load - lean)
    }
    let grounded = 0
    for (const w of wheels) { w.load = Math.min(w.load, w.still * 7); w.grounded = w.load > 0; if (w.grounded) grounded++ }
    return grounded
  }

  function drivetrain(h, throttle, reverse, handbrake, forward) {
    if (!car.engineOn) { revs = Math.max(0, revs - h * .8); car.gear = 'N'; return 0 }
    const v = Math.max(0, forward)
    let spin = 0
    for (const w of wheels) if (!w.front || T.drive > 0) spin += Math.abs(w.omega) * radius * (w.front ? T.drive : 1 - T.drive) / 2
    if (reverse) {
      gear = 0; shifting = 0; car.gear = 'R'
      const n = Math.abs(forward) / (T.reverse / 3.6)
      revs = lerp(revs, .15 + Math.min(1, n) * .7, 1 - Math.exp(-10 * h))
      return -reverse * mass * 4.2 * clamp((1 - n) * 4, 0, 1)
    }
    // Shift on road speed, so wheelspin does not run through the gears.
    if (shifting > 0) shifting -= h
    else if (gear < gears.length - 1 && v > gears[gear] * lerp(.62, .965, throttle) && v < gears[gear + 1]) { gear++; shifting = T.shift }
    else if (gear > 0 && v < gears[gear - 1] * lerp(.45, .8, throttle)) { gear--; shifting = T.shift * .6 }
    const rolling = Math.min(spin, v + 14) / gears[gear], free = handbrake ? throttle * .9 : 0
    const n = Math.max(.12, rolling, free, throttle * (gear === 0 ? .34 : 0))
    revs = lerp(revs, Math.min(1, shifting > 0 ? n * .85 : n), 1 - Math.exp(-(shifting > 0 ? 14 : 22) * h))
    car.gear = v < .3 && !throttle ? 'N' : gear + 1
    const weak = car.health < 35 ? lerp(.7, 1, car.health / 35) : 1
    const pull = shifting > 0 ? .25 : 1
    const engineBrake = (1 - throttle) * mass * (.95 + 1.2 * n * Math.sqrt(gears[0] / gears[gear])) * clamp(v / 1.5, 0, 1)
    if (handbrake) return 0
    return throttle * enginePush(gear, n) * weak * pull * (car.boosting ? T.boost : 1) - engineBrake
  }

  function tyres(h, push, brake, handbrake, forward, grounded) {
    let slip = 0, slipLoad = 0
    const cosS = Math.cos(car.steerAngle), sinS = Math.sin(car.steerAngle), drifting = car.drift * smoothstep(52, 34, Math.abs(forward))
    const lock = clamp((wheels[2].omega - wheels[3].omega) * 60, -900, 900) // Limited-slip differential.
    for (const w of wheels) {
      const share = (w.front ? T.drive : 1 - T.drive) / 2, first = gears[0] / gears[gear], inertia = 1.4 + (share && !handbrake ? 3.2 * share * first * first : 0)
      let torque = push * share * radius
      if (!w.front) torque += w.left ? -lock : lock
      let brakeTorque = brake * mass * G * 1.5 * radius * (w.front ? T.frontBrake : 1 - T.frontBrake) / 2
      if (handbrake && !w.front) brakeTorque += mass * G * .9 * radius
      if (!w.grounded) {
        const spun = w.omega + torque / inertia * h * .4
        w.omega = clamp(approach(spun, 0, (brakeTorque / inertia + 2) * h), -40, 330); w.sliding *= Math.exp(-12 * h); w.side = 0; w.force = 0
        w.spin = (w.spin + w.omega * h) % (Math.PI * 2)
        continue
      }
      const s = SURFACES[w.surface], hold = lerp(s.grip, 1, T.offroad * .8)
      // Tyres give a little less per kilo when loaded harder, which is what makes load transfer matter.
      const mu = w.grip * hold * (w.front ? 1 : 1 - .16 * drifting) * clamp(1.08 - .08 * w.load / w.still, .8, 1.1), most = mu * w.load
      let ax = Fx, ay = Fy, az = Fz
      if (w.front) { ax = Fx * cosS + Rx * sinS; ay = Fy * cosS + Ry * sinS; az = Fz * cosS + Rz * sinS }
      const off = ax * nx + ay * ny + az * nz; ax -= nx * off; ay -= ny * off; az -= nz * off
      const l = 1 / Math.max(.2, Math.hypot(ax, ay, az)); ax *= l; ay *= l; az *= l
      const bx = ay * nz - az * ny, by = az * nx - ax * nz, bz = ax * ny - ay * nx // To the right along the ground.
      const px = w.mx + Ux * w.compression - cx, py = w.my + Uy * w.compression - cy, pz = w.mz + Uz * w.compression - cz
      const ux = car.vx + wy * pz - wz * py, uy = car.vy + wz * px - wx * pz, uz = car.vz + wx * py - wy * px
      const along = ux * ax + uy * ay + uz * az, across = ux * bx + uy * by + uz * bz
      const reference = Math.max(Math.abs(along), Math.abs(w.omega * radius), SLOW), peakSide = T.peak * (1 + s.loose * .8), peakLong = .1 * (1 + s.loose)
      // Stability help: traction control and ABS hold the wheel just before its peak. The handbrake and drifts switch them off.
      const usedSide = most > 0 ? clamp(Math.abs(w.side) / most, 0, 1) : 0, spare = Math.max(.35, Math.sqrt(1 - usedSide * usedSide)) * most * radius
      const allow = spare * lerp(T.traction, 2.2, w.front ? 0 : drifting) * (w.front ? .9 : 1)
      torque = clamp(torque, -spare * .8, allow)
      if (!(handbrake && !w.front)) brakeTorque = Math.min(brakeTorque, Math.max(spare, most * radius * .6) * .975 * T.brake / Math.max(.9, w.grip))
      const kx = (w.omega * radius - along) / reference / peakLong, ky = across / reference / peakSide, k = Math.hypot(kx, ky)
      const secant = k < 1e-3 ? CURVE * BEND : (k > 1 ? Math.max(tyreCurve(k), lerp(T.slide, .95, s.loose)) : tyreCurve(k)) / k
      const settle = .55 * mass / 4 / h, sLong = Math.min(settle * 2, most * secant / peakLong / reference), sSide = Math.min(settle, most * secant / peakSide / reference)
      // Wheel speed is solved together with the tyre force: stable however stiff the tyre is.
      const den = inertia + h * radius * radius * sLong
      w.omega = approach((inertia * w.omega + h * (torque + radius * sLong * along)) / den, 0, brakeTorque * h / den)
      let long = sLong * (w.omega * radius - along), side = -sSide * across
      const total = Math.hypot(long, side)
      if (total > most) { long *= most / total; side *= most / total }
      w.side = lerp(w.side, side, .5); w.force = Math.min(1, total / Math.max(1, most))
      const drag = w.load * (s.roll + s.soft * Math.abs(along)) * (1 - T.offroad * (s.grip < .9 ? .5 : 0)) * clamp(along / .6, -1, 1)
      // Side force acts part way up to the centre of mass (roll centre), so tall cars lean without tripping over.
      const rise = T.cg * .3, sum = long - drag
      force(px, py, pz, nx * w.load, ny * w.load, nz * w.load)
      force(px, py, pz, ax * sum, ay * sum, az * sum)
      force(px + nx * rise, py + ny * rise, pz + nz * rise, bx * side, by * side, bz * side)
      const rub = Math.hypot(w.omega * radius - along, across)
      const target = Math.max(.3 * smoothstep(.84, .97, w.force), smoothstep(1, 2.8, k)) * smoothstep(.7, 3, rub)
      w.sliding = approach(w.sliding, target, h * 9); w.spin = (w.spin + w.omega * h) % (Math.PI * 2)
      slip += smoothstep(.9, 2.6, k) * smoothstep(.7, 3, rub) * w.load; slipLoad += w.load
    }
    car.slip = approach(car.slip, slipLoad > 0 && grounded ? slip / slipLoad : 0, h * 7)
  }

  /** Steering for on/off keys: the input asks for a share of the front grip, not for an angle. The front wheels also turn
   *  into a slide by themselves, as a real caster does, so holding or releasing a key is enough to catch the car. */
  let held = 0, loose = 0 // How long a steering key has been held, and time left in which the tail may hang out.
  function steering(h, input, forward) {
    const v = Math.abs(forward)
    // Letting go centres the wheel slowly at town speed, so taps can hold a medium bend, and quickly at high speed.
    const quick = input * car.steer < 0 ? 1.9 : Math.abs(input) < Math.abs(car.steer) ? lerp(.8, 1.9, smoothstep(8, 32, v)) : 1
    car.steer = approach(car.steer, input, 3.4 * T.steerRate * quick * lerp(1, .72, clamp(v / 60, 0, 1)) * h)
    // A key is all or nothing, so a tap asks for part of the grip and only holding it asks for everything. Sticks and the chauffeur steer exactly.
    const key = input === 0 || Math.abs(input) === 1
    held = approach(held, input && input * car.steer >= 0 ? 1 : 0, h * (input ? 1.5 : 4))
    const ask = car.steer * (key ? lerp(1, .64 + .36 * held, smoothstep(7, 15, v)) : 1)
    let angle
    if (forward < -.5) angle = car.steer * Math.atan(Math.min(Math.tan(T.lock), L * 3.2 / (v * v))) // Calm: a car in reverse wants to swap ends.
    else {
      const [a, b] = wheels, s = SURFACES[a.surface], s2 = SURFACES[b.surface], hold = lerp((s.grip + s2.grip) / 2, 1, T.offroad * .8)
      const most = T.grip[0] * hold * (G + T.downforce * v * v / mass), sharpest = v * v * Math.tan(T.lock) / L
      const want = ask * Math.min(most, sharpest)
      const px = Fx * (L / 2 + cgBack), pz = Fz * (L / 2 + cgBack) // Front axle from the centre of mass.
      const across = (car.vx + wy * pz) * Rx + car.vy * Ry + (car.vz - wy * px) * Rz
      const follow = lerp(.62, .92, car.drift) * smoothstep(3, 12, v)
      angle = T.peak * slipFor(want / most * lerp(.97, .84, smoothstep(30, 62, v))) + follow * Math.atan2(across, Math.max(3, forward)) + (1 - follow) * Math.atan(L * (v > .5 ? want / (v * v) : car.steer * Math.tan(T.lock) / L))
    }
    car.steerAngle += (clamp(angle, -T.lock, T.lock) - car.steerAngle) * (1 - Math.exp(-19 * h))
  }
  /** Gentle yaw help, applied as a turning acceleration: damps swinging in normal driving, holds the angle in a drift. */
  function assist(h, input, throttle, handbrake, forward, grounded) {
    const v = Math.hypot(car.vx, car.vz)
    const across = car.vx * Rx + car.vy * Ry + car.vz * Rz, beta = v > 2 ? Math.atan2(across, Math.abs(forward)) : 0
    // Only the handbrake starts a drift. Any other slide is caught.
    if (handbrake) loose = 1.2; else if (car.drift < .05) loose = Math.max(0, loose - h)
    const sliding = loose > 0 && forward > 4 && grounded > 1 ? smoothstep(.17, .33, Math.abs(beta)) : 0
    car.drift = approach(car.drift, sliding, h * (sliding > car.drift ? 5 : 3))
    if (!grounded || v < 2) return
    const rate = -(wx * Ux + wy * Uy + wz * Uz), swing = clamp(pathRate, -2.5, 2.5) - rate
    // Tyres damp a swinging tail less the faster the car goes, so the help grows with speed.
    let turn = swing * (lerp(3.4 * T.steady, 3, car.drift) + (input ? 0 : 1.5) + 4 * smoothstep(24, 62, v)) * (handbrake ? .25 : 1)
    if (forward < 0) turn = swing * 4
    else if (!handbrake || Math.abs(beta) > T.slideAngle) {
      const hold = throttle > .2 ? 1 : .35, into = -Math.sign(beta) * car.steer // 1 = steering into the drift.
      const wish = Math.sign(beta) * (into > .15 ? T.slideAngle * into * hold : into < -.15 ? -.1 : Math.abs(beta) * .6 * hold)
      turn += car.drift * clamp((beta - wish) * 13, -8, 8)
      if (loose <= 0) turn += smoothstep(.07, .2, Math.abs(beta)) * clamp(beta * 12, -7, 7)
    } else turn += input * 2 * smoothstep(5, 10, v) // The handbrake throws the tail out.
    turn *= clamp(v / 8, 0, 1) * grounded / 4 * h
    wx -= Ux * turn; wy -= Uy * turn; wz -= Uz * turn
  }

  function hull(grounded) {
    if (grounded === 4 && Uy > .9) return
    const ox = cx - Ux * T.cg + Fx * cgBack, oy = cy - Uy * T.cg + Fy * cgBack, oz = cz - Uz * T.cg + Fz * cgBack
    let hardest = 0, hx = 0, hy = 0, hz = 0
    flip = !flip // Left first, then right first, so no side is favoured.
    for (let k = 0; k < 8; k++) {
      const i = flip ? k ^ 1 : k, roof = i > 3, x = (i & 1 ? 1 : -1) * car.hw * (roof ? .7 : .94), y = roof ? D.height : .17, z = (i & 2 ? 1 : -1) * car.hl * (roof ? .35 : .94)
      if (roof && Uy > .75) break
      const X = ox + Rx * x + Ux * y - Fx * z, Y = oy + Ry * x + Uy * y - Fy * z, Z = oz + Rz * x + Uz * y - Fz * z
      const depth = map.groundAt(X, Z, scratch).y - Y
      if (depth <= 0) continue
      const closing = strike(X - cx, Y - cy, Z - cz, nx, ny, nz, .12, .5)
      cy += Math.min(.08, depth * .3)
      if (closing > hardest) { hardest = closing; hx = X; hy = Y; hz = Z }
    }
    if (hardest > 3) {
      damage(hardest * .8)
      emit('impact', { x: hx, y: hy, z: hz, speed: hardest, nx, nz, kind: 'static', body: car, other: null, ground: true })
    }
  }
  function water(h) {
    if (car.surface !== 'water' && wheels[0].surface !== 'water' && wheels[3].surface !== 'water') return
    const depth = (map.waterAt(cx, cz) ?? -1e4) - (cy - T.cg)
    if (depth <= 0) return
    const v = Math.hypot(car.vx, car.vy, car.vz), slow = Math.exp(-(.25 + depth * .9 + depth * v * .1) * h)
    car.vx *= slow; car.vz *= slow; car.vy *= Math.exp(-3 * Math.min(1, depth) * h)
    car.vy += G * Math.min(.8, depth * .45) * h
    const calmer = Math.exp(-2 * h); wx *= calmer; wy *= calmer; wz *= calmer
    if (depth > .8 && !car.flooded) { car.flooded = true; car.engineOn = false; emit('splash', { x: car.x, z: car.z, speed: v }) }
  }
  /** Turns the car back at the edge of the map: outward speed is limited to what can still be braked away. */
  function edge(h) {
    const limitX = Math.sqrt(44 * Math.max(0, PLAY_LIMIT - Math.abs(cx))), limitZ = Math.sqrt(44 * Math.max(0, PLAY_LIMIT - Math.abs(cz)))
    if (car.vx * Math.sign(cx) > limitX) car.vx = Math.sign(cx) * limitX
    if (car.vz * Math.sign(cz) > limitZ) car.vz = Math.sign(cz) * limitZ
    if (Math.abs(cx) > PLAY_LIMIT) cx -= (cx - Math.sign(cx) * PLAY_LIMIT) * Math.min(1, h * 4)
    if (Math.abs(cz) > PLAY_LIMIT) cz -= (cz - Math.sign(cz) * PLAY_LIMIT) * Math.min(1, h * 4)
  }
  function walls(h) {
    let contact = null, touched = false
    for (let pass = 0; pass < 4; pass++) {
      contact = colliders.bodyContact(car)
      if (!contact) break
      touched = true
      const { nx: ax, nz: az, px, pz, shape } = contact, into = -(car.vx * ax + car.vz * az), slide = Math.abs(car.vx * az - car.vz * ax)
      const speed = resolveContact(car, null, contact, { bounce: lerp(.28, .07, clamp(into / 30, 0, 1)), friction: shape.tag === 'rail' ? .1 : .28 })
      absorb()
      if (speed > .5) { // The bumper stops first: the car dips towards what it hit.
        const violent = smoothstep(19, 45, speed), kick = Math.min(1.6, speed * .045) + violent * 2.6
        wx -= az * kick; wz += ax * kick; car.vy += Math.min(2, speed * .03) + violent * 3.6
        if (violent > 0) tumble = 2.2
      }
      if (speed > 1.2 || (slide > 5 && scrapeRest <= 0)) {
        scrapeRest = .09
        emit('impact', { x: px, y: car.y + Math.min(.55, D.height * .4), z: pz, speed, nx: ax, nz: az, kind: 'static', body: car, other: shape, scrape: slide })
        damage(speed)
      }
      publish()
    }
    scrapeRest -= h
    if (contact && contact.depth > .15) {
      stuckTime += h
      if (stuckTime > .4) { cx += good.x - car.x; cz += good.z - car.z; car.vx = car.vz = 0; stuckTime = 0; publish() }
    } else { stuckTime = 0; if (!touched && Uy > .7) { good.x = car.x; good.z = car.z; good.heading = car.heading } }
  }

  function step(h, input) {
    let forward = car.vx * Fx + car.vy * Fy + car.vz * Fz, throttle = input.throttle, brake = input.brake, reverse = 0
    if (forward > .6 || !brake || throttle) reverseWait = 0
    if (throttle && !car.engineOn && !car.flooded && car.health > 0) car.engineOn = true
    if (brake && !throttle && forward < .6) {
      reverseWait += h
      if (reverseWait > .15 || forward < -.6) { reverse = car.engineOn ? brake : 0; brake = 0 }
    } else if (throttle && forward < -.6) { brake = throttle; throttle = 0 }
    const handbrake = input.handbrake
    pedal = approach(pedal, throttle, h * (throttle > pedal ? 5 : 12)) // The engine needs a moment to answer.
    boostRest -= h; tumble -= h
    car.boosting = input.boost && throttle > 0 && car.engineOn && car.boost > (car.boosting ? 0 : .08)
    if (car.boosting) { car.boost = Math.max(0, car.boost - h / 4.5); boostRest = .8 } else if (boostRest <= 0) car.boost = Math.min(1, car.boost + h / 14)
    car.throttle = throttle; car.braking = brake; car.reversing = reverse > 0 || (gear === 0 && forward < -.6)

    fx = 0; fy = -mass * G; fz = 0; tx = ty = tz = 0
    const grounded = suspension(h), upright = Uy > .4
    steering(h, input.steer, forward)
    assist(h, input.steer, throttle, handbrake, forward, grounded)
    tyres(h, drivetrain(h, throttle ? pedal : 0, reverse, handbrake, forward), brake, handbrake, forward, grounded)
    const v = Math.hypot(car.vx, car.vy, car.vz), air = drag * v
    fx -= car.vx * air; fy -= car.vy * air; fz -= car.vz * air
    const down = grounded ? T.downforce * forward * forward : 0
    fx -= Ux * down; fy -= Uy * down; fz -= Uz * down
    const flat = car.vx * car.vx + car.vz * car.vz
    if (car.drift > 0 && throttle && !handbrake) { // Arcade: a slide on the throttle keeps its speed instead of scrubbing it all off.
      const carry = mass * car.drift * throttle * car.slip * 6 * smoothstep(32, 16, v) / Math.max(4, v)
      fx += car.vx * carry; fz += car.vz * carry
    }
    pathRate = lerp(pathRate, flat > 9 ? (car.vx * fz - car.vz * fx) / mass / flat : 0, .35)
    car.vx += fx / mass * h; car.vy += fy / mass * h; car.vz += fz / mass * h
    twist(tx * h, ty * h, tz * h)

    if (!grounded) {
      car.airTime += h
      // In the air the car levels itself towards its flight path, so jumps end on the wheels.
      if (upright && car.airTime > .04 && tumble <= 0) {
        const ground = map.normalAt(cx, cz, normal), lean = clamp(-car.vy / Math.max(12, Math.hypot(car.vx, car.vz)), -.4, .6)
        let ax = ground.x * .5 + Fx * lean * .45, ay = 1, az = ground.z * .5 + Fz * lean * .45
        const l = Math.hypot(ax, ay, az); ax /= l; ay /= l; az /= l
        const k = 7 * h, c = Math.exp(-2.4 * h), yaw = wx * Ux + wy * Uy + wz * Uz
        wx = (wx - Ux * yaw) * c + Ux * yaw + (Uy * az - Uz * ay) * k; wy = (wy - Uy * yaw) * c + Uy * yaw + (Uz * ax - Ux * az) * k; wz = (wz - Uz * yaw) * c + Uz * yaw + (Ux * ay - Uy * ax) * k
      }
    } else {
      const closing = -(car.vx * nx + car.vy * ny + car.vz * nz)
      if (car.airTime > .12 && upright && closing > 1) { car.landing = Math.max(car.landing, closing); if (closing > 9) damage((closing - 5) * .9) }
      car.airTime = 0
    }
    if (upright) for (let i = 0; i < 4; i += 2) { // Suspension fully in: the body takes the rest, both sides at once so the car lands straight.
      const a = wheels[i], b = wheels[i + 1], over = Math.max(a.squash, b.squash) - T.travel
      if (over <= 0) continue
      const t = a.squash > T.travel && b.squash > T.travel ? .5 : a.squash > b.squash ? 0 : 1
      strike(lerp(a.mx, b.mx, t) - cx, lerp(a.my, b.my, t) - cy, lerp(a.mz, b.mz, t) - cz, nx, ny, nz, 0, 0)
      const push = Math.min(.12, over * .5); cx += nx * push; cy += ny * push; cz += nz * push
    }
    hull(grounded); water(h); edge(h)

    const planar = car.vx * nx + car.vy * ny + car.vz * nz
    // Parked: no creeping on slopes.
    if (!throttle && !reverse && grounded > 2 && ny > .8 && upright && Math.hypot(car.vx - nx * planar, car.vy - ny * planar, car.vz - nz * planar) < .35) {
      car.vx = nx * planar; car.vy = ny * planar; car.vz = nz * planar
      const yaw = wx * Ux + wy * Uy + wz * Uz; wx -= Ux * yaw; wy -= Uy * yaw; wz -= Uz * yaw
      for (const w of wheels) w.omega = 0
    }
    const fast = Math.hypot(car.vx, car.vy, car.vz), turning = Math.hypot(wx, wy, wz)
    if (fast > 135) { const k = 135 / fast; car.vx *= k; car.vy *= k; car.vz *= k }
    if (turning > 9) { const k = 9 / turning; wx *= k; wy *= k; wz *= k }

    const a = wx * h / 2, b = wy * h / 2, c = wz * h / 2, x = qx, y = qy, z = qz, w = qw
    qx += a * w + b * z - c * y; qy += b * w + c * x - a * z; qz += c * w + a * y - b * x; qw -= a * x + b * y + c * z
    axes()
    cy += car.vy * h
    // Fast cars are moved in short hops so they cannot jump past a thin wall.
    const hops = colliders ? Math.max(1, Math.ceil(fast * h / .35)) : 1
    for (let i = 0; i < hops; i++) {
      cx += car.vx * h / hops; cz += car.vz * h / hops
      publish()
      if (colliders) walls(h / hops)
    }
    forward = car.vx * Fx + car.vy * Fy + car.vz * Fz
    car.speed = forward; car.airborne = !grounded && car.airTime > .06
    car.upsideDown = Uy < .25 && Math.hypot(car.vx, car.vy, car.vz) < 6 ? true : Uy < .25 && car.upsideDown
  }

  const clean = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false }
  function update(dt, input = clean) {
    dt = num(dt, 0, MAX_DT)
    if (!dt) return
    const knock = absorb() // A push from another vehicle since the last update.
    if (knock > 2.5) damage(knock)
    clean.throttle = num(+input.throttle, 0, 1); clean.brake = num(+input.brake, 0, 1); clean.steer = num(+input.steer, -1, 1); clean.handbrake = !!input.handbrake; clean.boost = !!input.boost
    car.landing = 0
    const steps = Math.ceil(dt / STEP - 1e-6), h = dt / steps
    for (let i = 0; i < steps; i++) step(h, clean)
    if (!Number.isFinite(cx + cy + cz + qx + qy + qz + qw + car.vx + car.vy + car.vz + wx + wy + wz + revs)) { place(good.x, good.z, good.heading); return }
    car.rpm = clamp(revs, 0, 1)
    car.surface = map.groundAt(car.x, car.z, scratch).surface
    touchPoints()
  }

  return place(0, 0, 0)
}
