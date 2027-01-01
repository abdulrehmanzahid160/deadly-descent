// The helicopter above the motorcade. It flies a little ahead of the cars, lights the road at night and circles while they stand.
import { clamp, wrapAngle } from '../core/noise.js'
import { flyHelicopter } from '../aircraft/hover.js'
import { createSearchlight } from '../searchlight.js'

const HIGH = 21, AHEAD = 150, SIDE = 34, RING = 62, OVER = 11 // Metres above the road, in front of the player, to the side, around the standing cars, and above the roofs. Far enough ahead to be seen from the car.

/** makeHeli(): a helicopter body with its model, or a promise of one. It is made when it is needed for the first time. */
export function createOverwatch({ scene, map, colliders = null, makeHeli }) {
  const state = { on: false, here: false }, goal = {}, light = createSearchlight(scene)
  let body = null, loading = null, destroyed = false, course = 0, still = 0, angle = 0, gone = 0, sweep = 0, look = 0, roof = -Infinity

  function spawn(player) {
    const h = player.heading + 2.5, x = player.x + Math.sin(h) * 420, z = player.z - Math.cos(h) * 420
    Object.assign(body, { x, z, y: Math.max(map.heightAt(x, z), player.y) + 90, vx: -Math.sin(h) * 40, vy: 0, vz: Math.cos(h) * 40, heading: wrapAngle(h + Math.PI), pitch: 0, roll: 0, engine: 1, onGround: false })
    course = player.heading; still = gone = 0; state.here = true; body.model.visible = true
  }
  /** The height of the roofs here and where it will be in a moment. */
  function roofs() {
    let top = -Infinity
    for (const t of [0, 1.2, 2.4]) colliders?.query(body.x + body.vx * t, body.z + body.vz * t, 15, shape => { if ((shape.tag === 'building' || shape.tag === 'tower') && shape.maxY < 900) top = Math.max(top, shape.maxY) })
    return top
  }
  function hide() { state.here = false; light.aim(0, 0, 0, 0, 0, 0, 0); if (body) body.model.visible = false }
  /** on: the motorcade is on the road and the player wants the helicopter. */
  function update(dt, player, { on = false, night = 0 } = {}) {
    state.on = on
    if (on && !body && !loading) loading = Promise.resolve(makeHeli()).then(made => { if (destroyed) return; body = made; body.model.visible = false; scene.add(body.model) }, () => {})
    if (!body || !on && !state.here) return
    if (!state.here) spawn(player)
    dt = Math.min(dt, .1)
    if (on) {
      gone = 0; course = wrapAngle(course + clamp(wrapAngle(player.heading - course) * .9, -.55, .55) * dt) // It does not swing round with every corner.
      still = player.speed < 3 ? still + dt : 0
      const s = Math.sin(course), c = Math.cos(course), base = Math.max(map.heightAt(player.x, player.z), player.y), ahead = AHEAD + 16 * Math.sin(sweep * .21), side = SIDE + 9 * Math.sin(sweep * .33)
      if (still > 3) {
        angle += dt * .2; Object.assign(goal, { x: player.x + Math.sin(angle) * RING, z: player.z - Math.cos(angle) * RING, vx: Math.cos(angle) * RING * .2, vz: Math.sin(angle) * RING * .2, y: base + HIGH + 6, heading: null })
      } else { angle = Math.atan2(body.x - player.x, player.z - body.z); Object.assign(goal, { x: player.x + s * ahead + c * side, z: player.z - c * ahead + s * side, vx: player.vx, vz: player.vz, y: base + HIGH, heading: course }) }
    } else { // Sent home: up and away.
      gone += dt; const s = Math.sin(course + 1.1), c = Math.cos(course + 1.1); Object.assign(goal, { x: body.x + s * 200, z: body.z - c * 200, vx: 0, vz: 0, y: body.y + 30, heading: null })
      if (gone > 14 || Math.hypot(body.x - player.x, body.z - player.z) > 800) { hide(); return }
    }
    if ((look -= dt) <= 0) { look = .3; roof = roofs() } // Houses first, then back down.
    goal.y = Math.max(goal.y, roof + OVER)
    flyHelicopter(body, dt, goal, map, { top: Math.hypot(body.x - player.x, body.z - player.z) > 200 ? 80 : 46, pull: 8.5 })
    body.idle?.(dt); body.setNight?.(night); body.applyToModel()
    // The light wanders over the road ahead of the cars.
    sweep += dt; const reach = 74 + 26 * Math.sin(sweep * .5), aside = 7 * Math.sin(sweep * .83), s = Math.sin(course), c = Math.cos(course), x = player.x + s * reach + c * aside, z = player.z - c * reach + s * aside
    light.aim(body.x + Math.sin(body.heading) * 2.2, body.y + .5, body.z - Math.cos(body.heading) * 2.2, x, map.heightAt(x, z), z, on ? clamp((night - .25) * 2, 0, 1) * clamp(1.6 - Math.hypot(body.x - x, body.z - z) / 220, 0, 1) : 0)
  }
  return { state, update, light, get body() { return body }, reset: hide, destroy() { destroyed = true; hide(); if (body) scene.remove(body.model); light.destroy() } }
}
