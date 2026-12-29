import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
export default async ({ THREE, scene, camera, params, studio }) => {
  studio()
  const g = (await new GLTFLoader().loadAsync('/models/aircraft/_raw_' + params.get('raw') + '.glb')).scene
  g.updateWorldMatrix(true, true)
  const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3())
  console.log('# size', s.toArray().map(v => v.toFixed(2)).join(), 'min', b.min.toArray().map(v => v.toFixed(2)).join())
  g.traverse(o => { o.castShadow = o.receiveShadow = true; if (o.isMesh) { const q = new THREE.Box3().setFromObject(o); console.log('#', o.name, o.material.name, o.geometry.index?.count / 3, 'c', q.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(), 's', q.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join()) } })
  const k = params.get('noscale') ? 1 : 9 / Math.max(s.x, s.y, s.z), w = new THREE.Group(); w.scale.setScalar(k); g.position.set(-c.x, -b.min.y, -c.z); w.add(g); scene.add(w)
  const v = (p, t = [0, 1, 0]) => () => { camera.position.set(...p); camera.lookAt(...t) }
  if (params.get('heli')) return { shots: { a: v([5, 2.2, -7], [0, 1.6, 0]), b: v([-7, 3, 8], [0, 1.6, 1]), close: v([2.6, 1.9, -4.6], [0, 1.4, -1.5]), tail: v([4, 2.4, 6], [0, 2, 3.5]), pit: v([.34, 1.72, -1.5], [.1, 1.5, -3]) } }
return { shots: { a: v([6, 2.5, -7]), b: v([-7, 3, 6]), side: v([11, 1.5, 0]), top: v([.01, 12, 0]), front: v([0, 1.5, -11]), close: v([2, 2, -3], [0, 1, 0]) } }
}
