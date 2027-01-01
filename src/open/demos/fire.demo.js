// Volumetric fire, seen the way the game shows it: bloom on a half-float picture, then tone mapping. plain=1 leaves the bloom out.
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { seeded } from '../core/noise.js'
import { createFire } from '../fire.js'

export default async function fireDemo({ THREE, scene, camera, renderer, params }) {
  const sun = new THREE.DirectionalLight(0xfff0d8, 4.3), sky = new THREE.HemisphereLight(0xa9c4e6, 0x5d5a52, 1.3); sun.position.set(48, 80, 36); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 220 })
  const paint = (color, roughness = .92) => new THREE.MeshStandardMaterial({ color, roughness })
  const box = (w, h, d, x, y, z, color) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color)); mesh.position.set(x, y + h / 2, z); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh }
  const tile = document.createElement('canvas').getContext('2d'), dice = seeded(5); tile.canvas.width = tile.canvas.height = 256
  for (let i = 0; i < 9000; i++) { const v = 78 + dice() * 46 | 0; tile.fillStyle = `rgb(${v},${v},${v + 3})`; tile.fillRect(dice() * 256, dice() * 256, 3, 3) }
  const map = new THREE.CanvasTexture(tile.canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(120, 120); map.colorSpace = THREE.SRGBColorSpace
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: .9 })); floor.receiveShadow = true; scene.add(sun, sky, floor)
  // A house, two cars and a person's height to judge the size by.
  box(34, 15, 10, 6, 0, -30, 0x9a8f80); for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) box(2, 2.2, .2, -8 + i * 4.6, 2 + j * 4.4, -24.95, 0x26303a)
  box(1.9, 1.3, 4.4, -14, .2, 6, 0x8c1f1f); box(1.9, 1.3, 4.4, 17, .2, 3, 0x2b4a7a); box(.5, 1.8, .4, -9, 0, 9, 0x30302c)
  const wall = box(14, 7, .6, 9, 0, 11, 0x8f897f), wreck = new THREE.Group(), parts = [box(1.9, .7, 4.5, 0, .25, 0, 0x0c0b0b), box(1.6, .6, 2.2, 0, .95, .2, 0x0a0909)], barrel = box(.24, .24, 3, 0, 1.5, 1.5, 0x3a4034)
  wreck.add(...parts); scene.add(wreck)

  const fire = createFire({ scene, random: seeded(21) }), composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })), draw = renderer.render.bind(renderer)
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .5, 1)); composer.addPass(new OutputPass()); composer.setSize(innerWidth, innerHeight)
  let inside = false, dark = 0
  if (!params.get('plain')) renderer.render = (...what) => { if (inside) return draw(...what); inside = true; composer.render(); inside = false }
  fire.setQuality(params.get('quality') || 'medium')

  /** Sets the stage, then plays the fire up to the wanted moment and holds it there. */
  function stage({ night = 0, eye, look, seconds, start, each }) {
    fire.clear(); dark = night; wall.visible = wreck.visible = barrel.visible = false; camera.position.set(...eye); camera.lookAt(...look); camera.fov = 50; camera.updateProjectionMatrix()
    scene.background = new THREE.Color(night ? 0x060a14 : 0x9fb6cc); sun.color.set(night ? 0xa4bcff : 0xfff0d8); sun.intensity = night ? .55 : 4.3; sky.intensity = night ? .12 : 1.3; renderer.toneMappingExposure = night ? 1.5 : 1
    start?.(); for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { each?.(); fire.update(1 / 60, camera, { night, wind: 2 }) }
  }
  const missile = { eye: [-3, 2.2, 44], look: [0, 11, 0], start: () => fire.explode(0, 0, 0, 12) }
  return {
    shots: {
      shell: () => stage({ eye: [-2, 1.7, 15], look: [0, 2.6, 0], seconds: .25, start: () => fire.explode(0, 0, 0, 3) }),
      missile: () => stage({ ...missile, seconds: .5 }),
      late: () => stage({ ...missile, seconds: 1.6 }),
      smoke: () => stage({ ...missile, seconds: 2.8 }),
      wreck: () => stage({ eye: [-6.5, 2, 9], look: [0, 2.9, 0], seconds: 2, start: () => { wreck.visible = true }, each: () => fire.burn('wreck', 0, .7, 0, 1.8) }),
      muzzle: () => stage({ eye: [-4.6, 1.9, 1.6], look: [0, 1.6, -1], seconds: .07, start: () => { barrel.visible = true; fire.muzzle(0, 1.62, 0, 0, 0, -1, 2.4) } }),
      night: () => stage({ ...missile, eye: [-26, 5, 36], look: [2, 8, -4], night: 1, seconds: .5 }),
      wallbehind: () => stage({ eye: [-2, 3, 46], look: [3, 9, 0], seconds: .7, start: () => { wall.visible = true; fire.explode(3, 0, 0, 12) } }),
      above: () => stage({ eye: [-20, 40, 30], look: [0, 5, 0], seconds: .8, start: missile.start }),
      air: () => stage({ eye: [-10, 12, 62], look: [0, 30, 0], seconds: .7, start: () => fire.explode(0, 32, 0, 12, { ground: false }) }),
      inside: () => stage({ eye: [4, 3, 6], look: [0, 6, -4], seconds: .6, start: missile.start }),
      // For the benchmark: about a quarter of the picture, then the same view without fire.
      cost: () => stage({ eye: [-3, 6, 40], look: [0, 11, 0], seconds: .9, start: missile.start }),
      empty: () => stage({ eye: [-3, 6, 40], look: [0, 11, 0], seconds: .1 }),
    },
    update() { fire.update(0, camera, { night: dark, wind: 2 }) },
  }
}
