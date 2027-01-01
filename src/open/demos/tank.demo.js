// The tank from all sides. Every shot drives the real simulation first, so tracks, wheels and springs stand where they would in the game.
//   ?finish=1 woodland, 2 winter     ?far=1 shows the plain copy for the distance close up     ?wet=1 rain     ?none=1 no tank, to compare frame times
import { createTank, createShells, createTracers } from '../tank/index.js'
import { createColliders } from '../core/colliders.js'

const ground = (x, z) => x > 200 ? .09 * Math.sin(z * 1.9) + .05 * Math.sin(z * 3.1 + x) : 0 // A rough track far to the east, for the wheels.
const map = {
  groundAt: (x, z, out = {}) => Object.assign(out, { y: ground(x, z), surface: 'asphalt', road: null }),
  normalAt: (x, z, out = {}) => Object.assign(out, { x: 0, y: 1, z: 0 }), heightAt: ground, waterAt: () => null,
}
export default async function tankDemo({ THREE, scene, camera, params, studio }) {
  const { sun, floor } = studio(), colliders = createColliders(), still = { throttle: 0, brake: 0, steer: 0, handbrake: true }
  const tank = createTank({ map, colliders, finish: Number(params.get('finish')) || 0 }), { body, model } = tank
  const shells = createShells({ map, colliders }), tracers = createTracers({ scene }), sky = scene.background.clone()
  scene.add(model); floor.material.roughness = 1
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 34 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = .02; sun.shadow.bias = -.0004
  const beams = [-1.38, 1.38].map(x => { const s = new THREE.SpotLight(0xe8f0ff, 0, 60, .42, .6, 1.4); s.position.set(x, 1.27, -3.5); s.target.position.set(x * 1.4, -.6, -20); model.add(s, s.target); return s })
  // A plain flash for the picture. In the game the effects draw the fire.
  const paper = document.createElement('canvas'), pen = paper.getContext('2d'), flash = new THREE.Group(); paper.width = paper.height = 128
  const fade = pen.createRadialGradient(64, 64, 2, 64, 64, 62); [[0, '#fff'], [.18, '#ffe9b0'], [.42, '#ff9a3c'], [.7, '#7a2608'], [1, '#000']].forEach(([t, c]) => fade.addColorStop(t, c)); pen.fillStyle = fade; pen.fillRect(0, 0, 128, 128)
  for (const [w, h, z] of [[1.5, 1.5, .2], [3.6, 1, 1.5], [2.4, .7, 2.4], [.9, 2.8, .1]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(paper), color: 0x9a9088, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })); s.position.z = -z; flash.add(s) }
  flash.visible = false; model.userData.muzzle.add(flash)
  // The rough track as the wheels feel it, drawn under the tank for the close-up.
  const rough = new THREE.Mesh(new THREE.PlaneGeometry(40, 40, 260, 260).rotateX(-Math.PI / 2), floor.material), spots = rough.geometry.attributes.position
  for (let i = 0; i < spots.count; i++) spots.setY(i, ground(spots.getX(i) + 300, spots.getZ(i))); rough.geometry.computeVertexNormals(); rough.receiveShadow = true; rough.visible = false; scene.add(rough)
  const glow = new THREE.PointLight(0xffa040, 0, 18, 1.6); model.userData.muzzle.add(glow)
  const draw = { calls: 0, triangles: 0 }; let level = null
  model.traverse(o => { if (o.isMesh && !/far/.test(o.name) && o.parent !== flash) { draw.calls++; draw.triangles += (o.geometry.index || o.geometry.attributes.position).count / 3 * (o.count || 1) } if (o.isLOD) level = o })
  console.log(`# tank: ${draw.calls} draw calls, ${Math.round(draw.triangles)} triangles without the shadow pass`)
  if (params.get('far')) { level.autoUpdate = false; level.children[0].visible = false; level.children[1].visible = true }

  model.userData.setWet(Number(params.get('wet')) || 0); if (params.get('none')) model.visible = false

  function set({ finish = Number(params.get('finish')) || 0, yaw = -.32, pitch = .06, night = 0, drive = 0, x = 0, snow = false } = {}) {
    model.userData.setFinish(finish); tank.setNight(night); flash.visible = false; glow.intensity = 0; shells.clear(); tracers.update([])
    body.place(x, 0, 0); for (let i = 0; i < 260; i++) tank.update(1 / 60, i < drive ? { ...still, throttle: 1, handbrake: false } : still, { yaw, pitch })
    model.position.x -= x; model.position.z -= body.z; rough.visible = x > 0; floor.visible = !rough.visible
    scene.background.copy(sky).lerp(new THREE.Color(night ? 0x2b2f45 : snow ? 0xd4dde4 : 0x9fb0ba), night ? .9 : .6); scene.environmentIntensity = .6 - night * .3
    sun.color.set(night ? 0xffb684 : 0xfff0d8); sun.intensity = night ? 3.4 : 3; sun.position.set(...(night ? [-9, 3.4, -9] : [-7, 9, -7]))
    floor.material.color.set(snow ? 0xc9d2d8 : finish === 0 ? 0x77705f : 0x66675f); for (const b of beams) b.intensity = night * 90
  }
  const look = (x, y, z, tx, ty, tz, fov = 34) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz) }
  return {
    update() {},
    shots: {
      front: () => { set(); look(-6.6, 2.5, -10.2, -.2, 1.15, -.9) },
      rear: () => { set(); look(7.4, 3.5, 9.6, .1, 1.1, .2) },
      side: () => { set({ yaw: 0, pitch: 0 }); look(-17, 1.7, -1.3, 0, 1.25, -1.3, 32) },
      top: () => { set({ yaw: 0 }); look(-5.5, 11.5, 3, 0, 1, -.8, 38) },
      turret: () => { set(); look(-3.5, 2.95, -4.7, -.25, 1.95, -.9, 36) },
      tracks: () => { set({ x: 300 }); look(-4.7, .85, -4.1, -1.6, .62, -1.7, 34) },
      deck: () => { set({ yaw: 1.1 }); look(1.6, 4, 6.2, -.1, 1.35, 2.5, 38) },
      nose: () => { set(); look(-1.9, 1.75, -6.5, -.35, 1.05, -3.3, 36) },
      // Where the game's camera sits.
      chase: () => { set({ yaw: .1, drive: 240 }); look(0, 2.7 + Math.sin(.2) * 10.8, Math.cos(.2) * 10.8, 0, 2.7, 0, 60) },
      hood: () => { set({ yaw: 0 }); look(0, body.hood, -body.hoodZ, 0, body.hood - .4, -12, 64) },
      driver: () => { set({ yaw: 0 }); const { x, y, z } = tank.seat; look(x, y, z, x, y - .1, -12, 68) },
      roof: () => { set(); look(-2.4, 4.4, 2.3, 0, 2.3, -.1, 38) },
      back: () => { set(); look(-2.9, 1.9, 6.6, -.2, 1.15, 3.4, 36) },
      fire: () => {
        set({ yaw: -.5, pitch: .1 }); shells.add(tank.fire())
        for (let i = 0; i < 4; i++) { tank.update(1 / 60, still, { yaw: -.5, pitch: .1 }); shells.update(1 / 60) }
        tracers.update(shells.list); flash.visible = true; glow.intensity = 45; look(-10.5, 1.9, -6.2, -1, 1.7, -3.2, 40)
      },
      woodland: () => { set({ finish: 1, yaw: -.4 }); look(-6.6, 2.1, -10.2, -.2, 1.15, -.9) },
      winter: () => { set({ finish: 2, yaw: .4, snow: true }); look(6.8, 2.6, -9.8, .1, 1.15, -.9) },
      evening: () => { set({ finish: 1, yaw: -.2, night: 1 }); look(-7.6, 1.5, -9.2, -.2, 1.25, -1.2) },
    },
  }
}
