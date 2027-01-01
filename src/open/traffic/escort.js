import * as THREE from 'three'
import { clamp, seeded, wrapAngle } from '../core/noise.js'
import { coastUnit, collide, driveUnit, hitWalls, planPath, UNIT } from './police-driver.js'
import { createGlow, flash } from './police-glow.js'
import { createEscortPath } from './escort-path.js'

const SKILL = { power: 900e3, top: 92, skill: .98, grip: 12.5 }
const THINK = .1
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2

function shine(target, value) {
  if (Array.isArray(target)) { for (const light of target) shine(light, value); return }
  const material = target?.material ?? target
  if (material?.emissiveIntensity !== undefined) material.emissiveIntensity = value
}

function transform(value, x, y, z) {
  if (value.set) value.set(x, y, z)
  else { value.x = x; value.y = y; value.z = z }
}

export function createEscort({ scene, map, colliders, emit = () => {}, traffic, makePolice, makeSuv }) {
  const lines = [[], []], units = [], retiring = [], pool = { police: [], suv: [] }
  const vehicleLists = [units, retiring]
  const state = { on: false, count: 0, loud: 0 }
  const path = createEscortPath(map), glow = createGlow(scene, 16), random = seeded(917)
  const ctx = { map, colliders, bodies: traffic.bodies, prey: null }
  const location = {}, target = {}, bend = {}, ownPose = {}, ground = {}, probe = { ...UNIT }, position = {}
  const boxes = new THREE.BoxGeometry(.2, .065, .04)
  const strobes = new Map()
  let cleared = false, order = 0, serial = 0, time = 0, frontPolice = 0, frontSuvs = 0

  function modelFor(role) {
    const model = pool[role].pop() || (role === 'police' ? makePolice() : makeSuv())
    if (!model.parent) scene.add(model)
    model.rotation.order = 'YXZ'
    model.visible = true
    if (role === 'suv') model.userData?.paint?.color?.set?.(0x101216)
    if (role === 'suv' && model.add && !strobes.has(model)) {
      const dims = model.userData?.dims, hl = (dims?.length ?? 5) / 2, height = dims?.height ?? 1.8
      const lights = [0, 1].map(side => {
        const color = side ? 0x1455ff : 0xff1612
        const material = new THREE.MeshStandardMaterial({ color: 0x090c10, emissive: color, emissiveIntensity: 0 })
        for (const front of [true, false]) {
          const mesh = new THREE.Mesh(boxes, material)
          mesh.position.set((side ? 1 : -1) * (front ? .36 : .31), height * (front ? .43 : .78), (front ? -1 : 1) * (hl - (front ? .015 : .16)))
          model.add(mesh)
        }
        return material
      })
      strobes.set(model, lights)
    }
    return model
  }

  function show(u, dt, player, night) {
    const { model } = u, data = model.userData || {}
    u.lean += (clamp((u.vx * Math.cos(u.heading) + u.vz * Math.sin(u.heading)) * .02 - u.yawRate * u.speed * .0045, -.07, .07) - u.lean) * Math.min(1, dt * 6)
    u.nose += (clamp((u.speed - u.before) / Math.max(dt, .001) * .0035, -.035, .03) - u.nose) * Math.min(1, dt * 7)
    u.before = u.speed
    transform(model.position, u.x, u.y, u.z)
    transform(model.rotation, u.pitch + u.nose, -u.heading, -(u.roll + u.lean))
    model.visible = dist2(u, player) < 640000
    if (!model.visible) return
    u.spin = (u.spin + u.speed * dt / (data.dims?.wheelRadius || .36)) % (Math.PI * 2)
    for (const part of data.wheels || []) {
      const spin = part.spin || (part.steer ? null : part), steer = part.steer || spin
      if (part.front && steer) steer.rotation.y = -u.steer
      if (spin) spin.rotation.x = -u.spin
    }
    shine(data.brakeLights || data.rearLights, u.braking ? 5 : .5 + night)
    shine(data.headLights, .3 + night * 5)
    data.setSiren?.(u.siren, time + u.phase)
    const lights = strobes.get(model)
    if (lights) for (let i = 0; i < 2; i++) lights[i].emissiveIntensity = u.siren ? flash(time + u.phase, i) * 7 : 0
  }

  function place(u, p, speed) {
    const { x, z, heading } = p, y = map.heightAt(x, z)
    Object.assign(u, {
      x, y, z, heading, pitch: 0, roll: 0, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed,
      vy: 0, yawRate: 0, v: Math.abs(speed), speed, groundY: y, steer: 0, curve: 0, aim: 0,
      free: Infinity, freeV: 0, want: speed, held: 0, reverseT: 0, back: 1, tries: 0, before: speed,
      surface: map.groundAt(x, z, ground).surface,
    })
  }

  function remove(u) {
    if (u.rails) traffic.release(u)
    for (const list of [units, retiring, traffic.units, traffic.bodies]) {
      const i = list.indexOf(u)
      if (i >= 0) list.splice(i, 1)
    }
    u.model.visible = false; u.model.userData?.setSiren?.(false, 0)
    pool[u.role].push(u.model)
  }

  function rank(u, paired) {
    const frontS = paired ? Math.min(2, u.suvs) : frontSuvs
    const frontP = paired ? Math.min(2, u.police) : frontPolice
    const front = u.order < (u.role === 'police' ? frontP : frontS)
    const i = u.role === 'police'
      ? front ? frontS + frontP - 1 - u.order : u.suvs - frontS + u.order - frontP
      : front ? frontS - 1 - u.order : u.order - frontS
    u.front = front; u.row = 1 + Math.floor(i / (paired ? 2 : 1)); u.column = paired ? i % 2 : 0
  }

  /** Two lines of cars, one in front of the player and one behind, each from the player outwards. They keep their order, so nobody
   *  fights for a place: every car follows the one before it. */
  function arrange() {
    const paired = path.road?.lanes === 2, across = paired ? 2 : 1
    for (const list of lines) for (let i = list.length - 1; i >= 0; i--) if (!units.includes(list[i]) || list[i].lost || list[i].front !== (list === lines[0])) list.splice(i, 1)
    for (const u of units) { const list = lines[u.front ? 0 : 1]; if (!u.waiting && !u.lost && u.arc !== undefined && !list.includes(u)) { let i = list.length; while (i > 0 && (u.front ? list[i - 1].arc > u.arc : list[i - 1].arc < u.arc)) i--; list.splice(i, 0, u) } }
    const [ahead, behind] = lines
    // A car in front that was left behind changes places with the first one that follows the player.
    const slow = units.find(u => u.front && !u.waiting && u.arc < -25), quick = behind[0]
    if (slow && quick && quick.arc > -24 && quick.arc > slow.arc + 12) {
      slow.front = false; quick.front = true; behind.shift(); ahead.unshift(quick)
      if (ahead.includes(slow)) { ahead.splice(ahead.indexOf(slow), 1); let i = behind.length; while (i > 0 && behind[i - 1].arc < slow.arc) i--; behind.splice(i, 0, slow) }
    }
    for (const list of lines) {
      const way = list === ahead ? 1 : -1
      for (let i = 1; i < list.length; i++) if ((list[i].arc - list[i - 1].arc) * way < -2.5) [list[i - 1], list[i]] = [list[i], list[i - 1]]
      list.forEach((u, i) => { u.row = 1 + Math.floor(i / across); u.column = i % across })
      list.forEach((u, i) => { u.leader = list[i + way * across] || null })
    }
    for (const u of units) if (u.lost) { u.leader = null; u.row ||= 1 }
  }

  function offset(p, lateral, out) {
    const delta = lateral - p.lateral
    out.x = p.x + Math.cos(p.heading) * delta
    out.z = p.z + Math.sin(p.heading) * delta
    out.heading = p.heading
  }

  function fits(p, u, player, clearance) {
    const y = map.heightAt(p.x, p.z)
    Object.assign(probe, { x: p.x, y, z: p.z, heading: p.heading, hw: u.hw, hl: u.hl, height: u.height })
    if (colliders.bodyContact(probe) || map.groundAt(p.x, p.z, ground).surface === 'water') return false
    if (dist2(p, player) < clearance ** 2) return false
    for (const list of [traffic.bodies, traffic.units]) {
      for (const o of list) if (o !== u && Math.abs(o.y - y) < 3 && dist2(o, p) < clearance ** 2) return false
    }
    return true
  }

  function lane(p, column) {
    if (!p.road) return 1.6
    const offset_ = Math.abs(map.laneOffset(p.road, Math.min(column, p.road.lanes - 1), p.dir))
    return !cleared ? offset_ : p.road.lanes === 1 ? .45 : offset_ - .35 // The middle of a cleared road is free.
  }

  function start(player, { suvs = 6, police = 4 } = {}) {
    if (state.on || player.mode === 'plane' || player.mode === 'heli') return false
    police = clamp(Math.floor(police) || 0, 0, 16); suvs = clamp(Math.floor(suvs) || 0, 0, 16 - police)
    frontPolice = Math.ceil(police / 2); frontSuvs = Math.floor(suvs / 3)
    path.update(0, player, true)
    if (!path.road || (!suvs && !police)) return false
    const rolling = player.mode === 'car' && path.trail >= 140
    let back = 50, parked = 0, lineup = 0
    if (!rolling) {
      for (let arc = 0; arc < Math.min(65, path.forward - 100); arc += 3) {
        if (!path.sample(arc, target)?.connector) break
        lineup = arc + 3
      }
    }
    const fronts = {
      police: path.road.lanes === 2 ? Math.min(2, police) : frontPolice,
      suv: path.road.lanes === 2 ? Math.min(2, suvs) : frontSuvs,
    }
    const places = []
    for (const [role, first, end] of [['police', 0, fronts.police], ['suv', 0, fronts.suv],
      ['suv', fronts.suv, suvs], ['police', fronts.police, police]]) {
      for (let i = first; i < end; i++) places.push({ role, i })
    }
    for (const { role, i } of places) {
      const id = ++serial, model = modelFor(role), dims = model.userData?.dims
      const u = {
        ...UNIT, kind: 'escort', mode: 'escort', id: 10000 + id, role, order: i, police, suvs, model, dims, heavy: false,
        hw: dims?.width ? dims.width / 2 : UNIT.hw, hl: dims?.length ? dims.length / 2 : UNIT.hl,
        height: dims?.height ?? UNIT.height, wheelbase: dims?.wheelbase ?? UNIT.wheelbase,
        rails: false, siren: true, wrecked: false, skill: SKILL, phase: random() * 3, think: (id % 6) / 60,
        lean: 0, nose: 0, spin: 0, stray: .65, braking: false, reversing: false, ram: false,
        arc: undefined, lost: false, waiting: false, retry: 0, line: 0,
      }
      rank(u, path.road.lanes === 2)
      let found = false
      for (let attempt = 0; attempt < 16 && !found; attempt++) {
        const arc = rolling ? -back - attempt * 5
          : lineup + (u.front ? 10 + u.row * 9 : 16 + (fronts.police + fronts.suv + parked) * 9) + attempt * 5
        if (arc > path.forward + 1 || arc < -path.trail) break
        path.sample(arc, target)
        const lateral = rolling || u.front ? lane(target, u.column) : -(target.road?.halfWidth ?? 3) - .55
        offset(target, lateral, position)
        if (!fits(position, u, player, rolling ? 5.5 : 5.2)) continue
        place(u, position, rolling ? Math.max(0, player.body.speed) : 0)
        u.waiting = !rolling && !u.front; u.arc = arc; u.line = lateral
        if (rolling) back += 9 + attempt * 5
        else if (!u.front) parked++
        found = true
      }
      if (!found) {
        model.visible = false; pool[role].push(model)
        for (const placed of [...units]) remove(placed)
        return false
      }
      units.push(u); traffic.units.push(u)
      show(u, 0, player, 0)
    }
    state.on = true; state.count = units.length; state.loud = 7
    return true
  }

  function stop() {
    for (const u of units) {
      u.siren = false; u.model.userData?.setSiren?.(false, 0)
      traffic.adopt(u)
      retiring.push(u)
    }
    units.length = 0; state.on = false; state.count = 0; state.loud = 0
  }

  function reset() {
    while (units.length) remove(units.at(-1))
    while (retiring.length) remove(retiring.at(-1))
    state.on = false; state.count = state.loud = 0
    path.reset(); path.setRoute(null)
    glow.update(units, time, 0)
  }

  function rejoin(u, player) {
    const speed = Math.max(0, player.body.speed)
    for (let back = 73 + (u.id % 10) * 8; back < Math.min(path.trail, 165); back += 7) {
      path.sample(-back, target)
      if (!target.road || target.connector) continue
      const lateral = lane(target, u.column)
      offset(target, lateral, position)
      if (!fits(position, u, player, 7.5)) continue
      place(u, position, speed); u.arc = -back; u.line = lateral; u.lost = false; u.retry = .5
      return true
    }
    return false
  }

  function think(u, player, fx, fz) {
    const speed = Math.max(0, player.body.speed), d = Math.sqrt(dist2(u, player))
    const along = (u.x - player.x) * fx + (u.z - player.z) * fz
    path.project(u.x, u.z, location, u.arc)
    if (location.index < 0) { u.want = 0; return }
    const arc = location.arc, road = location.point.road, paired = path.road?.lanes === 2
    u.arc = arc
    if (u.waiting) {
      if (arc > -6 && !(location.distance > 12 && along < -10)) { u.want = 0; return }
      u.waiting = false
    }
    const opposed = Math.abs(wrapAngle(u.heading - location.heading)) > 1.85
    const local = map.quickRoad(u.x, u.z)
    const off = u.front && location.distance > 8 && local && local.dist < local.road.halfWidth && local.road !== road
    u.lost = location.distance > 25 || arc < -160 || off || (opposed && along < -24) || (u.lost && location.distance > 6)
    if (u.lost && u.retry <= 0 && (d > 300 || d > 45 && along < -12)) {
      u.retry = .4
      if (rejoin(u, player)) return
    }
    // A missed turn should not send a front car diagonally across the route in front of the player.
    // Continue along the old road until the player has passed the junction.
    if (u.lost && along > -16 && local && local.dist < local.road.halfWidth + 1) {
      const r = local.road, s = (local.i + local.t) * r.step
      map.roadPose(r, s, 0, ownPose)
      const dir = Math.cos(u.heading - ownPose.heading) < 0 ? -1 : 1
      const lat = map.laneOffset(r, Math.min(r.lanes - 1, u.column), dir)
      map.roadPose(r, s + dir * (8 + Math.abs(u.speed) * .55), lat, ownPose)
      u.tx = ownPose.x; u.tz = ownPose.z; u.want = Math.min(24, speed + 2)
      u.stray = .9; planPath(u, ctx)
      return
    }
    const gap = 9 + .45 * speed
    const slot = (u.front ? 1 : -1) * u.row * gap
    const overtake = u.front && arc < 10 + speed * .32 && !u.lost
    const look = (u.lost ? 4 : 8) + Math.max(0, u.speed) * .55
    const seek = u.lost && along < -15 ? Math.min(-12, arc + look) : arc + look
    path.sample(seek, target)
    const passLane = paired ? (path.lateral > Math.abs(map.laneOffset(path.road, 0, 1)) + 1.7 ? 0 : 1) : -1
    let lat = lane(target, u.column)
    if (overtake) lat = passLane < 0 ? -Math.max(target.connector ? 3.3 : 2.5, lat) : lane(target, passLane)
    if (target.connector && !overtake) lat = target.lateral + clamp(lat - target.lateral, -1.1, 1.1)
    if (u.front && path.forward < slot + 12 && arc >= path.forward - 26) lat = Math.max(lat, target.lateral + 3.25)
    u.line += clamp(lat - u.line, -.45, .45)
    offset(target, u.line, position)
    u.tx = position.x; u.tz = position.z
    u.stray = u.lost || target.connector ? .18 : .85
    let want = Math.max(0, speed + clamp(.6 * (slot - arc), -12, 14))
    if (u.front && arc > 0 && arc < 10 + speed * .4) want = Math.max(want, speed + Math.min(6, (10 + speed * .4 - arc) * .85))
    if (overtake) want = Math.max(want, speed + 10)
    if (u.lost) want = clamp(speed + 10, 7, 34)
    if (!u.front && player.body.speed < -.5 && arc < 0) want = -4
    if (path.forward < 15 && arc > path.forward - 4) want = 0
    else if (u.front && path.forward < slot) want = Math.min(want, Math.sqrt(6 * Math.max(0, path.forward - arc - 2)))
    // A rear unit must have room to stop even if the player's car stops suddenly.
    if (arc < 0) {
      const df = (player.x - u.x) * Math.sin(u.heading) - (player.z - u.z) * Math.cos(u.heading)
      const side = (player.x - u.x) * Math.cos(u.heading) + (player.z - u.z) * Math.sin(u.heading)
      if (want >= 0 && df > 0 && Math.abs(side) < u.hw + player.body.hw + (overtake ? .45 : 1.1)) {
        want = Math.min(want, Math.sqrt(speed * speed + 13 * Math.max(0, df - u.hl - player.body.hl - 3)))
      }
    }
    // Slow enough for the bends to come, before reaching them.
    if (want > 6) for (const d of [7, 15, 25, 38, 54]) {
      if (!path.sample(arc + d, bend)) break
      const h = bend.heading; path.sample(arc + d + 7, bend)
      const k = Math.abs(wrapAngle(bend.heading - h)) / 7
      if (k > .004) want = Math.min(want, Math.sqrt(7.2 / k + 11 * Math.max(0, d - 4)))
    }
    u.want = want
    planPath(u, ctx)
    // Keep the intended line beside the player. A fan arc that crosses their lane can be clear
    // for its short prediction horizon and still cut in too soon.
    if (overtake && d < 38 && paired && !target.connector && location.distance < 9) {
      u.curve = clamp(u.aim, -SKILL.grip / Math.max(25, u.speed ** 2), SKILL.grip / Math.max(25, u.speed ** 2))
    }
  }

  /** clear: traffic has pulled over, so the middle of the road belongs to the motorcade (see clearway.js). */
  function update(dt, player, night = 0, clear = false) {
    if (!(dt > 0)) return
    cleared = clear
    dt = Math.min(dt, .1); time += dt
    path.update(dt, player)
    const h = player.body?.heading ?? player.heading ?? 0, fx = Math.sin(h), fz = -Math.cos(h)
    const driving = player.mode === 'car' && player.body
    if (state.on && (player.mode === 'heli' || player.mode === 'plane' || (!driving && units.every(u => dist2(u, player) > 500 ** 2)))) stop()
    state.loud = Math.max(0, state.loud - dt)
    for (let i = retiring.length - 1; i >= 0; i--) {
      const u = retiring[i], d = dist2(u, player)
      if (d > 250 ** 2 || d > 60 ** 2 && (u.x - player.x) * fx + (u.z - player.z) * fz < 0) { remove(u); continue }
      if (!u.rails) { coastUnit(u, dt, map, false); u.retry -= dt; if (u.retry < 0) { traffic.adopt(u); u.retry = 1 } }
      show(u, dt, player, night)
    }
    if (driving && (order -= dt) <= 0) { order = THINK; arrange() }
    for (const u of units) {
      u.retry -= dt
      if (driving && (u.think -= dt) <= 0) { u.think += THINK; think(u, player, fx, fz) }
      if (driving && !u.waiting) {
        const wish = u.want
        const ux = Math.sin(u.heading), uz = -Math.cos(u.heading)
        const dx = player.x - u.x, dz = player.z - u.z, along = dx * ux + dz * uz
        const across = Math.abs(dx * uz - dz * ux)
        if (wish >= 0 && along > 0 && along < 65) {
          const twist = Math.abs(Math.sin(player.body.heading - u.heading))
          const zone = u.hw + player.body.hw + player.body.hl * twist + .45
          const pv = Math.max(0, player.vx * ux + player.vz * uz)
          if (across < zone) u.want = Math.min(wish, Math.sqrt(pv * pv + 12 * Math.max(0, along - u.hl - player.body.hl - 3)))
        }
        const px = player.x - u.x, pz = player.z - u.z
        const separation = Math.abs(px * fz - pz * fx)
        const lead = -(px * fx + pz * fz)
        const angle = wrapAngle(u.heading - h)
        if (wish > 0 && lead < 14 && lead > -27 && separation < 13 && Math.abs(angle) > .23) {
          const closingSide = Math.sign(px * fz - pz * fx) * ((u.vx - player.vx) * fz - (u.vz - player.vz) * fx)
          if (closingSide > .5) {
            const space = u.hw + player.body.hw + u.hl * Math.abs(Math.sin(angle)) + .55
            const allowed = Math.sqrt(12 * Math.max(0, separation - space)) / Math.max(.3, Math.abs(Math.sin(angle)))
            u.want = Math.min(u.want, allowed)
          }
        }
        const { leader } = u
        if (leader && leader.arc > u.arc && !leader.waiting && !u.lost && wish > 0) { // Side by side the one that is ahead goes first.
          const gap = leader.arc - u.arc - leader.hl - u.hl, v = Math.max(0, leader.speed)
          u.want = Math.min(u.want, gap < 1.5 ? Math.max(0, v - 3) : Math.sqrt(v * v + 11 * Math.max(0, gap - 2.5 - v * .12)))
        }
        driveUnit(u, dt, ctx)
        u.want = wish
      }
      else coastUnit(u, dt, map, false)
      u.v = Math.abs(u.speed)
      hitWalls(u, colliders, emit)
      show(u, dt, player, night)
    }
    for (const list of vehicleLists) for (const u of list) {
      if (player.body) collide(u, player.body, dt, emit)
      for (const o of ctx.bodies) {
        if (o === u || o === player.body || (o.kind === 'escort' && o.id < u.id)) continue
        const hit = collide(u, o, dt, emit)
        if (hit > 1 && o.kind === 'traffic') traffic.knock?.(o, hit)
      }
    }
    glow.update(units, time, night)
  }

  return { units, state, start, stop, update, reset, setRoute: points => path.setRoute(points),
    destroy() {
      reset()
      for (const list of Object.values(pool)) for (const model of list) scene.remove(model)
      for (const materials of strobes.values()) for (const material of materials) material.dispose()
      strobes.clear(); boxes.dispose(); glow.destroy()
    },
  }
}








