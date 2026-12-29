import { clamp, wrapAngle } from '../core/noise.js'
import { JET_TYPES } from './jet-types.js'

const SLOTS = {
  heli: [[-26, 3, 10], [26, 3, 10]],
  plane: [[-24, 1, 14], [24, 1, 14], [-44, 4, -8], [44, 4, -8]],
}
const ORBIT_RADIUS = 700, ORBIT_RATE = .135
const CLEARANCE = 22, SEPARATION = 14
// Jet bodies currently expose fuselage width, so allow for the model wings too.
const JET_SPAN = { fighter: 9.13, turboprop: 12.68, bizjet: 19.32, airliner: 28.32 }

export function createWingmen({ scene, map, makeHeli, makeJet }) {
  const state = { on: false, kind: null, count: 0 }
  const flights = new Map(), models = new Set()
  const lead = { x: 0, y: 0, z: 0, h: 0, c: 1, s: 0, vx: 0, vy: 0, vz: 0, ax: 0, az: 0, turn: 0, hw: 0, hl: 0, height: 0, flying: false }
  let units = [], latest, pending, generation = 0, destroyed = false, age = 0, departure = 0

  function readLead(player, dt, kind) {
    const body = player.body
    const h = body.heading || 0, vx = player.vx ?? body.vx ?? 0, vz = player.vz ?? body.vz ?? 0
    const speed = player.speed ?? Math.hypot(vx, vz)
    const blend = dt ? 1 - Math.exp(-8 * dt) : 1
    lead.ax += ((dt ? clamp((vx - lead.vx) / dt, -55, 55) : 0) - lead.ax) * blend
    lead.az += ((dt ? clamp((vz - lead.vz) / dt, -55, 55) : 0) - lead.az) * blend
    lead.turn = dt ? clamp(wrapAngle(h - lead.h) / dt, -.85, .85) : 0
    lead.x = player.x; lead.y = player.y; lead.z = player.z
    lead.h = h; lead.c = Math.cos(h); lead.s = Math.sin(h)
    lead.vx = vx; lead.vy = body.vy || 0; lead.vz = vz
    lead.hw = Math.max(body.hw || 0, (body.span ?? JET_SPAN[body.type] ?? 0) / 2)
    lead.hl = body.hl || 0; lead.height = body.height || 0
    lead.flying = !body.onGround && (kind === 'heli' || speed >= (JET_TYPES[body.type]?.rotate ?? 32))
  }

  function hide() {
    for (const { body } of units) body.model.visible = false
    units = []
    state.count = 0
  }

  function reset() {
    generation++
    state.on = false; state.kind = null
    latest = null
    hide()
  }

  function stop() {
    if (!state.on) return
    generation++
    state.on = false
    departure = 0
    if (!units.length) state.kind = null
  }

  function orbit(unit) {
    const a = unit.phase + age * ORBIT_RATE
    unit.orbitX = Math.sin(a)
    unit.orbitZ = -Math.cos(a)
  }

  function spawn(formation, kind, player) {
    readLead(player, 0, kind)
    age = 0
    units = formation
    for (const unit of units) {
      const { body, side, row } = unit
      const loiter = kind === 'plane' && !lead.flying
      orbit(unit)
      const lateral = Math.sign(side) * (128 + 65 * row + lead.hw), back = 475 + row * 55
      body.x = lead.x + (loiter ? unit.orbitX * 525 : lateral * lead.c - back * lead.s)
      body.z = lead.z + (loiter ? unit.orbitZ * 525 : lateral * lead.s + back * lead.c)
      const ground = map.heightAt(body.x, body.z)
      body.y = Math.max(ground + CLEARANCE, lead.y + (loiter ? 350 : 72 + 14 * row))
      body.vx = lead.vx + (loiter ? -unit.orbitZ * ORBIT_RADIUS * ORBIT_RATE : lead.s * 72)
      body.vz = lead.vz + (loiter ? unit.orbitX * ORBIT_RADIUS * ORBIT_RATE : -lead.c * 72)
      body.vy = 0
      body.heading = Math.atan2(body.vx, -body.vz)
      body.pitch = 0; body.roll = 0; body.engine = 1; body.onGround = false
      body.altitude = body.y - ground
      if (kind === 'plane') body.gearDown = 0
      unit.departing = false
      body.idle?.(0)
      body.applyToModel()
      body.model.visible = true
    }
    state.count = units.length
  }

  async function start(kind, player) {
    if (destroyed || !Object.hasOwn(SLOTS, kind) || player?.mode !== kind || !player.body) return
    if (state.on && state.kind === kind) return pending
    hide()
    const request = ++generation
    state.on = true; state.kind = kind
    latest = player
    if (!flights.has(kind)) {
      const make = kind === 'heli' ? makeHeli : makeJet
      const loading = Promise.all(SLOTS[kind].map(async ([side, up, ahead], i) => {
        const body = await make()
        body.model.visible = false
        return { body, side, up, ahead, row: Math.floor(i / 2), phase: i * Math.PI / 2 }
      })).then(formation => {
        if (!destroyed) for (const { body } of formation) {
          scene.add(body.model)
          models.add(body.model)
        }
        return formation
      }).catch(() => {
        flights.delete(kind)
        return null
      })
      flights.set(kind, loading)
    }
    pending = flights.get(kind).then(formation => {
      if (request !== generation) return
      if (formation) spawn(formation, kind, latest)
      else reset()
    })
    return pending
  }

  function terrainAhead(x, z, vx, vz) {
    let floor = map.heightAt(x, z)
    const steps = clamp(Math.ceil(Math.hypot(vx, vz) * 3 / 12), 3, 72)
    for (let i = 1; i <= steps; i++) {
      const t = i * 3 / steps
      floor = Math.max(floor, map.heightAt(x + vx * t, z + vz * t))
    }
    return floor + CLEARANCE
  }

  function fly(unit, dt, index, heli) {
    const { body, side, up, ahead, phase } = unit
    const sign = Math.sign(side), loiter = !heli && !lead.flying
    let tx, ty, tz, vx, vy, vz, ax, az
    if (!state.on && departure >= index * .55) {
      if (!unit.departing) {
        unit.departing = true
        const speed = Math.max(heli ? 75 : 180, Math.hypot(body.vx, body.vz) + 35)
        const h = lead.h + sign * (1.13 + unit.row * .26)
        unit.exitVx = Math.sin(h) * speed; unit.exitVz = -Math.cos(h) * speed
      }
      tx = body.x; tz = body.z; ty = body.y
      vx = unit.exitVx; vz = unit.exitVz; vy = heli ? 14 : 30
      ax = 0; az = 0
    } else {
      const drift = age * .72 + phase
      const lateral = side + sign * lead.hw + 1.1 * Math.sin(drift)
      const forward = ahead + .7 * Math.cos(drift)
      orbit(unit)
      const dx = loiter ? unit.orbitX * ORBIT_RADIUS : lateral * lead.c + forward * lead.s
      const dz = loiter ? unit.orbitZ * ORBIT_RADIUS : lateral * lead.s - forward * lead.c
      const rate = loiter ? ORBIT_RATE : lead.turn
      tx = lead.x + dx; tz = lead.z + dz
      ty = loiter ? map.heightAt(lead.x, lead.z) + 350
        : lead.flying ? lead.y + up + .65 * Math.sin(drift * .8)
          : map.heightAt(tx, tz) + 45
      vx = lead.vx - dz * rate; vz = lead.vz + dx * rate
      vy = lead.flying && !loiter ? lead.vy : 0
      ax = lead.ax - dx * rate * rate; az = lead.az - dz * rate * rate
    }
    const floor = terrainAhead(body.x, body.z, body.vx, body.vz)
    if (ty < floor) { ty = floor; vy = Math.max(0, vy) }
    const catchUp = heli ? 265 : 440
    ax += clamp((tx - body.x) * 1.8, -catchUp, catchUp) + (vx - body.vx) * 2.65
    az += clamp((tz - body.z) * 1.8, -catchUp, catchUp) + (vz - body.vz) * 2.65
    const limit = heli ? 45 : 100
    const scale = Math.min(1, limit / Math.max(1, Math.hypot(ax, az)))
    ax *= scale; az *= scale
    body.vx += ax * dt; body.vz += az * dt
    body.vy += clamp((ty - body.y) * 2.4 + (vy - body.vy) * 3.1, -38, 38) * dt
    body.x += body.vx * dt; body.y += body.vy * dt; body.z += body.vz * dt
    const speed = Math.hypot(body.vx, body.vz)
    const h = heli && speed < 3 ? lead.h : Math.atan2(body.vx, -body.vz)
    const blend = 1 - Math.exp(-4 * dt)
    body.heading += wrapAngle(h - body.heading) * blend
    const pitch = Math.atan2(body.vy, Math.max(heli ? 35 : 20, speed))
      + (heli ? -Math.min(.24, speed * .0027) : clamp((130 - speed) * .0012, .015, .12))
    body.pitch += (clamp(pitch, -.52, .58) - body.pitch) * blend
    const bank = Math.atan2(ax * Math.cos(body.heading) + az * Math.sin(body.heading), 9.81)
    const maxBank = (heli ? 25 : 65) * Math.PI / 180
    body.roll += (clamp(bank, -maxBank, maxBank) - body.roll) * blend
  }

  // Near an obstruction, give way upward so the terrain never blocks an escape.
  function clear(body, horizontal, top, bottom = top) {
    if (horizontal >= SEPARATION) return false
    const gap = Math.sqrt(SEPARATION ** 2 - horizontal ** 2)
    if (body.y < top + gap && body.y > bottom - gap) {
      body.y = top + gap
      body.vy = Math.max(body.vy, 0)
      return true
    }
    return false
  }

  function update(dt, player, night) {
    if (state.on && (player?.mode !== state.kind || !player.body)) stop()
    if (state.on) latest = player
    if (!units.length) return
    dt = clamp(dt || 0, 0, .1)
    age += dt
    if (!state.on) departure += dt
    if (player?.mode === state.kind && player.body) readLead(player, dt, state.kind)
    else {
      lead.x += lead.vx * dt; lead.y += lead.vy * dt; lead.z += lead.vz * dt
      lead.ax = 0; lead.az = 0; lead.turn = 0
    }

    for (let i = 0; i < units.length; i++) {
      if (units[i].body.model.visible) fly(units[i], dt, i, state.kind === 'heli')
    }
    for (let i = 0; i < units.length; i++) {
      const { body, departing } = units[i]
      if (!body.model.visible) continue
      const ground = map.heightAt(body.x, body.z)
      if (body.y < ground + CLEARANCE) { body.y = ground + CLEARANCE; body.vy = Math.max(0, body.vy) }
      const dx = body.x - lead.x, dz = body.z - lead.z
      const across = Math.max(0, Math.abs(dx * lead.c + dz * lead.s) - lead.hw)
      const along = Math.max(0, Math.abs(dx * lead.s - dz * lead.c) - lead.hl)
      const hullDistance = Math.hypot(across, along)
      // An upward correction can enter a neighbour's clearance, so recheck after it moves.
      for (let pass = 0; pass <= i + 1; pass++) {
        let moved = clear(body, hullDistance, lead.y + lead.height, lead.y)
        for (let j = 0; j < i; j++) {
          const other = units[j].body
          if (other.model.visible && clear(body, Math.hypot(body.x - other.x, body.z - other.z), other.y)) moved = true
        }
        if (!moved) break
      }
      if (departing && Math.hypot(body.x - (player?.x ?? lead.x), body.z - (player?.z ?? lead.z)) > 1500) {
        body.model.visible = false
        state.count--
        continue
      }
      body.altitude = body.y - ground
      body.idle?.(dt)
      body.setNight(night)
      body.applyToModel()
    }
    if (!state.count) { hide(); state.kind = null }
  }

  function destroy() {
    destroyed = true
    reset()
    for (const model of models) scene.remove(model)
    models.clear()
    flights.clear()
  }

  return { state, start, stop, update, reset, destroy }
}
