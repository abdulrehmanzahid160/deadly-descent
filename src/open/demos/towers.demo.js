// Skyscrapers: every kind by day, some at night, a lobby, and the stages of their growth. ?seed=3 tries other designs.
import { createBuildings, extendGround } from '../buildings/index.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'
import { createScenery } from '../scenery/index.js'
import { createTowers } from '../towers/index.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), quality = params.get('q') || 'medium', seed = Number(params.get('seed') || 4)
  const scenery = createScenery({ scene, renderer, map, colliders, quality }); await scenery.ready
  const city = createBuildings({ scene, map, colliders, quality, only: ['town', 'amara'] }); extendGround(map, city.surfaceAt)
  const started = performance.now(), towers = createTowers({ scene, map, colliders, quality }); extendGround(map, towers.surfaceAt)
  console.log(`# towers ready in ${(performance.now() - started).toFixed(0)} ms`)
  camera.near = .2; camera.far = 14000; camera.fov = 50; camera.updateProjectionMatrix()
  const focus = new THREE.Vector3(), plot = id => towers.plots.find(p => p.id === id)
  const clear = () => { for (const p of towers.plots) towers.tearDown(p.id) }
  const light = hour => { scenery.setTimeOfDay(hour); towers.setNight(scenery.night); city.setNight(scenery.night) }
  /** Eye and target in the frame of a plot: x to the right of its front, y up, z behind it. */
  const look = (id, eye, target, near = eye) => { const p = plot(id), c = Math.cos(p.heading), s = Math.sin(p.heading), at = ([x, y, z]) => [p.x + x * c - z * s, p.y + y, p.z + x * s + z * c]; camera.position.set(...at(eye)); camera.lookAt(...at(target)); focus.set(...at([near[0] * .3, 0, near[2] * .3])) }
  const raise = (id, style, n = seed) => { const t0 = performance.now(), made = towers.order(id, { seed: n, style }); console.log(`# ${id} ${JSON.stringify(made)} in ${(performance.now() - t0).toFixed(1)} ms`); return made }
  const whole = (style, hour = 8.4, n) => () => { clear(); light(hour); const { height } = raise('north-gate', style, n), d = height * .95 + 45; towers.finish('north-gate'); look('north-gate', [d * .62, height * .32, -d * .95], [0, height * .5, 0], [0, 0, 0]) }
  const grow = (style, part, eye, target, hour = 8.6) => () => { clear(); light(hour); raise('north-gate', style); for (let t = 0; t < 40 * part; t += .05) towers.update(.05, focus, camera); look('north-gate', eye, target, [0, 0, 0]) }
  /** All six at once. Heights count from the ground of plot number `of`. */
  const city6 = (hour, eye, target, of = 0) => () => { clear(); light(hour); ['needle', 'deco', 'twist', 'twin', 'garden', 'diagrid'].forEach((style, i) => { const id = towers.plots[i].id; towers.order(id, { seed: seed + i, style }); towers.finish(id) }); const { y } = towers.plots[of]; camera.position.set(eye[0], eye[1] + y, eye[2]); camera.lookAt(target[0], target[1] + y, target[2]); focus.set(target[0], y, target[2]) }
  /** What the towers cost in this view: pictures with and without them in turns, so that other load on the computer hits both alike. ?part=glass, frame or plants looks at one part. */
  const measure = name => {
    const root = scene.getObjectByName('towers'), part = params.get('part'), parts = part ? towers.plots.map(p => scene.getObjectByName(`tower-${p.id}`)?.getObjectByName(part)) : [root], show = on => { for (const o of parts) o.visible = on }, gl = renderer.getContext(), pixel = new Uint8Array(4), spent = [[], []]
    for (let i = 0; i < 80; i++) { const on = i % 2 === 0; show(on); const t0 = performance.now(); scenery.update(1 / 60, focus, camera); city.update(1 / 60, focus, camera); if (on || part) towers.update(1 / 60, focus, camera); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (i > 9) spent[i % 2].push(performance.now() - t0) }
    show(true); const [on, off] = spent.map(list => list.sort((a, b) => a - b)[list.length >> 1]); console.log(`# ${name}: ${(on - off).toFixed(2)} ms for the towers, ${off.toFixed(2)} ms without them, ${JSON.stringify(towers.stats)}`)
  }
  const shots = {
    needle: whole('needle'), twist: whole('twist'), deco: whole('deco'), garden: whole('garden'), twin: whole('twin'), diagrid: whole('diagrid'),
    needleNight: whole('needle', 20.4), twistNight: whole('twist', 21.5), decoNight: whole('deco', 21.5), twinDusk: whole('twin', 19.6), diagridNight: whole('diagrid', 21.5), gardenDusk: whole('garden', 19.8),
    twinFront: () => { whole('twin')(); look('north-gate', [26, 60, -150], [0, 78, 0], [0, 0, 0]) },
    lobby: () => { whole('needle')(); look('north-gate', [5, 1.9, -24], [-1, 5.5, -8]) }, lobbyNight: () => { whole('twist', 21.5)(); look('north-gate', [-6, 1.8, -24], [1, 5, -8]) },
    facade: () => { whole('needle')(); look('north-gate', [16, 46, -27], [0, 50, -8]) }, terraces: () => { whole('garden')(); look('north-gate', [20, 34, -27], [0, 30, -4]) },
    grow20: grow('needle', .2, [46, 34, -64], [0, 20, 0]), grow55: grow('needle', .55, [78, 122, -112], [0, 102, 0]), grow85: grow('needle', .85, [95, 110, -190], [0, 112, 0]),
    growNight: grow('twist', .6, [62, 88, -98], [0, 84, 0], 21.5), growPit: grow('twist', .05, [26, 24, -32], [0, 0, 0]),
    growBridge: grow('twin', .625, [34, 66, -112], [0, 78, 0]), growFold: grow('needle', .91, [70, 150, -150], [0, 158, 0]), growLights: grow('twist', .955, [75, 60, -150], [0, 76, 0], 21.5),
    far: city6(8.6, [60, 130, -560], [560, 90, 60]), farNight: city6(21, [60, 130, -560], [560, 90, 60]), sea: city6(17.5, [-1180, 70, 1900], [-1180, 90, 1330], 3),
    city: city6(8.6, [470, 34, -170], [540, 75, 20]),
    cost: () => { for (const [name, hour, eye, target, of] of [['three close', 8.6, [470, 34, -170], [540, 75, 20]], ['three close at night', 21, [470, 34, -170], [540, 75, 20]], ['three far', 8.6, [60, 130, -560], [560, 90, 60]], ['the coast', 8.6, [-1180, 70, 1900], [-1180, 90, 1330], 3]]) { city6(hour, eye, target, of)(); measure(name) } },
  }
  return { shots, update(dt) { scenery.update(dt, focus, camera); city.update(dt, focus, camera); towers.update(dt, focus, camera) } }
}
