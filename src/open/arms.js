// Heavy weapons and everything that breaks: the proving ground beside the home airfield, the battle tank, its shells, and chunks.
// The game gives it the vehicles; this module only adds what a shell, a blast or 55 tonnes of steel do to things.
import * as THREE from 'three'
import { createFracture } from './fracture.js'
import { createRange } from './range.js'
import { createShells, createTank, createTracers, FINISHES } from './tank/index.js'

const REACH = 420, DUST = { concrete: .62, brick: .5, wood: .46, glass: .8, metal: .2 }
export const TANK = { id: 'tank', name: 'Battle Tank', tagline: 'Fifty-five tonnes. Click or Space to fire, and walls are no longer a problem.', tuning: 'tank', finishes: FINISHES }
export const SHELL_BLAST = 11 // Size of the explosion of a tank shell, in the units of sparks.blast().

/**
 * sparks: particle layers with blast(). fire: the volumetric fire. earn(amount), tell(text), play(name, options) and shake(amount) reach the player.
 * bodies(): moving things a shell can hit. struck(body): what happens to one of them.
 */
export function createArms({ scene, map, colliders, emit, quality, sparks, fire, finish = 0, earn = () => {}, tell = () => {}, play = () => {}, shake = () => {}, bodies = () => [], struck = () => {} }) {
  const ear = { x: 0, y: 0, z: 0, yaw: 0 }, state = { score: 0, broken: 0, aimed: false, far: 0 }, pending = []
  /** Near things loud, far things late and soft. */
  function sound(name, { x, y, z, volume = 1, rate = 1 } = {}) {
    const d = Math.hypot(x - ear.x, y - ear.y, z - ear.z), loud = volume * Math.min(1, 34 / (d + 12)); if (loud < .03) return
    const pan = Math.max(-.7, Math.min(.7, ((x - ear.x) * Math.cos(ear.yaw) + (z - ear.z) * Math.sin(ear.yaw)) / (d + 14))), say = () => play(name, { volume: loud, rate, pan }); if (d > 60) sparks.later(d / 343, say); else say()
  }
  const fracture = createFracture({
    scene, map, colliders, quality, sound,
    dust(x, y, z, amount = 1, colour = null) {
      const tone = colour?.isColor ? [colour.r, colour.g, colour.b] : Array.isArray(colour) ? colour : typeof colour === 'number' ? new THREE.Color(colour).toArray() : [DUST.concrete, DUST.concrete * .94, DUST.concrete * .86], n = Math.max(1, Math.min(2, Math.round(amount * 1.4)))
      for (let i = 0; i < n; i++) sparks.smoke.add(x + (Math.random() - .5) * amount, y + Math.random() * amount * .5, z + (Math.random() - .5) * amount, (Math.random() - .5) * 2.4, .5 + Math.random() * 1.1, (Math.random() - .5) * 2.4, { life: 1.1 + Math.random() * 1.1, size: .3 + amount * .3, grow: .75, drag: 1.8, color: tone })
    },
    onBreak(piece, x, y, z) {
      state.broken++
      // An oil drum goes off a moment later and takes its neighbours with it.
      if (piece.tag === 'drum') pending.push({ left: .05 + Math.random() * .16, x, y, z })
      const target = range?.targets.find(item => item.piece === piece); if (target && !target.hit) { target.hit = true; state.score += target.points; const pay = target.points * 50; earn(pay); tell(`Target destroyed: +$${pay.toLocaleString('en-US')}`) }
    },
  })
  const range = createRange({ scene, map, colliders, fracture, quality })
  const tank = createTank({ map, colliders, emit, finish }), tracers = createTracers({ scene }); scene.add(tank.model)
  const { body } = tank, aim = body.aim = { yaw: 0, pitch: 0 }, eye = new THREE.Vector3(), dir = new THREE.Vector3(), point = new THREE.Vector3(), q = {}
  const shells = createShells({ map, colliders, onHit: impact })

  function impact(hit) {
    const { x, y, z, target } = hit, soft = !target && hit.ny > .5
    const piece = target && fracture.pieces.find(item => !item.broken && item.shape === target) || null
    if (piece) fracture.hit(piece, hit, { x: hit.dx * 17, y: hit.dy * 17 + 2, z: hit.dz * 17 })
    sparks.blast(x, y + (soft ? .3 : 0), z, SHELL_BLAST, soft); shake(Math.max(0, 1 - Math.hypot(x - ear.x, z - ear.z) / 90) * .7) // The game passes every blast on to blast() below.
    if (target && target.vx !== undefined && target.heading !== undefined) { struck(target, hit); fracture.debris(x, y, z, { kind: 'glass', count: 10, speed: 8, size: .2 }); fracture.debris(x, y, z, { kind: 'metal', count: 5, speed: 7, size: .35 }) }
    else if (target && !piece) fracture.debris(x + hit.nx * .3, y + hit.ny * .3, z + hit.nz * .3, { kind: 'concrete', count: 12, speed: 8, size: .32 }) // A wall that stands: chips fly off.
  }
  function fireGun() {
    const shot = tank.fire(); if (!shot) return false
    shells.add(shot); fire.muzzle(shot.x, shot.y, shot.z, shot.dx, shot.dy, shot.dz, 5.5); play('cannon', { volume: 1 }); shake(.9)
    const ground = map.heightAt(shot.x, shot.z), low = shot.y - ground < 5
    for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 5; if (low) sparks.smoke.add(shot.x + Math.cos(a), ground + .2, shot.z + Math.sin(a), Math.cos(a) * v, .6 + Math.random(), Math.sin(a) * v, { life: 2.5, size: .7, grow: 1.6, drag: 1.6, color: [.5, .44, .36] }) }
    for (let i = 0; i < 9; i++) sparks.smoke.add(shot.x + shot.dx * i * .5, shot.y + shot.dy * i * .5, shot.z + shot.dz * i * .5, shot.dx * (8 - i * .5), .5, shot.dz * (8 - i * .5), { life: .9 + Math.random() * .7, size: .35 + i * .07, grow: 1.5, drag: 2.6, color: [.5, .48, .45] })
    return true
  }

  // ---- Aiming: what lies in the middle of the picture, and a ring where the gun points ----
  const picture = draw => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128; const g = canvas.getContext('2d'); g.translate(64, 64); draw(g); const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; return t }
  const sprite = (draw, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture(draw), depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false, fog: false })); s.scale.setScalar(size); s.renderOrder = 60; s.visible = false; scene.add(s); return s }
  const web = typeof document !== 'undefined' && document.createElement
  const cross = web && sprite(g => { g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 9; const line = () => { g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x * 20, y * 20); g.lineTo(x * 46, y * 46) } g.stroke() }; line(); g.strokeStyle = '#fff'; g.lineWidth = 4; line(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill() }, .05)
  const ring = web && sprite(g => { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke() }, .034)
  const green = new THREE.Color(0xd7f36b), red = new THREE.Color(0xff6a4a), grey = new THREE.Color(0xffffff)
  /** How far one can see from a point: the ground, a wall or a target. */
  function sight(from, way, most = REACH) {
    let best = fracture.ray(from, way, most)?.distance ?? most, step = 2
    for (let d = 4; d < best; d += step) { if (map.groundAt(from.x + way.x * d, from.z + way.z * d, q).y > from.y + way.y * d) { best = d - step / 2; break } step = Math.min(8, 2 + d * .03) }
    for (let d = 6; d < best; d += 3) { const px = from.x + way.x * d, py = from.y + way.y * d, pz = from.z + way.z * d; let wall = false; colliders.query(px, pz, .4, shape => wall = (shape.tag === 'building' || shape.tag === 'tower') && py > shape.minY && py < shape.maxY && Math.hypot(px - shape.x, pz - shape.z) < (shape.r || Math.hypot(shape.hx, shape.hz)) + .5 && colliders.circleHit(shape, px, pz, .4, {})); if (wall) { best = d; break } }
    return best
  }
  /** Lays the gun on what the middle of the camera looks at. */
  function lookAlong(camera) {
    camera.getWorldDirection(dir); eye.copy(camera.position).addScaledVector(dir, Math.max(0, Math.hypot(body.x - camera.position.x, body.z - camera.position.z) + 4)) // From just beyond the tank itself.
    const far = sight(eye, dir); point.copy(eye).addScaledVector(dir, far); state.far = Math.hypot(point.x - body.x, point.z - body.z)
    const t = state.far / 260, dy = point.y + 1.6 * t * t - (body.y + 1.95); aim.yaw = Math.atan2(point.x - body.x, -(point.z - body.z)); aim.pitch = Math.atan2(dy, Math.max(2, state.far))
  }
  return {
    fracture, range, tank, shells, state, fire: fireGun, aim, sound,
    /** Before the vehicle moves: a wall in its way breaks and takes some of its speed. */
    sweep(moving, dt) { const kept = fracture.sweep(moving, dt); if (kept < 1) { moving.vx *= kept; moving.vz *= kept } },
    /** An explosion anywhere: what stands close by breaks. */
    blast(x, y, z, size) { if (fracture.pieces.length) fracture.blast(x, y, z, Math.min(16, size * .3), 9 + size * .16) },
    debris: fracture.debris,
    /** yaw: where the camera looks, for the ears. */
    update(dt, focus, camera, yaw) {
      Object.assign(ear, { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw })
      for (let i = pending.length - 1; i >= 0; i--) if ((pending[i].left -= dt) <= 0) { const { x, y, z } = pending.splice(i, 1)[0]; sparks.blast(x, y + .4, z, 13, true); shake(Math.max(0, 1 - Math.hypot(x - ear.x, z - ear.z) / 70) * .6) }
      shells.update(dt, bodies()); fracture.update(dt, focus, camera); range.update(dt, focus, camera)
      if (state.broken && Math.hypot(focus.x - range.spots.tank.x, focus.z - range.spots.tank.z) > 420) this.reset() // Nobody is looking: the crew sets everything up again.
    },
    /** After the camera has moved. driving: the player is in the tank. */
    present(camera, driving) {
      state.aimed = driving; tracers.update(shells.list); if (!web) return
      cross.visible = ring.visible = driving; if (!driving) return
      lookAlong(camera); cross.position.copy(camera.position).addScaledVector(dir, 20)
      const m = body.muzzle(); eye.set(m.x, m.y, m.z); tank.model.userData.gun.updateWorldMatrix(true, false); tank.model.userData.gun.getWorldDirection(dir).negate(); point.copy(eye).addScaledVector(dir, Math.max(12, sight(eye, dir))); ring.position.copy(point).sub(camera.position); const d = ring.position.length(); ring.position.multiplyScalar(20 / d).add(camera.position)
      ring.material.color.copy(body.reload < 1 ? red : Math.hypot(ring.position.x - cross.position.x, ring.position.y - cross.position.y, ring.position.z - cross.position.z) < .35 ? green : grey)
    },
    setNight(n) { range.setNight(n); tank.setNight(n) },
    setQuality(value) { fracture.setQuality(value) },
    /** Puts everything that was broken back in its place. */
    reset() { state.broken = 0; pending.length = 0; shells.clear(); fracture.reset(); for (const target of range.targets) target.hit = false },
    destroy() { shells.clear(); range.destroy(); fracture.destroy(); tracers.dispose(); tank.dispose(); if (web) for (const s of [cross, ring]) { scene.remove(s); s.material.map.dispose(); s.material.dispose() } },
  }
}
