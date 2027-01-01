// The road belongs to the motorcade. Everybody on its way pulls over and stops, side roads wait, and a police car stands
// across every side road until the last escort has passed. Traffic asks here what each car must do (see order and shut).
import { clamp, wrapAngle } from '../core/noise.js'
import { ahead } from './network.js'
import { coastUnit, collide, UNIT } from './police-driver.js'
import { createGlow } from './police-glow.js'
import { createPose } from '../person/pose.js'

const LOOK = 900, TAIL = 70 // Metres of road that are reserved in front of the player and behind.
const POSTS = 8, OFFICERS = 4, SEEN = 230 // Police cars, officers beside them, and how near one may appear in the open.
const BEFORE = 24, AFTER = 15 // Nobody stops this close to a junction that the motorcade drives through.

export function createClearway({ scene, map, colliders, traffic, makePolice, makeOfficer = () => null }) {
  const { network } = traffic, spans = [], nodes = new Map(), posts = [], idle = [], people = [], convoy = []
  const pose = {}, probe = { ...UNIT }, glow = createGlow(scene, POSTS)
  const state = { on: false, full: false, range: 0 }
  let clock = 0, time = 0, made = 0

  const heading = (road, s, dir) => map.roadPose(road, s, 0, pose).heading + (dir < 0 ? Math.PI : 0)
  /** Whether a road goes on from this junction when one leaves in direction out. */
  const leads = ({ road, s }, out) => road.closed || (out > 0 ? road.length - s : s) > 25
  function add(road, dir, s, length, arc) { if (length > 0) spans.push({ road, dir, s, length, arc }) }

  /** The way ahead: along the route when there is one, otherwise straight on. */
  function plan(player, route, left) {
    spans.length = 0
    let road, s, dir, arc = 0
    const near = map.nearestRoad(player.x, player.z, 60)
    if (near) {
      ({ road, s } = near); dir = Math.cos(player.heading - near.heading) < 0 ? -1 : 1
      const back = road.closed ? TAIL : Math.min(TAIL, dir > 0 ? s : road.length - s)
      add(road, dir, map.wrapS(road, s - dir * back), back, -back)
    }
    if (route?.length > 1) {
      const from = route.at(-1).arc - left
      let first = null, last = null
      const close = () => { if (first) add(first.road, first.dir, first.s, ahead(first.road, first.dir, first.s, last.s), first.arc - from) }
      for (const p of route) {
        if (p.arc < from - 8 || p.arc > from + LOOK) continue
        if (!first || p.road !== first.road || p.dir !== first.dir) { close(); first = p }
        last = p
      }
      close()
      const end = spans.at(-1)
      if (last === route.at(-1) && end) end.length += 60 // The cars in front stop beyond the destination.
      return
    }
    for (let guard = 0; road && arc < LOOK && guard < 8; guard++) {
      const run = Math.min(LOOK - arc, road.closed ? road.length * .9 : dir > 0 ? road.length - s : s)
      add(road, dir, s, run, arc); arc += run
      if (road.closed || arc >= LOOK) break
      const end = dir > 0 ? road.length : 0, stop = network.stops.get(road).find(item => Math.abs(item.s - end) < 25 && !item.node.end), h = heading(road, end, dir)
      let turn = Infinity, pick = null
      for (const item of stop?.node.roads || []) if (item.road !== road) for (const out of [1, -1]) {
        if (!leads(item, out)) continue
        const a = Math.abs(wrapAngle(heading(item.road, item.s, out) - h))
        if (a < turn) { turn = a; pick = { road: item.road, s: item.s, dir: out } }
      }
      if (!pick) break
      ({ road, s, dir } = pick)
    }
  }
  const spot = { arc: 0, span: null }
  /** Where a place on a road lies on the way of the motorcade, or null. */
  function find(road, s) {
    for (const span of spans) if (span.road === road) {
      const d = ahead(road, span.dir, span.s, s)
      if (d <= span.length) { spot.arc = span.arc + d; spot.span = span; return spot }
    }
    return null
  }
  /** The junctions on the way, and the side roads that the motorcade does not use. */
  function plotNodes() {
    for (const info of nodes.values()) info.arc = Infinity
    for (const span of spans) for (const { s, node, item } of network.stops.get(span.road)) {
      if (node.end) continue
      let d0 = (s - span.s) * span.dir // A little below zero: just before this stretch, where the motorcade turned in.
      if (span.road.closed) { const l = span.road.length; d0 = ((d0 + 40) % l + l) % l - 40 }
      if (d0 < -30 || d0 > span.length + 30) continue
      const info = nodes.get(node) || { node, arc: Infinity, used: new Set(), passed: 0 }
      if (info.arc === Infinity) { info.used.clear(); info.arc = span.arc + d0 }
      if (d0 > 12) info.used.add(`${item.road.id}${-span.dir}`)
      if (d0 < span.length - 12) info.used.add(`${item.road.id}${span.dir}`)
      nodes.set(node, info)
    }
  }
  const nearConvoy = (x, z, r) => convoy.some(u => (u.x - x) ** 2 + (u.z - z) ** 2 < r * r)

  /** What a car on the rails must do: 0 drive on, 1 pull over and stop, 2 leave the junction first. */
  function order(c) {
    if (!state.on) return 0
    const at = find(c.road, c.s)
    if (!at || at.arc > state.range + (c.parked ? 60 : 0)) return c.parked && nearConvoy(c.x, c.z, 60) ? 1 : 0
    if (at.arc < 0 && !nearConvoy(c.x, c.z, 60) && at.arc < -25) return 0
    const same = c.dir === at.span.dir
    if (!same && c.road.median > 0) return 0 // The other side of a highway goes on.
    if (c.granted) return 2
    for (const stop of network.stops.get(c.road)) {
      if (stop.node.end) continue
      const d = (stop.s - c.s) * c.dir
      if ((same && d > 0 && d < BEFORE) || (d <= 0 && d > -AFTER)) return 2
    }
    return 1
  }
  /** Side roads wait at this junction. */
  const shut = node => state.on && !!nodes.get(node)?.shut
  const reserved = (road, s) => state.on && !!find(road, s)

  // ---- police cars across the side roads
  function free(x, y, z, h) {
    Object.assign(probe, { x, y, z, heading: h, hl: UNIT.hl + .2, hw: UNIT.hw + .2 })
    if (colliders.bodyContact(probe)) return false
    return !traffic.bodies.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.hl + 3.4) ** 2)
  }
  function block(info, item, out) {
    const { road } = item, wide = road.lanes > 1, side = -out * (wide ? road.median / 2 + road.laneWidth : road.laneWidth * .72) // In the lanes that come in; the others stay open.
    for (const back of [2.2, 4.5, 7]) {
      const s = item.s + out * (item.line + back)
      if (!road.closed && (s < 4 || s > road.length - 4)) return false
      const p = map.roadPose(road, s, side, pose), h = p.heading + Math.PI / 2 + (wide ? .22 : .5 * out), { x, y, z } = p
      if (!traffic.hidden(x, z, y) && nearConvoy(x, z, SEEN)) return false
      if (!free(x, y, z, h)) continue
      const model = idle.pop() || makePolice(), dims = model.userData?.dims
      if (!model.parent) scene.add(model)
      if (model.rotation) model.rotation.order = 'YXZ'
      model.visible = true; made++
      const u = {
        ...UNIT, kind: 'post', mode: 'post', rails: false, siren: true, wrecked: false, model, node: info.node, key: `${road.id}${out}`, phase: made * .37 % 1,
        hl: dims?.length ? dims.length / 2 : UNIT.hl, hw: dims?.width ? dims.width / 2 : UNIT.hw, height: dims?.height ?? UNIT.height,
        x, y, z, heading: h, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, v: 0, speed: 0, steer: 0, curve: 0, groundY: y, surface: 'asphalt', braking: false, gone: 0,
        facing: p.heading + (out < 0 ? Math.PI : 0), officer: null, // The officer looks at the cars that wait.
      }
      for (let i = 0; i < 8; i++) coastUnit(u, .1, map, false) // Settles on the slope.
      posts.push(u); traffic.units.push(u)
      staff(u)
      return true
    }
    return false
  }
  function staff(u) {
    let person = people.find(item => !item.post)
    if (!person && people.length < OFFICERS) { const avatar = makeOfficer(); if (!avatar) return; scene.add(avatar.object); people.push(person = { avatar, post: null, age: 0, arm: createPose(avatar.object) }) }
    if (!person) return
    const s = Math.sin(u.facing), c = Math.cos(u.facing), x = u.x + s * 2.1 + c * 1.1, z = u.z - c * 2.1 + s * 1.1
    person.post = u; person.age = 0; u.officer = person
    person.avatar.object.position.set(x, map.heightAt(x, z), z); person.avatar.object.rotation.set(0, -u.facing, 0); person.avatar.object.visible = true
    person.avatar.setMotion?.(0)
  }
  function dismiss(u) {
    for (const list of [posts, traffic.units, traffic.bodies]) { const i = list.indexOf(u); if (i >= 0) list.splice(i, 1) }
    if (u.officer) { u.officer.post = null; u.officer.avatar.object.visible = false }
    u.model.visible = false; u.model.userData?.setSiren?.(false, 0); idle.push(u.model)
  }
  function patrol() {
    for (const info of nodes.values()) {
      const near = nearConvoy(info.node.x, info.node.z, 48)
      if (near) info.passed = time
      info.shut = state.on && (info.arc < state.range + 40 && info.arc > -TAIL || near || time - info.passed < 1.5)
      if (!info.shut && info.arc === Infinity) { nodes.delete(info.node); continue }
      if (!state.full || info.arc < 20 || info.arc > LOOK - 100) continue
      for (const item of info.node.roads) for (const out of [1, -1]) {
        const key = `${item.road.id}${out}`
        if (!item.road.traffic || info.used.has(key) || !leads(item, out) || posts.length >= POSTS || posts.some(u => u.node === info.node && u.key === key)) continue
        block(info, item, out)
      }
    }
    for (let i = posts.length - 1; i >= 0; i--) {
      const u = posts[i], wanted = state.full && nodes.get(u.node)?.shut && !nodes.get(u.node).used.has(u.key) || state.full && nodes.get(u.node)?.arc < LOOK
      u.gone = wanted ? 0 : u.gone + .25
      if (u.gone > 2) u.siren = false
      if (u.gone > 1 && (traffic.hidden(u.x, u.z, u.y) || !nearConvoy(u.x, u.z, SEEN + 30))) dismiss(u)
    }
  }

  const list = []
  /** on: the road is being cleared. posts: with police at the side roads. route, left: the way of the chauffeur and the metres to go. units: the escort. */
  function update(dt, player, { on = false, full = on, route = null, left = null, units = list, night = 0 } = {}) {
    time += dt
    const active = on && player.mode === 'car' && !!player.body
    if (active !== state.on) clock = 0
    state.on = active; state.full = active && full
    if (active || posts.length || nodes.size) {
      convoy.length = 0; convoy.push(player); for (const u of units) convoy.push(u)
      if ((clock -= dt) <= 0) {
        clock = .25; state.range = clamp(player.speed * 9 + (full ? 210 : 120), 190, 560)
        if (active) plan(player, route, left ?? route?.at(-1)?.arc ?? 0); else spans.length = 0
        plotNodes(); patrol()
      }
    }
    for (const u of posts) {
      if (player.body) collide(u, player.body, dt, () => {})
      if (Math.hypot(u.vx, u.vz) > .04 || Math.abs(u.yawRate) > .02) coastUnit(u, dt, map, false)
      const { model } = u
      if (model.position.set) { model.position.set(u.x, u.y, u.z); model.rotation.set(u.pitch, -u.heading, -u.roll) }
      model.userData?.setSiren?.(u.siren, time + u.phase)
    }
    for (const person of people) if (person.post && nearConvoy(person.avatar.object.position.x, person.avatar.object.position.z, 130)) {
      person.age += dt; person.avatar.update(dt); person.arm('stop', Math.min(1, person.age * 2), .07 * Math.sin(person.age * 1.4)) // One arm up: wait here.
    }
    glow.update(posts, time, night)
  }
  function reset() { while (posts.length) dismiss(posts.at(-1)); spans.length = 0; nodes.clear(); state.on = state.full = false; glow.update(posts, time, 0) }
  traffic.setClearway({ order, shut, reserved })
  return {
    state, posts, spans, people, update, reset, order, shut, reserved,
    destroy() { reset(); traffic.setClearway(null); for (const model of idle) scene.remove(model); for (const { avatar } of people) { scene.remove(avatar.object); avatar.dispose?.() } glow.destroy() },
  }
}
