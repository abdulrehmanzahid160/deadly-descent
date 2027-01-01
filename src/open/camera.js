import * as THREE from 'three'
import { clamp, lerp, wrapAngle } from './core/noise.js'

const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
export const CAMERA_MODES = { foot: ['near', 'far'], car: ['chase', 'far', 'hood', 'cockpit'], heli: ['chase', 'far', 'cockpit'], boat: ['chase', 'far', 'cockpit'], plane: ['chase', 'far', 'cockpit', 'cabin'] }

/** One camera for everything: over the shoulder, behind a vehicle, on the bonnet, in the seat, or orbiting the title screen. */
export function createCameraRig(camera, { map, colliders }) {
  const position = new THREE.Vector3(), target = new THREE.Vector3(), seat = new THREE.Vector3(), turnQuat = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ')
  const rig = { yaw: 0, pitch: .12, lookYaw: 0, lookPitch: 0, shake: 0, modes: { foot: 0, car: 0, heli: 0, plane: 0, boat: 0 }, distance: 5, inside: null }
  let time = 0
  /** How far the camera may sit behind its target before a building gets in the way. */
  function clearDistance(x, y, z, dx, dy, dz, distance) {
    for (let d = .6; d < distance; d += .5) {
      let blocked = false
      const px = x + dx * d, py = y + dy * d, pz = z + dz * d
      colliders.query(px, pz, .35, shape => {
        if (shape.tag !== 'building' || py < shape.minY - .3 || py > shape.maxY + .3) return false
        const lx = Math.abs((px - shape.x) * (shape.cos ?? 1) + (pz - shape.z) * (shape.sin ?? 0)), lz = Math.abs(-(px - shape.x) * (shape.sin ?? 0) + (pz - shape.z) * (shape.cos ?? 1))
        blocked = shape.kind === 'circle' ? Math.hypot(px - shape.x, pz - shape.z) < shape.r + .3 : lx < shape.hx + .3 && lz < shape.hz + .3
        return blocked
      })
      if (blocked) return Math.max(.5, d - .5)
    }
    return distance
  }
  function orbit(dt, x, y, z, yaw, pitch, distance, shoulder = 0) {
    const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dz = Math.cos(yaw) * cp, dy = Math.sin(pitch)
    const tx = x + Math.cos(yaw) * shoulder, tz = z + Math.sin(yaw) * shoulder
    const free = clearDistance(tx, y, tz, dx, dy, dz, distance)
    rig.distance = free < rig.distance ? free : lerp(rig.distance, free, ease(4, dt))
    position.set(tx + dx * rig.distance, y + dy * rig.distance, tz + dz * rig.distance)
    position.y = rig.inside ? clamp(position.y, rig.inside.y + .3, rig.inside.top - .35) : Math.max(position.y, map.heightAt(position.x, position.z) + .35)
    target.set(tx, y, tz)
  }
  function applyFov(fov, dt, near) {
    const wide = camera.aspect < 1 ? 14 : 0
    camera.fov += (fov + wide - camera.fov) * ease(5, dt)
    if (camera.near !== near) camera.near = near
    camera.updateProjectionMatrix()
  }
  /** view: { mode, x, y, z, heading, pitch, roll, vx, vz, speed, boost, model, seat, hint } */
  function update(dt, view, look) {
    time += dt
    const idle = performance.now() - look.last > 1400, list = CAMERA_MODES[view.mode], name = list[rig.modes[view.mode] % list.length]
    const foot = view.mode === 'foot'
    const gun = !foot && view.hint?.free // A tank: the camera turns on its own, and the gun follows it.
    if (gun) { rig.yaw = wrapAngle(rig.yaw + look.x); rig.pitch = clamp(rig.pitch + look.y * .8, -.3, .6) } else if (foot) { rig.yaw = wrapAngle(rig.yaw + look.x); rig.pitch = clamp(rig.pitch + look.y, -.35, 1.1) } else {
      rig.lookYaw = clamp(rig.lookYaw + look.x, -Math.PI, Math.PI); rig.lookPitch = clamp(rig.lookPitch + look.y, -.5, .9)
      if (idle) { const back = ease(3, dt); rig.lookYaw -= rig.lookYaw * back; rig.lookPitch -= rig.lookPitch * back }
    }
    look.x = look.y = 0
    rig.shake *= Math.exp(-5 * dt)
    if (foot) {
      if (idle && view.speed > .6) rig.yaw = wrapAngle(rig.yaw + wrapAngle(view.heading - rig.yaw) * ease(view.speed > 3 ? 1.6 : .9, dt))
      orbit(dt, view.x, view.y + (view.wide ? 1.9 : 1.5), view.z, rig.yaw, rig.pitch, view.wide || (name === 'far' ? 5.4 : 3.1), view.wide ? 0 : .38)
      camera.position.copy(position); camera.lookAt(target); applyFov(view.wide ? 64 : 58, dt, .12)
      return name
    }
    if (gun) {
      const sight = name === 'hood' || name === 'cockpit', c = Math.cos(rig.pitch)
      if (sight) { // The gunner's sight on the roof of the turret, with some magnification.
        camera.position.set(view.x + Math.sin(rig.yaw) * 2.7, view.y + 2.75, view.z - Math.cos(rig.yaw) * 2.7); target.set(camera.position.x + Math.sin(rig.yaw) * c, camera.position.y - Math.sin(rig.pitch), camera.position.z - Math.cos(rig.yaw) * c)
      } else { orbit(dt, view.x, view.y + 3.7, view.z, rig.yaw, rig.pitch, view.hint.distance * (name === 'far' ? 1.5 : 1)); camera.position.copy(position) }
      camera.lookAt(target); jitter(view.speed); applyFov(sight ? 24 : 54, dt, sight ? .3 : .2)
      return name
    }
    if (name === 'cockpit' || name === 'hood' || name === 'cabin') {
      const eye = name === 'cabin' ? view.cabin : view.seat
      if (name !== 'hood') seat.set(eye.x, eye.y, eye.z); else seat.set(0, view.hood || 1.02, -(view.hoodZ || .55))
      view.model.updateWorldMatrix(true, false)
      camera.position.copy(view.model.localToWorld(seat))
      euler.set(-rig.lookPitch - .02, -rig.lookYaw, 0)
      camera.quaternion.copy(view.model.quaternion).multiply(turnQuat.setFromEuler(euler))
      jitter(view.speed); applyFov(name !== 'hood' ? 68 : 64 + Math.min(12, view.speed * .12), dt, .05)
      return name
    }
    const air = view.mode !== 'car' && view.mode !== 'boat', pace = Math.hypot(view.vx, view.vz)
    // Look along the travel direction a little, so slides are visible from behind.
    const travel = pace > 6 && view.speed > 0 ? clamp(wrapAngle(Math.atan2(view.vx, -view.vz) - view.heading), -.6, .6) * (air ? .15 : .45) : 0
    rig.yaw = wrapAngle(rig.yaw + wrapAngle(view.heading + travel - rig.yaw) * ease(air ? 3 : 5.5, dt))
    const base = view.hint?.distance || (view.length || 4.6) * 1.18 + 1, far = name === 'far' ? 1.65 : 1
    const pitch = air ? clamp(.2 - (view.mode === 'plane' ? view.pitch * .55 : 0), -.5, 1) : clamp(.2 - view.pitch * .8, -.1, .6)
    orbit(dt, view.x, view.y + (view.hint?.height || 1.15), view.z, rig.yaw + rig.lookYaw, clamp(pitch + rig.lookPitch, -.4, 1.35), (base + Math.min(1.8, pace * .02) + (view.boost ? .7 : 0)) * far)
    camera.position.copy(position); camera.lookAt(target)
    if (view.mode === 'plane') camera.rotateZ(-view.roll * .3)
    jitter(pace); applyFov(56 + Math.min(17, pace * .19) + (view.boost ? 6 : 0), dt, air ? .4 : .2)
    return name
  }
  function jitter(speed) {
    const amount = rig.shake * .1 + Math.max(0, speed - 45) * .00022
    if (amount < 1e-4) return
    camera.position.x += Math.sin(time * 71) * amount; camera.position.y += Math.sin(time * 93 + 1) * amount; camera.position.z += Math.sin(time * 83 + 2) * amount
  }
  /** Slow drift past the garage behind the title screen. */
  function title(dt, focus) {
    time += dt
    const angle = Math.sin(time * .07) * .38, portrait = camera.aspect < 1
    camera.position.set(focus.x + Math.sin(angle + .5) * (portrait ? 17 : 12.5), focus.y + 2.1 + Math.sin(time * .11) * .3, focus.z - Math.cos(angle + .5) * (portrait ? 17 : 12.5))
    camera.position.y = Math.max(camera.position.y, map.heightAt(camera.position.x, camera.position.z) + 1)
    camera.lookAt(focus.x + (portrait ? 0 : 3.4), focus.y + 1.3, focus.z); applyFov(46, dt, .2)
  }
  return Object.assign(rig, { update, title, cycle(mode) { rig.modes[mode] = (rig.modes[mode] + 1) % CAMERA_MODES[mode].length }, snap(yaw, pitch = rig.pitch) { rig.yaw = yaw; rig.pitch = pitch; rig.lookYaw = rig.lookPitch = 0; rig.distance = 3 } })
}
