// Views of the landscape. ?q=low|medium|high sets the quality, ?t=13 the default hour.
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { createScenery } from '../scenery/index.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const started = performance.now(), map = createWorldMap(), colliders = createColliders(), built = performance.now()
  const scenery = createScenery({ scene, renderer, map, colliders, quality: params.get('q') || 'medium' })
  console.log(`# scenery built in ${(performance.now() - built).toFixed(0)} ms (map ${(built - started).toFixed(0)} ms), ${colliders.count} colliders`)
  await scenery.ready
  camera.near = .2; camera.far = 9500; camera.fov = 58; camera.updateProjectionMatrix()
  const hour = Number(params.get('t') || 13), focus = new THREE.Vector3()
  const view = (from, to, time = hour, at) => () => { scenery.setTimeOfDay(time); camera.position.set(...from); camera.lookAt(...to); focus.set(...(at || from)) }
  /** Behind the wheel: a point on a road, looking along it. */
  const drive = (road, s, lateral, { up = 1.35, dir = 1, ahead = 60, time } = {}) => {
    const p = map.roadPose(road, s, lateral), q = map.roadPose(road, s + ahead * dir, lateral)
    return view([p.x, p.y + up, p.z], [q.x, q.y + up * .8, q.z], time)
  }
  const around = (road, s, back, up, side = 0, time) => { const p = map.roadPose(road, s), q = map.roadPose(road, s - back, side); return view([q.x, p.y + up, q.z], [p.x, p.y, p.z], time, [p.x, p.y, p.z]) }
  const shots = {
    highway: drive('highway', 1500, 2.4), junction: around('highway', 770, 34, 11, 6), crossing: around('avenue', 1015, 24, 6, 3), ring: view([500, 190, 480], [500, 32, 250], hour, [500, 32, 250]),
    hairpin: around('pass', 995, 46, 14, 5), summit: view([-180, 246, -1500], [200, 60, -300]), pass: drive('pass', 900, 1.7), sign: drive('highway', 655, 2.4, { ahead: 30 }),
    lake: view([-740, 111, 664], [-420, 20, 100]), driveway: drive('driveway', 420, 1.2, { ahead: 30 }), hill: drive('valley-road', 560, 1.8, { ahead: 50 }), aircraft: view([-1100, 540, 1100], [0, 60, -100]), south: view([600, 300, 900], [900, 60, 2600]),
    dawn: drive('highway', 1100, 2.4, { time: 7 }), noon: drive('highway', 1100, 2.4, { time: 13 }), dusk: drive('highway', 1100, 2.4, { time: 18.75 }), night: drive('highway', 1100, 2.4, { time: 23 }),
  }
  return { shots, update(dt) { scenery.update(dt, focus, camera) } }
}
