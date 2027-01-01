// State occasions on the square in Whitecrown: a speech from the steps, fireworks over the government house, and a flypast.
import * as THREE from 'three'
import { LAUNCHER_MUZZLE } from '../buildings/battery.js'
import { GUN_MUZZLE } from '../buildings/security.js'
import { CAPITAL } from '../core/mapData.js'
import { clamp, lerp, smoothstep } from '../core/noise.js'
import { EVENTS, SPEECHES } from './country.js'
import { createPosts } from './crew.js'
import { gunsOf, launchPoints } from './security-sites.js'
import { BLUE, GOLD, GREEN, RED, VIOLET, WHITE } from './sparks.js'

const LINE = 4.6, HOUSE_Z = -1755, X = CAPITAL.house.x, FLY = 158, REST = 540

function flagOf(i) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); ['#1d3a6e', '#f4f1e8', '#c89b3c'].forEach((color, k) => { g.fillStyle = color; g.fillRect(k * 32, 0, 32, 64) }); g.fillStyle = '#c89b3c'; g.beginPath(); g.arc(48, 32, 9, 0, 7); g.fill()
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  const cloth = new THREE.MeshStandardMaterial({ map, roughness: .85, side: THREE.DoubleSide }), wood = new THREE.MeshStandardMaterial({ color: 0xcaa878 }), plane = new THREE.PlaneGeometry(.52, .34, 8, 1), pole = new THREE.CylinderGeometry(.011, .013, 1.05, 6)
  { const p = plane.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 13) * .035); plane.computeVertexNormals() }
  return () => { const group = new THREE.Group(), flag = new THREE.Mesh(plane, cloth), stick = new THREE.Mesh(pole, wood); flag.position.set(.27, .86, 0); stick.position.y = .52; flag.castShadow = true; group.add(flag, stick); group.position.set(i++ % 2 ? .3 : -.3, .98, -.24); return group }
}

function createPodium() {
  const group = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x3d2414, roughness: .45 }), navy = new THREE.MeshStandardMaterial({ color: 0x1d3a6e, roughness: .6 }), gold = new THREE.MeshStandardMaterial({ color: 0xc89b3c, metalness: .85, roughness: .32 }), dark = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: .5 })
  const box = (m, sx, sy, sz, x, y, z, turn = 0) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); mesh.position.set(x, y, z); mesh.rotation.x = turn; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh }
  box(wood, .92, .08, .62, 0, .04, 0); box(wood, .78, 1, .46, 0, .56, 0); box(navy, .62, .8, .02, 0, .58, -.235); box(wood, .96, .05, .6, 0, 1.1, 0, .2); box(gold, .98, .03, .02, 0, 1.03, -.31)
  const sun = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .02, 24), gold); sun.rotation.x = Math.PI / 2; sun.position.set(0, .66, -.25); group.add(sun); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, ray = box(gold, .022, .09, .012, Math.cos(a) * .2, .66 + Math.sin(a) * .2, -.25); ray.rotation.z = a - Math.PI / 2 }
  for (const x of [-.13, 0, .13]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .3, 6), dark); arm.position.set(x, 1.24, -.1); arm.rotation.x = .5; const head = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .06, 4, 10), dark); head.position.set(x, 1.38, -.02); head.rotation.x = .9; group.add(arm, head) }
  group.position.set(X, 0, HOUSE_Z + .5); group.rotation.y = Math.PI; group.visible = false
  return group
}

/** host: { hours(), setHours(h), act(name | null), toast(text), look(yaw, pitch) }. makeJet() gives a fighter that is only shown. */
export function createEvents({ scene, map, people, walker, sparks, audio, country, host, makeJet }) {
  const state = { id: null, t: 0, topic: null, watching: false, line: -1 }, last = {}, base = map.pads.capital.y, eye = new THREE.Vector3(), aim = new THREE.Vector3(), shot = { eye, aim, fov: 45 }
  const podium = createPodium(); podium.position.y = base + 1.4; scene.add(podium)
  const flag = flagOf(0), spots = Array.from({ length: 30 }, (_, i) => {
    const row = Math.floor(i / 10), x = X - 11.2 + (i % 10) * 2.35 + (row % 2) * 1.2 + Math.sin(i * 7.3) * .4, z = -1746 + row * 1.9 + Math.cos(i * 5.1) * .4
    return { x, z, y: map.heightAt(x, z), heading: Math.sin(i * 3.1) * .22, make: () => people.createCivilian(3 + i), still: true, extra: i % 3 === 2 ? null : flag() }
  })
  const crowd = createPosts({ scene, spots, reach: 420 }), flags = spots.map(spot => spot.extra).filter(Boolean)
  let jets = null, loading = null, time = 0, next = 0, show = [], lead = null, finished = false

  const face = heading => spots.forEach((spot, i) => { spot.heading = heading + Math.sin(i * 3.1) * .22 })
  function place(x, z, heading, y = base + 1) { walker.place(x, z, heading, y); host.look(heading, heading ? -.1 : -.24) }
  function hire() { return loading ||= Promise.all(Array.from({ length: 5 }, makeJet)).then(list => { jets = list; for (const jet of jets) { jet.model.visible = false; jet.model.traverse(node => { node.castShadow = false }); jet.gearDown = 0; jet.onGround = false; jet.engine = 1; scene.add(jet.model) } }).catch(() => { loading = null }) }
  /** Called when the player has just come out of the government house. */
  function begin(id, topic = null) {
    stop(); Object.assign(state, { id, topic, t: 0, watching: true, line: -1 }); next = 0; finished = false; crowd.show(true); face(0)
    if (id === 'speech') { place(X, HOUSE_Z - .55, Math.PI, base + 2.4); podium.visible = true; host.act('talk') } else {
      country.change({ money: -EVENTS[id].cost }); const since = time - (last[id] ?? -1e9), gain = Math.round(EVENTS[id].mood * clamp(since / REST, 0, 1)); state.gain = gain; last[id] = time
      if (id === 'fireworks') { host.setHours(20.7); place(X + 1.5, -1712, 0); show = programme() } else { const h = host.hours(); if (h < 7.5 || h > 17) host.setHours(15.2); place(X + 5, -1737, Math.PI); face(Math.PI); hire() }
    }
  }
  function outcome() {
    if (finished) return
    finished = true
    if (state.id === 'speech') {
      const { mood, tension, name } = SPEECHES[state.topic], since = time - (last.speech ?? -1e9), k = clamp(since / REST, .15, 1); last.speech = time
      if (state.topic === 'taxes') for (const id of Object.keys(country.state.taxes)) country.setTax(id, country.state.taxes[id] - 5)
      country.change({ mood: Math.round(mood * k), tension: tension ? Math.round(tension * k) : 0 }); country.say(`Speech: ${name.toLowerCase()}`); host.toast(k < .6 ? 'They clapped, but they heard you only a while ago' : `The people loved it: mood +${Math.round(mood * k)}`)
    } else if (state.gain > 0) { country.change({ mood: state.gain }); country.say(`${EVENTS[state.id].name} in Whitecrown`); host.toast(`The people loved it: mood +${state.gain}`) }
  }
  function stop() {
    if (state.id) outcome()
    if (state.id === 'speech') { podium.visible = false; host.act(null) }
    state.id = null; state.watching = false; for (const jet of jets || []) jet.model.visible = false
  }
  /** F or Escape: first the camera goes back to the player, a speech ends at once. */
  function skip() { if (!state.watching) return false; if (state.id === 'speech') { crowd.show(false); stop() } else state.watching = false; return true }

  // ---- Fireworks ----
  function programme() {
    const list = [], r = Math.random, any = items => items[Math.floor(r() * items.length)], at = (t, x, height, look) => list.push({ t, x: X + x, z: -1806 - r() * 22, height, look }), nation = [BLUE, GOLD, WHITE], all = [...nation, RED, GREEN, VIOLET]
    for (let i = 0; i < 5; i++) at(.4 + i * .3, (i - 2) * 26, 88, { kind: 'ball', size: 34, color: nation[i % 3] })
    for (let t = 4; t < 26; t += 1.05 + r() * .7) at(t, (r() - .5) * 150, 90 + r() * 55, { kind: any(['ball', 'ball', 'ring', 'crackle']), size: 38 + r() * 26, color: any(all), second: r() < .4 ? any(all) : null })
    for (let i = 0; i < 6; i++) at(27 + i * 1.1, (i % 2 ? 1 : -1) * (18 + i * 11), 125 + i * 5, { kind: 'willow', size: 58, color: GOLD })
    for (let t = 35; t < 50; t += .75 + r() * .5) at(t, (r() - .5) * 170, 85 + r() * 70, { kind: any(['ball', 'palm', 'ring', 'crackle', 'willow']), size: 42 + r() * 30, color: any(all), second: r() < .5 ? any(all) : null })
    for (let i = 0; i < 26; i++) at(51.5 + i * .27 + r() * .1, (i % 5 - 2) * 34 + (r() - .5) * 14, 75 + (i * 37 % 75), { kind: i % 4 === 3 ? 'crackle' : 'ball', size: 36 + r() * 26, color: any(nation), second: any(nation) })
    for (let i = 0; i < 5; i++) at(60.5, (i - 2) * 38, 135, { kind: 'willow', size: 78, color: GOLD })
    return list.sort((a, b) => a.t - b.t)
  }
  // ---- Flypast ----
  /** Where jet i is after s metres. The five come in low over the runway, pull up over the government house and fan out. */
  function path(i, s, out) {
    const side = [0, -1, 1, -2, 2][i], back = Math.abs(side) * 15, d = s - back, turn = -1668, R = 380, z0 = 980, y = base + 74 + Math.abs(side) * 2, run = z0 - turn, x = X + side * 15
    if (d < run) { out.set(x + Math.sin(d * .004 + i) * .6, lerp(y + 60, y, smoothstep(0, run * .7, d)), z0 - d); return out }
    const a = Math.min((d - run) / R, 1.46), more = Math.max(0, d - run - 1.46 * R), h = R * (1 - Math.cos(a)) + Math.sin(1.46) * more, open = Math.max(0, h - 60)
    return out.set(x + side * open * .34 + side * open * open * .00016, y + h, turn - R * Math.sin(a) - Math.cos(1.46) * more)
  }
  /** Two jets cross in front of the square, very low. */
  function cross(i, s, out) { const k = i ? -1 : 1; return out.set(X - k * (1500 - s), base + 40 + i * 7 + Math.max(0, s - 1650) ** 1.5 * .02, -1690 - i * 13 + k * Math.max(0, s - 1500) * .05) }
  const p = new THREE.Vector3(), q = new THREE.Vector3(), spill = [0, 0, 0, 0, 0], colors = [[.93, .93, .93], [.08, .2, .62], [.85, .56, .12], [.08, .2, .62], [.85, .56, .12]]
  function fly(dt) {
    if (!jets) { if (state.t > .5) state.t = .5; return }
    const second = state.t > 31, t = second ? state.t - 31 : state.t - .5, s = t * (second ? 190 : FLY); lead = null
    jets.forEach((jet, i) => {
      const on = second ? i < 2 && s < 3600 : s > Math.abs([0, -1, 1, -2, 2][i]) * 15 && s < 4600; jet.model.visible = on; if (!on) return
      const way = second ? cross : path; way(i, s, p); way(i, s + 4, q); const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, flat = Math.hypot(dx, dz)
      Object.assign(jet, { x: p.x, y: p.y, z: p.z, vx: dx / 4 * FLY, vy: dy / 4 * FLY, vz: dz / 4 * FLY, heading: Math.atan2(dx, -dz), pitch: Math.atan2(dy, flat), roll: second ? (i ? -1 : 1) * smoothstep(900, 1300, s) * (1 - smoothstep(1700, 2000, s)) * 1.5 : 0, altitude: p.y - base })
      jet.idle?.(dt); jet.setNight(0); jet.applyToModel(); if (!i) lead = { x: p.x, y: p.y, z: p.z }
      if (second || p.z < 520) for (spill[i] += dt * 62; spill[i] > 1; spill[i]--) { const k = spill[i] / 62; sparks.smoke.add(p.x - dx / 4 * (6 + k * FLY), p.y - dy / 4 * (6 + k * FLY), p.z - dz / 4 * (6 + k * FLY), (Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, { life: 17, size: 1.1, grow: 9.5, drag: .8, color: second ? colors[i ? 2 : 1] : colors[i] }) }
    })
    if (!second && state.t - dt < 13.4 && state.t >= 13.4) audio.play('flyby'); if (second && t - dt < 4.7 && t >= 4.7) audio.play('flyby', { rate: 1.12 })
  }

  function speech() {
    const { t } = state, lines = SPEECHES[state.topic].lines, line = Math.floor((t - .8) / LINE), k = clamp((t - .8) / LINE - line, 0, 1)
    if (line !== state.line && line >= 0) { state.line = line; if (line > 0 && line < lines.length) audio.play('applause', { volume: .5 }); if (line === lines.length) { host.act(null); audio.play('cheer'); audio.play('applause'); outcome() } }
    const views = [[-217.9, 2.85, -1748.6, X, 2.9, HOUSE_Z, 31], [-227.5, 2.1, -1736.2, X, 3.4, HOUSE_Z, 34], [-219.35, 3.75, -1758.8, -220.6, 1.7, -1742, 54], [-233, 3.4, -1721, X, 6.8, HOUSE_Z, 42], [-208.6, 2.5, -1748.4, -222.5, 1.35, -1741.5, 44]], [ex, ey, ez, ax, ay, az, fov] = views[clamp(line, 0, 4)], move = (k - .5) * .9
    eye.set(ex + move * (line === 3 ? 2.4 : .8), base + ey + move * .15, ez + move * .3); aim.set(ax, base + ay, az); shot.fov = fov
    if (t > .8 + LINE * lines.length + 5) { crowd.show(false); stop() }
  }
  function update(dt, player) {
    time += dt; if (!state.id && !crowd.shown) return
    if (state.id) state.t += dt
    const { id, t } = state
    if (crowd.shown) { crowd.update(dt, player); flags.forEach((group, i) => { group.rotation.z = Math.sin(time * (4.2 + i % 3) + i * 2) * (id ? .34 : .06); group.rotation.y = Math.sin(time * 2.3 + i) * .3 }); if (!id && Math.hypot(player.x - X, player.z + 1740) > 320) crowd.show(false) }
    if (id === 'speech') speech()
    else if (id === 'fireworks') {
      while (next < show.length && show[next].t <= t) { const { x, z, height, look } = show[next++]; sparks.shell(x, base, z, height, look) }
      // From behind the crowd, from across the runway with the whole city below, and from low between the flags.
      if (t < 20) { eye.set(X + 17 - t * .4, base + 1.9 + t * .12, -1714 - t * .3); aim.set(X, base + 40 + smoothstep(0, 4, t) * 24, -1800); shot.fov = 64 } else if (t < 34) { eye.set(X - 62 + (t - 20) * 1.3, base + 7 + (t - 20) * .3, -1618); aim.set(X, base + 62, -1810); shot.fov = 54 } else if (t < 50) { eye.set(X - 9 + (t - 34) * .25, base + 1.55, -1737.5); aim.set(X + 3, base + 66, -1812); shot.fov = 74 } else { eye.set(X + 30 - (t - 50) * .8, base + 12 + (t - 50) * .5, -1655); aim.set(X, base + 70, -1810); shot.fov = 62 }
      if ((t > 24 && t - dt <= 24) || (t > 46 && t - dt <= 46)) audio.play('cheer', { volume: .7 }); if (t > 65) { audio.play('cheer'); audio.play('applause'); stop() }
    } else if (id === 'flypast') {
      fly(dt); eye.set(X + 21, base + 1.9, -1726); if (lead) aim.lerp(q.set(lead.x, lead.y, lead.z), t < 1.2 ? 1 : 1 - Math.exp(-9 * dt)); else aim.set(X, base + 60, 300)
      shot.fov = t < 31 ? lerp(24, 58, smoothstep(6, 15.5, t)) : 60
      if (t > 20 && t - dt <= 20) audio.play('cheer', { volume: .8 }); if (t > 50) { audio.play('applause'); stop() }
    }
  }
  return {
    state, begin, skip, update, crowd, get shot() { return state.watching ? shot : null }, get speaking() { return state.id === 'speech' },
    get caption() { return state.id === 'speech' && state.line >= 0 ? SPEECHES[state.topic].lines[state.line] || null : null },
    reset() { if (state.id) stop(); crowd.show(false); sparks.clear() },
    destroy() { crowd.destroy(); scene.remove(podium); podium.traverse(node => { node.geometry?.dispose(); node.material?.dispose() }); for (const jet of jets || []) scene.remove(jet.model); for (const { geometry, material } of flags[0]?.children || []) { geometry.dispose(); material.map?.dispose(); material.dispose() } },
  }
}

/** What an attack looks like from outside: warheads come down from the east, interceptors climb from the yard to meet them. */
export function createSkyFight({ map, sparks, near: close = false }) {
  const seen = new Map(), centre = { x: 0, z: 0 }, at = new THREE.Vector3(), to = new THREE.Vector3()
  const FOLLOW = .35, TRACER_PERIOD = .085, TRACER_COLOR = [6.5, 4, 1.3]
  let launchers = [], guns = [], next = 0
  const course = track => { let c = seen.get(track.id); if (!c) { const spread = (track.id * 2.399) % 1 - .5, near = track.worth ? 1 : 1.6, x = centre.x + (close ? 120 + spread * 240 : 950 + spread * 700) * near, z = centre.z + ((track.id * 1.618) % 1 - .5) * (close ? 500 : 1500), y = map.heightAt(x, z); seen.set(track.id, c = { a: { x: x + (close ? 1800 : 3300), y: y + (close ? 1250 : 2700), z: z + ((track.id * 2.7) % 1 - .5) * (close ? 900 : 1500) }, b: { x, y, z }, spill: 0, volley: null }) } return c }
  const point = ({ a, b }, u, out) => {
    const t = clamp((u - .3) / .7, 0, 1), k = close ? 1 - (1 - t) ** 3 : t
    return out.set(lerp(a.x, b.x, k), lerp(a.y, b.y, 1 - (1 - k) ** 1.25), lerp(a.z, b.z, k))
  }
  function launch(drawn) {
    const start = launchers[next++ % launchers.length]
    if (drawn) for (let i = 0; i < 14; i++) sparks.smoke.add(start.x, start.y - 2, start.z, (Math.random() - .5) * 9, 1, (Math.random() - .5) * 9, { life: 6, size: 1.4, grow: 6, drag: 1, color: [.8, .8, .8] })
    return { start, last: start }
  }
  function rise(shot, t, reach) {
    const { start, last } = shot, k = clamp(t / reach, 0, 1), w = k * k * (3 - 2 * k)
    const x = lerp(start.x, to.x, w * k), y = lerp(start.y, to.y, k ** 1.3), z = lerp(start.z, to.z, w * k)
    const n = Math.min(14, Math.ceil(Math.hypot(x - last.x, y - last.y, z - last.z) / 5))
    sparks.glow.add(x, y, z, 0, 0, 0, { life: .08, size: close ? 2.6 : 9, color: [5, 3.6, 1.8] })
    for (let i = 1; i <= n; i++) sparks.smoke.add(lerp(last.x, x, i / n), lerp(last.y, y, i / n), lerp(last.z, z, i / n), (Math.random() - .5) * 2, -2, (Math.random() - .5) * 2, { life: 8, size: close ? 1.6 : 3, grow: close ? 5 : 10, color: [.88, .88, .9] })
    shot.last = { x, y, z }
  }
  function tracerFire(dt, track) {
    const range = track.status === 'locked' ? 700 : 520
    for (const gun of guns) {
      const dx = at.x - gun.x, dy = at.y - gun.y, dz = at.z - gun.z, dist = Math.hypot(dx, dy, dz)
      if (dist > range || dy < 0 || dist < 1) { gun.wait = 0; continue }
      for (gun.wait -= dt; gun.wait <= 0; gun.wait += TRACER_PERIOD) {
        const pace = 1900 / dist, life = dist / 1900, vy = dy * pace, spread = (Math.random() - .5) * 22
        sparks.glow.add(gun.x, gun.y, gun.z, 0, 0, 0, { life: .07, size: 2.2, grow: .7, color: TRACER_COLOR })
        for (let i = 0; i < 3; i++) sparks.glow.add(gun.x, gun.y, gun.z, dx * pace, vy + spread, dz * pace + spread, { life, size: 1.4 - i * .28, grow: .65, wait: i * .008, color: TRACER_COLOR })
      }
    }
  }
  return {
    /** battery: one of BATTERIES. Its launchers fire, and the missiles come down near what it guards. */
    clear(battery) {
      seen.clear(); Object.assign(centre, battery.guards); next = 0
      launchers = launchPoints(battery).map(({ x, z }) => ({ x: x + LAUNCHER_MUZZLE.x, y: map.heightAt(x, z) + LAUNCHER_MUZZLE.y, z: z + LAUNCHER_MUZZLE.z }))
      guns = gunsOf(battery).map(({ x, z }) => ({ x: x + GUN_MUZZLE.x, y: map.heightAt(x, z) + GUN_MUZZLE.y, z, wait: 0 }))
    },
    /** The middle of everything in the air, for a camera that follows the fight. Returns false when the sky is empty. */
    middle(tracks, out) { let n = 0; out.set(0, 0, 0); for (const track of tracks) if (!track.ended && track.status !== 'waiting' && track.u > .34) { point(course(track), track.u, at); out.add(at); n++ } if (n) out.divideScalar(n); return n > 0 },
    fired(track) { course(track).volley = { first: launch(true), second: null, age: 0, u: track.u } },
    down(track) { point(course(track), track.u, at); sparks.blast(at.x, at.y, at.z, close ? 44 : 130) },
    hit(track) { const { b } = course(track); sparks.blast(b.x, b.y + 4, b.z, track.worth ? 95 : 60, true) },
    /** drawn: false while the player is in a room and the outside is not shown. */
    update(dt, tracks, reach, drawn) {
      const live = tracks.filter(track => !track.ended)
      for (const track of tracks) {
        if (track.ended || track.status === 'waiting') continue
        const c = course(track)
        if (drawn && track.u > .34) {
          point(c, track.u, at); sparks.glow.add(at.x, at.y, at.z, 0, 0, 0, { life: .09, size: close ? 7 : 12, color: [6, 1.7, .4] })
          for (c.spill += dt * 34; c.spill > 1; c.spill--) sparks.smoke.add(at.x, at.y, at.z, 0, 0, 0, { life: 7, size: 3, grow: 13, color: [.75, .73, .7] })
          if (live.length === 1) tracerFire(dt, track)
        }
        if (track.status !== 'locked') { c.volley = null; continue }
        const volley = c.volley ??= { first: launch(drawn), second: null, age: 0, u: track.u }
        volley.age = Math.max(volley.age + dt, (track.u - volley.u) * track.flight)
        if (volley.age >= FOLLOW && !volley.second && reach > FOLLOW) volley.second = launch(drawn)
        if (!drawn) continue
        point(c, track.u + Math.max(0, reach - volley.age) / track.flight, to)
        rise(volley.first, volley.age, reach)
        if (volley.second) rise(volley.second, volley.age - FOLLOW, reach - FOLLOW)
      }
    },
  }
}
