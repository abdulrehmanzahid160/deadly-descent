// The moving part of the security: soldiers at the posts and on patrol, barriers that open in time, and searchlights at night.
// One small pool of soldiers serves the whole country: they are always at the posts nearest to the player.
import * as THREE from 'three'
import { BAR, TOWER } from '../buildings/security.js'
import { clamp, wrapAngle } from '../core/noise.js'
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
  post.walking = u < leg; post.heading = h; post.x = ax + (bx - ax) * k + Math.cos(h) * side * .42; post.z = az + (bz - az) * k + Math.sin(h) * side * .42; post.y = map.heightAt(post.x, post.z)
  return post
}
/** Does somebody want to pass here? A car is let through long before it arrives. body needs x, z, vx, vz. */
export function wants(gate, body) {
  const dx = body.x - gate.x, dz = body.z - gate.z, s = Math.sin(gate.heading), c = Math.cos(gate.heading), along = dx * s - dz * c, across = Math.abs(dx * c + dz * s); if (across > gate.width / 2 + 7 + Math.abs(along) * .5) return false
  const speed = (body.vx || 0) * s - (body.vz || 0) * c, closing = -speed * Math.sign(along)
  return Math.abs(along) < 10 + Math.max(0, closing) * 2.6
}

/** people: from loadPeople(). make(people): one soldier (tests use a dummy). */
export function createSecurity({ scene, map, people, make = createSoldier }) {
  const root = new THREE.Group(), { posts, ways } = planPosts(map), state = { level: 2, count: 0 }, pool = [], eye = new THREE.Vector3(), look = new THREE.Vector3(), to = new THREE.Vector3()
  let last = null, tick = 0, time = 0, frame = 0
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
      const d = Math.hypot(player.x - gate.x, player.z - gate.z); gate.group.visible = d < 420; if (d > 420) continue
      gate.hold -= dt
      if (player.body ? wants(gate, player.body) : d < gate.width / 2 + 1 && Math.abs((player.x - gate.x) * Math.sin(gate.heading) - (player.z - gate.z) * Math.cos(gate.heading)) < 2.4) gate.hold = 1.6
      else for (const body of bodies) if (Math.abs(body.x - gate.x) < 90 && Math.abs(body.z - gate.z) < 90 && Math.abs((body.y ?? gate.y) - gate.y) < 6 && wants(gate, body)) { gate.hold = 1.6; break }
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
  const unseen = (x, y, z, d) => d > CLOSE || to.set(x - eye.x, y + 1 - eye.y, z - eye.z).dot(look) < Math.max(-1.5, to.length() * .15)
  function leave(man) { man.post.man = null; man.post = null; man.soldier.object.visible = false }
  function take(man, post) { Object.assign(man, { post, x: post.x, z: post.z, y: post.y, heading: post.heading, greeted: false, dx: 0, dz: 0, wait: 0 }); post.man = man; man.soldier.state.saluting = man.soldier.state.up = 0; man.soldier.avatar.stop(); pose(man) }
  function pose(man) { const { object } = man.soldier; object.position.set(man.x, man.y, man.z); object.rotation.set(0, -man.heading, 0) }
  /** sudden: the player has just appeared somewhere, so everybody may be placed at once. */
  function assign(player, sudden) {
    const { count } = LEVELS[state.level]
    for (const post of posts) { if (post.way && Math.abs(post.x - player.x) < 700 && Math.abs(post.z - player.z) < 700) walk(post, map); post.d = Math.hypot(post.x - player.x, post.z - player.z) }
    const near = posts.filter(post => post.rank <= state.level && post.d < REACH).sort((a, b) => a.d - b.d), wanted = new Set(near.slice(0, count))
    for (const man of pool) if (man.post && !wanted.has(man.post) && (sudden || unseen(man.x, man.y, man.z, man.post.d))) leave(man)
    for (const post of wanted) if (!post.man && (sudden || unseen(post.x, post.y, post.z, post.d))) { const man = pool.find(item => !item.post); if (!man) break; take(man, post) }
    state.count = pool.filter(man => man.post).length
  }
  /** A soldier steps aside for the player and for a car. */
  function aside(man, dt, player) {
    const { body } = player, hw = body ? body.hw + .75 : .75, hl = body ? body.hl + .9 : .75, h = body ? body.heading : 0, c = Math.cos(h), s = Math.sin(h), dx = man.x - player.x, dz = man.z - player.z, across = dx * c + dz * s, along = -dx * s + dz * c
    if (Math.abs(across) < hw && Math.abs(along) < hl && Math.abs(man.y - player.y) < 2.5) { const push = (hw - Math.abs(across)) * (across < 0 ? -1 : 1); man.dx += c * push; man.dz += s * push } else { const k = Math.exp(-.9 * dt); man.dx *= k; man.dz *= k }
  }
  function drill(man, dt, player, step) {
    const { post, soldier } = man, d = Math.hypot(player.x - man.x, player.z - man.z), close = d < 13 && Math.abs(player.y - man.y) < 4, slow = !player.body || player.speed < 9
    if (post.way) walk(post, map)
    if (d < 25 && post.kind !== 'tower') aside(man, dt, player); const x0 = man.x, z0 = man.z
    const k = 1 - Math.exp(-(post.way ? 9 : 5) * dt); man.x += (post.x + man.dx - man.x) * k; man.z += (post.z + man.dz - man.z) * k; man.y = post.y
    const greet = d < (player.body ? 8 : 5.4) && close && slow; if (greet && !man.greeted) { man.greeted = true; soldier.salute() } else if (d > 11) man.greeted = false
    const pause = soldier.state.saluting > 0, walking = post.way && post.walking && !post.way.held
    let aim = post.heading; if (post.kind === 'tower') aim += Math.sin(time * .22 + post.x) * 1.1; else if (close && !walking || pause) aim = Math.atan2(player.x - man.x, man.z - player.z)
    const turn = clamp(wrapAngle(aim - man.heading), -2.6 * dt, 2.6 * dt); man.heading = wrapAngle(man.heading + turn)
    pose(man); man.wait += dt; if (!step) return
    const speed = walking ? PACE : Math.min(1.5, Math.hypot(man.x - x0, man.z - z0) / Math.max(dt, .001)); soldier.avatar.setMotion(speed > .15 ? speed : 0, { turning: turn / Math.max(dt, .001) }); soldier.update(Math.min(.1, man.wait)); man.wait = 0
  }

  while (pool.length < LEVELS.at(-1).count) { const soldier = make(people); if (!soldier) break; soldier.object.visible = false; root.add(soldier.object); pool.push({ soldier, post: null }) }
  return {
    state, posts, gates, pool,
    setLevel(level) { state.level = clamp(Math.round(level) || 0, 0, LEVELS.length - 1); last = null },
    /** bodies: every vehicle that a barrier may have to open for. */
    update(dt, player, camera, bodies = [], night = 0) {
      time += dt; frame++; camera.getWorldPosition(eye); camera.getWorldDirection(look)
      const sudden = !last || Math.hypot(player.x - last.x, player.z - last.z) > 40 + player.speed * dt * 2; last = { x: player.x, z: player.z }
      for (const way of ways) { way.held = false; for (const post of posts) if (post.way === way && post.man && Math.hypot(player.x - post.man.x, player.z - post.man.z) < (player.body ? player.body.hl + 1.6 : 2)) way.held = true; if (!way.held) way.clock += dt }
      if (sudden || (tick -= dt) <= 0) { tick = .25; assign(player, sudden) }
      pool.forEach((man, i) => {
        if (!man.post) return
        const d = Math.hypot(eye.x - man.x, eye.y - man.y, eye.z - man.z), every = d < 30 ? 1 : d < CLOSE ? 2 : 4; man.soldier.object.visible = d < REACH + 20; man.soldier.shadow(d < 45)
        drill(man, dt, player, sudden || (frame + i) % every === 0)
      })
      moveGates(dt, player, bodies); sweep(night, eye.x, eye.z)
    },
    destroy() {
      for (const { soldier } of pool) soldier.avatar.dispose(); for (const gate of gates) gate.row?.dispose(); scene.remove(root); disposeSoldiers()
      for (const item of [unit, weight, stake, striped, beamGeometry, spotGeometry, beamMaterial, spotMaterial, lampGeometry]) item.dispose()
    },
  }
}
