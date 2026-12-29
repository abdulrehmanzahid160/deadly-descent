import { createBuildings, extendGround } from '../buildings/index.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'
import { createScenery } from '../scenery/index.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), quality = params.get('q') || 'medium'
  const scenery = createScenery({ scene, renderer, map, colliders, quality })
  await scenery.ready
  const started = performance.now()
  const town = createBuildings({ scene, map, colliders, quality, only: ['town'] })
  extendGround(map, town.surfaceAt)
  console.log(`# Marlow Town built in ${Math.round(performance.now() - started)} ms, ${JSON.stringify(town.stats)}`)

  camera.near = .2
  camera.far = 9500
  camera.fov = 55
  camera.updateProjectionMatrix()
  const focus = new THREE.Vector3()
  const framing = (x, z, tx, tz, targetHeight, eye = 1.7, hour = 13) => () => {
    scenery.setTimeOfDay(hour)
    town.setNight(scenery.night)
    camera.position.set(x, map.heightAt(x, z) + eye, z)
    camera.lookAt(tx, map.heightAt(tx, tz) + targetHeight, tz)
    focus.set(tx, map.heightAt(tx, tz), tz)
  }
  const shots = {
    avenue: framing(495, 191, 500, 110, 5),
    hotel: framing(485, 257, 461, 231, 9),
    cafe: framing(524, 268, 545, 284, 3),
    park: framing(563, 236, 582, 191, 7),
    cottages: framing(285, 348, 257, 321, 3),
    above: framing(745, 478, 502, 245, 0, 340),
    avenueNight: framing(495, 191, 500, 110, 5, 1.7, 22.5),
    parkNight: framing(563, 236, 582, 191, 7, 1.7, 22.5),
    aboveNight: framing(745, 478, 502, 245, 0, 340, 22.5),
  }
  return { shots, update(dt) { scenery.update(dt, focus, camera); town.update(dt, focus, camera) } }
}
