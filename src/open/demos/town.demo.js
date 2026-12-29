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
    hotel: framing(482, 248, 460, 260, 9),
    cafe: framing(596, 215, 626, 196, 3),
    market: framing(575, 214, 582, 173, 9),
    park: framing(409, 196, 413, 146, 2.5),
    oldQuarter: framing(596, 326, 626, 358, 4, 6),
    parking: framing(418, 276, 390, 314, 1.4, 5),
    cottages: framing(285, 348, 257, 320, 3),
    garages: framing(311, 149, 278, 162, 2.6, 5),
    garageNight: framing(293, 155, 276, 162, 2.1, 1.8, 22.5),
    above: framing(745, 478, 502, 245, 0, 340),
    avenueNight: framing(495, 191, 500, 110, 5, 1.7, 22.5),
    parkNight: framing(409, 196, 413, 146, 2.5, 1.7, 22.5),
    aboveNight: framing(745, 478, 502, 245, 0, 340, 22.5),
  }
  return { shots, update(dt) { scenery.update(dt, focus, camera); town.update(dt, focus, camera) } }
}
