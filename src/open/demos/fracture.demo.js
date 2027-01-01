// The proving ground and things breaking on it. ?t=14 the hour, ?q=medium the quality.
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { seeded } from '../core/noise.js'
import { createScenery } from '../scenery/index.js'
import { createEffects } from '../cars/effects.js'
import { createFracture } from '../fracture.js'
import { createRange } from '../range.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), quality = params.get('q') || 'medium', hour = Number(params.get('t') || 15.5)
  const scenery = createScenery({ scene, renderer, map, colliders, quality }); await scenery.ready
  const effects = createEffects({ scene, map })
  let t = performance.now()
  const fracture = createFracture({ scene, map, colliders, quality, random: seeded(12), dust: (x, y, z, amount, colour) => effects.dust(x, y, z, amount * 7, colour) }), range = createRange({ scene, map, colliders, fracture, quality })
  const built = performance.now() - t; t = performance.now(); fracture.prepare()
  console.log(`# range ${built.toFixed(0)} ms, cutting ${(performance.now() - t).toFixed(0)} ms, ${fracture.pieces.length} pieces, ${JSON.stringify(fracture.info)}, ${colliders.count} colliders`)
  camera.near = .15; camera.far = 9500; camera.fov = 52; camera.updateProjectionMatrix()
  const Y = 106, focus = new THREE.Vector3(-460, Y, 795), tank = new THREE.Group()
  // A stand-in for the tank, for scale.
  { const m = new THREE.MeshStandardMaterial({ color: 0x5b6348, roughness: .8 }), box = (w, h, d, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; tank.add(q) }; box(3.6, 1, 7.6, 0, 1, 0); box(2.6, .8, 3.4, 0, 1.9, .4); box(.2, .2, 5, 0, 1.95, -3.6) }
  tank.position.set(range.spots.tank.x, Y, range.spots.tank.z); tank.rotation.y = -range.spots.tank.heading; scene.add(tank)
  let hidden = false
  const spent = [], view = (from, to, time = hour, fov = 52) => { scenery.setTimeOfDay(time); camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(...from); camera.lookAt(...to); focus.set(to[0], Y, to[2]) }
  const run = seconds => { for (let i = Math.round(seconds * 60); i > 0; i--) { const a = performance.now(); fracture.update(1 / 60, focus, camera); spent.push(performance.now() - a); effects.update(1 / 60) } }
  const fresh = () => { fracture.reset(); effects.clear(); tank.visible = true }
  const near = (kind, x, z, y = Y + 1.3) => fracture.pieces.filter(p => p.kind === kind && !p.broken).sort((a, b) => Math.hypot(a.x - x, a.y + a.size[1] / 2 - y, a.z - z) - Math.hypot(b.x - x, b.y + b.size[1] / 2 - y, b.z - z))[0]
  /** A shell: strikes one piece hard and its neighbours with the blast. */
  const shell = (kind, x, y, z, speed = 30) => { const piece = near(kind, x, z, y); fracture.hit(piece, { x, y, z }, { x: speed, y: 1, z: 0 }); fracture.blast(x, y, z, 1.15, 9) }
  /** Drives a box straight on through whatever stands there. */
  const drive = (x, z, heading, speed, seconds, mass = 1600, hl = 2.3, hw = .95) => {
    const body = { x, y: Y, z, heading, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, hl, hw, height: 1.3, mass }
    for (let i = Math.round(seconds * 60); i > 0; i--) { const kept = fracture.sweep(body, 1 / 60); body.vx *= kept; body.vz *= kept; body.x += body.vx / 60; body.z += body.vz / 60; run(1 / 60) }
    return body
  }

  const wallAt = [-469.1, 769.5]
  const shots = {
    entrance() { fresh(); view([-556, Y + 1.75, 798.5], [-500, Y + 2.3, 792]) },
    above() { fresh(); view([-566, Y + 44, 850], [-462, Y, 790]) },
    line() { fresh(); view([-523, Y + 4.4, 794], [-470, Y + .9, 794]) },
    /** The same view without the range: the difference is what it costs. */
    bare() { shots.line(); hidden = true },
    lane() { fresh(); view([-497, Y + 1.7, 786], [-466, Y + 1.5, 779]) },
    far() { fresh(); view([-466, Y + 1.7, 799], [-425, Y + 1.7, 787]) },
    evening() { fresh(); range.setNight(.25); view([-523, Y + 2.2, 800.5], [-470, Y + 1.5, 786], 18.9) },
    night() { fresh(); range.setNight(1); view([-501, Y + 2, 797], [-470, Y + 1.5, 778], 22) },
    wall1() { fresh(); range.setNight(0); tank.visible = false; view([-474.5, Y + 1.7, 764.6], [-468.6, Y + 1.35, 769.6]); shell('brick', -469.15, Y + 1.35, wallAt[1] - 1.4); run(.35) },
    wall2() { shots.wall1(); run(2.15) },
    glass() { fresh(); view([-482.6, Y + 1.6, 792.6], [-479, Y + 1.35, 789.3]); fracture.hit(near('glass', -479, 789.3), { x: -479, y: Y + 1.45, z: 789.1 }, { x: 11, y: .5, z: 0 }); run(.12) },
    crates() { fresh(); tank.visible = false; view([-478.5, Y + 1.9, 779.5], [-486, Y + .7, 771.5]); drive(-500, 771.5, Math.PI / 2, 17, 1.25) },
    drums() { fresh(); view([-484, Y + 2.1, 816], [-490, Y + .8, 807.6]); fracture.blast(-489.9, Y + .5, 807.6, 3.4, 11); run(.45) },
    barriers() { fresh(); view([-477.5, Y + 2, 816], [-470, Y + .5, 811]); fracture.blast(-470.9, Y + .3, 811.2, 3.3, 12); run(3.2) },
    close() { shots.barriers(); run(2); const b = fracture.bodies.filter(q => q.kind === 'concrete' && q.mass > 60).sort((p, q) => Math.hypot(p.x + 472, p.z - 813) - Math.hypot(q.x + 472, q.z - 813))[0]; view([b.x - 1.5, Y + .75, b.z + 1.2], [b.x, Y + .12, b.z], hour, 45) },
    tower() { fresh(); view([-463, Y + 2, 777.5], [-452, Y + 2.6, 769]); shell('wood', -453, Y + 1.4, 767.9, 26); run(.75) },
    wreck() { fresh(); view([-457, Y + 1.7, 820.5], [-454, Y + .7, 816]) },
    after() { fresh(); tank.visible = false; view([-497, Y + 2.6, 796], [-462, Y + .6, 789]); for (const [x, y, z, r] of [[-470, 1, 770, 3], [-470, .4, 812, 4], [-489, .6, 808, 3.4], [-452, .5, 768, 3], [-451, .8, 796, 3], [-433, 1, 773, 4]]) fracture.blast(x, Y + y, z, r, 12); run(5) },
  }
  return {
    shots: Object.fromEntries(Object.entries(shots).map(([name, f]) => [name, () => {
      spent.length = 0; hidden = false; f(); scenery.update(0, focus, camera); const { stats, bodies } = fracture, worst = Math.max(0, ...spent)
      if (bodies.length) console.log(`# ${name}: ${bodies.length} chunks, ${JSON.stringify(stats)}, ${(spent.reduce((a, b) => a + b, 0) / spent.length).toFixed(2)} ms a frame, worst ${worst.toFixed(1)}`)
    }])),
    // The picture shows the moment itself: only what does not move goes on.
    update(dt) { scenery.update(dt, focus, camera); range.update(dt, focus, camera); fracture.update(0, focus, camera); effects.update(0); for (const name of ['fracture', 'proving ground']) scene.getObjectByName(name).visible = !hidden },
  }
}
