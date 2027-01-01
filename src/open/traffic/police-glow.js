// Red and blue light that the sirens throw on the road, plus glare around the light bar. One instanced mesh and one point
// cloud for all units: two draw calls, no real lights.
import * as THREE from 'three'
import { WET } from '../wet.js'

function radial(size = 64) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.min(1, Math.hypot(x - size / 2 + .5, y - size / 2 + .5) / (size / 2)), v = Math.round(255 * (1 - d) ** 2.2), i = (y * size + x) * 4
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true
  return texture
}
/** Two quick flashes per side, one side after the other. */
export function flash(time, side) {
  const t = (time * 1.9 + (side ? .5 : 0)) % 1
  return t < .1 || (t > .16 && t < .26) ? 1 : t < .36 ? .25 : 0
}

export function createGlow(scene, most) {
  const texture = radial(), additive = { map: texture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: true }
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const pools = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ ...additive, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), most * 3)
  const place = new Float32Array(most * 6), tint = new Float32Array(most * 6), cloud = new THREE.BufferGeometry()
  cloud.setAttribute('position', new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage))
  cloud.setAttribute('color', new THREE.BufferAttribute(tint, 3).setUsage(THREE.DynamicDrawUsage))
  const glare = new THREE.Points(cloud, new THREE.PointsMaterial({ ...additive, size: 2.6, sizeAttenuation: true, vertexColors: true }))
  pools.frustumCulled = glare.frustumCulled = false; pools.renderOrder = 3; glare.renderOrder = 6
  pools.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  pools.count = 0; cloud.setDrawRange(0, 0)
  scene.add(pools, glare)
  const item = new THREE.Object3D(), color = new THREE.Color()
  item.rotation.order = 'YXZ'
  function update(units, time, night) {
    let n = 0, p = 0
    const power = .16 + night * .8
    for (const u of units) {
      const c = Math.cos(u.heading), s = Math.sin(u.heading), f = u.lampAhead || 0
      if (u.siren) for (const side of [0, 1]) {
        const on = flash(time + u.phase, side), x = (side ? 1 : -1) * .5
        if (!on) continue
        item.position.set(u.x + c * x * 5, u.y + .1, u.z + s * x * 5); item.rotation.set(u.pitch, -u.heading, -u.roll); item.scale.set(13, 1, 13); item.updateMatrix()
        pools.setMatrixAt(n, item.matrix); pools.setColorAt(n++, side ? color.setRGB(.05, .2, 1).multiplyScalar(on * power) : color.setRGB(1, .04, .03).multiplyScalar(on * power))
        place[p * 3] = u.x + c * x + s * f; place[p * 3 + 1] = u.y + (u.lampHeight ?? u.height + .12); place[p * 3 + 2] = u.z + s * x - c * f
        const g = on * (.55 + night * .9)
        tint[p * 3] = side ? .12 * g : g; tint[p * 3 + 1] = side ? .3 * g : .1 * g; tint[p * 3 + 2] = side ? g : .08 * g; p++
      }
      if (night > .15 && !u.wrecked) {
        // Headlights on the road ahead.
        item.position.set(u.x + s * 11, u.y + .12 + Math.sin(u.pitch) * 11, u.z - c * 11); item.rotation.set(u.pitch, -u.heading, -u.roll); item.scale.set(8, 1, 19); item.updateMatrix()
        pools.setMatrixAt(n, item.matrix); pools.setColorAt(n++, color.setRGB(.5, .46, .36).multiplyScalar(night * (1 - .6 * WET.uWet.value))) // A wet road throws most of the light on, away from the car.
      }
    }
    pools.count = n; cloud.setDrawRange(0, p)
    if (n) { pools.instanceMatrix.needsUpdate = true; pools.instanceColor.needsUpdate = true }
    if (p) { cloud.attributes.position.needsUpdate = true; cloud.attributes.color.needsUpdate = true }
  }
  return { update, destroy() { scene.remove(pools, glare); plane.dispose(); cloud.dispose(); pools.material.dispose(); glare.material.dispose(); texture.dispose(); pools.dispose() } }
}
