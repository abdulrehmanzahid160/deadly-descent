// People on foot: they walk the pavements, stop, look round, chat, wait for a gap before crossing, and get out of the way of cars.
// Nobody can be hurt. A car that still reaches somebody only shoves them aside; they stumble, recover and hurry off.
import { clamp, wrapAngle } from '../core/noise.js'
import { createPaths, onRoad } from './sidewalks.js'
import { createPose } from './pose.js'

const COUNT = { low: 6, medium: 10, high: 14 }, OUTPOST = { low: 1, medium: 2, high: 2 }
const RADIUS = .34, HIDE = 140, RECYCLE = 155, NEAR = 30, FAR = 132 // Distances from the player at which people come and go.
const STROLL = 80 // While the player is slow, everybody is kept this close, so the streets around them look busy.
const PARADE = 48 // So near the motorcade people stop to wave.
const KEEP_RIGHT = .45, PERSONAL = .74, RUN = 5.5
const BUSY = { flee: true, stumble: true }
const city = zone => zone.id === 'town' || zone.id === 'amara'

export function createPedestrians({ scene, map, colliders, library, sidewalks = [], quality = 'medium', random = Math.random }) {
  const zones = createPaths({ map, sidewalks }), people = [], free = [], cars = [], spare = []
  const eye = { x: 0, z: 0, fx: 0, fz: -1, cos: -1 }, spot = { x: 0, y: 0, z: 0 }, ground = {}, contact = { nx: 0, nz: 0, depth: 0 }
  const box = { kind: 'box', x: 0, z: 0, hx: 0, hz: 0, cos: 1, sin: 0 }, aim = { x: 0, z: 0, heading: 0 }
  const between = (a, b) => a + (b - a) * random()
  let level = quality, made = 0, waiting = 0, reach = FAR

  // ---- who and where
  const faces = library.civilianCount || 5
  /** No lookalikes side by side. */
  const doubleNear = (who, x, z) => people.some(p => p.body.who === who && Math.hypot(p.x - x, p.z - z) < 25)
  function recruit(x, z) {
    let k = Math.floor(random() * free.length)
    for (let n = 1; n < free.length && doubleNear(free[k].who, x, z); n++) k = (k + 1) % free.length
    if (free.length && (made >= 20 || !doubleNear(free[k].who, x, z))) return free.splice(k, 1)[0]
    const who = made++ % faces, avatar = library.createCivilian(who), meshes = []
    avatar.object.traverse?.(node => { if (node.isMesh) meshes.push(node) })
    avatar.object.visible = false; scene.add(avatar.object)
    return { avatar, meshes, who, shadow: true }
  }
  function dismiss(p) {
    if (p.mate) part(p, .5)
    p.body.avatar.stop?.(); p.body.avatar.object.visible = false
    people.splice(people.indexOf(p), 1); free.push(p.body); p.gone = true
  }
  function welcome(zone, loop, i, dir, x, z) {
    const body = recruit(x, z), heading = headingAt(loop, i, dir)
    map.groundAt(x, z, ground)
    const p = {
      x, y: ground.y, z, heading, speed: 0, vx: 0, vz: 0, state: 'walk',
      body, zone, loop, i, dir, link: null, pace: between(1, 1.62), offset: KEEP_RIGHT + between(-.18, .22), dodge: 0, clock: 0, turning: 0,
      rest: city(zone) ? between(6, 45) : between(2, 10), chat: between(3, 14), nerve: between(.08, .26), face: null, mate: null, talks: false,
      threat: null, side: 0, stuck: 0, reversed: 0, lean: 0, squeezed: 0, skip: 0, wait: 0, think: random() * .1, frame: random() * .1, away: 0, gone: false,
      want: 0, course: heading, fan: random() < .8, wave: 0, sway: random() * 6, floor: ground.y, hurry: 0, shaken: false, crossing: null, late: 0, fromX: x, fromZ: z,
    }
    people.push(p); body.avatar.object.visible = true
    return p
  }
  const step = (loop, i, n) => ((i + n) % loop.count + loop.count) % loop.count
  const headingAt = (loop, i, dir) => { const j = step(loop, i, dir), k = step(loop, i, -dir); return Math.atan2(loop.xs[j] - loop.xs[k], -(loop.zs[j] - loop.zs[k])) }

  function readCamera(camera) {
    const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10])
    eye.x = e[12]; eye.z = e[14]
    const steep = l < .35 // Looking almost straight down or up: treat everything as visible.
    eye.fx = steep ? 0 : -e[8] / l; eye.fz = steep ? 0 : -e[10] / l
    eye.cos = steep ? -2 : Math.cos(Math.min(3, Math.atan(Math.tan((camera.fov || 60) * Math.PI / 360) * (camera.aspect || 1.6)) + .16))
  }
  /** Could the camera see somebody here? Walls count, so people can come round a corner close by. */
  function inSight(x, z, y) {
    const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz)
    if (d > 118) return false // A person is a few pixels tall here.
    if (d > 6 && (dx * eye.fx + dz * eye.fz) / d < eye.cos) return false
    return !(d > 8 && colliders.lineBlocked(eye.x, eye.z, x, z, y + 1.2))
  }
  function populate(zone, player) {
    const loop = zone.loops[Math.floor(random() * zone.loops.length)], i = Math.floor(random() * loop.count), dir = random() < .5 ? 1 : -1
    const far = Math.hypot(loop.xs[i] - player.x, loop.zs[i] - player.z)
    if (loop.road[i] || far > reach || (city(zone) && far < NEAR) || far < 9) return
    const h = headingAt(loop, i, dir), x = loop.xs[i] + Math.cos(h) * KEEP_RIGHT, z = loop.zs[i] + Math.sin(h) * KEEP_RIGHT
    if (!roomAt(x, z, 4) || inSight(x, z, player.y)) return
    const p = welcome(zone, loop, i, dir, x, z)
    // Some are already deep in conversation.
    const j = step(loop, i, dir), qx = x + Math.sin(h) * 1.25, qz = z - Math.cos(h) * 1.25
    if (random() < .3 && population(zone) < wanted(zone) && !loop.road[step(loop, i, dir * 2)] && roomAt(qx, qz, .9)) meet(p, welcome(zone, loop, j, -dir, qx, qz), between(10, 30))
    else if (zone.view !== null) { p.state = 'stand'; p.clock = between(8, 25); p.face = zone.view + between(-.4, .4) }
  }
  function roomAt(x, z, gap) {
    for (const p of people) if ((p.x - x) ** 2 + (p.z - z) ** 2 < gap * gap) return false
    for (const car of cars) if ((car.b.x - x) ** 2 + (car.b.z - z) ** 2 < 36) return false
    spot.x = x; spot.z = z; spot.y = map.groundAt(x, z, ground).y
    return !colliders.pushCircle(spot, RADIUS + .1)
  }
  const wanted = zone => (city(zone) ? COUNT : OUTPOST)[level] ?? COUNT.medium
  const population = zone => { let n = 0; for (const p of people) if (p.zone === zone) n++; return n }

  // ---- traffic, as the people see it
  function watch(vehicles, player) {
    while (cars.length) spare.push(cars.pop())
    for (const b of vehicles) {
      const car = spare.pop() || {}, air = b.kind === 'heli' || b.kind === 'plane', speed = Math.hypot(b.vx || 0, b.vz || 0)
      if (!air && Math.hypot(b.x - player.x, b.z - player.z) > 190) { spare.push(car); continue }
      car.b = b; car.speed = speed; car.air = air
      if (speed > .3) { car.fx = b.vx / speed; car.fz = b.vz / speed } else { car.fx = Math.sin(b.heading); car.fz = -Math.cos(b.heading) }
      // Half width and length as seen along the direction of travel (a sliding car sweeps a wider path).
      const c = Math.abs(car.fx * Math.sin(b.heading) - car.fz * Math.cos(b.heading)), s = Math.sqrt(Math.max(0, 1 - c * c))
      car.hw = b.hw * c + b.hl * s; car.hl = b.hl * c + b.hw * s
      car.bend = speed > 3 ? clamp((b.yawRate || 0) / speed, -.12, .12) : 0
      car.tame = onRoad(map, b.x, b.z)
      // Ordinary traffic on the road only worries people at the last moment; the player and anything off the road does so early.
      car.horizon = !car.tame ? 2.4 : b === player.body ? 1.7 : 1
      cars.push(car)
    }
  }
  const carNear = p => { for (const { b, speed } of cars) if (speed > 1 && Math.abs(b.x - p.x) < 9 + speed && Math.abs(b.z - p.z) < 9 + speed) return true; return false }
  /** Seconds until this car reaches the person, or Infinity if it will miss. Leaves its sideways offset in miss. */
  let miss = 0
  function danger(car, p, exposed, margin) {
    const { b } = car, dx = p.x - b.x, dz = p.z - b.z
    if (Math.abs(b.y - p.y) > 3.5) return Infinity
    const along = dx * car.fx + dz * car.fz
    if (car.speed < 2.6 || along < -car.hl - .4 || along > car.speed * Math.max(car.horizon, exposed ? 2 : 0) + car.hl) return Infinity
    miss = dz * car.fx - dx * car.fz - car.bend * Math.max(0, along) ** 2 / 2
    return Math.abs(miss) < car.hw + RADIUS + margin + (car.tame ? 0 : Math.min(1, along * .02)) ? Math.max(0, along - car.hl) / car.speed : Infinity
  }
  /** Nothing will be on the crossing while somebody walks length metres from x, z along ux, uz. */
  function clearToCross(x, z, ux, uz, length, pace) {
    const time = (length + 1) / pace + .8
    for (const car of cars) {
      const { b } = car
      if (car.air) continue
      const speed = car.speed < .5 ? 0 : Math.max(car.speed, 4)
      if (Math.hypot(b.x - x, b.z - z) > 30 + speed * time) continue
      for (let t = 0; t <= (speed ? time : 0); t += .35) {
        const px = b.x + car.fx * speed * t, pz = b.z + car.fz * speed * t, k = clamp((px - x) * ux + (pz - z) * uz, 0, length), d = Math.hypot(px - x - ux * k, pz - z - uz * k)
        if (d < (speed ? car.hl + 1.6 : car.hw + 1)) return false
      }
      // Near a junction a moving car may still turn this way.
      const mx = x + ux * length / 2 - b.x, mz = z + uz * length / 2 - b.z, d = Math.hypot(mx, mz)
      if (d < (speed ? 17 : 7.5) && mx * car.fx + mz * car.fz > -1) return false
    }
    return true
  }

  // ---- what they do
  function meet(a, b, time) {
    for (const [p, q] of [[a, b], [b, a]]) { p.state = 'talk'; p.mate = q; p.clock = time; p.face = null; p.wait = 0 }
    a.talks = true; b.talks = false
    a.body.avatar.play?.('talk')
  }
  function part(p, delay = 0) {
    const q = p.mate
    p.mate = null; p.chat = between(25, 60)
    if (!q) return
    q.mate = null; q.chat = between(25, 60)
    if (q.state === 'talk') { q.state = 'stand'; q.clock = delay; q.face = null; q.body.avatar.stop?.() }
  }
  function stand(p, time, face = null) { p.state = 'stand'; p.clock = time; p.face = face; p.threat = null }
  function carryOn(p) {
    p.state = 'walk'; p.face = null; p.threat = null; p.link = null; p.stuck = 0; p.rest = between(12, 50)
    let best = Infinity
    for (let i = 0; i < p.loop.count; i++) { const d = (p.loop.xs[i] - p.x) ** 2 + (p.loop.zs[i] - p.z) ** 2 + (p.loop.road[i] ? 60 : 0); if (d < best) { best = d; p.i = i } }
  }
  /** Which side of the car's path is quicker to reach, given walls and other roads. */
  function chooseSide(p, car) {
    let best = 1, cost = Infinity
    for (const k of [1, -1]) {
      const need = car.hw + RADIUS + .8 - k * miss; let c = Math.max(0, need)
      for (const d of [1.2, Math.max(1.4, need)]) {
        spot.x = p.x - car.fz * k * d; spot.z = p.z + car.fx * k * d; spot.y = p.y
        const x = spot.x, z = spot.z
        if (colliders.pushCircle(spot, RADIUS) && Math.hypot(spot.x - x, spot.z - z) > .25) c += 7
        else if (onRoad(map, x, z)) c += 1.2
      }
      if (c < cost) { cost = c; best = k }
    }
    return best
  }
  function sense(p, dt) {
    const exposed = p.state === 'cross' || onRoad(map, p.x, p.z)
    let worst = null, soonest = Infinity, offset = 0
    for (const car of cars) {
      if (car.air) {
        const d = Math.hypot(car.b.x - p.x, car.b.z - p.z)
        if (d < 15 && car.b.y - p.y < 9 && car.b.y - p.y > -3 && (car.speed > 3 || car.b.y - p.y > .8) && soonest > 1.5) { soonest = 1.5; worst = car; offset = 0 }
        continue
      }
      const t = danger(car, p, exposed, p.threat === car.b ? .75 : .45)
      if (t < soonest) { soonest = t; worst = car; offset = miss }
    }
    if (!worst) return
    if (p.state !== 'flee') {
      // A moment to react, unless there is no time for one.
      if (p.state !== 'stumble' && soonest > .9 && (p.away += dt) < p.nerve) return
      if (p.mate) part(p, .3)
      p.state = 'flee'; p.threat = null
    }
    p.away = 0; p.clock = .45; miss = offset
    if (p.threat !== worst.b) { p.threat = worst.b; p.side = chooseSide(p, worst); miss = offset }
    if (worst.air) {
      const dx = p.x - worst.b.x, dz = p.z - worst.b.z
      p.face = Math.atan2(dx, -dz); p.hurry = 4.4
    } else {
      const need = worst.hw + RADIUS + .8 - p.side * miss
      p.face = Math.atan2(-worst.fz * p.side, -worst.fx * p.side)
      p.hurry = clamp(need / Math.max(.12, soonest - .3), 2.2, RUN)
    }
  }

  /** Where to head for on the loop or link; keeps p.i in step. */
  function follow(p) {
    const { loop } = p
    if (p.link) {
      aim.x = p.link.to.xs[p.link.index]; aim.z = p.link.to.zs[p.link.index]
      if ((aim.x - p.x) ** 2 + (aim.z - p.z) ** 2 < .8) { p.loop = p.link.to; p.i = p.link.index; p.link = null; p.dir = random() < .5 ? 1 : -1; p.state = 'walk'; p.skip = 14 }
      aim.heading = Math.atan2(aim.x - p.x, -(aim.z - p.z))
      return
    }
    let best = Infinity, at = p.i
    for (let k = -2; k <= 4; k++) { const i = step(loop, p.i, k * p.dir), d = (loop.xs[i] - p.x) ** 2 + (loop.zs[i] - p.z) ** 2; if (d < best) { best = d; at = i } }
    p.i = at
    const j = step(loop, at, p.dir * 2)
    aim.heading = headingAt(loop, j, p.dir)
    const side = p.offset + p.dodge
    aim.x = loop.xs[j] + Math.cos(aim.heading) * side; aim.z = loop.zs[j] + Math.sin(aim.heading) * side
  }
  /** Sideways shift that gets round whatever stands in the way: people, the player, parked cars. */
  function avoid(p, player) {
    const fx = Math.sin(aim.heading), fz = -Math.cos(aim.heading)
    let shift = 0, slow = 1
    const pass = (dx, dz, ahead, wide, same) => {
      const along = dx * fx + dz * fz, across = dz * fx - dx * fz
      if (along < -.2 || along > ahead || Math.abs(across) > wide) return
      const k = across > .05 ? -1 : across < -.05 ? 1 : 1, need = k * (wide - Math.abs(across) + .1)
      if (Math.abs(need) > Math.abs(shift)) shift = need
      if (same && along > 0 && along < 1.3) slow = Math.min(slow, .55)
    }
    for (const q of people) if (q !== p && Math.abs(q.x - p.x) < 3 && Math.abs(q.z - p.z) < 3) pass(q.x - p.x, q.z - p.z, 2.6, .85, q.speed > .3 && Math.cos(q.heading - aim.heading) > .5)
    if (player.mode === 'foot') pass(player.x - p.x, player.z - p.z, 2.8, .95, false)
    for (const car of cars) if (car.speed < 2.6 && !car.air && Math.abs(car.b.x - p.x) < 9 && Math.abs(car.b.z - p.z) < 9) {
      const c = Math.abs(fx * Math.sin(car.b.heading) - fz * Math.cos(car.b.heading)), s = Math.sqrt(Math.max(0, 1 - c * c))
      pass(car.b.x - p.x, car.b.z - p.z, car.b.hl * c + car.b.hw * s + 2.4, car.b.hw * c + car.b.hl * s + .6, false)
    }
    p.dodge += (clamp(shift + p.dodge * .4, -3.4, 3.4) - p.dodge) * .12
    return slow
  }

  /** Decides on a heading and a pace. Returns the wanted speed. */
  function decide(p, dt, player) {
    p.clock -= dt; p.rest -= dt; p.chat -= dt; p.skip = Math.max(0, p.skip - p.speed * dt)
    if (player.parade && p.fan && (p.state === 'walk' || p.state === 'stand' || p.state === 'talk') && !onRoad(map, p.x, p.z) && (p.x - player.x) ** 2 + (p.z - player.z) ** 2 < PARADE ** 2) {
      if (p.mate) part(p, .5)
      p.state = 'greet'; p.clock = between(1, 2.5); p.body.avatar.stop?.()
    }
    switch (p.state) {
      case 'greet':
        aim.heading = Math.atan2(player.x - p.x, -(player.z - p.z))
        if (player.parade && (p.x - player.x) ** 2 + (p.z - player.z) ** 2 < (PARADE + 14) ** 2) p.clock = Math.max(p.clock, .9)
        if (p.clock <= 0) carryOn(p)
        return 0
      case 'flee':
        if (p.clock <= 0) { const quick = p.threat && Math.hypot(p.threat.vx || 0, p.threat.vz || 0) > 11; stand(p, quick ? between(.5, 1.1) : between(1, 2.2), p.threat ? Math.atan2(p.threat.x - p.x, -(p.threat.z - p.z)) : null); p.shaken = quick; return 0 }
        aim.heading = p.face
        return p.hurry
      case 'stumble':
        if (p.clock <= 0) { carryOn(p); hurryOff(p) }
        return -1
      case 'talk': {
        const q = p.mate
        if (!q) { stand(p, .4); return 0 }
        aim.heading = Math.atan2(q.x - p.x, -(q.z - p.z))
        const d = Math.hypot(q.x - p.x, q.z - p.z)
        if (p.clock <= 0) { part(p, between(.3, 1.2)); carryOn(p); p.body.avatar.stop?.(); return 0 }
        // Take turns at speaking.
        if (p.talks && (p.wait += dt) > 5.5 + p.nerve * 14) { p.talks = false; p.wait = 0; p.body.avatar.stop?.(); q.talks = true; q.wait = 0; q.body.avatar.play?.('talk') }
        return d > 1.45 ? .9 : 0
      }
      case 'stand':
        aim.heading = p.face ?? p.heading
        if (p.clock <= 0) { const shaken = p.shaken; p.shaken = false; carryOn(p); if (shaken) hurryOff(p) }
        return 0
      case 'wait': {
        aim.heading = p.face; p.wait += dt
        if (p.wait > 14) { p.link = null; p.dir = -p.dir; p.state = 'walk'; p.skip = 6; return 0 }
        if (p.clock > 0) return 0
        p.clock = .3
        const c = p.crossing
        if (clearToCross(p.x, p.z, c.ux, c.uz, c.length, Math.max(1.35, p.pace) * 1.12)) { p.state = 'cross'; p.skip = 0 }
        return 0
      }
      default:
    }
    follow(p)
    const slow = avoid(p, player)
    aim.heading = Math.atan2(aim.x - p.x, -(aim.z - p.z))
    if (p.state === 'cross') {
      if (!p.link && !p.loop.road[p.i] && !p.loop.road[step(p.loop, p.i, p.dir)]) { p.state = 'walk'; p.skip = 8 }
      return Math.max(1.35, p.pace) * 1.12
    }
    if (p.state === 'hurry') { if (p.clock <= 0) p.state = 'walk'; else if (atKerb(p, true)) return 0; else return p.hurry * Math.min(1, slow + .2) }
    if (atKerb(p, false)) return 0
    if (p.rest <= 0) { p.rest = between(14, 60); stand(p, between(2.5, 7), p.zone.view !== null ? p.zone.view + between(-.4, .4) : p.heading + between(-1.6, 1.6)); if (p.zone.view !== null) p.clock *= 3; else if (random() < .6) p.body.avatar.play?.('look'); return 0 }
    if (p.chat <= 0) for (const q of people) if (q.state === 'walk' && q.chat <= 0 && q !== p && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 5.8 && Math.cos(q.heading - p.heading) < -.4 && !kerbAhead(p, 5) && !kerbAhead(q, 5)) {
      if (random() < .5 && p.body.who !== q.body.who) { meet(p, q, between(9, 26)); return 0 }
      p.chat = q.chat = between(6, 15); break
    }
    return p.pace * slow
  }
  function hurryOff(p) {
    p.state = 'hurry'; p.clock = between(2.8, 5); p.hurry = between(3, 4.2); p.shaken = false
    if (p.threat) { const h = headingAt(p.loop, p.i, 1), k = (p.x - p.threat.x) * Math.sin(h) - (p.z - p.threat.z) * Math.cos(h); p.dir = k >= 0 ? 1 : -1 }
  }
  const kerbAhead = (p, n) => { for (let k = -1; k <= n; k++) if (p.loop.road[step(p.loop, p.i, k * p.dir)]) return true; return false }
  /** Stops at the edge of a road: the loop's own crossing, or now and then a link to the block opposite. */
  function atKerb(p, rushed) {
    const { loop, dir } = p, next = step(loop, p.i, dir * 2)
    let ux, uz, length, link = null
    if (loop.road[next] && !loop.road[p.i]) {
      const n = loop.left[dir > 0 ? 0 : 1][next], end = step(loop, next, n * dir)
      if (rushed) { p.dir = -dir; return false } // No time to wait for a gap.
      ux = loop.xs[end] - p.x; uz = loop.zs[end] - p.z
    } else {
      // They cut corners, so look a little ahead as well.
      const links = !rushed && !p.skip && (loop.links.get(p.i) || loop.links.get(step(loop, p.i, dir)) || loop.links.get(next))
      if (!links) return false
      p.skip = 3
      if (random() > .45) return false
      link = links[Math.floor(random() * links.length)]
      ux = link.to.xs[link.index] - p.x; uz = link.to.zs[link.index] - p.z
    }
    length = Math.hypot(ux, uz)
    if (length < 1) return false
    p.crossing = { ux: ux / length, uz: uz / length, length }
    p.link = link; p.state = 'wait'; p.wait = 0; p.clock = between(.35, 1); p.face = Math.atan2(ux, -uz)
    return true
  }

  // ---- bodies
  function touchCars(p, dt) {
    let touching = false
    for (const car of cars) {
      const { b } = car
      if (Math.abs(b.x - p.x) > b.hl + 2 || Math.abs(b.z - p.z) > b.hl + 2 || p.y > b.y + (b.height || 1.4) || p.y + 1.7 < b.y) continue
      box.x = b.x; box.z = b.z; box.hx = b.hw; box.hz = b.hl; box.cos = Math.cos(b.heading); box.sin = Math.sin(b.heading)
      if (!colliders.circleHit(box, p.x, p.z, RADIUS, contact)) continue
      touching = true
      p.x += contact.nx * contact.depth; p.z += contact.nz * contact.depth
      const push = (b.vx || 0) * contact.nx + (b.vz || 0) * contact.nz
      if (car.speed < 1.5 || push < .7) continue
      // Shoved: mostly sideways, off the car's path, and a little along with it.
      if (p.state !== 'stumble') {
        if (p.mate) part(p, .3)
        miss = (p.z - b.z) * car.fx - (p.x - b.x) * car.fz
        p.side = chooseSide(p, car); p.state = 'stumble'; p.lean = 1; p.link = null
      }
      const aside = 3.6 + Math.min(2.6, car.speed * .13), along = Math.min(4, car.speed * .3)
      p.clock = 1; p.threat = b
      p.vx = -car.fz * p.side * aside + car.fx * along; p.vz = car.fx * p.side * aside + car.fz * along
    }
    // Pinned between a car and a wall: slip out to the nearest open spot.
    const walled = colliders.pushCircle(p, RADIUS)
    p.squeezed = touching && walled ? p.squeezed + dt : 0
    if (p.squeezed > .12) for (let k = 0; k < 24; k++) {
      const r = 1.2 + Math.floor(k / 8) * 1.1, a = k * Math.PI / 4; spot.x = p.x + Math.sin(a) * r; spot.z = p.z + Math.cos(a) * r; spot.y = p.y
      if (colliders.pushCircle(spot, RADIUS) || cars.some(({ b }) => { box.x = b.x; box.z = b.z; box.hx = b.hw; box.hz = b.hl; box.cos = Math.cos(b.heading); box.sin = Math.sin(b.heading); return colliders.circleHit(box, spot.x, spot.z, RADIUS, contact) })) continue
      p.x = spot.x; p.z = spot.z; p.squeezed = 0; break
    }
  }
  function keepApart(player) {
    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      for (let j = i + 1; j < people.length; j++) {
        const q = people[j], dx = q.x - p.x, dz = q.z - p.z
        if (Math.abs(dx) > PERSONAL || Math.abs(dz) > PERSONAL) continue
        const d = Math.hypot(dx, dz)
        if (d >= PERSONAL) continue
        // Whoever stands still gives way least.
        const nx = d > .01 ? dx / d : 1, nz = d > .01 ? dz / d : 0, gap = PERSONAL - d, share = p.speed < .2 === q.speed < .2 ? .5 : p.speed < .2 ? .15 : .85
        p.x -= nx * gap * share; p.z -= nz * gap * share; q.x += nx * gap * (1 - share); q.z += nz * gap * (1 - share)
      }
      if (player.mode === 'foot') {
        const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz)
        if (d < PERSONAL && Math.abs(player.y - p.y) < 2) { const k = (PERSONAL - d) / (d || 1); p.x += d ? dx * k : PERSONAL; p.z += dz * k }
      }
    }
  }
  function move(p, dt, player, late) {
    if (late) { if (p.state !== 'stumble') sense(p, late); p.want = decide(p, late, player); p.course = aim.heading }
    if (p.state === 'stumble') {
      const ease = Math.exp(-1.7 * dt)
      p.vx *= ease; p.vz *= ease
      p.course = Math.atan2(p.vx, -p.vz)
    } else {
      const speed = p.want, bend = Math.abs(wrapAngle(p.course - p.heading)), go = BUSY[p.state] ? speed : speed * (bend > 1.2 ? .15 : bend > .6 ? .6 : 1)
      const h = BUSY[p.state] ? p.course : p.heading, blend = 1 - Math.exp(-(BUSY[p.state] ? 13 : speed ? 5 : 9) * dt)
      p.vx += (Math.sin(h) * go - p.vx) * blend; p.vz += (-Math.cos(h) * go - p.vz) * blend
    }
    const quick = BUSY[p.state] || p.state === 'hurry' ? 11 : 3.6, turn = clamp(wrapAngle(p.course - p.heading), -quick * dt, quick * dt)
    p.heading = wrapAngle(p.heading + turn); p.turning += (turn / dt - p.turning) * Math.min(1, dt * 10)
    p.fromX = p.x; p.fromZ = p.z
    p.x += p.vx * dt; p.z += p.vz * dt
  }
  function settle(p, dt, late) {
    if (late) {
      touchCars(p, late)
      p.floor = map.groundAt(p.x, p.z, ground).y
    } else colliders.pushCircle(p, RADIUS)
    p.y += (p.floor - p.y) * (Math.abs(p.floor - p.y) > 1.2 ? 1 : 1 - Math.exp(-14 * dt))
    const real = Math.min(RUN + 1, Math.hypot(p.x - p.fromX, p.z - p.fromZ) / dt)
    p.speed += (real - p.speed) * Math.min(1, dt * 12)
    // Walking against something: turn back.
    if ((p.state === 'walk' || p.state === 'hurry') && p.want > .5 && real < p.want * .3) {
      if ((p.stuck += dt) > 1.6) { p.stuck = 0; p.dir = -p.dir; p.skip = 6; p.reversed++ }
    } else p.stuck = Math.max(0, p.stuck - dt)
    p.lean = Math.max(0, p.lean - dt * 1.05)
  }
  function show(p, dt) {
    const { avatar, meshes } = p.body, d = Math.hypot(p.x - eye.x, p.z - eye.z), { object } = avatar, visible = d < HIDE
    if (object.visible !== visible) object.visible = visible
    if (!visible) return
    object.position.set(p.x, p.y, p.z)
    // Caught off balance: tips forward the way they were shoved, then finds their feet.
    const tip = p.lean * p.lean * (.34 + .2 * Math.sin(p.lean * 13))
    object.rotation.set(-tip, -p.heading, p.lean * .16 * Math.sin(p.lean * 11), 'YXZ')
    const shadow = d < 48
    if (shadow !== p.body.shadow) { p.body.shadow = shadow; for (const mesh of meshes) mesh.castShadow = shadow }
    // Far away or off screen, a few poses a second are enough.
    const behind = d > 14 && ((p.x - eye.x) * eye.fx + (p.z - eye.z) * eye.fz) / d < eye.cos, every = behind ? .1 : d < 32 ? 0 : d < 70 ? 1 / 32 : d < 105 ? 1 / 16 : .09
    p.frame += dt
    if (p.frame < every) return
    avatar.setMotion(p.speed < .06 ? 0 : p.speed, { turning: p.turning })
    avatar.update(p.frame)
    p.wave = clamp(p.wave + (p.state === 'greet' ? 2.4 : -3) * p.frame, 0, 1); p.sway += p.frame * 7.5; p.frame = 0
    if (p.wave > 0) (p.body.arm ??= createPose(object))('wave', p.wave * p.wave * (3 - 2 * p.wave), .42 * Math.sin(p.sway))
  }

  function update(dt, player, camera, vehicles = []) {
    dt = Math.min(dt, .1)
    if (!(dt > 0)) return
    readCamera(camera); watch(vehicles, player); reach = player.speed > 8 ? FAR : STROLL
    for (let i = people.length - 1; i >= 0; i--) {
      const p = people[i], d = Math.hypot(p.x - player.x, p.z - player.z)
      if (d > RECYCLE || (p.reversed > 3 || d > reach + 20) && !inSight(p.x, p.z, p.y)) dismiss(p)
    }
    waiting -= dt
    if (waiting <= 0) {
      waiting = .05
      for (const zone of zones) if (Math.hypot(player.x - zone.x, player.z - zone.z) < zone.r + FAR && population(zone) < wanted(zone)) for (let k = 0, n = people.length; k < 4 && people.length === n; k++) populate(zone, player)
    }
    for (const p of people) {
      // Near the player or a moving car they think every frame; elsewhere ten times a second.
      p.think += dt; p.late = p.think > .1 || Math.hypot(p.x - player.x, p.z - player.z) < 60 || carNear(p) ? p.think : 0
      if (p.late) p.think = 0
      move(p, dt, player, p.late)
    }
    keepApart(player)
    for (const p of people) { settle(p, dt, p.late); show(p, dt) }
  }

  function trim(zone) { while (population(zone) > wanted(zone)) dismiss(people.reduce((far, p) => p.zone === zone && (!far || Math.hypot(p.x - eye.x, p.z - eye.z) > Math.hypot(far.x - eye.x, far.z - eye.z)) ? p : far, null)) }
  return {
    people, zones, update,
    setQuality(q) { level = q; zones.forEach(trim) },
    reset() { while (people.length) dismiss(people[people.length - 1]); waiting = 0 },
    destroy() {
      while (people.length) dismiss(people[people.length - 1])
      for (const { avatar } of free) { avatar.object.removeFromParent?.(); avatar.dispose() }
      free.length = 0; made = 0
    },
  }
}
