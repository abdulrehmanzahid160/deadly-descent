// Arms and legs put where they should point, on top of whatever clip is playing. Call it after the avatar's own update.
import * as THREE from 'three'

// Where the limbs point, seen from the person: x to the right, y towards the head, z to the back. Mirrored for the left side.
const POSES = {
  fall: { UpperArm: [.9, .28, .3], Forearm: [.35, .9, .25], Thigh: [.34, -.9, .12], Calf: [.2, -.62, .75] },
  glide: { UpperArm: [.62, .7, -.3], Forearm: [.05, .98, -.06], Thigh: [.13, -.94, -.34], Calf: [.06, -.97, .2] },
  float: { UpperArm: [.86, .02, -.3], Forearm: [.72, .16, -.66] }, // In the water, arms spread at the surface.
  stop: { UpperArm: [.78, .12, -.62], Forearm: [.12, .96, -.26] }, // An officer holds up the traffic.
  wave: { UpperArm: [.72, .5, -.32], Forearm: [.12, .97, -.16] },
}
const ONE_ARM = { stop: ['R'], wave: ['R'] }, BOTH = ['L', 'R']
const CHILD = { UpperArm: 'Forearm', Forearm: 'Hand', Thigh: 'Calf', Calf: 'Foot' }

/** person: the object that holds the skeleton. Returns pose(name, amount 0..1, sway): sway moves the forearms from side to side. */
export function createPose(person) {
  const bones = new Map(), from = new THREE.Vector3(), to = new THREE.Vector3(), here = new THREE.Vector3(), q = new THREE.Quaternion(), world = new THREE.Quaternion(), body = new THREE.Quaternion()
  const bone = name => { if (!bones.has(name)) bones.set(name, person.getObjectByName?.(`Bip01_${name}`) || null); return bones.get(name) }
  return (name, amount = 1, sway = 0) => {
    if (!(amount > 0) || !person.updateWorldMatrix) return
    person.updateWorldMatrix(true, true); person.getWorldQuaternion(body)
    for (const [part, [x, y, z]] of Object.entries(POSES[name])) for (const side of ONE_ARM[name] || BOTH) {
      const limb = bone(`${side}_${part}`), next = bone(`${side}_${CHILD[part]}`); if (!limb || !next) continue
      const across = part === 'Forearm' ? x + sway : x
      limb.getWorldPosition(here); next.getWorldPosition(from).sub(here).normalize(); to.set(side === 'L' ? -across : across, y, z).normalize().applyQuaternion(body)
      q.setFromUnitVectors(from, to); if (amount < 1) q.slerp(world.identity(), 1 - amount)
      limb.getWorldQuaternion(world); q.multiply(world); limb.parent.getWorldQuaternion(world).invert(); limb.quaternion.copy(world.multiply(q)); limb.updateWorldMatrix(false, true)
    }
  }
}
