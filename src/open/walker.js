import { clamp, wrapAngle } from './core/noise.js'
import { PLAY_LIMIT } from './core/mapData.js'

export const RADIUS = .34
const WALK = 1.7, RUN = 5.6, GRAVITY = 18, STEP_UP = .55

/** Moves a person: camera-relative walking, running, jumping, slopes, walls, roofs and parked vehicles. */
export function createWalker({ map, colliders }) {
  const me = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vy: 0, vz: 0, speed: 0, turning: 0, grounded: true, surface: 'paving', inside: null }
  const ground = {}, under = {}, contact = { nx: 0, nz: 0, depth: 0 }, box = { kind: 'box', x: 0, z: 0, hx: 0, hz: 0, cos: 1, sin: 0 }
  function floorAt(x, z) {
    // In a room below ground the landscape above does not count.
    if (me.inside) { ground.y = me.inside.y; ground.surface = me.inside.surface } else map.groundAt(x, z, ground)
    const roof = colliders.roofAt(x, z, me.y)
    if (roof !== null && roof > ground.y) { ground.y = roof; ground.surface = 'concrete' }
    return ground
  }
  /** The height of what a foot at this point stands on, for somebody at height y. */
  function footing(x, z, y) {
    const floor = me.inside ? me.inside.y : map.groundAt(x, z, under).y, roof = colliders.roofAt(x, z, y - .4, .05)
    return roof !== null && roof > floor ? roof : floor
  }
  function avoid(body) {
    if (me.y > body.y + (body.height || 1.4) || me.y + 1.8 < body.y) return
    box.x = body.x; box.z = body.z; box.hx = body.hw; box.hz = body.hl; box.cos = Math.cos(body.heading); box.sin = Math.sin(body.heading)
    if (colliders.circleHit(box, me.x, me.z, RADIUS, contact)) { me.x += contact.nx * contact.depth; me.z += contact.nz * contact.depth }
  }
  function place(x, z, heading = me.heading, y = null) {
    Object.assign(me, { x, z, heading, vx: 0, vy: 0, vz: 0, speed: 0, turning: 0, grounded: true })
    me.y = y ?? 1e4; me.y = y === null ? map.groundAt(x, z, ground).y : floorAt(x, z).y
  }
  /** bodies: vehicles close by that block the way. */
  function update(dt, input, cameraYaw, bodies = []) {
    const size = Math.hypot(input.forward, input.right), wading = me.surface === 'water'
    const pace = size > .05 ? (input.run && !wading ? RUN : WALK) * Math.min(1, size) * (wading ? .6 : 1) : 0
    if (pace) {
      const want = cameraYaw + Math.atan2(input.right, input.forward), turn = wrapAngle(want - me.heading)
      const step = clamp(turn, -dt * 11, dt * 11)
      me.heading = wrapAngle(me.heading + step); me.turning = step / Math.max(dt, 1e-4)
    } else me.turning = 0
    const blend = 1 - Math.exp(-(me.grounded ? 10 : 1.5) * dt)
    me.vx += (Math.sin(me.heading) * pace - me.vx) * blend; me.vz += (-Math.cos(me.heading) * pace - me.vz) * blend
    const fromX = me.x, fromZ = me.z
    me.x = clamp(me.x + me.vx * dt, -PLAY_LIMIT, PLAY_LIMIT); me.z = clamp(me.z + me.vz * dt, -PLAY_LIMIT, PLAY_LIMIT)
    for (const body of bodies) avoid(body)
    colliders.pushCircle(me, RADIUS)
    let floor = floorAt(me.x, me.z)
    // Too deep to wade, or a drop back onto the last safe spot when a wall of terrain is in the way.
    if (floor.surface === 'water' && floor.y < map.waterAt(me.x, me.z) - 1.05) { me.x = fromX; me.z = fromZ; me.vx = me.vz = 0; floor = floorAt(me.x, me.z) }
    if (me.grounded && input.jump) { me.vy = 5.4; me.grounded = false }
    // On stairs and kerbs the body follows smoothly; a slope is never steeper than the pace.
    if (me.grounded && me.y - floor.y < STEP_UP) { const rise = floor.y - me.y, most = dt * Math.max(2.6, me.speed * 1.4); me.y = Math.abs(rise) > .5 ? floor.y : me.y + clamp(rise, -most, most) }
    else {
      me.grounded = false; me.vy -= GRAVITY * dt; me.y += me.vy * dt
      if (me.y <= floor.y) { me.y = floor.y; me.vy = 0; me.grounded = true }
    }
    me.surface = floor.surface
    me.speed = Math.hypot(me.x - fromX, me.z - fromZ) / Math.max(dt, 1e-4)
  }
  return Object.assign(me, { place, update, footing })
}
