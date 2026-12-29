import { loadAirframe as loadAirliner } from '../aircraft/model-airliner.js'
import { loadAirframe as loadBizjet } from '../aircraft/model-bizjet.js'

export default async ({ THREE, scene, camera, studio }) => {
  const { sun, floor } = studio()
  floor.scale.set(2, 1, 3)
  const shadow = sun.shadow.camera
  Object.assign(shadow, { left: -24, right: 24, bottom: -24, top: 24, far: 65 })
  shadow.updateProjectionMatrix()
  sun.position.set(-17, 25, -16)

  const paint = new THREE.MeshBasicMaterial({ color: 0xb4baba })
  const dash = new THREE.PlaneGeometry(.32, 5.0).rotateX(-Math.PI / 2)
  for (let z = -54; z <= 40; z += 10) {
    const marking = new THREE.Mesh(dash, paint)
    marking.position.set(0, .012, z)
    scene.add(marking)
  }

  const airliner = await loadAirliner()
  const bizjet = await loadBizjet()
  scene.add(airliner.root, bizjet.root)
  function stage(frame, section) {
    airliner.root.visible = frame === airliner
    bizjet.root.visible = frame === bizjet
    const big = frame === airliner
    const { seat, cabin, camera: chase } = frame
    frame.animate({ engine: 0, gearDown: 1, onGround: true }, 2)
    camera.fov = section === 'cabin' ? 67 : section === 'cockpit' ? 63 : 46
    camera.updateProjectionMatrix()
    if (section === 'outside') {
      camera.position.set(chase.distance * -.70, chase.height * .70, chase.distance * -.65)
      camera.lookAt(0, big ? 3.20 : 2.55, big ? -.9 : -.6)
    } else {
      const eye = section === 'cockpit' ? seat : cabin
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(eye.x + (section === 'cockpit' ? .02 : .08), eye.y - (section === 'cockpit' ? .125 : .20), eye.z - 1)
    }
  }

  return {
    shots: {
      airlinerOutside: () => stage(airliner, 'outside'),
      airlinerCockpit: () => stage(airliner, 'cockpit'),
      airlinerCabin: () => stage(airliner, 'cabin'),
      bizjetOutside: () => stage(bizjet, 'outside'),
      bizjetCockpit: () => stage(bizjet, 'cockpit'),
      bizjetCabin: () => stage(bizjet, 'cabin'),
    },
  }
}
