import { clamp, lerp, smoothstep, wrapAngle } from '../core/noise.js'
import { approach, axis, createAirframe, G } from './airframe.js'

const STEP = 1 / 120
const CEILING = 1000
const ease = (dt, rate) => 1 - Math.exp(-dt * rate)

export function createJetSim(spec, { dims, gear }, { map, colliders, emit }) {
  const wing = r => ({ f: -dims.wingZ, r, radius: .55, y0: dims.wingY - .25, y1: dims.wingY + .3 })
  const air = createAirframe({
    kind: 'plane', map, colliders, emit,
    dims: { hl: dims.length / 2, hw: dims.halfWidth, height: dims.height, mass: spec.mass },
    probes: [
      ...[dims.noseZ * .82, dims.noseZ * .38, dims.tailZ * .32, dims.tailZ * .81].map((z, i) => ({
        f: -z, r: 0, radius: dims.halfWidth * (i === 3 ? .55 : .85),
        y0: dims.wingY * .62, y1: i === 3 ? dims.height : dims.wingY + dims.halfWidth,
      })),
      ...[-.46, -.30, .30, .46].map(fraction => wing(dims.span * fraction)),
    ],
  })
  const { body } = air
  const controls = { pitch: 0, roll: 0, rudder: 0 }
  const pivot = Math.max(gear.radius * 2, dims.wingY)
  Object.assign(body, { type: spec.type, throttle: 0, stall: 0, gear: 0, gearDown: 1, standHeight: pivot, massHeight: pivot, controls })
  let bank = 0, path = 0, course = 0, hold = null, climbOut = false, recovering = false, looping = false, gearTarget = 1

  function groundStep(dt, floor, v, brake) {
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading)
    const steer = controls.rudder
    const turn = clamp(v * Math.tan(steer * lerp(.8, .055, smoothstep(4, 28, v))) / Math.max(1, -gear.noseZ), -.8, .8)
    body.yawRate = lerp(body.yawRate, turn, ease(dt, 7))
    body.heading += body.yawRate * dt
    const uphill = Math.atan2(-(floor.nx * sh - floor.nz * ch), floor.ny)
    const across = Math.atan2(floor.nx * ch + floor.nz * sh, floor.ny)
    const rotate = smoothstep(spec.rotate * .84, spec.rotate * 1.01, v)
    const noseUp = rotate * Math.max(0, controls.pitch, .77 * smoothstep(spec.rotate, spec.rotate * 1.08, v))
    body.pitch = lerp(body.pitch, uphill + noseUp * .145, ease(dt, 4))
    body.roll = lerp(body.roll, across, ease(dt, 7))
    const thrust = spec.acceleration * body.engine * body.throttle ** 1.5
    const speed = Math.max(0, v + (thrust - .18 - floor.rough * .5 - brake * 7.9 - G * Math.sin(uphill)) * dt)
    body.vx = Math.sin(body.heading) * speed
    body.vz = -Math.cos(body.heading) * speed
    const next = air.floorAt(body.x + body.vx * dt, body.z + body.vz * dt, body.y, true)
    const rise = next.y - body.y
    if (next.water) { air.splash(); return }
    if (rise > .08 && rise / dt > 8) { air.strike(rise / dt, 4, 8, next.nx, next.nz); return }
    body.y += rise
    body.vy = 0
    if (speed >= spec.rotate && noseUp > .48 && brake < .2) {
      body.onGround = false
      body.y += .055
      body.vy = speed * .048
      path = .048
      course = body.heading
      bank = body.roll
      climbOut = true
      hold = null
    }
  }

  function flightStep(dt, height, v, brake) {
    // The controller flies the velocity vector. The mesh banks and pitches around it.
    const slow = smoothstep(spec.rotate * .91, spec.rotate * .69, v)
    if (slow > .72) recovering = true
    if (v > spec.rotate * .98) recovering = false
    body.stall = lerp(body.stall, recovering ? 1 : slow, ease(dt, 6))
    const climbRoom = smoothstep(CEILING + 12, CEILING - 80, body.y)
    if (height > 48 || controls.pitch < -.12 || body.throttle < .48) climbOut = false
    const pitch = controls.pitch
    const ceilingPath = clamp((CEILING - body.y) * .015, -.25, .5)
    if (spec.loops && !recovering && pitch > .75 && height > 155 && climbRoom > .88 && v > spec.rotate * 1.85) looping = true
    const edge = air.edgeTurn(Math.hypot(body.vx, body.vz), spec.turn * .61, true)
    if (edge || recovering || pitch < .45 || body.y > CEILING - 30 || height < 95) looping = false
    if (looping) {
      path = wrapAngle(path + spec.pull * pitch * dt * .59)
      hold = null
    } else {
      if (hold === null) hold = body.y
      const level = clamp((hold - body.y) * .013, -.12, .12)
      let target = level
      if (climbOut) { target = .12; hold = body.y }
      if (Math.abs(pitch) > .035) { target = pitch * spec.pull; hold = body.y }
      if (recovering) { target = -.31; hold = body.y }
      else if (v < spec.rotate) target = Math.min(target, -.07)
      if (controls.pitch > -.3 && !recovering && v < spec.rotate * 1.35 && body.gearDown > .85) {
        target = Math.max(target, -(.6 + height * .34) / Math.max(v, 10))
      }
      if (Math.cos(path) < 0) {
        path = wrapAngle(Math.PI - path)
        course = wrapAngle(course + Math.PI)
        bank = -bank
      }
      path = approach(path, Math.min(target, ceilingPath), spec.pull * dt * (recovering ? 1.1 : .74))
    }

    const askBank = edge ? Math.sign(edge) * Math.min(spec.bank, Math.atan(v * Math.abs(edge) / G)) :
      clamp(controls.roll + controls.rudder * .23, -1, 1) * spec.bank * (1 - slow * .75)
    bank = approach(bank, askBank, dt * spec.rollRate * Math.min(1, .06 + Math.abs(askBank - bank) * 2.6))
    body.yawRate = edge || (Math.sin(bank) * spec.turn + controls.rudder * .08) * smoothstep(spec.rotate * .55, spec.rotate, v)
    course = wrapAngle(course + body.yawRate * dt)
    const thrust = spec.acceleration * body.engine * body.throttle ** 1.5
    const drag = spec.acceleration * (v / spec.topSpeed) ** 2 + v * (.013 * (1 - body.throttle) + .009 * brake + .005 * body.gearDown)
    const speed = Math.max(0, v + (thrust - drag - G * Math.sin(path) * .73) * dt)
    const horizontal = speed * Math.cos(path)
    body.vx = Math.sin(course) * horizontal
    body.vz = -Math.cos(course) * horizontal
    body.vy = speed * Math.sin(path)
    const inverted = horizontal < 0
    body.heading = wrapAngle(course + (inverted ? Math.PI : 0))
    body.roll = wrapAngle(inverted ? Math.PI - bank : bank)
    const trim = lerp(.10, .015, smoothstep(spec.rotate, spec.rotate * 2, v))
    body.pitch = clamp((inverted ? wrapAngle(Math.PI - path) : path) + (inverted ? -trim : trim), -Math.PI / 2, Math.PI / 2)
    const f = air.floorAt(body.x + body.vx * dt, body.z + body.vz * dt, body.y, true)
    const sink = -body.vy
    body.y += body.vy * dt
    const lowWheel = gear.track * Math.abs(Math.sin(body.roll)) + Math.max(0, gear.noseZ * Math.sin(body.pitch))
    if (body.y - lowWheel <= f.y) {
      if (f.water) { air.splash(); return }
      const slope = -(body.vx * f.nx + body.vz * f.nz) / f.ny
      const hard = body.gearDown < .88 || Math.abs(body.roll) > .55 || body.pitch < -.23
      body.y = f.y
      air.strike(hard ? 12 : Math.max(0, sink + slope) * f.ny, 4.6, 9, f.nx, f.nz)
      if (body.crashed) return
      body.vy = 0
      body.onGround = true
      body.vx = Math.sin(body.heading) * Math.abs(horizontal)
      body.vz = -Math.cos(body.heading) * Math.abs(horizontal)
      body.stall = 0
      hold = null
    }
  }

  function step(dt, input) {
    if (body.crashed) {
      body.throttle = 0
      body.stall = 0
      air.wreck(dt)
      air.keepInside()
      return
    }
    const brake = input ? Math.max(0, axis(input.brake)) : 1
    body.engine = approach(body.engine, input ? 1 : 0, dt * (input ? .65 : .4))
    body.throttle = input ? clamp(body.throttle + axis(input.throttle) * .62 * dt, 0, 1) : approach(body.throttle, 0, dt)
    const damping = ease(dt, 9)
    controls.pitch = lerp(controls.pitch, axis(input?.pitch), damping)
    controls.roll = lerp(controls.roll, axis(input?.roll), damping)
    controls.rudder = lerp(controls.rudder, clamp(axis(input?.rudder) + (body.onGround ? controls.roll : 0), -1, 1), damping)

    const floor = air.floorAt(body.x, body.z, body.y, true), height = body.y - floor.y
    const v = Math.hypot(body.vx, body.vy, body.vz)
    if (height > 60 || (height > 25 && body.vy > .7 && body.throttle > .55)) gearTarget = 0
    if (body.onGround || (height < 60 && v < spec.rotate * 1.45 && body.vy < 1)) gearTarget = 1
    body.gearDown = approach(body.gearDown, gearTarget, dt * (gearTarget ? .9 : .72))
    if (body.onGround && height <= .18) groundStep(dt, floor, v, brake)
    else {
      if (body.onGround) {
        body.onGround = false
        course = v > 1 ? Math.atan2(body.vx, -body.vz) : body.heading
        path = Math.atan2(body.vy, Math.hypot(body.vx, body.vz))
      }
      flightStep(dt, height, v, brake)
    }
    body.x += body.vx * dt
    body.z += body.vz * dt
    if (height < dims.span * .5 + 9 && v > 12 && !body.crashed) {
      const sh = Math.sin(body.heading), ch = Math.cos(body.heading), sr = Math.sin(body.roll)
      const tip = Math.sign(sr) * dims.span * .46, nose = -dims.noseZ * .9
      if (map.heightAt(body.x + ch * tip, body.z + sh * tip) > body.y + dims.wingY - tip * sr ||
          map.heightAt(body.x + sh * nose, body.z - ch * nose) > body.y + dims.wingY + Math.sin(body.pitch) * nose) air.strike(v * .48, 4, 9)
    }
    if (!body.crashed) air.hitObstacles(4, 12)
    air.keepInside()
  }

  body.update = (dt, input) => {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, .1)
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6))
    if (dt) for (let i = 0; i < n; i++) step(dt / n, input)
    body.heading = wrapAngle(body.heading)
    air.measure()
  }
  body.place = (x, z, heading = 0) => {
    const f = air.reset(x, z, heading), sh = Math.sin(heading), ch = Math.cos(heading)
    Object.assign(body, { throttle: 0, stall: 0, gearDown: 1, pitch: Math.atan2(-(f.nx * sh - f.nz * ch), f.ny), roll: Math.atan2(f.nx * ch + f.nz * sh, f.ny) })
    controls.pitch = controls.roll = controls.rudder = 0
    bank = path = 0
    course = heading
    gearTarget = 1
    recovering = looping = climbOut = false
    hold = null
    air.measure()
  }
  body.repair = () => {
    if (body.crashed) body.place(body.x, body.z, body.heading)
    body.health = 1
  }
  return body
}
