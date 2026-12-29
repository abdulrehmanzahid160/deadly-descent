// A state limousine that is sent ahead to wherever the player lands. At a helipad it waits beside the pad, at a runway it
// stands at the edge and drives up to the plane when that has stopped. An officer waits with it.
import { clamp, wrapAngle } from '../core/noise.js'
import { RUNWAYS } from './flight-assist.js'

const AHEAD = 175, EDGE = 5.5, NEAR = 13 // Metres past the middle of the runway, beside it, and "close enough to walk".

/** pads: every helipad { x, z, r }. cars(): the state limousines that may be sent. officer: an avatar, or null. */
export function createReception({ map, colliders, pads, cars, officer = null }) {
  const state = { car: null, phase: 'none' } // none, waiting, coming, there
  const probe = {}, controls = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false }
  let field = null, look = 0, still = 0, own = null, plane = null, side = -1
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

  function free(car, x, z, heading, others) {
    const y = map.heightAt(x, z), { body } = car
    if (map.groundAt(x, z, {}).surface === 'water') return false
    for (const s of [-1, 1]) if (Math.abs(map.heightAt(x + Math.sin(heading) * s * body.hl, z - Math.cos(heading) * s * body.hl) - y) > .5) return false
    Object.assign(probe, { x, y: y + .05, z, heading, hl: body.hl + .3, hw: body.hw + .3, height: body.height })
    return !colliders.bodyContact(probe) && !others.some(o => o !== body && o !== own && Math.hypot(o.x - x, o.z - z) < o.hl + body.hl + .4)
  }
  function put(car, x, z, heading) { car.body.place(x, z, heading); car.body.repair(); car.body.siren = false; car.awake = 1.5; car.wrecked = 0; car.waiting = true }
  /** A limousine that nobody can see disappear: far from the player and from the place itself. */
  function pick(plane) { return cars().filter(car => distance(car.body, plane) > 260).sort((a, b) => distance(b.body, plane) - distance(a.body, plane))[0] || null }

  function choose(body) {
    if (body.kind === 'heli') {
      const pad = pads.map(p => ({ p, d: distance(p, body) })).sort((a, b) => a.d - b.d)[0]
      return pad && pad.d < 420 && body.y - map.heightAt(pad.p.x, pad.p.z) < 260 ? { pad: pad.p } : null
    }
    for (const { runway } of RUNWAYS) {
      const s = Math.sin(runway.heading), c = Math.cos(runway.heading), dx = body.x - runway.x, dz = body.z - runway.z
      const along = dx * s - dz * c, across = dx * c + dz * s, turn = wrapAngle(body.heading - runway.heading), dir = Math.abs(turn) < Math.PI / 2 ? 1 : -1
      if (Math.abs(across) < 90 && Math.abs(along) < runway.length / 2 + 1100 && along * dir < 60 && Math.abs(Math.sin(turn)) < .5 && body.y - map.heightAt(runway.x, runway.z) < 240) return { runway, dir }
    }
    return null
  }
  function send(where, vehicle, others) {
    const { body } = vehicle
    const car = pick(body); if (!car) return false
    if (where.pad) {
      const { x, z, r } = where.pad
      // Paved ground first, then the nearest free place around the pad.
      const spots = []
      for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = r + 3 + ring * 2.5, p = { x: x + Math.sin(a) * d, z: z - Math.cos(a) * d }; spots.push({ ...p, heading: a + Math.PI / 2, cost: ring + (['grass', 'snow', 'dirt'].includes(map.groundAt(p.x, p.z, {}).surface) ? 4 : 0) }) }
      const spot = spots.sort((a, b) => a.cost - b.cost).find(p => free(car, p.x, p.z, p.heading, others)); if (!spot) return false
      put(car, spot.x, spot.z, spot.heading); state.phase = 'there'
    } else {
      const { runway, dir } = where, h = runway.heading + (dir > 0 ? 0 : Math.PI), s = Math.sin(h), c = Math.cos(h); side = -1 // The doors of the planes are on the left.
      const across = side * (runway.width / 2 + EDGE); let spot = null
      for (const ahead of [AHEAD, AHEAD - 40, AHEAD + 40, AHEAD - 80]) { const x = runway.x + s * ahead + c * across, z = runway.z - c * ahead + s * across; if (free(car, x, z, h + Math.PI, others)) { spot = { x, z }; break } }
      if (!spot) return false
      put(car, spot.x, spot.z, h + Math.PI); state.phase = 'waiting'
    }
    state.car = car; field = where; own = body; plane = vehicle; still = 0
    return true
  }
  /** Beside the nose of the plane, on the side of its door and clear of the wings. */
  function slot(body, vehicle, ahead = 0) {
    const s = Math.sin(body.heading), c = Math.cos(body.heading), x = side * (Math.max(body.hw || 1, Math.abs(vehicle.door?.x ?? 1.4)) + 3.2), z = -Math.max(5, -(vehicle.door?.z ?? 0) + 4) - ahead
    return { x: body.x + c * x - s * z, z: body.z + s * x + c * z }
  }
  /** Every step. current: the vehicle the player sits in, or null. */
  function update(dt, current, others) {
    const body = current && current.kind !== 'car' ? current.body : null
    if (state.car && current === state.car) { state.car.waiting = false; state.car = null; state.phase = 'none' }
    if (body && !body.onGround && !body.crashed && (look -= dt) <= 0) {
      look = .5; const where = choose(body), same = where && field && own === body && (where.pad ? where.pad === field.pad : where.runway === field.runway && where.dir === field.dir)
      if (where && !(same && state.car)) send(where, current, others)
      if (!where && state.phase !== 'coming' && field && distance(field.pad || field.runway, body) > 2500) { field = null; state.phase = 'none' }
    }
    if (state.phase === 'waiting' && own && own.onGround && Math.abs(own.speed ?? 0) + Math.hypot(own.vx, own.vz) < 24) state.phase = 'coming'
    if (state.phase === 'coming' && own) {
      still = Math.hypot(own.vx, own.vz) < .6 ? still + dt : 0
      const there = slot(own, plane), { body: car } = state.car
      if (still > .4 && distance(car, there) < 3.4 && Math.abs(car.speed) < .6) state.phase = 'there'
      else if (still > 15 && distance(car, there) > 4 && free(state.car, there.x, there.z, own.heading + Math.PI, others)) { put(state.car, there.x, there.z, own.heading + Math.PI); state.phase = 'there' }
    }
    if (officer) {
      const on = state.phase === 'there' && !!state.car; officer.object.visible = on
      if (on) { const b = state.car.body, s = Math.sin(b.heading), c = Math.cos(b.heading), x = b.hw + .75; officer.object.position.set(b.x + c * x + s * 1.2, map.heightAt(b.x + c * x, b.z + s * x), b.z + s * x - c * 1.2); officer.object.rotation.y = -(b.heading + Math.PI / 2); officer.setMotion(0, {}); officer.update(dt) }
    }
  }
  /** How the limousine is driven while it comes to the plane, or null when it just stands. */
  function drive(vehicle) {
    if (vehicle !== state.car || state.phase !== 'coming' || !own) return null
    const { body } = vehicle, s = Math.sin(own.heading), c = Math.cos(own.heading), dx = body.x - own.x, dz = body.z - own.z, ahead = dx * s - dz * c
    const place = slot(own, plane), far = distance(body, place), moving = Math.hypot(own.vx, own.vz)
    // Along the edge first, then in to the plane from ahead. It keeps its distance while the plane still rolls.
    let aim = place, want = clamp((far - 2) * .55, 0, 17)
    if (ahead > 30 || moving > 1.5) { const { runway } = field, across = (body.x - runway.x) * Math.cos(runway.heading) + (body.z - runway.z) * Math.sin(runway.heading), line = Math.sign(across) * (runway.width / 2 + EDGE - 1) - across, h = body.heading, look_ = 9 + body.speed * .5; aim = { x: body.x + s * -look_ + Math.cos(runway.heading) * line, z: body.z + c * look_ + Math.sin(runway.heading) * line }; if (Math.abs(wrapAngle(h - own.heading - Math.PI)) > 2) aim = place; want = clamp((ahead - 26 - moving * 2.2) * .4, 0, 17) }
    const turn = wrapAngle(Math.atan2(aim.x - body.x, -(aim.z - body.z)) - body.heading)
    if (Math.abs(turn) > .7) want = Math.min(want, 4.5)
    if (aim === place && far < 2.6) want = 0
    controls.steer = clamp(turn * 2.2, -1, 1); controls.throttle = clamp((want - body.speed) * .35, 0, .8); controls.brake = clamp((body.speed - want) * .3, 0, 1); controls.handbrake = want === 0 && Math.abs(body.speed) < .5
    vehicle.awake = 2
    return controls
  }
  return { state, update, drive, reset() { if (state.car) state.car.waiting = false; state.car = null; state.phase = 'none'; field = own = plane = null; if (officer) officer.object.visible = false }, destroy() { officer?.dispose?.() }, close: vehicle => distance(state.car?.body || { x: 1e9, z: 0 }, vehicle.body) < NEAR + 12 }
}
