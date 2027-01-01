// Inverse kinematics: the end of a limb is put where it should be and the joints follow. Feet stand on every step, kerb and slope, and
// the driver's hands hold the steering wheel. Call these after the avatar's own update; the clips write the joints anew every frame.
import * as THREE from 'three'

const clamp = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0)
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), dir = new THREE.Vector3(), bend = new THREE.Vector3(), knee = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3()
const turn = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), still = new THREE.Quaternion()
const at = (node, out) => out.setFromMatrixPosition(node.matrixWorld)

/** Turns a joint by a world rotation and brings everything below it up to date. */
function rotate(joint, by) {
  joint.matrixWorld.decompose(from, world, to); joint.parent.matrixWorld.decompose(from, parent, to)
  joint.quaternion.copy(parent.invert().multiply(by).multiply(world)); joint.updateWorldMatrix(false, true)
}
function aim(joint, point, goal) {
  at(joint, a); at(point, b).sub(a); if (b.lengthSq() < 1e-10) return
  to.copy(goal).sub(a); if (to.lengthSq() < 1e-10) return
  rotate(joint, turn.setFromUnitVectors(b.normalize(), to.normalize()))
}
/**
 * Two joints, one exact answer: upper and lower turn so that end comes to goal (world). The limb keeps bending the way it bends now;
 * hint (world direction) is used when it is straight. Returns how far short it falls, 0 when the goal is within reach.
 */
export function solveLimb(upper, lower, end, goal, hint = UP) {
  at(upper, a); at(lower, b); at(end, c)
  const one = a.distanceTo(b), two = b.distanceTo(c); dir.copy(goal).sub(a)
  const asked = dir.length(), reach = clamp(asked, Math.abs(one - two) + .001, (one + two) * .999); if (asked < 1e-5) return 0
  dir.divideScalar(asked); bend.copy(b).sub(a).addScaledVector(dir, -dir.dot(bend))
  if (bend.lengthSq() < 1e-5) bend.copy(hint).addScaledVector(dir, -dir.dot(hint))
  if (bend.lengthSq() < 1e-8) bend.set(dir.y, -dir.x, .01).addScaledVector(dir, -dir.dot(bend))
  const along = (one * one - two * two + reach * reach) / (2 * reach), side = Math.sqrt(Math.max(0, one * one - along * along))
  knee.copy(a).addScaledVector(dir, along).addScaledVector(bend.normalize(), side); c.copy(a).addScaledVector(dir, reach)
  const last = c.clone(); aim(upper, lower, knee); aim(lower, end, last)
  return Math.max(0, asked - reach)
}

const LOWEST = -.5, HIGHEST = .22 // How far the hips may go down for a foot on a lower step, or up.
/**
 * Feet on uneven ground. avatar: an Avatar; floorAt(x, z, y): the height of what somebody at height y stands on there.
 * Returns update(dt, active): on level ground it costs a few height checks and nothing else.
 */
export function createFootIk(avatar, floorAt) {
  const bone = name => avatar.object.getObjectByName(`Bip01_${name}`), root = avatar.object, goal = new THREE.Vector3(), toe = new THREE.Vector3(), normal = new THREE.Vector3(), ahead = new THREE.Vector3()
  const legs = ['L', 'R'].map(side => ({ thigh: bone(`${side}_Thigh`), calf: bone(`${side}_Calf`), foot: bone(`${side}_Foot`), toe: bone(`${side}_Toe0`), offset: 0, tilt: 0, foot0: new THREE.Quaternion(), x: 0, y: 0, z: 0 }))
  const state = { hips: 0, weight: 0, working: false }
  if (legs.some(leg => !leg.thigh || !leg.calf || !leg.foot || !leg.toe)) return { update() {}, state, legs }
  function update(dt, active = true) {
    const ease = rate => 1 - Math.exp(-rate * dt), base = root.position.y
    state.weight += ((active ? 1 : 0) - state.weight) * ease(12); if (!active && state.weight < .02) { state.weight = state.hips = 0; for (const leg of legs) leg.offset = leg.tilt = 0; state.working = false; return }
    root.updateWorldMatrix(true, true)
    for (const leg of legs) {
      at(leg.foot, goal); at(leg.toe, toe); leg.x = goal.x; leg.y = goal.y; leg.z = goal.z
      // The highest of what is under the heel and the ball of the foot carries it; a straight rise between them is a slope.
      const heel = floorAt(goal.x, goal.z, base), ball = floorAt(toe.x, toe.z, base), middle = floorAt((goal.x + toe.x) / 2, (goal.z + toe.z) / 2, base), run = Math.hypot(toe.x - goal.x, toe.z - goal.z)
      const slope = Math.abs(middle - (heel + ball) / 2) < .025 && run > .05 ? clamp(Math.atan2(ball - heel, run), -.5, .5) : 0
      const held = clamp(1 - (goal.y - base - .16) / .2, 0, 1) // A foot in the air hangs as the clip has it.
      const floor = slope ? heel : Math.max(heel, middle), wanted = clamp(floor - base, -.75, .6)
      leg.offset += (wanted - leg.offset) * ease(wanted > leg.offset ? 26 : 16); leg.tilt += (slope * held - leg.tilt) * ease(14)
    }
    const low = Math.min(legs[0].offset, legs[1].offset); state.hips += (clamp(low, LOWEST, HIGHEST) - state.hips) * ease(14)
    state.working = Math.abs(state.hips) > .004 || legs.some(leg => Math.abs(leg.offset) > .004 || Math.abs(leg.tilt) > .01); if (!state.working) return
    const k = state.weight; avatar.body.position.y += state.hips * k
    root.updateWorldMatrix(false, true); ahead.set(0, 0, -1).transformDirection(root.matrixWorld)
    for (const leg of legs) {
      leg.foot.matrixWorld.decompose(from, leg.foot0, to)
      goal.set(leg.x, leg.y + leg.offset * k, leg.z); solveLimb(leg.thigh, leg.calf, leg.foot, goal, ahead)
      // The foot keeps the angle it had, then leans with the slope.
      leg.foot.matrixWorld.decompose(from, world, to); turn.copy(leg.foot0).multiply(still.copy(world).invert()); rotate(leg.foot, turn)
      if (Math.abs(leg.tilt) > .01) { normal.crossVectors(ahead, UP).normalize(); rotate(leg.foot, turn.setFromAxisAngle(normal, leg.tilt * k)) }
    }
  }
  return { update, state, legs }
}

const GRIP = 1.28, MOST = 1.2 // Where the hands hold the rim (from its top) and how far they go round with it before they slide.
/** The hands on a steering wheel. Returns update(model, amount): model is a car with userData.steeringWheel. */
export function createHandIk(avatar) {
  const bone = name => avatar.object.getObjectByName(`Bip01_${name}`), rim = new THREE.Vector3(), wrist = new THREE.Vector3(), box = new THREE.Box3(), part = new THREE.Box3(), down = new THREE.Vector3(0, -1, 0)
  const arms = ['L', 'R'].map((side, i) => ({ sign: i ? 1 : -1, upper: bone(`${side}_UpperArm`), fore: bone(`${side}_Forearm`), hand: bone(`${side}_Hand`), finger: bone(`${side}_Finger2`) || bone(`${side}_Finger1`) })).filter(arm => arm.upper && arm.fore && arm.hand)
  const sizes = new WeakMap()
  /** The middle and the radius of the wheel, in its own space. */
  function measure(wheel) {
    if (sizes.has(wheel)) return sizes.get(wheel)
    box.makeEmpty(); wheel.traverse(node => { if (!node.isMesh || node !== wheel && node.parent !== wheel) return; node.geometry.boundingBox || node.geometry.computeBoundingBox(); part.copy(node.geometry.boundingBox); if (node !== wheel) { node.updateMatrix(); part.applyMatrix4(node.matrix) } box.union(part) })
    const size = box.isEmpty() ? null : { middle: box.getCenter(new THREE.Vector3()), radius: clamp((box.max.x - box.min.x) / 2, .12, .3) }
    sizes.set(wheel, size); return size
  }
  return {
    update(model, amount = 1) {
      const wheel = model?.userData?.steeringWheel, size = wheel?.parent && measure(wheel); if (!size || !(amount > 0)) return false
      wheel.updateWorldMatrix(true, false); avatar.object.updateWorldMatrix(true, true)
      const round = clamp(wheel.rotation.z, -MOST, MOST)
      for (const { sign, upper, fore, hand, finger } of arms) {
        const angle = round - sign * GRIP, x = -Math.sin(angle), y = Math.cos(angle), at0 = (out, r, back) => out.set(x * r * size.radius, y * r * size.radius, back).add(size.middle).multiply(wheel.scale).add(wheel.position).applyMatrix4(wheel.parent.matrixWorld)
        at0(wrist, 1.16, .075); at0(rim, .92, -.02)
        if (amount < 1) wrist.lerp(at(hand, goalless), 1 - amount)
        solveLimb(upper, fore, hand, wrist, down); if (finger) { at(hand, c); at(finger, to); rim.sub(c).setLength(1).multiplyScalar(c.distanceTo(to)).add(c); aim(hand, finger, rim.clone()) }
      }
      return true
    },
  }
}
const goalless = new THREE.Vector3()
