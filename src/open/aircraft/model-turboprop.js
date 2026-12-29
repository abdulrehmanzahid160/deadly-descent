import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { common, hinge, kit } from './dress.js'
import { gearAnimator, prepareFinish, rigParts } from './model-fighter.js'

const dims = { length: 10.74, span: 12.68, height: 4.35, halfWidth: .7, noseZ: -4.62, tailZ: 6.12, wingZ: .38, wingY: 1.56 }
const gear = { noseZ: -2.919, mainZ: 0, track: 1.823, radius: .251 }
const load = () => kit('turboprop', root => {
  prepareFinish(root)
  rigParts(root, { aileronL: [-4.98, 1.65, .26], aileronR: [4.98, 1.65, .26], rudder: [0, 2.39, 4.77], elevator: [0, 2.33, 5.28] }, 'flightControls')
  rigParts(root, { gear: [0, 1.49, 0], wheelL: [-gear.track, gear.radius, 0], wheelR: [gear.track, gear.radius, 0], noseWheel: [0, .179, gear.noseZ] }, 'landingGear')
  hinge(root, 'blades', 0, 1.528, -4.15)
  hinge(root, ['door', 'doorGlass'], -.60, 1.38, -1.09)
  return root
})
const tailHinge = new THREE.Vector3(0, 1, .42).normalize()
const stepMaterial = new THREE.MeshStandardMaterial({ color: 0x46484b, roughness: .6, metalness: .36 })
const stepShape = new THREE.BoxGeometry(.41, .065, .36)
let exhaustMaterial, exhaustShape

export async function loadAirframe() {
  const root = clone(await load())
  const left = root.getObjectByName('aileronLJoint'), right = root.getObjectByName('aileronRJoint')
  const rudder = root.getObjectByName('rudderJoint'), elevator = root.getObjectByName('elevatorJoint')
  const door = root.getObjectByName('doorPivot'), animateGear = gearAnimator(root, gear.track, gear.radius, .179, 1.49, 1.20)
  const step = new THREE.Mesh(stepShape, stepMaterial)
  step.position.set(-.8, .67, -.76)
  if (!exhaustShape) {
    const ports = [-1, 1].map(side => common().circle.clone().rotateY(side * Math.PI / 2)
      .scale(1, .080, .135).translate(side * .52, 1.21, -3.49))
    exhaustShape = mergeGeometries(ports)
    for (const port of ports) port.dispose()
    exhaustMaterial = new THREE.MeshBasicMaterial({
      color: 0xff8d51, map: common().glow, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending,
    })
  }
  const exhaust = new THREE.Mesh(exhaustShape, exhaustMaterial)
  exhaust.visible = false
  root.add(step, exhaust)
  let open = 1
  const animateDoor = () => {
    door.rotation.y = -open * 1.53
    step.position.x = -.54 - open * .34
    step.position.y = 1.19 - open * .52
    step.visible = open > .045
  }
  animateDoor()
  return {
    root, dims, gear, seat: { x: -.29, y: 2.20, z: -.92 },
    cabin: { x: 0, y: 2.04, z: .04 }, door: { x: -1.31, z: -.72 }, camera: { distance: 20, height: 5 },
    spinners: [{ name: 'bladesPivot', fade: 'blades', axis: 'z', radius: 1.13, speed: 88, sign: -1, veil: .61, hide: .97, map: common().propDisc, shift: -.02 }],
    lights: [[-6.2, 1.81, .55, 0xff201a, .92], [6.2, 1.81, .55, 0x27ff68, .92], [0, 4.27, 5.48, 0xff3722, 1, 'beacon']],
    lamp: 19,
    animate(body, dt) {
      const c = body.controls
      left.rotation.x = c.roll * .31
      right.rotation.x = -c.roll * .31
      elevator.rotation.x = -c.pitch * .34
      rudder.quaternion.setFromAxisAngle(tailHinge, c.rudder * .41)
      animateGear(body, dt)
      exhaust.visible = !body.crashed && body.engine * body.throttle > .62
      open += ((body.engine > .05 ? 0 : 1) - open) * (1 - Math.exp(-2.8 * dt))
      animateDoor()
    },
  }
}
