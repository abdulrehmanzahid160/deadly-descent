// The light aircraft: simulation (plane-sim.js) plus model (public/models/aircraft/plane.glb).
import { glossy } from '../glossy.js'
import * as THREE from 'three'
import { cabin, common, dress, hinge, kit, lacquer } from './dress.js'
import { createPlaneSim } from './plane-sim.js'

const LENS = { lensLeft: 'red', lensBeacon: 'red', lensRight: 'green', lensTail: 'white' }
const load = () => kit('plane', root => {
  const { lens } = common()
  let paint
  root.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    if (name === 'paint') part.material = paint ??= lacquer(part.material, { clearcoat: .8 })
    if (name === 'glass') part.material = glossy({ name, color: 0x1a2429, roughness: .04, transparent: true, opacity: .26, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.3 })
    if (name === 'lens') part.material = lens[LENS[part.name]]
    part.castShadow = name === 'paint'; part.receiveShadow = name !== 'glass'
  })
  hinge(root, ['spinner', 'blades'], 0, 1.157, -1.735)
  hinge(root, 'rudder', 0, 1.09, 4.355); hinge(root, 'elevator', 0, 1.35, 3.625)
  hinge(root, 'aileronL', -2.74, .76, .925); hinge(root, 'aileronR', 2.74, .76, .925)
  hinge(root, 'wheelL', -1.288, .176, -.348); hinge(root, 'wheelR', 1.288, .176, -.348)
  cabin(root, ['cabin'], 75)
  return root
})

const HINGE_R = new THREE.Vector3(1.64, .355, -.62).normalize(), HINGE_L = new THREE.Vector3(1.64, -.355, .62).normalize(), HINGE_RUDDER = new THREE.Vector3(0, 1.21, .08).normalize()

export async function createPlane({ map, colliders, emit }) {
  const root = (await load()).clone(true), body = createPlaneSim({ map, colliders, emit })
  body.seat = { x: -.25, y: 1.63, z: .22 }; body.door = { x: -1.5, z: 1.75 }; body.camera = { distance: 13, height: 3.6 }
  const part = name => root.getObjectByName(name), wheels = [part('wheelLPivot'), part('wheelRPivot')], gear = part('gear'), gearY = gear.position.y
  const elevator = part('elevatorPivot'), rudder = part('rudderPivot'), left = part('aileronLPivot'), right = part('aileronRPivot')
  let roll = 0, hang = 0
  return dress(body, map, root, {
    rest: b => b.standHeight, pivot: b => b.massHeight, lamp: 14,
    spinners: [{ name: 'spinnerPivot', fade: 'blades', axis: 'z', radius: .96, speed: 57, sign: -1, veil: .5, hide: .9, map: common().propDisc, shift: -.02 }],
    lights: [[-4.4, 1.12, .02, 0xff2018, .8], [4.4, 1.12, .02, 0x20ff60, .8], [0, 1.27, 4.76, 0xffffff, .7], [0, 1.84, 1.6, 0xff2a1a, 1.5, 'beacon'], [-2.2, .82, -.45, 0xfff2d8, 1.3, 'lamp']],
    animate: dt => {
      const c = body.controls, speed = body.vx * Math.sin(body.heading) - body.vz * Math.cos(body.heading)
      elevator.rotation.x = -c.pitch * .32
      rudder.quaternion.setFromAxisAngle(HINGE_RUDDER, c.rudder * .42)
      right.quaternion.setFromAxisAngle(HINGE_R, -c.roll * .32); left.quaternion.setFromAxisAngle(HINGE_L, c.roll * .32)
      if (body.onGround) roll = (roll - speed * dt / .175) % (Math.PI * 2)
      hang += (body.gear - hang) * (1 - Math.exp(-dt * 25))
      gear.position.y = gearY - hang
      for (const wheel of wheels) { wheel.rotation.x = roll; wheel.position.y = .176 - hang }
    },
  })
}
