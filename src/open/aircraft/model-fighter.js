import { glossy } from '../glossy.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { common, hinge, kit, lacquer } from './dress.js'

// Rigid moving parts share one draw per material, with a bone at each hinge.
export function rigParts(root, pivots, name) {
  root.updateMatrixWorld(true)
  const geometries = [], bones = []
  let material
  for (const [id, at] of Object.entries(pivots)) {
    const part = root.getObjectByName(id)
    const source = part.isMesh ? part : part.getObjectByProperty('isMesh', true)
    const geometry = source.geometry.clone()
    // glTF can quantize these attributes. Skinning needs dequantized float positions.
    for (const [key, width] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const attribute = geometry.getAttribute(key), values = new Float32Array(attribute.count * width)
      for (let i = 0; i < attribute.count; i++) {
        values[i * width] = attribute.getX(i)
        values[i * width + 1] = attribute.getY(i)
        if (width === 3) values[i * width + 2] = attribute.getZ(i)
      }
      geometry.setAttribute(key, new THREE.BufferAttribute(values, width))
    }
    geometry.applyMatrix4(source.matrixWorld)
    const count = geometry.getAttribute('position').count
    const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) { indices[i * 4] = bones.length; weights[i * 4] = 1 }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    const joint = new THREE.Bone()
    joint.name = `${id}Joint`
    joint.position.fromArray(at)
    bones.push(joint)
    geometries.push(geometry)
    material = source.material
    part.removeFromParent()
  }
  const geometry = mergeGeometries(geometries)
  for (const single of geometries) single.dispose()
  const mesh = new THREE.SkinnedMesh(geometry, material)
  mesh.name = name
  mesh.add(...bones)
  root.add(mesh)
  mesh.bind(new THREE.Skeleton(bones))
  // Include room for the control surfaces and struts to move around their hinges.
  mesh.computeBoundingSphere()
  mesh.boundingSphere.radius += 1.6
}

export function prepareFinish(root) {
  let paint, glass
  root.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    if (name === 'paint') part.material = paint ??= lacquer(part.material, { clearcoat: .88, clearcoatRoughness: .11 })
    if (name === 'glass') {
      part.material = glass ??= glossy({
        name, color: 0x6e8493, roughness: .06, metalness: 0, clearcoat: .8,
        transparent: true, opacity: .23, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.35,
      })
      part.renderOrder = 1
    }
    part.castShadow = part.name === 'shell'
    part.receiveShadow = name !== 'glass'
  })
}

export function gearAnimator(root, track, radius, noseRadius, mainY, noseY) {
  const left = root.getObjectByName('wheelLJoint'), right = root.getObjectByName('wheelRJoint')
  const nose = root.getObjectByName('noseWheelJoint'), struts = root.getObjectByName('gearJoint')
  nose.rotation.order = 'YXZ'
  let spin = 0, frontSpin = 0
  return (body, dt) => {
    if (body.onGround) {
      const speed = body.vx * Math.sin(body.heading) - body.vz * Math.cos(body.heading)
      spin = (spin - speed * dt / radius) % (Math.PI * 2)
      frontSpin = (frontSpin - speed * dt / noseRadius) % (Math.PI * 2)
    }
    const up = 1 - body.gearDown
    left.position.set(-track * (1 - up * .58), radius + up * (mainY - radius), 0)
    right.position.set(track * (1 - up * .58), radius + up * (mainY - radius), 0)
    left.rotation.set(spin, 0, up * 1.34)
    right.rotation.set(spin, 0, -up * 1.34)
    nose.position.y = noseRadius + up * (noseY - noseRadius)
    nose.rotation.set(frontSpin, body.onGround ? -body.controls.rudder * .34 : 0, up * 1.15, 'YXZ')
    struts.scale.y = Math.max(.001, 1 - up)
  }
}

const dims = { length: 14.36, span: 9.13, height: 5.17, halfWidth: .83, noseZ: -9.25, tailZ: 5.11, wingZ: .13, wingY: 1.55 }
const gear = { noseZ: -5, mainZ: 0, track: 1.686, radius: .384 }
const surfaces = {
  aileronL: [-.89, 1.56, 2.35], aileronR: [.89, 1.56, 2.35], rudder: [0, 2.9, 3.97],
}
const load = () => kit('fighter', root => {
  prepareFinish(root)
  rigParts(root, surfaces, 'flightControls')
  rigParts(root, { gear: [0, 1.64, 0], wheelL: [-gear.track, gear.radius, 0], wheelR: [gear.track, gear.radius, 0], noseWheel: [0, .196, gear.noseZ] }, 'landingGear')
  hinge(root, 'canopy', 0, 2.43, -4.17)
  return root
})
const leftHinge = new THREE.Vector3(1, -.09, .42).normalize()
const rightHinge = new THREE.Vector3(1, .09, -.42).normalize()
const rudderHinge = new THREE.Vector3(0, 1, .49).normalize()
let exhaustMaterial

export async function loadAirframe() {
  const root = clone(await load())
  const left = root.getObjectByName('aileronLJoint'), right = root.getObjectByName('aileronRJoint')
  const rudder = root.getObjectByName('rudderJoint'), canopy = root.getObjectByName('canopyPivot')
  const animateGear = gearAnimator(root, gear.track, gear.radius, .196, 1.59, 1.56)
  exhaustMaterial ??= new THREE.MeshBasicMaterial({
    color: 0xff6521, map: common().glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const exhaust = new THREE.Mesh(common().circle, exhaustMaterial)
  exhaust.position.set(0, 2.11, 4.92)
  exhaust.renderOrder = 2
  exhaust.visible = false
  root.add(exhaust)
  let open = 1
  const animateCanopy = () => { canopy.rotation.x = open * .68 }
  animateCanopy()
  return {
    root, dims, gear, seat: { x: 0, y: 2.67, z: -5.03 },
    cabin: null, door: { x: -1.27, z: -4.61 }, camera: { distance: 24, height: 6 },
    spinners: [],
    lights: [[-4.49, 1.59, 2.17, 0xff2620, 1.1], [4.49, 1.59, 2.17, 0x2cff6b, 1.1], [0, 4.97, 4.7, 0xffffff, 1, 'beacon']],
    lamp: 26,
    animate(body, dt) {
      const c = body.controls
      left.quaternion.setFromAxisAngle(leftHinge, -.24 * (c.pitch + c.roll))
      right.quaternion.setFromAxisAngle(rightHinge, -.24 * (c.pitch - c.roll))
      rudder.quaternion.setFromAxisAngle(rudderHinge, c.rudder * .37)
      animateGear(body, dt)
      open += ((body.engine > .05 ? 0 : 1) - open) * (1 - Math.exp(-2.8 * dt))
      animateCanopy()
      const burn = body.crashed ? 0 : body.engine * body.throttle ** 3
      exhaust.visible = burn > .03
      exhaust.scale.setScalar(.60 * Math.sqrt(burn))
    },
  }
}
