import * as THREE from 'three'
import { PHONE } from './device.js'

const LAYERS = /^(clearcoat|specular|sheen|ior|transmission|iridescence|thickness)/

/** A material with lacquer or a coloured shine. Phones get the plain kind, a little glossier: the second layer costs them too much. */
export function glossy(options) {
  if (!PHONE) return new THREE.MeshPhysicalMaterial(options)
  const plain = Object.fromEntries(Object.entries(options).filter(([name]) => !LAYERS.test(name)))
  return new THREE.MeshStandardMaterial({ ...plain, roughness: (options.roughness ?? 1) * (options.clearcoat ? .8 : 1) })
}
