// What the helicopter and the plane share: ground and obstacle contact, damage, wrecks, the edge of the map. No Three.js here.
import { PLAY_LIMIT } from '../core/mapData.js'
import { clamp } from '../core/noise.js'

export const G = 9.81
export const axis = v => Number.isFinite(v) ? clamp(v, -1, 1) : 0
export const approach = (value, target, step) => value < target ? Math.min(target, value + step) : Math.max(target, value - step)
const PAVED = { asphalt: 1, concrete: 1, paving: 1 }

export function createAirframe({ kind, map, colliders, emit = () => {}, dims, probes }) {
  const body = {
    kind, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, ...dims,
    engine: 0, airspeed: 0, altitude: 0, verticalSpeed: 0, onGround: true, health: 1, crashed: false, inWater: false, canExit: true,
  }
  const ground = {}, floor = { y: 0, water: false, roof: false, rough: 0, nx: 0, ny: 1, nz: 0 }, normal = { x: 0, y: 1, z: 0 }
  const hit = { nx: 0, nz: 0, depth: 0 }, best = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 }
  let wreckPitch = 0, wreckRoll = 0

  /** What is under a point: terrain, road, water surface or a roof the aircraft may stand on. */
  function floorAt(x, z, y, slope) {
    map.groundAt(x, z, ground)
    floor.water = ground.surface === 'water'
    floor.y = floor.water ? map.waterAt(x, z) : ground.y
    floor.rough = PAVED[ground.surface] ? 0 : 1
    const roof = colliders.roofAt(x, z, y)
    floor.roof = roof !== null && roof > floor.y
    if (floor.roof) { floor.y = roof; floor.water = false; floor.rough = 0 }
    if (slope && !floor.roof && !floor.water && !ground.area) { map.normalAt(x, z, normal, 1.4); floor.nx = normal.x; floor.ny = normal.y; floor.nz = normal.z } else { floor.nx = 0; floor.ny = 1; floor.nz = 0 }
    return floor
  }

  function crash() {
    if (body.crashed) return
    body.crashed = true; body.health = 0
    // Come to rest leaning over, on the side it was already falling to.
    wreckRoll = (body.roll < 0 ? -1 : 1) * (.3 + Math.min(.5, Math.abs(body.roll)))
    wreckPitch = kind === 'plane' ? -.09 : -.12
    emit('crashed', { kind, x: body.x, y: body.y, z: body.z, body })
  }
  /** Damage for a hit at a closing speed: nothing below soft, a wreck from hard upwards. */
  function strike(speed, soft, hard, nx = 0, nz = 0, px = body.x, py = body.y, pz = body.z) {
    if (speed > 1.2) emit('impact', { x: px, y: py, z: pz, speed, nx, nz, kind: 'static', body, other: null })
    if (body.crashed || speed <= soft) return
    if (speed < hard) body.health -= .15 + .6 * (speed - soft) / (hard - soft)
    if (speed >= hard || body.health <= .001) crash()
  }
  function splash() {
    if (body.inWater) return
    body.inWater = true
    emit('splash', { x: body.x, z: body.z })
    crash()
  }

  /** Pushes the aircraft out of buildings, trees and poles. Each probe is an upright cylinder fixed to the airframe:
   *  f forward, r right, radius, y0..y1 above the wheels. */
  function hitObstacles(soft, hard) {
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading), sr = Math.sin(body.roll), sp = Math.sin(body.pitch)
    best.depth = 0
    let bestY = 0
    for (const probe of probes) {
      if (probe.air && body.onGround) continue
      const x = body.x + sh * probe.f + ch * probe.r, z = body.z - ch * probe.f + sh * probe.r
      const lift = probe.f * sp - probe.r * sr, y0 = body.y + probe.y0 + lift, y1 = body.y + probe.y1 + lift
      colliders.query(x, z, probe.radius, shape => {
        if (y1 < shape.minY || y0 > shape.maxY - .05 || (shape.landable && body.y > shape.maxY - .7)) return
        if (colliders.circleHit(shape, x, z, probe.radius, hit) && hit.depth > best.depth) {
          best.nx = hit.nx; best.nz = hit.nz; best.depth = hit.depth; best.px = x - hit.nx * probe.radius; best.pz = z - hit.nz * probe.radius; bestY = (y0 + y1) / 2
        }
      })
    }
    if (!best.depth) return false
    const { nx, nz } = best, closing = -(body.vx * nx + body.vz * nz)
    body.x += nx * Math.min(best.depth, 2); body.z += nz * Math.min(best.depth, 2)
    if (closing > 0) {
      const kick = closing * 1.25
      body.vx += nx * kick; body.vz += nz * kick
      // A wing or tail hit swings the aircraft round.
      const arm = (best.px - body.x) * nz - (best.pz - body.z) * nx
      body.yawRate = clamp(body.yawRate - clamp(arm * closing * .02, -1.2, 1.2), -2.5, 2.5)
      strike(closing, soft, hard, nx, nz, best.px, bestY, best.pz)
    }
    return true
  }

  /** A crashed aircraft: falls, slides, comes to rest, or sinks. */
  function wreck(dt) {
    body.engine = approach(body.engine, 0, dt * .6)
    body.yawRate *= Math.exp(-dt * 1.5); body.heading += body.yawRate * dt
    const f = floorAt(body.x, body.z, body.y, true)
    if (f.water || body.inWater) {
      const level = map.waterAt(body.x, body.z) ?? f.y
      if (body.y < level) splash()
      const slow = Math.exp(-dt * (body.y < level + .5 ? 1.6 : .05))
      body.vx *= slow; body.vz *= slow
      body.vy = body.y > level ? body.vy - G * dt : body.vy * Math.exp(-dt * 3) - .12 * dt
      body.y = Math.max(body.y + body.vy * dt, level - 2.4); body.onGround = body.y <= level
    } else {
      body.vy -= G * dt; body.y += body.vy * dt
      const down = body.y <= f.y + .02
      if (down) {
        const speed = Math.hypot(body.vx, body.vz), slow = Math.max(0, 1 - 8 * dt / Math.max(speed, .01))
        body.y = f.y; body.vy = body.vy < -4 ? -body.vy * .25 : 0; body.vx *= slow; body.vz *= slow
      }
      body.onGround = down
    }
    body.x += body.vx * dt; body.z += body.vz * dt
    hitObstacles(1e9, 2e9)
    const settle = 1 - Math.exp(-dt * (body.onGround ? 3 : .7))
    body.pitch += (wreckPitch - body.pitch) * settle; body.roll += (wreckRoll - body.roll) * settle
  }

  // ---- edge of the map
  let turning = 0
  /** Yaw rate (rad/s, + right) that brings the aircraft round before PLAY_LIMIT, or 0. Starts gently and early at speed. */
  function edgeTurn(speed, comfort, wideTurn = false) {
    const hx = Math.sin(body.heading), hz = -Math.cos(body.heading), dist = Math.hypot(body.x, body.z) || 1
    let need = 0, left = 0, right = 0, clear = true
    for (let i = 0; i < 4; i++) {
      const s = i & 1 ? -1 : 1, out = (i < 2 ? hx : hz) * s, room = PLAY_LIMIT - (i < 2 ? body.x : body.z) * s - (wideTurn ? 100 : 30)
      if (out > .02) {
        const lateral = (i < 2 ? -hz : hx) * s, factor = speed / Math.max(room, 1)
        need = Math.max(need, factor * (1 - Math.abs(lateral)))
        // At a corner, one turn can initially carry the aircraft toward the other boundary.
        left = Math.max(left, factor * (1 - lateral))
        right = Math.max(right, factor * (1 + lateral))
      }
      if (room < 480 && out > -.35) clear = false
    }
    const inward = -(hx * body.x + hz * body.z) / dist
    if (!turning && (wideTurn ? Math.min(left, right) : need) > comfort) {
      turning = wideTurn ? (left < right ? -1 : 1) : (Math.cos(body.heading) * body.x + Math.sin(body.heading) * body.z > 0 ? -1 : 1)
      emit('toast', { text: 'Edge of the valley: turning back' })
    }
    if (turning && clear && inward > .3) turning = 0
    if (wideTurn) need = turning < 0 ? left : right
    return turning * clamp(Math.max(need, comfort), 0, 1.1)
  }
  function keepInside() {
    for (const k of ['x', 'z']) if (Math.abs(body[k]) > PLAY_LIMIT) { const s = Math.sign(body[k]); body[k] = s * PLAY_LIMIT; if (body[`v${k}`] * s > 0) body[`v${k}`] = 0 }
  }

  function reset(x, z, heading) {
    const f = floorAt(x, z, map.heightAt(x, z), true) // Never on the roof of the hangar it is parked in.
    Object.assign(body, { x, z, y: f.y, heading, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, engine: 0, onGround: true, health: 1, crashed: false, inWater: false })
    turning = 0
    return f
  }
  function measure() {
    body.airspeed = Math.hypot(body.vx, body.vy, body.vz); body.verticalSpeed = body.vy
    body.altitude = Math.max(0, body.y - floorAt(body.x, body.z, body.y).y)
    body.canExit = body.onGround && body.airspeed < (body.crashed ? 3 : 1.5)
  }
  return { body, floorAt, strike, crash, splash, hitObstacles, wreck, edgeTurn, keepInside, reset, measure }
}
