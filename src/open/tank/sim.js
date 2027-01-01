// The tank as a machine: driving, turret, gun and shells. Pure logic, runs in Node.
//
// The hull is the car simulation with a heavy tuning, so parking, walls, water, slopes and the HUD work as for every car. Only the
// turning is different: its wheels never steer, and the tracks swing the hull round at a rate of their own, also on the spot.
import { createCar } from '../cars/drive.js'
import { SURFACES } from '../cars/drive-tunings.js'
import { clamp, lerp, smoothstep, wrapAngle } from '../core/noise.js'

const DEG = Math.PI / 180, CHUNK = 1 / 60
export const TANK_TUNING = {
  name: 'tank', mass: 55000, power: 1.75e6, top: 70, reverse: 32, gears: [20, 32, 46, 60, 76], shift: .16,
  // Steering of the car simulation is switched off: lock is next to nothing and there is no electronic yaw help.
  drive: .5, rearLoad: .5, cg: 1.12, grip: [1.02, 1.02], peak: .11, slide: .86, brake: .74, frontBrake: .5,
  spring: [1.02, 1.02], damping: .36, roll: [.3, .3], travel: .24, downforce: 0, lock: .001, steerRate: 1, traction: 1, steady: 0, offroad: 1, slideAngle: .5, boost: 1, tough: .03,
}
export const TANK_DIMS = { length: 7.7, width: 3.6, height: 2.4, wheelbase: 4.5, track: 2.84, wheelRadius: .43 }
/** Pivots in the tank's own space (faces -Z, ground y = 0). trunnion is measured from the ring, muzzle from the trunnion.
 *  hubs: z of the road wheels. loft: how far a wheel may hang down or be pushed up. */
export const RIG = {
  ring: [0, 1.5, .15], trunnion: [0, .43, -1.02], muzzle: 5.62, recoil: .42,
  hubs: [-2.3, -1.565, -.83, -.095, .64, 1.375, 2.11], line: 1.42, hub: .43, droop: .1, bump: .15, pitch: .17,
}
export const GUN = { traverse: 45 * DEG, elevate: 28 * DEG, low: -8 * DEG, high: 18 * DEG, reload: 1.6, speed: 260 }
const PIVOT = .74, CORNER = 5.6 // Turning on the spot (rad/s), and the sideways pull (m/s2) that limits it at speed.
const num = (v, a, b) => Number.isFinite(v) ? clamp(v, a, b) : 0
const approach = (v, target, step) => v < target ? Math.min(target, v + step) : Math.max(target, v - step)

/** The tank's body: everything createCar() returns, plus turret, gun (angles on the hull), reload (0..1, 1 = loaded), recoil (0..1),
 *  belts [left, right] { speed, travel } and lifts (road wheels against the hull, left row first). Set body.aim = { yaw, pitch } or pass it. */
export function createTankBody({ map, colliders = null, emit = () => {} }) {
  let bumped = false
  const body = createCar({
    map, colliders, dims: TANK_DIMS, tuning: TANK_TUNING,
    emit(type, data) { if (type === 'impact' && data.body === body && !data.ground) bumped = true; emit(type, data) },
  })
  const drive = body.update, put = body.place, halt = body.stop, drawCar = body.applyTo
  Object.assign(body, {
    isTank: true, aim: null, turret: 0, gun: 0, reload: 1, recoil: 0, sinceShot: 99, shots: 0, clock: 0,
    belts: [{ speed: 0, travel: 0 }, { speed: 0, travel: 0 }], lifts: new Float32Array(RIG.hubs.length * 2),
    camera: { distance: 10.8, height: 2.7 }, hood: 2.98, hoodZ: .35, // The hood view looks over the sights, along the gun.
  })
  const keys = { throttle: 0, brake: 0, steer: 1e-6, handbrake: false, boost: false }, ground = {}
  const R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, -1] // The hull's right, up and forward in the world.
  let turn = 0, wish = 0, told = 0, lay = 0, tip = 0 // Yaw rate, its target, the rate last shown outside; where the gun points in the world.
  let rock = 0, rockRate = 0, sway = 0, swayRate = 0, row = 0

  /** Axes of the hull exactly as it is drawn, suspension and rocking included. */
  function axes() {
    const h = body.heading, p = body.pitch + body.bodyPitch, r = body.roll + body.bodyRoll
    const sh = Math.sin(h), ch = Math.cos(h), sp = Math.sin(p), cp = Math.cos(p), sr = Math.sin(r), cr = Math.cos(r)
    F[0] = sh * cp; F[1] = sp; F[2] = -ch * cp
    const ux = -sh * sp, uy = cp, uz = ch * sp
    R[0] = ch * cr - ux * sr; R[1] = -uy * sr; R[2] = sh * cr - uz * sr
    U[0] = ux * cr + ch * sr; U[1] = uy * cr; U[2] = uz * cr + sh * sr
  }
  const world = (x, y, z, out = {}) => { // From the tank's own space.
    out.x = body.x + R[0] * x + U[0] * y - F[0] * z; out.y = body.y + body.lift + R[1] * x + U[1] * y - F[1] * z; out.z = body.z + R[2] * x + U[2] * y - F[2] * z
    return out
  }
  /** Direction of the gun in the world, from its angles on the hull. */
  function barrel(out = {}) {
    const c = Math.cos(body.gun), x = Math.sin(body.turret) * c, y = Math.sin(body.gun), f = Math.cos(body.turret) * c
    out.x = R[0] * x + U[0] * y + F[0] * f; out.y = R[1] * x + U[1] * y + F[1] * f; out.z = R[2] * x + U[2] * y + F[2] * f
    return out
  }
  const line = {}
  function keepLay() { barrel(line); lay = Math.atan2(line.x, -line.z); tip = Math.asin(clamp(line.y, -1, 1)) }

  function traverse(dt, aim) {
    axes()
    if (!aim || !Number.isFinite(aim.yaw) || !Number.isFinite(aim.pitch)) { keepLay(); return } // Nobody aims: the gun stays as it is on the hull.
    // The gun is laid in the world, which is what a stabiliser does: the hull may turn and rock underneath it.
    const across = wrapAngle(aim.yaw - lay), up = clamp(aim.pitch, -1.2, 1.2) - tip
    lay = wrapAngle(lay + clamp(across * 7, -GUN.traverse, GUN.traverse) * Math.min(dt, Math.abs(across) > 1e-6 ? 1 / 7 : dt))
    tip += clamp(up * 9, -GUN.elevate, GUN.elevate) * Math.min(dt, 1 / 9)
    const c = Math.cos(tip), dx = Math.sin(lay) * c, dy = Math.sin(tip), dz = -Math.cos(lay) * c
    body.turret = Math.atan2(dx * R[0] + dy * R[1] + dz * R[2], dx * F[0] + dy * F[1] + dz * F[2])
    const wanted = Math.asin(clamp(dx * U[0] + dy * U[1] + dz * U[2], -1, 1))
    // Over the engine deck the barrel may not dip into the stowage.
    body.gun = clamp(wanted, lerp(GUN.low, 0, smoothstep(1.9, 2.4, Math.abs(body.turret))), GUN.high)
    if (Math.abs(body.gun - wanted) > 1e-5) keepLay()
  }

  /** Each road wheel follows the ground under it. One side per update is plenty. */
  function followGround(dt) {
    row = 1 - row
    const side = row ? 1 : -1, n = RIG.hubs.length, ease = 1 - Math.exp(-44 * dt), at = world(0, 0, 0)
    for (let i = 0; i < n; i++) {
      const x = side * RIG.line, z = RIG.hubs[i], px = at.x + R[0] * x - F[0] * z, py = at.y + R[1] * x - F[1] * z, pz = at.z + R[2] * x - F[2] * z
      const gap = U[1] > .3 ? (map.groundAt(px, pz, ground).y - py) / U[1] : 0, k = row * n + i
      body.lifts[k] += (clamp(gap, -RIG.droop, RIG.bump) - body.lifts[k]) * ease
    }
  }

  function step(h, input) {
    const forward = body.speed, pace = Math.abs(forward), throttle = num(+input.throttle, 0, 1), brake = num(+input.brake, 0, 1), steer = num(+input.steer, -1, 1)
    keys.throttle = throttle; keys.brake = brake; 
    // Nearly still and no pedal pressed: the tracks hold by themselves, so a shot cannot roll 55 tonnes away.
    keys.handbrake = throttle || brake ? !!input.handbrake : !!input.handbrake && !(steer && pace < 1.5) || !steer && pace < 1
    // Reversing swings the tail the way a car does. The sign follows what the driver asks for, so it never flips in mid-turn.
    const back = forward < -.6 || (brake > 0 && !throttle && forward < .6), hold = lerp(SURFACES[body.surface]?.grip ?? 1, 1, .7)
    if (body.airborne || body.upsideDown || !body.engineOn && pace < .5) wish = body.airborne ? turn : 0
    else {
      const want = steer * Math.min(PIVOT, CORNER * hold / Math.max(pace, .1)) * (back ? -1 : 1)
      wish = approach(wish, want, (want * wish < 0 || Math.abs(want) < Math.abs(wish) ? 3.4 : 2) * h)
    }
    turn += (wish - turn) * (1 - Math.exp(-11 * h))
    if (Math.abs(turn) < 1e-4) turn = 0
    body.heading += turn * h; body.yawRate = 0
    bumped = false; drive(h, keys)
    if (bumped) turn = clamp(turn + num(body.yawRate, -1.2, 1.2), -1.6, 1.6)
    const spin = [body.wheels[0].omega + body.wheels[2].omega, body.wheels[1].omega + body.wheels[3].omega]
    for (let i = 0; i < 2; i++) {
      const belt = body.belts[i], v = spin[i] / 2 * TANK_DIMS.wheelRadius + (i ? -turn : turn) * RIG.line
      belt.speed = Math.abs(v) < .004 ? 0 : v; belt.travel += belt.speed * h
    }
    // The hull on its springs after a shot.
    rockRate += (-52 * rock - 4.4 * rockRate) * h; rock += rockRate * h
    swayRate += (-64 * sway - 5 * swayRate) * h; sway += swayRate * h
  }

  /** input as for a car; aim = { yaw, pitch } in the world (heading convention, pitch up positive). */
  body.update = function update(dt, input = keys, aim = body.aim) {
    dt = num(dt, 0, .1)
    if (!dt) return
    turn = clamp(turn + num(body.yawRate - told, -3, 3) * .6, -1.6, 1.6) // A push from another vehicle since the last update.
    const n = Math.ceil(dt / CHUNK - 1e-6)
    for (let i = 0; i < n; i++) step(dt / n, input)
    body.yawRate = told = turn; body.steerAngle = 0; body.steer = wish / PIVOT
    body.bodyPitch += rock; body.bodyRoll += sway
    body.clock += dt; body.sinceShot += dt; body.reload = Math.min(1, body.sinceShot / GUN.reload)
    body.recoil = body.sinceShot < .05 ? smoothstep(-.02, .05, body.sinceShot) : 1 - smoothstep(.07, .75, body.sinceShot)
    traverse(dt, aim); followGround(dt)
  }
  /** Fires, or returns null while the loader is busy. The shot starts at the muzzle. */
  body.fire = function fire() {
    if (body.reload < 1 || body.upsideDown || body.flooded || body.health <= 0) return null
    axes()
    const d = barrel(), [rx, ry, rz] = RIG.ring, [, ty, tz] = RIG.trunnion, c = Math.cos(body.turret), s = Math.sin(body.turret)
    const at = world(rx - s * tz, ry + ty, rz + c * tz)
    const shot = { x: at.x + d.x * RIG.muzzle, y: at.y + d.y * RIG.muzzle, z: at.z + d.z * RIG.muzzle, dx: d.x, dy: d.y, dz: d.z, speed: GUN.speed, owner: body }
    body.sinceShot = body.reload = body.recoil = 0; body.shots++
    rockRate += .3 * c; swayRate -= .34 * s; body.vx -= d.x * .6; body.vz -= d.z * .6
    return shot
  }
  body.place = function place(x, z, heading = 0, speed = 0) {
    put(x, z, heading, speed)
    turn = wish = told = rock = rockRate = sway = swayRate = body.turret = body.gun = 0; body.lifts.fill(0)
    Object.assign(body, { yawRate: 0, recoil: 0, sinceShot: 99, reload: 1 })
    for (const belt of body.belts) belt.speed = speed
    axes(); keepLay(); followGround(1); followGround(1)
    return body
  }
  body.stop = function stop() { halt(); turn = wish = told = 0; body.yawRate = 0; for (const belt of body.belts) belt.speed = 0 }
  body.muzzle = () => { axes(); const d = barrel(), c = Math.cos(body.turret), s = Math.sin(body.turret), at = world(-s * RIG.trunnion[2], RIG.ring[1] + RIG.trunnion[1], RIG.ring[2] + c * RIG.trunnion[2]); return { x: at.x + d.x * RIG.muzzle, y: at.y + d.y * RIG.muzzle, z: at.z + d.z * RIG.muzzle } }
  /** Poses a model: the hull like a car, then turret, gun, tracks and the rest through userData.pose. */
  body.applyTo = group => { drawCar(group); group.userData.pose?.(body) }
  return body.place(0, 0, 0)
}

/** Shells in flight. onHit gets { x, y, z, nx, ny, nz, target } once per shell: target is a static shape, a moving body, or null for the ground. */
export function createShells({ map, colliders = null, onHit = () => {}, drop = 3.2, life = 7 }) {
  const list = [], ground = {}, best = { t: 2, nx: 0, ny: 1, nz: 0, target: null }, hit = { t: 0, nx: 0, ny: 0, nz: 0 }
  /** Where a segment enters an upright box or cylinder. Fills hit and returns true, or returns false. */
  function enters(shape, s, dx, dy, dz, low, high, hx, hz, cos, sin) {
    const ox = s.x - shape.x, oz = s.z - shape.z
    let from = 0, to = 1, nx = 0, ny = 0, nz = 0
    const slab = (o, d, a, b, ax, ay, az) => {
      if (Math.abs(d) < 1e-9) return o >= a && o <= b
      const t1 = ((d > 0 ? a : b) - o) / d, t2 = ((d > 0 ? b : a) - o) / d, side = d > 0 ? -1 : 1
      if (t1 > from) { from = t1; nx = ax * side; ny = ay * side; nz = az * side }
      to = Math.min(to, t2)
      return from <= to
    }
    if (!slab(s.y, dy, low, high, 0, 1, 0)) return false
    if (hz === null) { // Round: hx is the radius.
      const a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - hx * hx
      if (c > 0) {
        const root = b * b - a * c
        if (a < 1e-9 || root < 0) return false
        const t = (-b - Math.sqrt(root)) / a
        if (t > to || (-b + Math.sqrt(root)) / a < from) return false
        if (t > from) { from = t; nx = (ox + dx * t) / hx; ny = 0; nz = (oz + dz * t) / hx }
      }
    } else if (!slab(ox * cos + oz * sin, dx * cos + dz * sin, -hx, hx, cos, 0, sin) || !slab(-ox * sin + oz * cos, -dx * sin + dz * cos, -hz, hz, -sin, 0, cos)) return false
    if (!nx && !ny && !nz) { const l = Math.hypot(dx, dy, dz) || 1; nx = -dx / l; ny = -dy / l; nz = -dz / l } // Fired from inside it.
    hit.t = from; hit.nx = nx; hit.ny = ny; hit.nz = nz
    return true
  }
  const keep = target => { if (hit.t < best.t) Object.assign(best, hit, { target }) }

  /** Moves one shell. Returns true when it is finished. */
  function fly(s, h, bodies) {
    const dx = s.vx * h, dy = (s.vy - drop * h / 2) * h, dz = s.vz * h, length = Math.hypot(dx, dy, dz)
    best.t = 2; best.target = null
    colliders?.query(s.x + dx / 2, s.z + dz / 2, Math.hypot(dx, dz) / 2 + .5, shape => {
      if (shape.kind === 'circle' ? enters(shape, s, dx, dy, dz, shape.minY, shape.maxY, shape.r, null) : enters(shape, s, dx, dy, dz, shape.minY, shape.maxY, shape.hx, shape.hz, shape.cos, shape.sin)) keep(shape)
    })
    if (bodies) for (const b of bodies) {
      if (b === s.owner || Math.abs(b.x - s.x) > length + 20 || Math.abs(b.z - s.z) > length + 20) continue
      if (enters(b, s, dx, dy, dz, b.y, b.y + (b.height || 1.4), b.hw, b.hl, Math.cos(b.heading), Math.sin(b.heading))) keep(b)
    }
    const n = Math.max(1, Math.ceil(length / 2))
    for (let i = 1; i <= n && (i - 1) / n < best.t; i++) {
      let b = i / n
      const under = t => s.y + dy * t - map.groundAt(s.x + dx * t, s.z + dz * t, ground).y < 0
      if (!under(b)) continue
      let a = (i - 1) / n
      for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m }
      if (b < best.t) {
        const normal = map.normalAt?.(s.x + dx * b, s.z + dz * b, ground)
        best.t = b; best.target = null; best.nx = normal?.x ?? 0; best.ny = normal?.y ?? 1; best.nz = normal?.z ?? 0
      }
      break
    }
    const t = Math.min(1, best.t)
    s.x += dx * t; s.y += dy * t; s.z += dz * t; s.vy -= drop * h; s.age += h; s.way += length * t
    if (best.t > 1) return s.age > life
    const speed = Math.hypot(s.vx, s.vy, s.vz)
    onHit({ x: s.x, y: s.y, z: s.z, nx: best.nx, ny: best.ny, nz: best.nz, target: best.target, dx: s.vx / speed, dy: s.vy / speed, dz: s.vz / speed, shot: s })
    return true
  }
  return {
    list,
    /** Takes what fire() returned. null is fine. */
    add(shot) {
      if (!shot) return null
      const s = { ...shot, vx: shot.dx * shot.speed, vy: shot.dy * shot.speed, vz: shot.dz * shot.speed, age: 0, way: 0 }
      list.push(s); return s
    },
    update(dt, bodies = null) {
      dt = num(dt, 0, .1)
      if (dt) for (let i = list.length - 1; i >= 0; i--) if (fly(list[i], dt, bodies)) list.splice(i, 1)
    },
    clear() { list.length = 0 },
  }
}
