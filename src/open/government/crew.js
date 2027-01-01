// People around the president: bodyguards in dark suits who walk along, sentries, staff in the rooms, and an angry crowd on the square.
import { createFootIk } from '../person/ik.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CAPITAL } from '../core/mapData.js'
import { clamp, wrapAngle } from '../core/noise.js'

const suits = new Map()
let shades = null
/** A bodyguard: a man in a black suit with dark glasses. */
const bodyguard = (people, i) => { const guard = people.createGuard?.(i); return guard ? glasses(guard) : suit(people.createCivilian(i * people.civilianCount)) }
/** Dyes blue and grey clothing nearly black and leaves skin and the white shirt alone. */
function suit(avatar) {
  avatar.model.traverse(node => {
    if (!node.isMesh) return
    if (!suits.has(node.material)) {
      const dark = node.material.clone()
      dark.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y;')
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float light = dot(c, vec3(.3, .5, .2)), skin = smoothstep(.015, .06, c.r - c.b) * step(c.g, c.r), shirt = smoothstep(.34, .5, light) * step(.95, vHigh);
            diffuseColor.rgb = mix(vec3(.012, .013, .016) + light * .05, c, max(max(skin, shirt), step(1.5, vHigh))); }`)
      }
      dark.customProgramCacheKey = () => 'suit'; suits.set(node.material, dark)
    }
    node.material = suits.get(node.material)
  })
  return glasses(avatar)
}
/** Sunglasses: two curved lenses, a bridge, and arms back to the ears. The middle of the bridge is the origin, the face looks to -z. */
function eyewear() {
  const parts = [], lens = new THREE.Shape(), add = (geometry, x, y, z, turn = 0) => { geometry.deleteAttribute('uv'); parts.push((geometry.index ? geometry.toNonIndexed() : geometry).rotateY(turn).translate(x, y, z)) }
  lens.moveTo(-.027, .014); lens.quadraticCurveTo(0, .0185, .027, .014); lens.quadraticCurveTo(.031, 0, .022, -.014); lens.quadraticCurveTo(.004, -.025, -.017, -.016); lens.quadraticCurveTo(-.03, -.004, -.027, .014)
  for (const s of [-1, 1]) {
    const glass = new THREE.ExtrudeGeometry(lens, { depth: .003, bevelEnabled: true, bevelSize: .0014, bevelThickness: .0012, bevelSegments: 2, curveSegments: 8 })
    if (s < 0) { glass.scale(-1, 1, 1); const p = glass.attributes.position, n = glass.attributes.normal; for (const a of [p, n]) for (let i = 0; i < a.count; i += 3) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z) } }
    glass.scale(1.1, 1.08, 1); add(glass, s * .0365, 0, .001, -s * .3)
    add(new THREE.BoxGeometry(.0035, .0055, .132), s * .082, .011, .075, s * .19)
  }
  add(new THREE.BoxGeometry(.016, .0035, .004), 0, .009, 0)
  return mergeGeometries(parts)
}
function glasses(avatar) {
  shades ??= { geometry: eyewear(), material: new THREE.MeshStandardMaterial({ color: 0x050607, roughness: .12, metalness: .4 }) }
  avatar.object.updateMatrixWorld(true)
  const pair = new THREE.Mesh(shades.geometry, shades.material), at = avatar.head.getWorldPosition(new THREE.Vector3())
  avatar.object.worldToLocal(at); pair.position.set(at.x, at.y + .082, at.z - .139); avatar.object.add(pair); pair.updateMatrixWorld(true); avatar.head.attach(pair)
  return avatar
}

const SLOTS = [[-1.75, 1.7], [1.75, 1.7], [-2.2, -1.1], [2.2, -1.1], [-1.1, 3.6], [1.1, 3.6]] // Right and forward of the player.
export function createBodyguards({ scene, colliders, people, floorAt, footing = null, max = 6 }) {
  const team = [], state = { on: false, count: 0 }
  let facing = 0
  function hire() { const avatar = bodyguard(people, team.length); avatar.object.visible = false; scene.add(avatar.object); team.push({ avatar, x: 0, y: 0, z: 0, heading: 0, speed: 0, moving: false, out: false, stuck: 0, home: null }) }
  function put(g, x, z, y, heading) { Object.assign(g, { x, z, heading, speed: 0, moving: false, out: true, stuck: 0, home: null }); g.y = floorAt(x, z, y); g.avatar.object.visible = true; g.avatar.stop() }
  const slot = (i, p) => { const [r, f] = SLOTS[i], s = Math.sin(facing), c = Math.cos(facing); return { x: p.x + c * r + s * f, z: p.z + s * r - c * f } }
  /** cars: bodies the guards step out of, or none to have them stand by the player at once. */
  function join(count, player, cars = []) {
    count = clamp(Math.round(count), 0, max); while (team.length < count) hire()
    facing = player.heading; state.on = count > 0; state.count = count
    team.forEach((g, i) => {
      if (i >= count) { g.out = false; g.avatar.object.visible = false; return }
      const car = cars.length ? cars[i % cars.length] : null, side = i % (cars.length * 2 || 1) < cars.length ? 1 : -1, along = .7 - 1.7 * Math.floor(i / (cars.length * 2 || 1)) // Two at the front doors, the next two at the back doors.
      if (car) { const s = Math.sin(car.heading), c = Math.cos(car.heading), r = side * (car.hw + .55); put(g, car.x + c * r + s * along, car.z + s * r - c * along, car.y + .5, car.heading + side * Math.PI / 2) }
      else { const p = slot(i, player); put(g, p.x, p.z, player.y + .4, player.heading) }
    })
  }
  /** They go back to the nearest car, or simply out of the picture. */
  function dismiss(cars = []) {
    state.on = false
    for (const g of team) if (g.out) { let best = null, d = 45; for (const car of cars) { const k = Math.hypot(car.x - g.x, car.z - g.z); if (k < d) { d = k; best = car } } if (best) g.home = { car: best, left: 5 }; else { g.out = false; g.avatar.object.visible = false } }
  }
  /** eye: the camera. A guard right in front of it is left out of the picture. */
  function update(dt, player, eye = null) {
    if (player.speed > .5) facing = wrapAngle(facing + wrapAngle(player.heading - facing) * (1 - Math.exp(-4 * dt)))
    for (let i = 0; i < team.length; i++) {
      const g = team[i]; if (!g.out) continue
      let to
      if (g.home) { const { car } = g.home, s = Math.sin(car.heading), c = Math.cos(car.heading), side = (g.x - car.x) * c + (g.z - car.z) * s > 0 ? 1 : -1, r = side * (car.hw + .5); to = { x: car.x + c * r, z: car.z + s * r }; g.home.left -= dt; if (g.home.left < 0 || Math.hypot(to.x - g.x, to.z - g.z) < .8) { g.out = false; g.home = null; g.avatar.object.visible = false; continue } } else to = slot(i, player)
      const dx = to.x - g.x, dz = to.z - g.z, d = Math.hypot(dx, dz)
      if (!g.home && (d > 40 || Math.abs(g.y - player.y) > 9 && d > 12)) { const p = slot(i, player); put(g, p.x, p.z, player.y + .4, player.heading); continue }
      g.moving = g.moving ? d > .22 : d > .75
      const want = g.moving ? clamp(d * 1.9, .5, g.home ? 5.5 : Math.max(player.speed + 1.2, Math.min(6.2, d * 1.4))) : 0
      g.speed += (want - g.speed) * (1 - Math.exp(-7 * dt))
      const aim = g.moving && d > .1 ? Math.atan2(dx, -dz) : i < 2 || i > 3 ? facing + SLOTS[i][0] * .22 : facing + SLOTS[i][0] * .3, turn = clamp(wrapAngle(aim - g.heading), -7 * dt, 7 * dt)
      g.heading = wrapAngle(g.heading + turn)
      const x0 = g.x, z0 = g.z; if (g.moving) { g.x += Math.sin(g.heading) * g.speed * dt; g.z -= Math.cos(g.heading) * g.speed * dt }
      const push = (x, z, r) => { const ax = g.x - x, az = g.z - z, k = Math.hypot(ax, az); if (k < r && k > .001) { g.x += ax / k * (r - k); g.z += az / k * (r - k) } }
      if (!g.home) push(player.x, player.z, .85)
      for (const o of team) if (o !== g && o.out) push(o.x, o.z, .7)
      colliders.pushCircle(g, .3)
      const went = Math.hypot(g.x - x0, g.z - z0) / Math.max(dt, .001); g.stuck = g.moving && went < g.speed * .3 ? g.stuck + dt : 0
      if (g.stuck > 2.5 && !g.home) { const p = slot(i, player); put(g, p.x, p.z, player.y + .4, player.heading); continue }
      const floor = floorAt(g.x, g.z, g.y + .5); g.y += clamp(floor - g.y, -6 * dt, 6 * dt)
      const { object } = g.avatar; object.visible = !eye || Math.hypot(eye.x - g.x, eye.z - g.z) > 1.8 || Math.abs(eye.y - g.y - 1) > 1.6; object.position.set(g.x, g.y, g.z); object.rotation.set(0, -g.heading, 0)
      g.avatar.setMotion(g.moving ? Math.min(went, g.speed) : 0, { turning: turn / Math.max(dt, .001) }); g.avatar.update(dt)
      if (footing && object.visible && Math.hypot(g.x - player.x, g.z - player.z) < 18) { g.feet ??= createFootIk(g.avatar, footing); g.feet.update(dt) } // One foot per step.
    }
  }
  return { state, team, join, dismiss, update, destroy() { for (const g of team) g.avatar.dispose(); for (const m of suits.values()) m.dispose(); suits.clear(); if (shades) { shades.geometry.dispose(); shades.material.dispose(); shades = null } } }
}

/** People who stand or sit at fixed places. spots: [{ make, x, y, z, heading, seat, act, dark }]. */
export function createPosts({ scene, spots, reach = 260 }) {
  let list = null, shown = false, frame = 0
  function build() {
    list = spots.map(spot => {
      const avatar = spot.make(); if (!avatar) return null
      if (spot.dark) suit(avatar)
      scene.add(avatar.object)
      if (spot.seat) { const chair = new THREE.Object3D(); chair.position.set(spot.x, spot.y, spot.z); chair.rotation.y = -spot.heading; avatar.passenger = true; avatar.placeAtCar(chair, 'drive', { x: 0, z: 0, hip: spot.seat }); avatar.play('drive') }
      else { avatar.object.position.set(spot.x, spot.y, spot.z); avatar.object.rotation.y = -spot.heading; if (spot.act) avatar.play(spot.act) }
      if (spot.extra) avatar.object.add(spot.extra)
      return { spot, avatar, heading: spot.heading }
    }).filter(Boolean)
  }
  return {
    show(on) { if (on === shown) return; shown = on; if (on && !list) build(); for (const item of list || []) item.avatar.object.visible = on },
    get shown() { return shown },
    update(dt, eye) {
      if (!shown) return
      frame++
      list.forEach(({ spot, avatar, ...rest }, i) => {
        const d = Math.hypot(eye.x - spot.x, eye.z - spot.z); avatar.object.visible = d < reach
        if (d > 90 || (d > 25 && (frame + i) % 2)) return
        const item = list[i], step = d > 25 ? dt * 2 : dt
        if (!spot.seat) { const near = !spot.still && d < 9 && d > .3, aim = near ? Math.atan2(eye.x - spot.x, -(eye.z - spot.z)) : spot.heading, turn = clamp(wrapAngle(aim - rest.heading), -2 * step, 2 * step); item.heading = wrapAngle(rest.heading + turn); avatar.object.rotation.y = -item.heading; if (!spot.act) avatar.setMotion(0, { turning: turn / Math.max(step, .001) }) }
        avatar.update(step)
      })
    },
    destroy() { for (const { avatar } of list || []) avatar.dispose() },
  }
}

const SIGNS = ['LOWER TAXES', 'ENOUGH!', 'LISTEN TO US', 'FAIR PAY', 'NO MORE TAX', 'WE ARE TIRED']
function sign(i) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = ['#f2ede0', '#f3d35c', '#e9e4d8'][i % 3]; g.fillRect(0, 0, 256, 160); g.fillStyle = i % 2 ? '#9d2320' : '#1c2a3a'; g.textAlign = 'center'
  const words = SIGNS[i % SIGNS.length].split(' '), lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words; g.font = `800 ${lines.length > 1 ? 50 : 58}px Impact, "Arial Narrow", sans-serif`; lines.forEach((line, k) => g.fillText(line, 128, 80 + (k - (lines.length - 1) / 2) * 58 + 18, 236))
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const group = new THREE.Group(), board = new THREE.Mesh(new THREE.BoxGeometry(.86, .54, .02), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })), pole = new THREE.Mesh(new THREE.BoxGeometry(.035, 1.5, .035), new THREE.MeshStandardMaterial({ color: 0x9a7448 }))
  board.position.y = 2.32; pole.position.y = 1.5; group.add(board, pole); group.position.set(.36, 0, -.3); group.rotation.y = Math.PI; group.rotation.z = (i % 5 - 2) * .05; board.castShadow = pole.castShadow = true
  return group
}
/** Everyone outside: sentries all the time, the crowd only while people protest. */
export function outsidePosts({ people, map }) {
  const { house, square } = CAPITAL, at = (x, z, heading, more) => ({ x, z, y: map.heightAt(x, z), heading, make: () => people.createOfficer(), ...more }), south = Math.PI
  const sentries = [at(house.x - 15.6, -1748.9, south, { still: true }), at(house.x + 15.6, -1748.9, south, { still: true }), at(house.x - 2.7, -1758.6, south), at(house.x + 2.7, -1758.6, south), at(house.x - 30, -1699.6, south), at(house.x + 30, -1699.6, south), at(-715, -1711, Math.PI / 2)]
  const crowd = Array.from({ length: 14 }, (_, i) => { const row = Math.floor(i / 5), x = square.x - 9 + (i % 5) * 4.4 + (row % 2) * 2 + Math.sin(i * 7.3) * .8, z = -1733 + row * 3.4 + Math.cos(i * 5.1) * .7; return at(x, z, Math.sin(i * 3.1) * .25, { make: () => people.createCivilian(5 + i), act: i % 3 ? 'talk' : null, still: true, extra: i % 3 === 2 ? null : sign(i) }) })
  return { sentries, crowd }
}
