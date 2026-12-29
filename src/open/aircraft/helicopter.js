// The helicopter: simulation (heli-sim.js) plus model (public/models/aircraft/helicopter.glb).
// Model nodes: outer, back, inner, glass, seats, dash, dashboard, mainHub, mainBlades, tailRotor. Skids at y = 0, mast at z = 0.
import * as THREE from 'three'
import { smoothstep } from '../core/noise.js'
import { cabin, common, dress, hinge, kit, lacquer } from './dress.js'
import { createHeliSim } from './heli-sim.js'

const load = () => kit('helicopter', root => {
  root.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    if (name === 'outer' || name === 'back') part.material = lacquer(part.material)
    if (name === 'glass') part.material = new THREE.MeshPhysicalMaterial({ name, color: 0x0c1418, roughness: .04, transparent: true, opacity: .4, depthWrite: false, clearcoat: 1, envMapIntensity: 1.3 })
    part.castShadow = name !== 'glass' && name !== 'inner'; part.receiveShadow = name !== 'glass'
  })
  hinge(root, ['mainHub', 'mainBlades'], 0, 2.988, 0)
  hinge(root, 'tailRotor', .112, 2.14, 5.887)
  cabin(root, ['seats', 'dash', 'dashboard'], 75)
  return root
})

export async function createHelicopter({ map, colliders, emit }) {
  const root = (await load()).clone(true), body = createHeliSim({ map, colliders, emit }), { rotorDisc } = common()
  body.seat = { x: .37, y: 1.83, z: -1.74 }; body.door = { x: 1.75, z: -1.9 }; body.camera = { distance: 15, height: 4.6 }
  // Turns about its centre of mass in the air and about the skids on the ground.
  const middle = b => 1.7 * smoothstep(0, 1.5, b.altitude)
  return dress(body, map, root, {
    rest: middle, pivot: middle, lamp: 9,
    spinners: [
      { name: 'mainHubPivot', fade: 'mainBlades', axis: 'y', radius: 5.1, speed: 27, veil: .85, hide: .72, map: rotorDisc, shift: .03 },
      { name: 'tailRotorPivot', fade: 'tailRotor', axis: 'x', radius: .56, speed: 41, veil: .8, hide: .55, map: rotorDisc },
    ],
    lights: [[-1.44, 1.93, 4.46, 0xff2018, .8], [1.44, 1.93, 4.46, 0x20ff60, .8], [0, 2.3, 7.2, 0xffffff, .7], [0, 3.95, 6.1, 0xff2a1a, 1.7, 'beacon'], [0, .66, -2.62, 0xfff2d8, 1.5, 'lamp']],
  })
}
