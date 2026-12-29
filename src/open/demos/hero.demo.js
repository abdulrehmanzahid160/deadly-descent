import { loadHeroCar } from '../../vehicles'
export default async ({ scene, camera, studio }) => {
  studio(); scene.add(await loadHeroCar())
  return { shots: { front: () => { camera.position.set(4.2, 1.6, -5); camera.lookAt(0, .6, 0) }, rear: () => { camera.position.set(-4, 1.8, 5); camera.lookAt(0, .6, 0) } } }
}
