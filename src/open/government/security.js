// The moving part of the security: soldiers at the posts and on patrol, barriers that open in time, and searchlights at night.
// One small pool of soldiers serves the whole country: they are always at the posts nearest to the player.
import * as THREE from 'three'
import { BAR, TOWER } from '../buildings/security.js'
import { clamp, wrapAngle } from '../core/noise.js'
import { RADIUS } from '../walker.js'
import { SITES } from './security-sites.js'
import { boxes, createSoldier, disposeSoldiers } from './soldiers.js'

export const LEVELS = [{ name: 'Normal', count: 8 }, { name: 'High', count: 12 }, { name: 'Highest', count: 16 }]
const REACH = 230, CLOSE = 90, PACE = 1.25, REST = 4, OPEN = 1.42 // Metres, metres, m/s, seconds at the end of a patrol, angle of an open bar.

/** Every place a soldier may have. rank: the level from which it is manned. at(out): where it is now. */
export function planPosts(map, sites = SITES) {
  const posts = [], ways = []
  for (const site of sites) {
    site.posts.forEach((p, i) => posts.push({ site: site.id, kind: p.kind, rank: i < 2 ? 0 : i % 3, x: p.x, y: map.heightAt(p.x, p.z), z: p.z, heading: p.heading, way: null }))
    site.towers.forEach((p, i) => posts.push({ site: site.id, kind: 'tower', rank: i ? 1 : 0, x: p.x, y: map.heightAt(p.x, p.z) + TOWER.floor, z: p.z, heading: p.heading, way: null }))
    site.patrols.forEach((points, k) => {
      const lengths = [0]; for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
      const way = { points, lengths, total: lengths.at(-1), clock: k * 17, loop: Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < .5 }; ways.push(way)
      for (const side of [-1, 1]) posts.push({ site: site.id, kind: 'patrol', rank: k ? 1 : 0, x: points[0][0], y: 0, z: points[0][1], heading: 0, way, side, walking: true })
    })
  }
  return { posts, ways }
}
/** Moves a walking post to where its patrol is. Two walk side by side; at the end they rest, turn round and come back. */
export function walk(post, map) {
  const { way, side } = post, leg = way.total / PACE, t = way.loop ? way.clock % leg : way.clock % (2 * (leg + REST)), back = !way.loop && t > leg + REST, u = back ? t - leg - REST : t
  const s = clamp(u * PACE, 0, way.total), at = back ? way.total - s : s
  let i = 1; while (i < way.lengths.length - 1 && way.lengths[i] < at) i++
  const [ax, az] = way.points[i - 1], [bx, bz] = way.points[i], l = way.lengths[i] - way.lengths[i - 1], k = (at - way.lengths[i - 1]) / l, h = Math.atan2(bx - ax, az - bz) + (back ? Math.PI : 0)
  const edge = side * (back ? -.42 : .42)
  post.walking = u < leg; post.heading = h; post.x = ax + (bx - ax) * k + Math.cos(h) * edge; post.z = az + (bz - az) * k + Math.sin(h) * edge; post.y = map.heightAt(post.x, post.z)
  return post
}
/** Does somebody want to pass here? A car is let through long before it arrives. body needs x, z, vx, vz. */
export function wants(gate, body) {
  if (Math.abs((body.y ?? gate.y) - gate.y) > 3) return false
  const dx = body.x - gate.x, dz = body.z - gate.z, s = Math.sin(gate.heading), c = Math.cos(gate.heading), along = dx * s - dz * c, across = dx * c + dz * s
  const turn = (body.heading ?? gate.heading) - gate.heading, a = Math.abs(Math.cos(turn)), b = Math.abs(Math.sin(turn))
  const length = (body.hl ?? 2.5) * a + (body.hw ?? 1) * b, width = (body.hw ?? 1) * a + (body.hl ?? 2.5) * b
  if (Math.abs(along) <= length + .75 && Math.abs(across) < gate.width / 2 + width) return true
  const speed = (body.vx || 0) * s - (body.vz || 0) * c, closing = -speed * Math.sign(along)
  if (closing < .15) return false
  const arrival = Math.max(0, (Math.abs(along) - length) / closing), lateral = (body.vx || 0) * c + (body.vz || 0) * s
  return arrival < 2.4 && Math.min(Math.abs(across + arrival * lateral), Math.abs(across) - Math.abs(along) * .22) < gate.width / 2 + width + 1.4
}

/** people: from loadPeople(). make(people): one soldier (tests use a dummy). */
export function createSecurity({ scene, map, colliders, people, make = createSoldier }) {
  const root = new THREE.Group(), { posts, ways } = planPosts(map), state = { level: 2, count: 0 }, pool = [], eye = new THREE.Vector3()
  const view = new THREE.Frustum(), projection = new THREE.Matrix4(), figure = new THREE.Sphere(new THREE.Vector3(), 1.25), direction = new THREE.Vector3(), to = new THREE.Vector3()
  const ground = {}, hit = {}, box = { kind: 'box' }, nearby = []
  let started = false, tick = 0, time = 0, frame = 0
  root.name = 'security'; scene.add(root)

  // ---- barriers and bollards ----
  const striped = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }), unit = boxes(Array.from({ length: 10 }, (_, i) => [i % 2 ? 0xe9e6df : 0xb3261e, .1, .11, .06, .05 + i * .1, 0, 0])), weight = boxes([[0x2b3033, .5, .2, .16, -.32, 0, 0], [0x2b3033, .3, .08, .08, -.05, 0, 0]])
  const stake = boxes([[0x2c3134, .17, .74, .17, 0, .37, 0], [0xe9e6df, .176, .09, .176, 0, .56, 0], [0xb3261e, .176, .05, .176, 0, .68, 0]])
  const gates = SITES.flatMap(site => site.checkpoints).map(item => {
    const group = new THREE.Group(), y = map.heightAt(item.x, item.z), h = item.width / 2, gate = { ...item, y, group, open: 0, hold: 0, arms: [], row: null }; group.position.set(item.x, y, item.z); group.rotation.y = -item.heading; root.add(group)
    if (item.kind === 'bollards') {
      const n = Math.max(2, Math.round(item.width / 1.75)), row = new THREE.InstancedMesh(stake, striped, n + 1), m = new THREE.Matrix4(), c = Math.cos(item.heading), s = Math.sin(item.heading)
      for (let i = 0; i <= n; i++) { const x = -h + item.width * i / n; row.setMatrixAt(i, m.makeTranslation(x, map.heightAt(item.x + c * x, item.z + s * x) - y, 0)) }
      row.castShadow = row.receiveShadow = true; row.computeBoundingSphere(); group.add(row); gate.row = row
    } else for (const side of item.width > 8.6 ? [-1, 1] : [item.side || 1]) {
      const arm = new THREE.Group(), bar = new THREE.Mesh(unit, striped), back = new THREE.Mesh(weight, striped), length = (item.width > 8.6 ? h : item.width) + BAR.post - .08
      bar.scale.x = length; bar.castShadow = back.castShadow = true; arm.add(bar, back); arm.position.set(side * (h + BAR.post), map.heightAt(item.x + Math.cos(item.heading) * side * (h + BAR.post), item.z + Math.sin(item.heading) * side * (h + BAR.post)) - y + BAR.high, -.25); arm.rotation.order = 'YXZ'; arm.rotation.y = side > 0 ? Math.PI : 0; group.add(arm); gate.arms.push(arm)
    }
    return gate
  })
  function moveGates(dt, player, bodies) {
    for (const gate of gates) {
      const dx = player.x - gate.x, dz = player.z - gate.z, s = Math.sin(gate.heading), c = Math.cos(gate.heading)
      gate.hold -= dt
      if (player.body ? wants(gate, player.body) : Math.abs(dx * c + dz * s) < gate.width / 2 + .5 && Math.abs(dx * s - dz * c) < 7 && Math.abs(player.y - gate.y) < 2) gate.hold = 1.6
      else for (const body of bodies) if (wants(gate, body)) { gate.hold = 1.6; break }
      const before = gate.open; gate.open = clamp(gate.open + (gate.hold > 0 ? dt / .9 : -dt / 2), 0, 1); if (gate.open === before && gate.set) continue
      gate.set = true; const k = gate.open * gate.open * (3 - 2 * gate.open); for (const arm of gate.arms) arm.rotation.z = OPEN * k; if (gate.row) { gate.row.position.y = -.8 * k; gate.row.visible = k < .99 }
    }
  }

  // ---- searchlights ----
  const beamGeometry = new THREE.ConeGeometry(1, 1, 20, 6, true).translate(0, -.5, 0).rotateX(Math.PI / 2), spotGeometry = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  { // The beam starts at the lamp, points to -z and fades on its way. The spot fades towards its edge.
    const p = beamGeometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(Math.max(0, 1 - Math.abs(p.getZ(i))) ** 1.6, i * 3, i * 3 + 3); beamGeometry.setAttribute('color', new THREE.BufferAttribute(c, 3))
    const n = spotGeometry.attributes.position.count, e = new Float32Array(n * 3); e.fill(1, 0, 3); spotGeometry.setAttribute('color', new THREE.BufferAttribute(e, 3))
  }
  const shine = opacity => new THREE.MeshBasicMaterial({ color: 0xdfeaff, vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), beamMaterial = shine(.2), spotMaterial = shine(.35)
  const lampGeometry = boxes([[0x2a2f2c, .44, .44, .4, 0, 0, .1], [0x2a2f2c, .52, .06, .12, 0, -.28, .1], [0xf4f8ff, .36, .36, .02, 0, 0, -.11]])
  const lamps = SITES.flatMap(site => site.towers.map((tower, i) => {
    const y = map.heightAt(tower.x, tower.z) + TOWER.lamp, out = Math.atan2(tower.x - site.x, site.z - tower.z), head = new THREE.Group(), body = new THREE.Mesh(lampGeometry, striped), beam = new THREE.Mesh(beamGeometry, beamMaterial), spot = new THREE.Mesh(spotGeometry, spotMaterial)
    const h = tower.heading || 0; head.position.set(tower.x + Math.sin(h) * .95, y, tower.z - Math.cos(h) * .95); head.rotation.order = 'YXZ'; beam.scale.set(4.6, 4.6, 62); beam.position.z = -.15; beam.renderOrder = spot.renderOrder = 5; head.add(body, beam); root.add(head, spot); head.visible = spot.visible = false
    return { x: tower.x, y, z: tower.z, out, head, beam, spot, phase: i * 1.9 + tower.x }
  }))
  function sweep(night, eyeX, eyeZ) {
    const dark = night > .25; beamMaterial.opacity = .2 * night; spotMaterial.opacity = .32 * night
    for (const lamp of lamps) {
      const d = Math.hypot(eyeX - lamp.x, eyeZ - lamp.z); lamp.head.visible = d < (dark ? 900 : 250); lamp.beam.visible = dark; lamp.spot.visible = dark && d < 500; if (!lamp.head.visible) continue
      const yaw = lamp.out + Math.sin(time * .16 + lamp.phase) * 1.15, pitch = -.23 - .06 * Math.sin(time * .11 + lamp.phase * 2); lamp.head.rotation.set(pitch, -yaw, 0)
      if (!lamp.spot.visible) continue
      let far = 12, y = 0; for (; far < 70; far += 4) { y = map.heightAt(lamp.x + Math.sin(yaw) * far, lamp.z - Math.cos(yaw) * far); if (lamp.y + Math.tan(pitch) * far <= y) break }
      lamp.spot.position.set(lamp.x + Math.sin(yaw) * far, y + .16, lamp.z - Math.cos(yaw) * far); lamp.spot.rotation.y = -yaw; lamp.spot.scale.set(3.4, 1, 7)
    }
  }

  // ---- soldiers ----
  function unseen(x, y, z) {
    figure.center.set(x, y + .9, z)
    to.subVectors(figure.center, eye)
    return to.lengthSq() > (CLOSE + figure.radius) ** 2 || !view.intersectsSphere(figure) && to.dot(direction) < to.length() * .42
  }
  function clear(x, y, z, horizon = 0, foot = null) {
    let blocked = false
    colliders.query(x, z, RADIUS, shape => {
      blocked = shape.minY < y + 1.8 && shape.maxY > y + .04 && colliders.circleHit(shape, x, z, RADIUS, hit)
      return blocked
    })
    if (blocked || foot && Math.abs(foot.y - y) < 1.6 && (foot.x - x) ** 2 + (foot.z - z) ** 2 < .72 ** 2) return false
    for (const body of nearby) {
      const { hx, hz, cos, sin } = body
      if (body.y + body.height <= y || body.y >= y + 1.8) continue
      box.x = body.x + body.vx * horizon / 2; box.z = body.z + body.vz * horizon / 2
      box.cos = cos; box.sin = sin
      box.hx = hx + Math.abs(body.vx * cos + body.vz * sin) * horizon / 2
      box.hz = hz + Math.abs(-body.vx * sin + body.vz * cos) * horizon / 2
      if (Math.abs(box.x - x) <= box.hx + box.hz + RADIUS && Math.abs(box.z - z) <= box.hx + box.hz + RADIUS && colliders.circleHit(box, x, z, RADIUS, hit)) return false
    }
    return true
  }
  function freeGround(x, z, horizon, foot) {
    map.groundAt(x, z, ground)
    return ground.surface !== 'water' && clear(x, ground.y, z, horizon, foot)
  }
  function leave(man) { man.post.man = null; man.post = null; man.soldier.object.visible = false }
  function take(man, post) { Object.assign(man, { post, x: post.x, z: post.z, y: post.y, heading: post.heading, greeted: false, wait: 0 }); post.man = man; man.soldier.state.saluting = man.soldier.state.up = 0; man.soldier.avatar.stop(); pose(man) }
  function pose(man) { const { object } = man.soldier; object.position.set(man.x, man.y, man.z); object.rotation.set(0, -man.heading, 0) }
  function assign(player) {
    const { count } = LEVELS[state.level]
    for (const post of posts) { if (post.way && Math.abs(post.x - player.x) < 700 && Math.abs(post.z - player.z) < 700) walk(post, map); post.d = Math.hypot(post.x - player.x, post.z - player.z) }
    const near = posts.filter(post => post.rank <= state.level && post.d < REACH).sort((a, b) => a.d - b.d)
    const wanted = new Set(near.filter(post => post.man || clear(post.x, post.y, post.z, .35, !player.body && player)).slice(0, count))
    for (const man of pool) if (man.post && !wanted.has(man.post) && unseen(man.x, man.y, man.z)) leave(man)
    let assigned = pool.filter(man => man.post).length
    for (const post of wanted) if (assigned < count && !post.man && (!started || unseen(post.x, post.y, post.z))) {
      const man = pool.find(item => !item.post); if (!man) break
      take(man, post); assigned++
    }
    state.count = assigned
  }
  /** Step away from a vehicle's path while keeping both feet on clear ground. */
  function move(man, dt, foot) {
    const { post } = man, k = 1 - Math.exp(-(post.way ? 9 : 5) * dt)
    let x = man.x + (post.x - man.x) * k, z = man.z + (post.z - man.z) * k
    if (!freeGround(x, z, .35, foot)) {
      const safe = freeGround(man.x, man.z, 0, null), hurry = !safe || !freeGround(man.x, man.z, .35, foot)
      x = man.x; z = man.z
      if (hurry) search: for (let r = .6; r <= (safe ? 4 : 36); r += r < 4 ? .6 : 2) for (let i = 0; i < 8; i++) {
        const a = man.heading + i * Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a), px = x + dx * r, pz = z + dz * r
        if (!freeGround(px, pz, safe ? .35 : 0, foot)) continue
        const step = safe ? Math.min(r, dt * 3.2) : r
        if (!freeGround(x + dx * step, z + dz * step, 0, null)) continue
        x += dx * step; z += dz * step; break search
      }
    }
    man.x = x; man.z = z; man.y = map.heightAt(x, z)
  }
  function drill(man, dt, player, step) {
    const { post, soldier } = man, d = Math.hypot(player.x - man.x, player.z - man.z), close = d < 13 && Math.abs(player.y - man.y) < 4, slow = !player.body || player.speed < 9
    if (post.way) walk(post, map)
    const x0 = man.x, z0 = man.z
    if (post.kind !== 'tower') move(man, dt, player.body ? null : player)
    const greet = d < (player.body ? 8 : 5.4) && close && slow; if (greet && !man.greeted) { man.greeted = true; soldier.salute() } else if (d > 11) man.greeted = false
    const pause = soldier.state.saluting > 0, walking = post.way && post.walking && !post.way.held
    let aim = post.heading; if (post.kind === 'tower') aim += Math.sin(time * .22 + post.x) * 1.1; else if (close && !walking || pause) aim = Math.atan2(player.x - man.x, man.z - player.z)
    const turn = clamp(wrapAngle(aim - man.heading), -2.6 * dt, 2.6 * dt); man.heading = wrapAngle(man.heading + turn)
    pose(man); man.wait += dt; if (!step) return
    const speed = Math.min(1.7, Math.hypot(man.x - x0, man.z - z0) / Math.max(dt, .001)); soldier.avatar.setMotion(speed > .15 ? speed : 0, { turning: turn / Math.max(dt, .001) }); soldier.update(Math.min(.1, man.wait)); man.wait = 0
  }

  while (pool.length < LEVELS.at(-1).count) { const soldier = make(people); if (!soldier) break; soldier.object.visible = false; root.add(soldier.object); pool.push({ soldier, post: null }) }
  return {
    state, posts, gates, pool,
    setLevel(level) { state.level = clamp(Math.round(level) || 0, 0, LEVELS.length - 1); tick = 0 },
    /** bodies: every vehicle that a barrier may have to open for. */
    update(dt, player, camera, bodies = [], night = 0) {
      time += dt; frame++; camera.getWorldPosition(eye)
      nearby.length = 0
      for (const body of bodies.includes(player.body) || !player.body ? bodies : [...bodies, player.body]) {
        if (Math.abs(body.x - player.x) > REACH + 60 || Math.abs(body.z - player.z) > REACH + 60 || body.hw == null || body.hl == null) continue
        nearby.push({ x: body.x, z: body.z, y: body.y ?? map.heightAt(body.x, body.z), height: body.height ?? 2, hx: body.hw, hz: body.hl, cos: Math.cos(body.heading), sin: Math.sin(body.heading), vx: body.vx || 0, vz: body.vz || 0 })
      }
      for (const way of ways) { way.held = false; for (const post of posts) if (post.way === way && post.man && Math.hypot(player.x - post.man.x, player.z - post.man.z) < (player.body ? player.body.hl + 1.6 : 2)) way.held = true; if (!way.held) way.clock += dt }
      if ((tick -= dt) <= 0) { tick = .25; camera.getWorldDirection(direction); view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); assign(player) }
      pool.forEach((man, i) => {
        if (!man.post) return
        const d = Math.hypot(eye.x - man.x, eye.y - man.y, eye.z - man.z), every = d < 30 ? 1 : d < CLOSE ? 2 : 4; man.soldier.object.visible = d < REACH + 20; man.soldier.shadow(d < 45)
        drill(man, dt, player, !started || (frame + i) % every === 0)
      })
      started = true; moveGates(dt, player, bodies); sweep(night, eye.x, eye.z)
    },
    destroy() {
      for (const { soldier } of pool) soldier.avatar.dispose(); for (const gate of gates) gate.row?.dispose(); scene.remove(root); disposeSoldiers()
      for (const item of [unit, weight, stake, striped, beamGeometry, spotGeometry, beamMaterial, spotMaterial, lampGeometry]) item.dispose()
    },
  }
}
