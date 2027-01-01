// Jumping out of an aircraft: free fall, the open parachute, and the landing. While this runs it moves the walker itself.
import * as THREE from 'three'
import { clamp, lerp, wrapAngle } from './core/noise.js'
import { PLAY_LIMIT } from './core/mapData.js'
import { createPose } from './person/pose.js'

export const JUMP_FROM = 45 // Metres above the ground. Lower than this the parachute has no time to open.
const OPEN_AT = 115, FALL = 52, LINES = 6.4, FLAG = ['#1f4aa8', '#f4f3ec', '#efb52e']
const ease = (rate, dt) => 1 - Math.exp(-rate * dt)

/** A ram-air wing with its lines. Its origin is where the lines meet, at the shoulders of whoever hangs under it. */
export function createCanopy({ colors = FLAG, width = 8.6, chord = 3, cells = 15 } = {}) {
  const spread = 1.25, radius = width / spread, across = 3, along = 7, position = [], paint = [], line = [], tone = new THREE.Color(), group = new THREE.Group()
  const at = (u, v, top) => {
    const a = (u - .5) * spread, cell = Math.sin(((u * cells) % 1) * Math.PI), thick = .5 * Math.sqrt(v) * (1 - v) * 2.6
    const r = radius + (top ? thick * .72 + cell * .13 : -thick * .1 - cell * .05), narrow = 1 - .22 * Math.abs(2 * u - 1) ** 3
    return [Math.sin(a) * r, Math.cos(a) * r - radius + LINES, (v - .42) * chord * narrow]
  }
  for (const top of [true, false]) for (let i = 0; i < cells * across; i++) for (let j = 0; j < along; j++) {
    const u0 = i / cells / across, u1 = (i + .9999) / cells / across, v0 = (j / along) ** 1.5, v1 = ((j + 1) / along) ** 1.5
    const a = at(u0, v0, top), b = at(u1, v0, top), c = at(u1, v1, top), d = at(u0, v1, top)
    for (const p of top ? [a, d, c, a, c, b] : [a, b, c, a, c, d]) position.push(...p)
    tone.set(colors[Math.min(colors.length - 1, Math.floor(Math.floor(i / across) / cells * colors.length))]); if (!top) tone.multiplyScalar(.72)
    for (let k = 0; k < 6; k++) paint.push(tone.r, tone.g, tone.b)
  }
  for (let i = 0; i <= cells; i += 1.5) for (const v of [.06, .5, .92]) { const u = clamp(i / cells, 0, .9999), p = at(u, v, false), side = u < .5 ? -.24 : .24; line.push(...p, side * 1.6, 1.1, 0, side * 1.6, 1.1, 0, side, .05, .04) }
  const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); cloth.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3)); cloth.computeVertexNormals()
  const cords = new THREE.BufferGeometry(); cords.setAttribute('position', new THREE.Float32BufferAttribute(line, 3))
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: THREE.DoubleSide }), cord = new THREE.LineBasicMaterial({ color: 0x20242a })
  const sail = new THREE.Mesh(cloth, fabric); sail.castShadow = true; group.add(sail, new THREE.LineSegments(cords, cord)); group.rotation.order = 'YXZ'
  return { group, destroy() { group.removeFromParent(); cloth.dispose(); cords.dispose(); fabric.dispose(); cord.dispose() } }
}

const AFLOAT = 1.34, PATIENCE = 30 // How deep one floats in the water, and how long before one swims ashore after all.

/** onLand({ water, x, z }) is called with the walker standing on the ground again.
 *  onWater(x, z): somebody comes to pick the person out of deep water, if it returns true. They float until end() is called. */
export function createParachute({ scene, map, colliders, walker, person, play = () => {}, onLand = () => {}, onWater = () => false }) {
  const state = { on: false, phase: 'fall', t: 0, height: 0 }, me = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, ground = {}, shoulder = new THREE.Vector3(), tilt = new THREE.Euler(0, 0, 0, 'YXZ')
  const pose = createPose(person); let canopy = null, opened = 0, lay = 0, turn = 0, swing = 0, left = 0
  function floorAt(x, z, y) { map.groundAt(x, z, ground); const roof = colliders.roofAt(x, z, y); if (roof !== null && roof > ground.y) { ground.y = roof; ground.surface = 'concrete' } return ground }
  function start(body, eject = false) {
    canopy ??= createCanopy(); canopy.group.visible = false; canopy.group.children[1].visible = true; scene.add(canopy.group)
    Object.assign(me, { x: body.x, y: body.y + (eject ? 2.5 : .5), z: body.z, vx: body.vx * .8, vy: eject ? 19 : body.vy * .5 - 2, vz: body.vz * .8 })
    Object.assign(state, { on: true, phase: 'fall', t: 0 }); opened = turn = swing = left = 0; lay = eject ? 0 : .5
    walker.heading = body.heading; walker.grounded = false; play('whoosh', { rate: .7 }); return true
  }
  function open() { if (!state.on || state.phase !== 'fall' || state.t < .45) return false; state.phase = 'glide'; state.t = 0; play('whoosh', { rate: .55, volume: 1 }); play('thump', { volume: .6 }); return true }
  const level = () => (map.waterAt(me.x, me.z) ?? me.y + AFLOAT) - AFLOAT + .07 * Math.sin(state.t * 1.7) + .03 * Math.sin(state.t * 3.1)
  function float(dt) {
    const slow = Math.exp(-1.4 * dt); me.vx *= slow; me.vz *= slow; me.vy = 0; me.x += me.vx * dt; me.z += me.vz * dt; me.y += (level() - me.y) * ease(5, dt); state.height = 0
    Object.assign(walker, { x: me.x, y: me.y, z: me.z, vx: me.vx, vy: 0, vz: me.vz, speed: 0, turning: 0, grounded: true, surface: 'water' }); fold(dt)
    if (state.t > PATIENCE) ashore()
  }
  function ashore() { const at = map.dryLand(me.x, me.z); end(); walker.place(at.x, at.z, walker.heading); onLand({ water: true, x: at.x, z: at.z }) }
  /** Out of the water, or wherever they were. */
  function end() { state.on = false; person.rotation.set(0, -walker.heading, 0) }
  function land(floor) {
    const water = floor.surface === 'water' && floor.y < map.waterAt(me.x, me.z) - 1
    if (water && onWater(me.x, me.z)) { Object.assign(state, { phase: 'float', t: 0 }); left = 2.6; me.vx *= .4; me.vz *= .4; canopy.group.children[1].visible = false; play('splash', { volume: .8 }); return }
    const at = water ? map.dryLand(me.x, me.z) : me
    state.on = false; left = 2.6; canopy.group.children[1].visible = false; walker.place(at.x, at.z, walker.heading, water ? null : me.y + .3); person.rotation.set(0, -walker.heading, 0); play(water ? 'splash' : 'thump', { volume: .5 }); onLand({ water, x: at.x, z: at.z })
  }
  /** keys: { forward, right, jump } */
  function update(dt, keys) {
    if (!state.on) { fold(dt); return }
    state.t += dt
    if (state.phase === 'float') { float(dt); return }
    const gliding = state.phase === 'glide', push = Math.max(0, keys.forward), hold = Math.max(0, -keys.forward)
    turn += (keys.right * (gliding ? .95 : 1.3) - turn) * ease(2.6, dt); walker.heading = wrapAngle(walker.heading + turn * dt)
    let floor = floorAt(me.x, me.z, me.y); state.height = Math.max(0, me.y - floor.y)
    if (!gliding && (keys.jump || state.height < OPEN_AT || state.height < -me.vy * 1.9)) open()
    const pace = gliding ? 9 + push * 5 - hold * 4.5 : 3 + push * 19 - hold * 3, sink = gliding ? 4.5 + push * 2.6 - hold * 1.8 : FALL - push * 4
    if (gliding) me.vy += (-sink - me.vy) * ease(1.1 + Math.min(1, state.t) * 2.2, dt); else me.vy = Math.max(-sink - 4, me.vy - 9.81 * (1 - (Math.min(0, me.vy) / sink) ** 2) * dt)
    const follow = ease(gliding ? 1.8 : .55, dt); me.vx += (Math.sin(walker.heading) * pace - me.vx) * follow; me.vz += (-Math.cos(walker.heading) * pace - me.vz) * follow
    me.x = clamp(me.x + me.vx * dt, -PLAY_LIMIT, PLAY_LIMIT); me.z = clamp(me.z + me.vz * dt, -PLAY_LIMIT, PLAY_LIMIT); me.y += me.vy * dt
    colliders.pushCircle(me, .5); floor = floorAt(me.x, me.z, me.y + 1)
    Object.assign(walker, { x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, speed: Math.hypot(me.vx, me.vz), turning: 0, grounded: false, surface: floor.surface })
    if (me.y <= floor.y + .05) { me.y = floor.y; land(floor) }
  }
  /** After the clip for this frame: hangs the person under the wing, or lays them on the air. */
  function show(dt) {
    if (!state.on) return
    if (state.phase === 'float') {
      person.position.set(me.x, me.y, me.z); person.rotation.set(-.12 + .04 * Math.sin(state.t * 1.3), -walker.heading, .04 * Math.sin(state.t * 1.1), 'YXZ'); pose('float', Math.min(1, state.t * 2), .2 * Math.sin(state.t * 2.6)); return
    }
    const gliding = state.phase === 'glide'; opened = gliding ? Math.min(1, opened + dt / .9) : 0
    lay += ((gliding ? 0 : 1) - lay) * ease(gliding ? 5 : 2.2, dt); swing += (turn - swing) * ease(2, dt)
    const jolt = gliding ? Math.exp(-state.t * 1.6) * Math.sin(state.t * 5) * .5 : Math.sin(state.t * 2.3) * .05
    tilt.set(-lay * 1.42 + (gliding ? jolt * .5 : jolt), -walker.heading, -swing * (gliding ? .42 : .35))
    shoulder.set(0, lerp(1.45, .95, lay), 0).applyEuler(tilt); person.rotation.copy(tilt); person.position.set(me.x - shoulder.x, me.y + lerp(1.45, .95, lay) - shoulder.y, me.z - shoulder.z)
    pose(gliding ? 'glide' : 'fall', Math.min(1, state.t * 2.5))
    const { group } = canopy; group.visible = opened > 0; if (!opened) return
    const k = opened * opened * (3 - 2 * opened); group.position.set(me.x, me.y + 1.45, me.z); group.rotation.set(jolt * .8 - .04, -walker.heading, -swing * .5); group.scale.set(.12 + .88 * k ** 1.5, .5 + .5 * k, .2 + .8 * k)
  }
  /** The cloth comes down behind the person after the landing. */
  function fold(dt) {
    if (left <= 0) return
    left -= dt; const { group } = canopy, k = 1 - Math.max(0, left - 1.2) / 2; group.visible = left > 0; if (left <= 0) return
    group.rotation.x = -k * 1.2; group.scale.set(1 - .3 * k, Math.max(.06, 1 - k), 1); group.position.y = lerp(group.position.y, floorAt(group.position.x, group.position.z, group.position.y).y + .15, ease(2, dt))
  }
  return { state, start, open, update, show, end, ashore, reset() { state.on = false; left = 0; if (canopy) canopy.group.visible = false; person.rotation.set(0, -walker.heading, 0) }, destroy() { canopy?.destroy() } }
}
