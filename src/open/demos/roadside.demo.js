import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { planBuildings } from '../buildings/layout.js'
import { createBuildings, extendGround } from '../buildings/index.js'
import { createScenery } from '../scenery/index.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), quality = params.get('q') || 'medium'
  const { roadsideSites } = planBuildings({ map, colliders: createColliders(), only: ['roadside'] })
  const buildings = createBuildings({ scene, map, colliders, quality, only: ['roadside'] })
  const land = createScenery({ scene, renderer, map, colliders, quality })
  await land.ready
  extendGround(map, buildings.surfaceAt)
  camera.near = .15; camera.far = 9500; camera.fov = 58; camera.updateProjectionMatrix()
  const focus = new THREE.Vector3()
  const shots = Object.fromEntries(roadsideSites.map(({ id, eye, aim }) => [id, () => {
    land.setTimeOfDay(Number(params.get('t') || 15.5))
    buildings.setNight(land.night)
    const eyeY = Math.max(map.heightAt(eye.x, eye.z), id === 'jetty' ? map.lake.y : -Infinity)
    camera.position.set(eye.x, eyeY + 1.66, eye.z)
    camera.lookAt(aim.x, map.heightAt(aim.x, aim.z) + aim.up, aim.z)
    focus.copy(camera.position)
  }]))
  shots.fuel()
  return { shots, update(dt) { land.update(dt, focus, camera); buildings.update(dt, focus, camera) } }
}
