// dev.html?demo=helicopter for the studio shots; add &world=1 to fly it over the real landscape.
import { loadHeroCar } from '../../vehicles.js'
import { createHelicopter } from '../aircraft/helicopter.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'
import { HOUSE } from '../core/mapData.js'

const run = (heli, seconds, input) => { for (let i = 0; i < seconds * 60; i++) heli.update(1 / 60, input) }
export default async ({ THREE, scene, camera, renderer, params, studio }) => {
  const look = (eye, at) => { camera.position.set(...eye); camera.lookAt(...at) }
  const inside = (heli, tilt) => {
    heli.applyToModel(); heli.model.updateMatrixWorld()
    camera.fov = 68; camera.updateProjectionMatrix()
    camera.position.copy(heli.model.localToWorld(new THREE.Vector3(heli.seat.x, heli.seat.y, heli.seat.z)))
    camera.quaternion.copy(heli.model.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)))
  }
  const outside = () => { camera.fov = 45; camera.updateProjectionMatrix() }
  if (params.get('world')) return world({ scene, renderer, camera, look, inside, outside })

  const { sun, floor } = studio()
  // A flat, dry world is enough for the simulation here.
  const flat = { lake: { y: -50 }, groundAt: (x, z, out) => Object.assign(out, { y: 0, surface: 'asphalt', road: null, area: true }), heightAt: () => 0, normalAt: (x, z, out) => Object.assign(out, { x: 0, y: 1, z: 0 }) }
  const make = () => createHelicopter({ map: flat, colliders: createColliders(), emit() {} })
  const [heli, second, car] = await Promise.all([make(), make(), loadHeroCar()])
  scene.add(heli.model, second.model, car)
  function stage(eye, at, { night = 0, pair = false, seconds = 0, input = {} } = {}) {
    outside()
    heli.place(0, 0, 0); if (seconds) run(heli, seconds, input)
    heli.setNight(night); heli.applyToModel()
    second.model.visible = pair; second.place(-13, 5, .4); second.applyToModel()
    car.visible = pair; car.position.set(4.6, 0, -1)
    sun.intensity = 3 * (1 - night * .97); scene.environmentIntensity = .6 * (1 - night * .92); scene.background.set(night ? 0x0a1018 : 0x9fb0ba); floor.visible = true
    look(eye, at)
  }
  return {
    shots: {
      front: () => stage([5, 2, -7.4], [0, 1.6, 0]), side: () => stage([-11.5, 2, 1], [0, 1.7, 1]), rear: () => stage([-6.5, 3, 9.4], [0, 1.7, 1]),
      close: () => stage([2.5, 1.9, -4.4], [0, 1.45, -1.4]),
      cockpit: () => { stage([0, 0, 0], [0, 0, -1], { seconds: 5 }); inside(heli, -.1) },
      scale: () => stage([5, 3.2, -15], [-1.5, 1.4, 0], { pair: true }),
      hover: () => { stage([7, 3, -9.5], [0, 5, 0], { seconds: 5.2, input: { lift: 1 } }); look([7, heli.y - .4, -10], [0, heli.y + 1.5, 0]) },
      night: () => stage([6, 2.6, -11], [0, 1.4, 0], { night: 1, seconds: 4.15 }),
    },
  }
}

async function world({ scene, renderer, camera, look, inside, outside }) {
  const [{ createScenery }, { createBuildings }] = await Promise.all([import('../scenery/index.js'), import('../buildings/index.js')])
  const map = createWorldMap(), colliders = createColliders()
  const scenery = createScenery({ scene, renderer, map, colliders, quality: 'medium' }), buildings = createBuildings({ scene, map, colliders, quality: 'medium' })
  const heli = await createHelicopter({ map, colliders, emit() {} }), PAD = HOUSE.helipad
  scenery.setTimeOfDay(10); scene.add(heli.model)
  const settle = () => { heli.setNight(scenery.night); heli.applyToModel(); for (let i = 0; i < 30; i++) { scenery.update(1 / 30, heli, camera); buildings.update(1 / 30, heli, camera) } }
  /** Camera at right, up, ahead metres from the helicopter, in its own heading. */
  const beside = (right, up, ahead) => {
    outside()
    const s = Math.sin(heli.heading), c = Math.cos(heli.heading)
    look([heli.x + c * right + s * ahead, heli.y + up, heli.z + s * right - c * ahead], [heli.x, heli.y + 1.5, heli.z]); settle()
  }
  const away = (seconds, turn) => { heli.place(PAD.x, PAD.z, PAD.heading); run(heli, 3, {}); run(heli, 6, { lift: 1 }); run(heli, seconds, { forward: 1, turn }) }
  return {
    shots: {
      pad: () => { heli.place(PAD.x, PAD.z, PAD.heading); beside(9, 3, 10) },
      hill: () => { away(5, .75); beside(9, 5, -15) },
      turn: () => { away(4, .5); beside(-10, 1, 12) },
      cockpitAir: () => { away(5, 0); inside(heli, -.08); settle() },
    },
    update: dt => { scenery.update(dt, heli, camera); buildings.update(dt, heli, camera) },
  }
}
