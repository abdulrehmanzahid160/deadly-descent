// Views of Valley International on a plain terrain. ?q=low|medium|high, ?home=1 also builds the private airfield.
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { createAirports } from '../airports/index.js'
import { createBuildings } from '../buildings/index.js'

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), quality = params.get('q') || 'medium', t0 = performance.now()
  const slabs = createBuildings({ scene, map, colliders, quality, only: ['airfields'] }), t1 = performance.now()
  const airports = createAirports({ scene, map, colliders, quality, only: params.get('home') ? undefined : 'international' })
  console.log(`# slabs ${(t1 - t0).toFixed(0)} ms, airports ${(performance.now() - t1).toFixed(0)} ms, ${JSON.stringify(airports.stats)}`)
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i])
  geo.computeVertexNormals()
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5f7442, roughness: 1 })); ground.receiveShadow = true; scene.add(ground)
  for (const road of map.roads.filter(r => ['airport-road', 'highway'].includes(r.id))) {
    const p = [], idx = []
    for (let i = 0; i <= road.segments; i++) for (const k of [-1, 1]) { const q = map.roadPose(road, i * road.step - (road.closed && i === road.segments ? .001 : 0), k * road.halfWidth); p.push(q.x, q.y + .02, q.z) }
    for (let i = 0; i < road.segments; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4a4c4f, roughness: .95, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m)
  }
  // Gradient sky, also used for reflections.
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { night: { value: 0 } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform float night; void main() { float h = normalize(d).y; vec3 day = mix(vec3(.72, .8, .86), vec3(.17, .37, .68), pow(clamp(h, 0., 1.), .55)); day = mix(day, vec3(.3, .33, .25), smoothstep(0., -.08, h)); vec3 dark = mix(vec3(.035, .05, .085), vec3(.006, .012, .03), clamp(h * 2., 0., 1.)); gl_FragColor = vec4(mix(day, dark, night), 1.);
      #include <colorspace_fragment>
    }`,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 16), skyMaterial); dome.frustumCulled = false; scene.add(dome)
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMaterial); envScene.add(envDome)
  const env = [0, 1].map(n => { skyMaterial.uniforms.night.value = n; return pmrem.fromScene(envScene, .02).texture })
  scene.fog = new THREE.Fog(0xb9c8d2, 500, 5000)
  const sun = new THREE.DirectionalLight(0xffedd2, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .05; sun.shadow.bias = -.0004; scene.add(sun, sun.target)
  camera.near = .2; camera.far = 9500; camera.fov = 55; camera.updateProjectionMatrix()

  const y = map.pads.airport.y, home = map.pads.strip.y, focus = new THREE.Vector3()
  const view = (from, to, { night = 0, fov = 55, reach = 95 } = {}) => () => {
    camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(...from); camera.lookAt(...to); focus.set(...from); dome.position.copy(camera.position)
    airports.setNight(night); slabs.setNight(night); skyMaterial.uniforms.night.value = night; scene.environment = env[night]; scene.environmentIntensity = night ? 1.2 : .9; scene.fog.color.set(night ? 0x0a1019 : 0xb9c8d2)
    sun.intensity = night ? .25 : 3.4; sun.color.set(night ? 0x9db7e6 : 0xffedd2)
    const c = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), .5); Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 700 }); sun.shadow.camera.updateProjectionMatrix(); sun.target.position.copy(c); sun.position.set(c.x - 190, c.y + 210, c.z - 150)
  }
  const eye = y + 1.75, hy = home + 1.75
  const shots = {
    gate: view([497, y + 2.4, 1245], [512, y + 6, 1300]), front: view([574, eye, 1280], [622, y + 6, 1306]), entrance: view([604, eye, 1287], [616, y + 4.4, 1306]), inside: view([612, eye, 1303], [590, y + 3.4, 1316]),
    apron: view([548, y + 3, 1396], [640, y + 5, 1345]), jet: view([704, eye + .6, 1326.5], [676, y + 3.6, 1346]), tower: view([700, eye, 1398], [728, y + 15, 1318], { fov: 62 }), stand: view([574, eye, 1352], [606, y + 4, 1336]),
    hangar: view([352, y + 2.6, 1366], [298, y + 5, 1350]), inhangar: view([322, eye, 1346], [286, y + 4, 1356], { fov: 65 }), light: view([424, eye, 1356], [404, y + 1.4, 1341]), air: view([420, y + 95, 1540], [560, y, 1345], { reach: 220 }), approach: view([-240, y + 48, 1520], [300, y, 1500], { reach: 220 }),
    parking: view([398, y + 9, 1286], [450, y, 1316]),
    nightfront: view([568, eye, 1279], [622, y + 6, 1306], { night: 1 }), nightapron: view([540, y + 4, 1404], [650, y + 6, 1340], { night: 1 }), nighthangar: view([366, y + 3, 1374], [300, y + 5, 1372], { night: 1 }),
  }
  // Cost of the airports alone: the same frame with and without them.
  const root = scene.getObjectByName('airports')
  for (const [name, shot] of Object.entries(shots)) shots[name] = () => {
    shot(); slabs.update(.016, focus, camera); airports.update(.016, focus, camera); renderer.render(scene, camera)
    const { calls, triangles } = renderer.info.render; root.visible = false; renderer.render(scene, camera); root.visible = true
    console.log(`# ${name}: airports ${calls - renderer.info.render.calls} calls, ${((triangles - renderer.info.render.triangles) / 1000).toFixed(0)}k triangles`)
  }
  if (params.get('home')) Object.assign(shots, { home: view([-790, hy, 802], [-722, home + 3, 782]), homenight: view([-790, hy, 802], [-722, home + 3, 782], { night: 1 }) })
  return { shots, update(dt) { slabs.update(dt, focus, camera); airports.update(dt, focus, camera) } }
}
