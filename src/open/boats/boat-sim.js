import { PLAY_LIMIT } from '../core/mapData.js'
import { clamp, smoothstep } from '../core/noise.js'
import { resolveContact } from '../core/dynamics.js'

const STEP = 1 / 60
const TOP = 24, BOOST = 31, REVERSE = 4, DRAFT = .42
const HULL = [[0, 0], [4.6, 0], [2.7, -.76], [2.7, .76], [.4, -1.3], [.4, 1.3], [-2.2, -1.19], [-2.2, 1.19], [-4.6, -.94], [-4.6, .94]]
const axis = value => Number.isFinite(value) ? clamp(value, -1, 1) : 0
const approach = (value, target, amount) => value + clamp(target - value, -amount, amount)
const ease = rate => 1 - Math.exp(-rate * STEP)

export function createBoatSim({ map, colliders, emit = () => {} }) {
  const body = {
    kind: 'boat', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0,
    hl: 4.6, hw: 1.3, height: 1.45, mass: 2950,
    speed: 0, airspeed: 0, verticalSpeed: 0, altitude: 0, health: 1, crashed: false,
    onGround: true, inWater: false, canExit: true,
    engine: 0, engineOn: false, throttle: 0, steer: 0, reversing: false, boosting: false, model: null,
    wake: { strength: 0, x: 0, z: 0, heading: 0 },
    get damage() { return 1 - this.health },
    update: step, place, repair,
    applyToModel(model = body.model) {
      const group = model?.group ?? model
      if (!group) return
      group.position.set(body.x, body.y, body.z)
      group.rotation.set(body.pitch, -body.heading, -body.roll, 'YXZ')
      const wheel = model.wheel ?? group.userData?.steeringWheel
      if (wheel) wheel.rotation.z = -body.steer * .8
    },
    setNight(night) {
      const setLights = body.model?.setLights ?? body.model?.userData?.setLights
      setLights?.(night > .2)
    },
  }
  const limit = { x: 0, z: 0 }, safe = { x: 0, z: 0, heading: 0 }
  const probe = { hl: body.hl, hw: body.hw, height: body.height + .6, x: 0, y: 0, z: 0, heading: 0 }
  let elapsed = 0, pending = 0

  function depthAt(x, z) {
    const level = map.waterAt(x, z)
    if (level == null) return -1
    return Math.min(level - map.heightAt(x, z), DRAFT + PLAY_LIMIT - Math.max(Math.abs(x), Math.abs(z)))
  }

  function hullDepth(x, z, sh, ch, out) {
    let depth = Infinity
    for (const [f, r] of HULL) {
      const px = x + sh * f + ch * r, pz = z - ch * f + sh * r
      const d = depthAt(px, pz)
      if (d >= depth) continue
      depth = d
      if (out) { out.x = px; out.z = pz }
    }
    return depth
  }

  function measure(sh, ch) {
    const speed = Math.hypot(body.vx, body.vz)
    body.speed = body.vx * sh - body.vz * ch
    body.airspeed = speed
    body.verticalSpeed = body.vy
    body.canExit = speed < 1.5
    const wake = body.wake
    wake.x = body.x - sh * body.hl; wake.z = body.z + ch * body.hl
    wake.heading = body.heading; wake.strength = smoothstep(.8, TOP, speed)
  }

  function place(x, z, heading = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) return body
    const sh = Math.sin(heading), ch = Math.cos(heading)
    if (hullDepth(x, z, sh, ch) < DRAFT) return body
    Object.assign(body, {
      x, y: map.waterAt(x, z), z, heading, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0,
      health: 1, crashed: false, onGround: false, inWater: true, engine: 0, engineOn: false,
      throttle: 0, steer: 0, reversing: false, boosting: false,
    })
    Object.assign(safe, { x, z, heading })
    elapsed = pending = 0
    measure(sh, ch)
    return body
  }

  function repair() {
    if (body.crashed) place(safe.x, safe.z, safe.heading)
    body.health = 1
  }

  // Find the last floating pose between the current position and a blocked destination.
  function advance(dx, dz, sh, ch) {
    let lo = 0, hi = 1
    for (let i = 0; i < 9; i++) {
      const t = (lo + hi) / 2
      if (hullDepth(body.x + dx * t, body.z + dz * t, sh, ch) >= DRAFT) lo = t
      else hi = t
    }
    body.x += dx * lo; body.z += dz * lo
    return lo
  }

  function move(sh, ch) {
    const dx = body.vx * STEP, dz = body.vz * STEP
    if (hullDepth(body.x + dx, body.z + dz, sh, ch, limit) >= DRAFT) {
      body.x += dx; body.z += dz
      return
    }
    const { x, z } = limit, e = .3
    const gx = depthAt(x + e, z) - depthAt(x - e, z), gz = depthAt(x, z + e) - depthAt(x, z - e)
    const gradient = Math.hypot(gx, gz)
    const left = 1 - advance(dx, dz, sh, ch)
    if (!gradient) { body.vx = body.vz = 0; return }
    // Remove the motion into the bank and spend the rest of the step sliding along it.
    const nx = gx / gradient, nz = gz / gradient
    const into = body.vx * nx + body.vz * nz
    body.vx -= nx * into; body.vz -= nz * into
    const slideX = body.vx * STEP * left, slideZ = body.vz * STEP * left
    const distance = Math.hypot(slideX, slideZ)
    // A curved bank or a second shallow point can block the straight tangent.
    for (const inset of [0, .12, .35]) {
      const x = body.x + slideX + nx * distance * inset, z = body.z + slideZ + nz * distance * inset
      if (hullDepth(x, z, sh, ch) >= DRAFT) { body.x = x; body.z = z; return }
    }
    const fraction = advance(slideX, slideZ, sh, ch)
    body.vx *= fraction; body.vz *= fraction
  }

  function approachSpeed(sh, ch, speed) {
    const sign = Math.sign(speed), horizon = speed ** 2 / 10 + 6
    if (Math.abs(speed) < 5) return Infinity
    for (let d = 6; d <= horizon; d += 5) {
      const reach = (body.hl + d) * sign
      if (depthAt(body.x + sh * reach, body.z - ch * reach) < 1) return Math.sqrt(10 * (d - 4))
    }
    return Infinity
  }

  function hitSolids(sh, ch, previousX, previousZ) {
    if (!colliders) return
    for (let i = 0; i < 3; i++) {
      probe.x = body.x; probe.z = body.z; probe.y = body.y - .6; probe.heading = body.heading
      const hit = colliders.bodyContact(probe)
      if (!hit) return
      const speed = resolveContact(body, null, hit, { bounce: .10, friction: .14 })
      if (hullDepth(body.x, body.z, sh, ch) < DRAFT) {
        body.x = previousX; body.z = previousZ
      }
      if (speed <= 1.2) continue
      emit('impact', { x: hit.px, y: body.y, z: hit.pz, speed, nx: hit.nx, nz: hit.nz, kind: 'static', body, other: hit.shape })
      body.health = Math.max(0, body.health - Math.min(.14, speed * .009))
      if (!body.health && !body.crashed) {
        body.crashed = true
        emit('crashed', { kind: body.kind, x: body.x, y: body.y, z: body.z, body })
      }
    }
  }

  function tick(throttle, steer, boost) {
    elapsed += STEP
    if (body.crashed) { throttle = steer = 0; boost = false }
    body.throttle = throttle; body.steer = steer; body.boosting = boost && throttle > 0
    body.engine += (Math.abs(throttle) - body.engine) * ease(3)
    body.engineOn = !body.crashed && (throttle !== 0 || body.engine > .01)

    let sh = Math.sin(body.heading), ch = Math.cos(body.heading), depth = hullDepth(body.x, body.z, sh, ch)
    if (depth < DRAFT) {
      // The shared vehicle solver can move the boat between updates.
      Object.assign(body, safe)
      sh = Math.sin(body.heading); ch = Math.cos(body.heading)
      depth = hullDepth(body.x, body.z, sh, ch)
    }
    const forward = body.vx * sh - body.vz * ch
    const yaw = steer * clamp(forward / 25, -.4, .85)
    body.yawRate += (yaw - body.yawRate) * ease(6)
    const heading = body.heading + body.yawRate * STEP
    const nextSh = Math.sin(heading), nextCh = Math.cos(heading)
    const turnedDepth = hullDepth(body.x, body.z, nextSh, nextCh)
    if (turnedDepth >= DRAFT) {
      body.heading = heading; sh = nextSh; ch = nextCh; depth = turnedDepth
    } else body.yawRate = 0

    const vf = body.vx * sh - body.vz * ch
    const forwardTop = body.boosting ? BOOST : TOP
    const minimumGrip = throttle < 0 ? .29 : .08
    const grip = minimumGrip + (1 - minimumGrip) * smoothstep(DRAFT, 1, depth) ** 2
    const limit = approachSpeed(sh, ch, vf)
    const target = clamp(throttle * (throttle < 0 ? REVERSE : forwardTop) * grip, -limit, limit)
    const coasting = 1.12 + .021 * vf ** 2
    const thrust = 3.05 - 1.95 * smoothstep(15, forwardTop, vf)
    const braking = vf * throttle < 0 || (Math.abs(vf) > Math.abs(target) && depth < 1)
    const change = Math.abs(vf) > limit ? Math.max(coasting, 7) : !throttle ? coasting : braking ? 7 : thrust
    const f = approach(vf, target, STEP * change)
    const side = (body.vx * ch + body.vz * sh) * Math.exp(-3.5 * STEP)
    const r = Math.abs(side) < .005 ? 0 : side
    body.vx = sh * f + ch * r; body.vz = -ch * f + sh * r
    const px = body.x, pz = body.z
    move(sh, ch)
    hitSolids(sh, ch, px, pz)
    safe.x = body.x; safe.z = body.z; safe.heading = body.heading

    measure(sh, ch)
    body.reversing = body.speed < -.05
    const speed = Math.max(0, body.speed), level = map.waterAt(body.x, body.z)
    const rising = smoothstep(.25, 4, speed) * (1 - smoothstep(9, 23, speed))
    const acceleration = smoothstep(0, 3, (f - vf) / STEP)
    body.pitch += (rising * (.102 + .045 * acceleration) - body.pitch) * ease(4)
    const bank = clamp(body.yawRate * speed / 9, -1, 1) * (22 * Math.PI / 180)
    body.roll += (bank - body.roll) * ease(4.5)
    const wave = .64 * Math.sin(elapsed * 1.45) + .25 * Math.sin(elapsed * 2.37) + .11 * Math.sin(elapsed * 3.11)
    const amplitude = level === map.sea?.y ? .3 : .12
    const y = level + wave * amplitude + .08 * smoothstep(7, 20, speed)
    body.vy = body.verticalSpeed = (y - body.y) / STEP
    body.y = y
  }

  function step(dt, input) {
    if (!body.inWater || !Number.isFinite(dt) || dt <= 0) return
    const demand = axis(input?.throttle)
    const throttle = demand || -Math.max(0, axis(input?.brake))
    const steer = axis(input?.steer), boost = !!input?.boost
    pending += dt
    while (pending + 1e-10 >= STEP) {
      pending -= STEP
      tick(throttle, steer, boost)
    }
  }

  place(map.lake?.x ?? 0, map.lake?.z ?? 0)
  return { body, step }
}
