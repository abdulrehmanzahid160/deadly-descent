import { createWorldMap } from '../core/worldMap.js'
export default async ({ THREE, scene, camera }) => {
  const t0 = performance.now(), map = createWorldMap(); console.log(`# map built in ${(performance.now() - t0).toFixed(0)} ms`)
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i])
  geo.computeVertexNormals()
  scene.background = new THREE.Color(0x9fb8c8)
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x7a8a5c, roughness: 1 })), new THREE.HemisphereLight(0xffffff, 0x667755, 1.2))
  const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(-1, .8, -.6); scene.add(sun)
  for (const road of map.roads) {
    const p = [], idx = []
    for (let i = 0; i <= road.segments; i++) for (const k of [-1, 1]) { const q = map.roadPose(road, i * road.step - (road.closed && i === road.segments ? .001 : 0), k * road.halfWidth); p.push(q.x, q.y + .1, q.z) }
    for (let i = 0; i < road.segments; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx)
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: { highway: 0x222222, pass: 0x883322 }[road.type] || 0x334466, side: THREE.DoubleSide })))
  }
  for (const a of map.areas) { const m = new THREE.Mesh(new THREE.BoxGeometry(a.hx * 2, .4, a.hz * 2), new THREE.MeshBasicMaterial({ color: 0xcccccc })); m.position.set(a.x, a.y, a.z); scene.add(m) }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1000, 640).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f6f8f })); water.position.set(map.lake.x, map.lake.y, map.lake.z); scene.add(water)
  const view = (p, t) => () => { camera.position.set(...p); camera.lookAt(...t) }
  return { shots: { top: view([0, 5000, 1], [0, 0, 0]), pass: view([-200, 420, -500], [-250, 100, -1350]), home: view([-1000, 200, 380], [-770, 90, 720]), homeback: view([-300, 220, 1150], [-760, 90, 780]) } }
}
