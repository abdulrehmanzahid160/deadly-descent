// Police: patrols that wait and drive around, and the chase when they catch the player speeding. This file keeps the
// wanted state and decides which units exist; police-tactics.js decides where each goes, police-driver.js drives them.
import { clamp, seeded } from '../core/noise.js'
import { createNetwork } from './network.js'
import { LEVELS, UNIT, coastUnit, collide, driveUnit, hitWalls, planPath } from './police-driver.js'
import { createTactics } from './police-tactics.js'
import { createGlow } from './police-glow.js'

const SIGHT = 160 // How far a patrol notices speeding.
const EYES = 250 // How far units see once they are chasing.
const OPEN_VIEW = 430, NEAR_VIEW = 120 // Units may appear beyond the first, or behind the player beyond the second.
const MARGIN = 15 // km/h over the limit before anyone cares.
const GRACE = 2 // Seconds out of sight before the search starts.
const PATROLS = 3, MOST = 8 // Units while all is quiet, and the most that ever exist.
const KMH = 3.6

export function createPolice({ scene, map, colliders, emit = () => {}, traffic = null, makeModel }) {
  const network = traffic?.network || createNetwork(map), tactics = createTactics({ map, network }), random = seeded(777)
  const units = [], bodies = [], pool = [], glow = createGlow(scene, MOST)
  const state = { level: 0, status: 'clear', evade: 0, busted: 0, seen: false, lastSeen: { x: 0, z: 0 } }
  const walker = { kind: 'person', x: 0, y: 0, z: 0, heading: 0, hl: .4, hw: .4, height: 1.8, vx: 0, vz: 0, mass: 80 }
  const prey = { x: 0, y: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: -1, speed: 0, heading: 0, hl: 2.2, hw: 1, road: null, s: 0, lat: 0, dir: 1, onRoad: false, foot: false, flying: false, body: null }
  const ctx = { map, colliders, network, bodies, prey: null, level: 0, step: .08 }
  let time = 0, serial = 0, heat = 0, unseen = 0, crime = 0, callT = 0, blockT = 0, tidyT = 0, assignT = 0, locateT = 0, hitT = 0, fresh = true, arrested = false, cruiseT = 0
  const pose = {}

  // ---------------------------------------------------------------- models
  function takeModel() {
    const model = pool.pop() || makeModel()
    if (!model.parent) scene.add(model)
    if (model.rotation.order !== undefined) model.rotation.order = 'YXZ'
    model.visible = true
    return model
  }
  function giveBack(model) { model.visible = false; model.userData?.setSiren?.(false, 0); pool.push(model) }
  function shine(target, value) {
    if (!target) return
    if (Array.isArray(target)) { for (const item of target) shine(item, value); return }
    const material = target.emissiveIntensity !== undefined ? target : target.material
    if (material?.emissiveIntensity !== undefined) material.emissiveIntensity = value
  }
  function show(u, dt, night) {
    const { model } = u, data = model.userData || {}
    u.lean += (clamp((u.vx * Math.cos(u.heading) + u.vz * Math.sin(u.heading)) * .02 - u.yawRate * u.speed * .0045, -.07, .07) - u.lean) * Math.min(1, dt * 6)
    u.nose += (clamp((u.speed - u.before) / dt * .0035, -.035, .03) - u.nose) * Math.min(1, dt * 7)
    u.before = u.speed
    model.position.set(u.x, u.y, u.z); model.rotation.set(u.pitch + u.nose, -u.heading, -(u.roll + u.lean))
    model.visible = (u.x - prey.x) ** 2 + (u.z - prey.z) ** 2 < 640000
    if (!model.visible) return
    u.spin = (u.spin + u.speed * dt / (data.dims?.wheelRadius || .36)) % (Math.PI * 2)
    if (data.wheels) for (const part of data.wheels) {
      const spin = part.spin || (part.steer ? null : part), steer = part.steer || spin
      if (part.front && steer) { if (steer === spin) steer.rotation.order = 'YXZ'; steer.rotation.y = -u.steer }
      if (spin) spin.rotation.x = -u.spin
    }
    shine(data.brakeLights || data.rearLights, u.braking ? 5 : .5 + night)
    shine(data.headLights, u.wrecked ? 0 : .3 + night * 5)
    data.setSiren?.(u.siren, time + u.phase)
  }

  // ---------------------------------------------------------------- units come and go
  function addUnit(x, z, heading, v, role) {
    const y = map.heightAt(x, z)
    const u = {
      kind: 'police', id: ++serial, ...UNIT, model: takeModel(), role, mode: 'police', rails: false, siren: false, wrecked: false, skill: LEVELS[Math.max(1, state.level)], phase: random() * 3,
      x, y, z, heading, pitch: 0, roll: 0, vx: Math.sin(heading) * v, vy: 0, vz: -Math.cos(heading) * v, yawRate: 0, speed: v, v, groundY: y, surface: 'asphalt', dims: null, heavy: false,
      steer: 0, curve: 0, aim: 0, free: Infinity, freeV: 0, want: v, tx: x, tz: z, stray: .4, ram: false, backing: false, line: 0, lineV: Infinity, braking: false, reversing: false,
      road: null, s: 0, lat: 0, roadHeading: 0, onRoad: false, recheck: 0, legs: null, routeT: 0, slot: -1, last: -1, side: 0, rank: 0, away: 999, along: 0, beside: 0,
      think: random() * .08, eyes: random() * .2, sees: false, held: 0, reverseT: 0, back: 1, tries: 0, still: 0, mx: x, mz: z, settled: 0, gone: 0, age: 0, health: 100, hitT: 0, goal: null, goalT: 0, lean: 0, nose: 0, before: v, spin: 0,
    }
    tactics.locate(u)
    if (role !== 'post') u.line = u.lat * (Math.cos(heading - u.roadHeading) >= 0 ? 1 : -1)
    units.push(u); traffic?.units?.push(u)
    return u
  }
  function offRails(u) { if (u.rails) { traffic.release(u); u.rails = false; u.recheck = 0 } u.mode = 'police'; u.lane = undefined }
  function removeUnit(u) {
    offRails(u); giveBack(u.model)
    units.splice(units.indexOf(u), 1)
    const i = traffic?.units?.indexOf(u) ?? -1
    if (i >= 0) traffic.units.splice(i, 1)
  }
  function landBlocks(x1, y1, z1, x2, y2, z2) {
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 14)
    for (let i = 1; i < n; i++) if (map.terrainAt(x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n) > y1 + (y2 - y1) * i / n) return true
    return false
  }
  const blocked = (x1, y1, z1, x2, y2, z2) => colliders.lineBlocked(x1, z1, x2, z2, (y1 + y2) / 2) || landBlocks(x1, y1, z1, x2, y2, z2)
  /** True when the player cannot notice a unit appearing or disappearing here. */
  function hidden(x, y, z) {
    const dx = x - prey.x, dz = z - prey.z, d = Math.hypot(dx, dz)
    if (d > OPEN_VIEW) return true
    if (d < NEAR_VIEW) return false
    return (prey.speed > 5 && dx * prey.fx + dz * prey.fz < -.45 * d) || blocked(prey.x, prey.y + 2, prey.z, x, y + 1.2, z)
  }
  function free(x, z, r) {
    for (const o of bodies) if ((o.x - x) ** 2 + (o.z - z) ** 2 < r * r) return false
    for (const u of units) if ((u.x - x) ** 2 + (u.z - z) ** 2 < r * r) return false
    return true
  }
  const probe = { x: 0, y: 0, z: 0, heading: 0, ...UNIT }
  function fits(x, z, heading) {
    probe.x = x; probe.z = z; probe.y = map.heightAt(x, z); probe.heading = heading
    return !colliders.bodyContact(probe)
  }

  // Places where a patrol car waits: beside the highway, at the ends of the pass, in the town and on the valley road.
  const posts = []
  const post = (id, s, dir) => { const road = map.roadById[id]; if (road) posts.push({ road, s, dir, manned: random() < .75 }) }
  for (let s = 380, i = 0; s < (map.roadById.highway?.length || 0) - 200; s += 760, i++) post('highway', s, i % 2 ? -1 : 1)
  post('pass', 46, 1); post('pass', (map.roadById.pass?.length || 0) - 46, -1); post('pass', 2200, 1)
  post('avenue', 420, 1); post('avenue', 1090, -1); post('ring', 330, 1); post('ring', 1040, 1); post('valley-road', 520, 1); post('valley-road', 1500, -1); post('valley-road', 2520, 1)
  function manPost(p) {
    for (const shift of [0, 14, -14, 28, -28, 42, -42]) {
      const s = p.s + shift
      if (!p.road.closed && (s < 12 || s > p.road.length - 12)) continue
      map.roadPose(p.road, s, (p.road.halfWidth + .1) * p.dir, pose)
      const heading = pose.heading + (p.dir < 0 ? Math.PI : 0)
      if (!fits(pose.x, pose.z, heading) || !free(pose.x, pose.z, 9)) continue
      const u = addUnit(pose.x, pose.z, heading, 0, 'post'); u.post = p
      return u
    }
    return null
  }
  function patrols() {
    let count = 0, cruising = 0
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i], d = Math.hypot(u.x - prey.x, u.z - prey.z), spare = u.role === 'idle' || u.role === 'wreck' || units.length > PATROLS || (u.role === 'cruise' && u.stuck > 12)
      if (d > 760 || (spare && hidden(u.x, u.y, u.z))) { removeUnit(u); continue }
      count++; if (u.role === 'cruise') cruising++
    }
    for (const p of posts) {
      map.roadPose(p.road, p.s, 0, pose)
      const d = Math.hypot(pose.x - prey.x, pose.z - prey.z)
      if (d > 900) { if (p.away !== true) { p.away = true; p.manned = random() < .75 } continue }
      p.away = false
      if (count >= PATROLS - (cruising ? 0 : 1) || !p.manned || d > 640 || units.some(u => u.post === p)) continue
      if ((fresh ? d > 70 : hidden(pose.x, pose.y, pose.z)) && manPost(p)) { count++; p.manned = random() < .75 }
    }
    if (traffic?.adopt && !cruising && count < PATROLS) for (let tries = 0; tries < 10; tries++) {
      const p = network.points[Math.floor(random() * network.points.length)], d = Math.hypot(p.x - prey.x, p.z - prey.z)
      if (d > 560 || d < 90 || !(fresh || hidden(p.x, p.y, p.z)) || !free(p.x, p.z, 30) || network.stops.get(p.road).some(stop => Math.abs(tactics.between(p.road, p.s, stop.s)) < 40)) continue
      const dir = random() < .5 ? 1 : -1, v = network.calmSpeed(p.road, dir, p.s) * .8, lane = p.road.lanes - 1
      map.roadPose(p.road, p.s, map.laneOffset(p.road, lane, dir), pose)
      const u = addUnit(pose.x, pose.z, pose.heading + (dir < 0 ? Math.PI : 0), v, 'cruise')
      if (!traffic.adopt(u, p.road, dir, lane, p.s, v)) u.role = 'idle'
      break
    }
    fresh = false
  }

  // ---------------------------------------------------------------- the chase
  function join(u) {
    if (u.role === 'wreck') return
    offRails(u)
    u.role = 'chase'; u.siren = true; u.post = null; u.goal = null; u.age = 0; u.gone = 0; u.still = 0; u.mx = u.x; u.mz = u.z; u.legs = null; u.skill = LEVELS[Math.max(1, state.level)]
  }
  function setLevel(level) {
    if (level === state.level) return
    state.level = level
    for (const u of units) u.skill = LEVELS[Math.max(1, level)]
    emit('wanted', { level })
  }
  function startChase(u, extra = 0) {
    if (state.status !== 'clear' || arrested) return
    state.status = 'pursuit'; state.evade = state.busted = 0; state.seen = true; unseen = 0; callT = 4; blockT = 6; assignT = 0
    heat = 1 + clamp(extra, 0, 3.99)
    setLevel(Math.floor(heat)); mark()
    if (u) join(u)
  }
  const mark = () => { state.lastSeen.x = prey.x; state.lastSeen.z = prey.z }
  /** Chase over: sirens off, back to normal driving. */
  function standDown() {
    state.status = 'clear'; state.evade = state.busted = 0; state.seen = false; crime = heat = 0
    for (const u of units) if (u.role === 'chase' || u.role === 'block') {
      u.siren = false; u.role = 'cruise'; u.v = Math.max(0, u.speed)
      if (!traffic?.adopt?.(u)) { u.role = 'idle'; u.rails = false; u.mode = 'police' }
    }
    setLevel(0)
  }
  /** Sends one more unit from somewhere the player cannot see. */
  function reinforce() {
    const ahead = state.level >= 3 && random() < .5
    if (prey.road && prey.onRoad) {
      const { road, dir } = prey
      for (let i = 0; i < 8; i++) {
        const s = prey.s + dir * (ahead ? 440 + i * 24 : -(150 + i * 26))
        if (!road.closed && (s < 15 || s > road.length - 15)) continue
        const lane = road.lanes > 1 ? i % 2 : 0
        map.roadPose(road, s, map.laneOffset(road, lane, dir), pose)
        if (!hidden(pose.x, pose.y, pose.z) || !free(pose.x, pose.z, 18)) continue
        const v = Math.min(network.fastSpeed(road, dir, map.wrapS(road, s)) * .8, ahead ? prey.speed * .5 + 6 : Math.max(16, prey.speed * .98), LEVELS[state.level].top)
        return addUnit(pose.x, pose.z, pose.heading + (dir < 0 ? Math.PI : 0), v, 'chase')
      }
    }
    let best = 0, pick = null
    for (let i = 0; i < 40; i++) {
      const p = network.points[Math.floor(random() * network.points.length)], d = Math.hypot(p.x - prey.x, p.z - prey.z)
      if (d < 130 || d > 700 || !free(p.x, p.z, 18) || !hidden(p.x, p.y, p.z)) continue
      const score = 1 / (d + Math.abs(p.y - prey.y) * 4)
      if (score > best) { best = score; pick = p }
    }
    if (!pick) return null
    const dir = prey.road ? network.route(pick.road, pick.s, prey.road, prey.s).legs[0]?.dir || 1 : 1
    map.roadPose(pick.road, pick.s, map.laneOffset(pick.road, 0, dir), pose)
    return addUnit(pose.x, pose.z, pose.heading + (dir < 0 ? Math.PI : 0), Math.min(14, network.fastSpeed(pick.road, dir, pick.s) * .7), 'chase')
  }
  /** Cars across the road far ahead, with one gap that is wide enough. */
  function placeBlock(from = OPEN_VIEW + 20) {
    const { road, dir } = prey
    if (!prey.onRoad || road.type !== 'highway') return false
    for (let far = from; far < from + 260; far += 26) {
      const s = map.wrapS(road, prey.s + dir * far)
      map.roadPose(road, s, 0, pose)
      if (!hidden(pose.x, pose.y, pose.z) || !free(pose.x, pose.z, 24) || network.stops.get(road).some(stop => Math.abs(tactics.between(road, s, stop.s)) < 50)) continue
      const heading = pose.heading + (dir < 0 ? Math.PI : 0), gap = map.laneOffset(road, 0, 1) + (random() - .5) * .5
      const places = state.level >= 5 ? [gap + 4.65, gap - 4.65, gap - 9.9] : [gap + 4.65, gap - 4.65]
      const spots = places.map((lat, i) => { const p = map.roadPose(road, s + dir * i * 1.2, lat * dir, {}); return { x: p.x, z: p.z, heading: heading + (i % 2 ? -1.28 : 1.28) } }).filter(p => fits(p.x, p.z, p.heading))
      if (spots.length < 2) continue
      for (const p of spots) { if (units.length >= MOST) break; const u = addUnit(p.x, p.z, p.heading, 0, 'block'); u.siren = true; u.block = { road, s, dir } }
      return true
    }
    return false
  }
  function hold(u, dt) {
    u.age += dt
    const passed = u.block.road === prey.road && tactics.between(u.block.road, u.block.s, prey.s) * u.block.dir > 9, near = Math.hypot(prey.x - u.x, prey.z - u.z)
    if (passed || u.age > 50 || (near < 55 && prey.speed < 5) || (near < 60 && !prey.onRoad)) join(u)
  }
  function search(u) {
    const reached = u.goal && Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < 22
    if (!u.goal || reached || time > u.goalT) {
      u.goalT = time + 14
      if (!u.goal && u.rank < 2) u.goal = { x: state.lastSeen.x, z: state.lastSeen.z }
      else for (let i = 0; i < 30; i++) {
        // Roads around the place, further out as time passes.
        const p = network.points[Math.floor(random() * network.points.length)], d = Math.hypot(p.x - state.lastSeen.x, p.z - state.lastSeen.z)
        if (d < 90 + unseen * 16 || i === 29) { u.goal = { x: p.x, z: p.z, road: p.road, s: p.s }; break }
      }
      if (!u.goal.road) { const near = map.nearestRoad(u.goal.x, u.goal.z, 200); if (near) { u.goal.road = near.road; u.goal.s = near.s } }
      u.routeT = 0
    }
    u.stray = .45; u.ram = u.backing = false; u.slot = -1
    tactics.travel(u, u.goal.road, u.goal.s, u.goal, ctx, .5)
  }

  function manage(dt, known) {
    // On the highway two or three of the units come as a road block.
    const enough = LEVELS[state.level].units - (state.level >= 4 && prey.onRoad && prey.road.type === 'highway' ? 2 : 0)
    let active = 0
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i]
      if (u.role === 'post' || u.role === 'cruise' || u.role === 'idle') {
        // Other patrols join in when they notice, or when the radio calls for help.
        if (u.away < 420 && (u.sees || (known && countChase() < enough && u.away < 300))) join(u)
        else if (u.away > OPEN_VIEW && units.length > 4) { removeUnit(u); continue }
      }
      if (u.role === 'wreck') { if (hidden(u.x, u.y, u.z)) removeUnit(u); continue }
      if (u.role !== 'chase' && u.role !== 'block') continue
      if (u.role === 'chase') {
        // Progress check: a unit that is not getting anywhere is replaced as soon as nobody can see it.
        if ((u.x - u.mx) ** 2 + (u.z - u.mz) ** 2 > 16 || u.want < 1.5) { u.mx = u.x; u.mz = u.z; u.still = 0 } else u.still += .2
        u.gone = u.away > 400 || u.still > 7 || u.surface === 'water' ? u.gone + .2 : 0
        if (u.gone > 3 && hidden(u.x, u.y, u.z)) { removeUnit(u); continue }
      }
      active++
    }
    callT -= .2; blockT -= .2
    if (!state.seen || prey.flying || arrested) return
    if (state.level >= 4 && blockT <= 0 && prey.speed > 16 && active <= enough) { blockT = 4; if (placeBlock()) blockT = state.level > 4 ? 26 : 36 }
    else if (active < enough && callT <= 0 && units.length < MOST) {
      const u = reinforce()
      if (u) join(u)
      callT = u ? 7 - state.level : 1
    }
  }
  const countChase = () => { let n = 0; for (const u of units) if (u.role === 'chase' || u.role === 'block') n++; return n }

  // ---------------------------------------------------------------- every frame
  function look(player) {
    const { body } = player, foot = player.mode === 'foot', src = body || player
    prey.body = body || null; prey.foot = foot; prey.x = player.x; prey.z = player.z; prey.vx = player.vx || 0; prey.vz = player.vz || 0
    prey.speed = Math.hypot(prey.vx, prey.vz)
    const ground = map.heightAt(prey.x, prey.z)
    prey.height = player.y; prey.flying = (player.mode === 'heli' || player.mode === 'plane') && player.y - ground > 3; prey.y = prey.flying ? ground : player.y
    if (prey.speed > 3) { prey.fx = prey.vx / prey.speed; prey.fz = prey.vz / prey.speed } else if (src.heading !== undefined) { prey.fx = Math.sin(src.heading); prey.fz = -Math.cos(src.heading) }
    prey.hl = body?.hl || .4; prey.hw = body?.hw || .4
    ctx.prey = body || walker
    bodies.length = 0
    if (body) { if (!prey.flying) bodies.push(body) } else { walker.x = player.x; walker.y = player.y; walker.z = player.z; walker.vx = prey.vx; walker.vz = prey.vz; bodies.push(walker) }
    if (player.parked) for (const o of player.parked) bodies.push(o)
    if (traffic) for (const c of traffic.cars) bodies.push(c)
  }
  function sees(u, reach) {
    const d = Math.hypot(prey.x - u.x, prey.height - u.y, prey.z - u.z)
    return d < reach && !blocked(u.x, u.y + 1.3, u.z, prey.x, prey.height + (prey.foot ? 1.5 : 1.1), prey.z)
  }
  function watch(dt, night) {
    const reach = state.status === 'clear' ? SIGHT : prey.flying ? 180 : EYES - night * 45
    let any = false
    for (const u of units) {
      u.away = Math.hypot(prey.x - u.x, prey.z - u.z)
      if ((u.eyes -= dt) <= 0) { u.eyes = .2; u.sees = u.role !== 'wreck' && sees(u, reach) }
      any ||= u.sees
    }
    return any
  }
  /** Is the player doing something a patrol would act on? */
  function crimes(dt, player) {
    if (player.escorted) { crime = 0; return } // A motorcade has the road to itself.
    const limit = player.mode === 'car' ? map.speedLimitAt(prey.x, prey.z) : null, over = limit === null ? 0 : prey.speed * KMH - limit
    crime = over > MARGIN ? crime + dt : 0
    let reason = crime > .2 ? (over - MARGIN) / 130 : -1
    if (traffic?.hits && player.mode === 'car') for (const hit of traffic.hits) if (hit.speed > 4.5) reason = Math.max(reason, .25)
    if (reason < 0) return
    let best = SIGHT, pick = null
    for (const u of units) if (u.sees && u.away < best) { best = u.away; pick = u }
    if (pick) startChase(pick, reason)
  }
  function escalate(dt, player) {
    const limit = map.speedLimitAt(prey.x, prey.z), over = prey.speed * KMH - (limit ?? 90)
    if (state.seen) heat += dt * (.021 + clamp(over / 140, 0, 1) * .022)
    if ((hitT -= dt) <= 0 && traffic?.hits) for (const hit of traffic.hits) if (hit.speed > 4 && player.mode === 'car') { heat += clamp(hit.speed / 90, .06, .3); hitT = .5; break }
    heat = Math.min(heat, 5.99)
    if (Math.floor(heat) > state.level) setLevel(Math.floor(heat))
  }
  function arrest(dt) {
    let close = false
    const reach = prey.foot ? 6 : 9, slow = prey.foot || prey.speed * KMH < 8
    if (slow && !prey.flying) for (const u of units) if (u.role === 'chase' && u.away < reach && Math.abs(u.y - prey.y) < 4) { close = true; break }
    state.busted = clamp(state.busted + (close ? dt / (prey.foot ? .7 : 3.5) : -dt * .6), 0, 1)
    if (state.busted < 1) return
    arrested = true
    emit('busted', { fine: 150 + 250 * state.level })
  }

  function think(u, known) {
    tactics.locate(u)
    if (known) { u.goal = null; tactics.pursue(u, prey, ctx) } else search(u)
    if (arrested) u.want = 0
    if (!u.backing) planPath(u, ctx)
  }
  function contacts(u, dt) {
    u.hitT -= dt
    const { body } = prey
    if (body) {
      const before = prey.speed, toward = (u.x - body.x) * body.vx + (u.z - body.z) * body.vz, speed = collide(u, body, dt, emit)
      if (speed >= 0) {
        if (u.rails && speed > 1) { offRails(u); if (state.status === 'clear') u.role = 'idle' }
        if (speed > 1.2 && toward > 0 && before > 2 && !prey.flying) {
          if (state.status === 'clear') startChase(u, .4)
          else if (u.hitT <= 0) { heat += clamp(speed / 30, .06, .45); u.hitT = .6 }
        }
        hurt(u, speed)
      }
    }
    if (u.rails) return
    for (const o of bodies) {
      if (o === body || o.kind === 'person' || (o.x - u.x) ** 2 + (o.z - u.z) ** 2 > 225) continue
      const speed = collide(u, o, dt, emit)
      if (speed >= 0) { hurt(u, speed * .6); if (o.kind === 'traffic') traffic.knock?.(o, speed) }
    }
    for (const o of units) if ((o.id > u.id || o.rails) && o !== u && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 < 49) { const speed = collide(u, o, dt, emit); if (speed > 1 && o.rails) { offRails(o); o.role = 'idle' } }
  }
  /** Hard crashes put a unit out of action. */
  function hurt(u, speed) {
    if (speed < 6 || u.wrecked) return
    u.health -= (speed - 6) * 4.2
    if (u.health > 0) return
    offRails(u); u.role = 'wreck'; u.wrecked = true; u.siren = false
  }

  function update(dt, player, night = 0) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1); time += dt
    look(player)
    if ((locateT -= dt) <= 0) {
      locateT = .08; tactics.locate(prey)
      if (prey.road && prey.speed > 2) prey.dir = prey.fx * Math.sin(prey.roadHeading) - prey.fz * Math.cos(prey.roadHeading) >= 0 ? 1 : -1
    }
    for (const u of units) bodies.push(u)
    const any = watch(dt, night), chase = state.status !== 'clear'
    let known = false
    if (!chase) {
      crimes(dt, player)
      if ((tidyT -= dt) <= 0) { tidyT = .4; if ((cruiseT -= .4) <= 0 || fresh) { cruiseT = .4; patrols() } }
    }
    if (state.status !== 'clear') {
      state.seen = any
      unseen = any ? 0 : unseen + dt
      known = unseen < GRACE; ctx.level = state.level
      if (known) mark()
      if (!arrested) {
        state.status = known ? 'pursuit' : 'searching'
        const full = LEVELS[state.level].evade
        state.evade = known ? Math.max(0, state.evade - dt * 2) : clamp(unseen / full, 0, 1)
        escalate(dt, player); arrest(dt)
        if (state.evade >= 1) { const { level } = state; standDown(); emit('escaped', { reward: 100 + 150 * level }) }
      }
    }
    if (state.status !== 'clear') {
      if ((assignT -= dt) <= 0) {
        assignT = .2
        manage(dt, known)
        tactics.assign(units, prey, state.level)
        let rank = 0
        for (const u of units) if (u.role === 'chase') u.rank = rank++
      }
    }
    const steps = Math.ceil(dt / .021), h = dt / steps
    for (const u of units) {
      if (u.rails) continue
      if (u.role === 'chase' && (u.think -= dt) <= 0) { u.think = ctx.step; think(u, known) }
      if (u.role === 'block') hold(u, dt)
      const calm = u.role !== 'chase'
      // Parked and undisturbed: nothing to compute.
      if (calm && u.role !== 'wreck' && Math.abs(u.vx) + Math.abs(u.vz) + Math.abs(u.yawRate) < .02 && u.age > 1) continue
      u.age += calm ? dt : 0
      for (let i = 0; i < steps; i++) { if (calm) coastUnit(u, h, map, u.role === 'wreck'); else driveUnit(u, h, ctx); hurt(u, hitWalls(u, colliders, emit) * .7) }
      u.settled = Math.abs(u.speed) < .6 ? u.settled + dt : 0
    }
    for (const u of units) contacts(u, dt)
    for (const u of units) show(u, dt, night)
    glow.update(units, time, night)
  }
  function reset() {
    for (const u of [...units]) removeUnit(u)
    arrested = false; fresh = true; tidyT = cruiseT = 0; heat = unseen = crime = 0
    Object.assign(state, { status: 'clear', evade: 0, busted: 0, seen: false }); setLevel(0)
  }
  // Two spare cars are ready from the start, so the first chase does not stutter.
  for (let i = 0; i < 2; i++) { const model = makeModel(); model.visible = false; scene.add(model); pool.push(model) }
  return {
    units, state, update, reset,
    /** For demos and tests: a chase at a chosen level, a unit at an exact place, a road block ahead of the player. */
    provoke(level = 1) { if (state.status === 'clear') startChase(null, level - 1); heat = Math.max(heat, level); setLevel(level) },
    place(road, s, { dir = 1, lateral = 0, v = 0, role = 'chase', turn = 0 } = {}) { map.roadPose(road, s, lateral * dir, pose); const u = addUnit(pose.x, pose.z, pose.heading + (dir < 0 ? Math.PI : 0) + turn, v, role); if (role === 'chase') join(u); return u },
    placeBlock,
    destroy() { for (const u of [...units]) removeUnit(u); for (const model of pool) scene.remove(model); pool.length = 0; glow.destroy() },
  }
}
