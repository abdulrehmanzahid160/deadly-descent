// People: one rigged player, civilians and a police officer who share a set of motion-captured clips.
// Models and clips: Microsoft Rocketbox (MIT) - see public/credits-people.txt.
//
//   const people = await loadPeople()
//   const me = people.createPlayer(); scene.add(me.object)
//   me.setMotion(5.5, { turning: yawRate }); me.update(dt)      // every frame; the game moves me.object
//                                                               // turning = heading rate in rad/s, positive = right
//
// Getting in and out (left-hand door). The object stays still while a clip plays; the body moves within it:
//   me.placeAtCar(car, 'enterCar', seat); me.play('enterCar', { onDone: () => { me.placeAtCar(car, 'drive', seat); me.play('drive') } })
//   me.placeAtCar(car, 'exitCar', seat);  me.play('exitCar', { onDone: () => { /* standing at me.object, facing away from the car */ } })
// seat = { x, z, hip } in the car's own space (car faces -Z, ground y = 0); hip is the hip height above the ground.
// onDone gets { completed }: false when another clip or stop() cut this one short. Loops report once, after one round.
// If you place the avatar yourself: 'enterCar' starts CAR_STANCE metres left of the seat, facing the car, and
// 'exitCar' ends there, facing away from it. After 'enterCar' and during 'drive' the pose is held until the next play() or stop().
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MODELS } from '../device.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { GAITS, approach, cadence, clamp, gaitWeights, lean, smooth, turnInPlace } from './motion.js'

const BASE = '/models/people/'
const CIVILIANS = ['civ0', 'civ1', 'civ2', 'civ3', 'civ4']
const GUARDS = ['guard0', 'guard1', 'guard2', 'guard3'] // Bodyguards in black suits.
const LOOPS = new Set(['drive', 'talk'])
const HOLDS = new Set(['enterCar', 'drive'])
const CLIP_HIP = { m: .895, f: .923 } // hip height of the captured man / woman, metres
export const CAR_STANCE = 1.2
export const DEFAULT_SEAT = { x: -.37, z: -.04, hip: .355 }

// Arms at rest, for people who sit in a car without driving it. Set this.passenger to use them during 'drive'.
const REST = new Map()
let cache = null
export function loadPeople() {
  cache ??= build().catch(error => { cache = null; throw error })
  return cache
}

async function build() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load = name => loader.loadAsync(`${name === 'clips' ? BASE : `/${MODELS}/people/`}${name}.glb`)
  const guards = Promise.all(GUARDS.map(name => load(name).catch(() => null)))
  const [clipFile, player, officer, ...civilians] = await Promise.all([
    load('clips'), load('player'), load('officer').catch(() => null), ...CIVILIANS.map(load),
  ])
  const suited = (await guards).filter(Boolean)
  const shared = { clips: new Map(clipFile.animations.map(clip => [clip.name, clip])), meta: clipFile.scene.userData.clips }
  for (const track of shared.clips.get('idle')?.tracks || []) if (/_[LR]_(UpperArm|Forearm|Hand|Finger\d*)\.quaternion$/.test(track.name)) REST.set(track.name.split('.')[0], new THREE.Quaternion().fromArray(track.values))
  const types = [player, officer, ...civilians, ...suited].filter(Boolean)
  types.forEach(prepare)
  const live = new Set()
  const make = (type, options) => { const avatar = new Avatar(type, shared, options, () => live.delete(avatar)); live.add(avatar); return avatar }
  return {
    civilianCount: civilians.length,
    createPlayer: () => make(player, { hero: true }),
    createCivilian: (index = 0) => {
      const n = civilians.length, i = Math.abs(Math.floor(index))
      // Repeats of the same person differ a little in height.
      return make(civilians[i % n], { size: 1 + (i < n ? 0 : ((i * 7) % 5 - 2) * .012) })
    },
    createOfficer: () => officer && make(officer, {}),
    createGuard: (index = 0) => suited.length ? make(suited[index % suited.length], { size: 1.02 + (index * 3 % 4) * .008 }) : null,
    dispose() {
      for (const avatar of [...live]) avatar.dispose()
      types.forEach(type => type.scene.traverse(node => {
        if (!node.isMesh) return
        node.geometry.dispose()
        for (const value of Object.values(node.material)) if (value?.isTexture) value.dispose()
        node.material.dispose()
      }))
      cache = null
    },
  }
}

function prepare(type) {
  const { hip, height, female } = type.scene.userData
  Object.assign(type, { hip, height, set: female ? 'f' : 'm' })
  type.scene.traverse(node => {
    if (!node.isMesh) return
    node.castShadow = true
    node.receiveShadow = true
    const { material } = node
    for (const map of [material.map, material.normalMap]) if (map) map.anisotropy = 4
    if (material.alphaTest > 0) material.alphaToCoverage = true
    material.side = THREE.FrontSide; material.shadowSide = THREE.DoubleSide
  })
}

// Hips travel in proportion to leg length, so feet meet the ground on every body.
function fitClip(type, shared, name) {
  type.fitted ??= new Map()
  if (type.fitted.has(name)) return type.fitted.get(name)
  const own = type.set === 'f' && shared.clips.has(`f_${name}`), source = shared.clips.get(own ? `f_${name}` : name)
  let clip = null
  if (source) {
    const scale = type.hip / CLIP_HIP[own ? 'f' : 'm']
    clip = new THREE.AnimationClip(name, source.duration, source.tracks.map(track => {
      if (!track.name.endsWith('.position') || Math.abs(scale - 1) < .002) return track
      const copy = track.clone()
      for (let i = 0; i < copy.values.length; i++) copy.values[i] *= scale
      return copy
    }))
    clip.gait = shared.meta[own ? `f_${name}` : name]
    clip.scale = scale
  }
  type.fitted.set(name, clip)
  return clip
}

const scratch = new THREE.Vector3(), turnBy = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

class Avatar {
  constructor(type, shared, { hero = false, size = 1 } = {}, onDispose) {
    this.object = new THREE.Group()
    this.object.name = 'person'
    this.height = type.height * size
    this.body = new THREE.Group()
    this.body.scale.setScalar(size)
    this.model = cloneSkinned(type.scene)
    this.body.add(this.model)
    this.object.add(this.body)
    this.skeletons = new Set()
    this.model.traverse(node => {
      if (!node.isSkinnedMesh) return
      // The bind pose does not cover a sprint or a step into a car; this sphere does.
      node.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, -.35), 1.75)
      this.skeletons.add(node.skeleton)
    })
    const bone = name => this.model.getObjectByName(`Bip01_${name}`)
    this.neck = bone('Neck'); this.head = bone('Head')
    this.neckPose = this.neck.quaternion.clone(); this.headPose = this.head.quaternion.clone()
    this.lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(bone).filter(Boolean).map(node => ({ node, open: node.position.clone() }))
    this.mixer = new THREE.AnimationMixer(this.model)
    this.actions = {}
    this.gaits = {}
    for (const name of ['idle', ...GAITS, 'turnL', 'turnR', 'air', 'look', 'enterCar', 'exitCar', 'drive', 'driveL', 'driveR', 'talk']) {
      const clip = fitClip(type, shared, name)
      if (!clip) continue
      const action = this.mixer.clipAction(clip)
      action.setEffectiveWeight(0); action.setEffectiveTimeScale(0)
      this.actions[name] = action
      if (GAITS.includes(name)) this.gaits[name] = { speed: clip.gait.speed * clip.scale, stride: clip.gait.stride * clip.scale }
    }
    this.turnRate = { L: Math.abs(shared.meta.turnL.rate), R: Math.abs(shared.meta.turnR.rate) }
    this.size = size
    this.hero = hero
    this.speed = 0; this.turning = 0; this.grounded = true
    this.weights = { idle: 1, walk: 0, jog: 0, run: 0 }
    this.spot = { L: 0, R: 0 }
    this.airborne = 0
    this.phase = Math.random()
    this.clock = Math.random() * 3
    this.steer = 0; this.roll = 0; this.glance = 0
    this.current = null // the clip that overrides locomotion
    this.fading = []
    this.nextLook = 4 + Math.random() * 8
    this.nextBlink = 1 + Math.random() * 3
    this.onDispose = onDispose
    this.update(0)
  }

  setMotion(speed, { grounded = true, turning = 0 } = {}) {
    this.speed = Number.isFinite(speed) ? speed : 0
    this.turning = Number.isFinite(turning) ? -turning : 0 // inside, positive = left
    this.grounded = grounded
    const now = this.current
    if (now && Math.abs(this.speed) > .1 && (now.name === 'talk' || now.name === 'look' || now.name === 'enterCar' && now.done)) this.#release(.22)()
  }

  play(name, { onDone, fade, seatHeight } = {}) {
    if (name === 'idle' || !name) { this.stop(); if (onDone) queueMicrotask(onDone); return }
    const before = this.current, action = this.actions[name]
    // Seat to seat is one continuous pose; everything else cross-fades.
    const seated = before && HOLDS.has(before.name) && (name === 'drive' || name === 'exitCar') || name === 'exitCar' || name === 'drive'
    const time = fade ?? (seated ? 0 : .18)
    const tellPrevious = this.#release(time)
    this.current = {
      name, action, onDone, time: 0, weight: time ? 0 : 1, fade: time, done: false, loop: LOOPS.has(name),
      length: action ? action.getClip().duration : name === 'enterCar' || name === 'exitCar' ? 1.1 : .5,
      lift: ((seatHeight ?? this.seatHeight ?? DEFAULT_SEAT.hip) - DEFAULT_SEAT.hip),
    }
    tellPrevious()
  }

  // Leave a held or looping clip and go back to standing / walking.
  stop() { this.#release(.22)() }

  // Fades the current clip out. Returns the call that tells whoever was waiting on it that it was cut short
  // (to be made once the new state is in place, because that caller may well start another clip).
  #release(fade) {
    const now = this.current
    this.current = null
    if (!now) return () => {}
    if (fade > 0) this.fading.push({ ...now, fade })
    else { now.action?.setEffectiveWeight(0); this.#steerWeights(0, 0) }
    return () => now.onDone?.({ completed: false })
  }

  // Put this.object where the named clip needs it, for a car facing its own -Z with the driver on the left.
  placeAtCar(car, name = 'enterCar', seat = {}) {
    const { x, z, hip } = { ...DEFAULT_SEAT, ...seat }, outside = name !== 'drive'
    this.seatHeight = hip
    car.updateWorldMatrix(true, false)
    car.matrixWorld.decompose(this.object.position, this.object.quaternion, scratch)
    this.object.position.add(scratch.set(x - (outside ? CAR_STANCE : 0), 0, z).applyQuaternion(this.object.quaternion))
    if (outside) this.object.quaternion.multiply(turnBy.setFromAxisAngle(UP, name === 'exitCar' ? Math.PI / 2 : -Math.PI / 2))
  }

  update(dt) {
    dt = clamp(dt || 0, 0, .1)
    this.clock += dt
    const over = this.#overlays(dt), free = 1 - over
    this.#locomotion(dt, free)
    // The mixer only writes values that changed, so take last frame's head turn off first.
    this.neck.quaternion.copy(this.neckPose); this.head.quaternion.copy(this.headPose)
    if (this.arms) for (const arm of this.arms) arm.bone.quaternion.copy(arm.pose)
    this.mixer.update(dt)
    if (this.passenger && this.current?.name === 'drive') {
      this.arms ??= [...REST].map(([name, rest]) => ({ bone: this.object.getObjectByName(name), rest, pose: new THREE.Quaternion() })).filter(arm => arm.bone)
      for (const arm of this.arms) { arm.pose.copy(arm.bone.quaternion); arm.bone.quaternion.copy(arm.rest) }
    } else this.arms = null
    this.neckPose.copy(this.neck.quaternion); this.headPose.copy(this.head.quaternion)
    this.#details(dt, free)
  }

  // Clips that replace locomotion. Returns how much of the pose they own (0..1).
  #overlays(dt) {
    let left = 1
    const now = this.current
    if (now) {
      now.time += dt
      now.weight = now.fade ? smooth(0, now.fade, now.time) : 1
      if (!now.done && now.time >= now.length) {
        now.done = true
        if (!now.loop && !HOLDS.has(now.name)) this.#release(.2)
        const done = now.onDone; now.onDone = null
        done?.({ completed: true })
      }
    }
    const active = this.current
    let y = 0
    if (active) {
      if (active.action) left -= active.weight // without a clip, locomotion keeps the body posed
      this.#pose(active, active.weight)
      y += this.#lift(active) * active.weight
    }
    this.fading = this.fading.filter(old => {
      old.age = (old.age || 0) + dt
      const share = Math.min(left, 1 - smooth(0, old.fade, old.age))
      if (active && active.name === old.name) return false
      if (share <= .001) { old.action?.setEffectiveWeight(0); if (old.name === 'drive') this.#steerWeights(0, 0); return false }
      if (old.action) left -= share
      this.#pose(old, share)
      y += this.#lift(old) * share
      return true
    })
    this.lift = y
    return 1 - left
  }

  #lift(entry) {
    if (!entry.action) return entry.name === 'enterCar' || entry.name === 'exitCar' ? -.45 * Math.sin(Math.PI * clamp(entry.time / entry.length, 0, 1)) : 0 // stand-in: a crouch
    if (!entry.lift) return 0
    const t = entry.time / entry.length
    return entry.lift * (entry.name === 'drive' ? 1 : entry.name === 'enterCar' ? smooth(.55, .8, t) : entry.name === 'exitCar' ? 1 - smooth(.25, .5, t) : 0)
  }

  #pose(entry, weight) {
    const { action, name } = entry
    if (!action) return
    action.play(); action.enabled = true
    const length = action.getClip().duration
    action.time = entry.loop ? entry.time % length : Math.min(entry.time, length - 1e-4)
    if (name !== 'drive') { action.setEffectiveWeight(weight); return }
    const s = clamp(this.steer, -1, 1)
    action.setEffectiveWeight(weight * (1 - Math.abs(s)))
    this.#steerWeights(weight * Math.max(0, s), weight * Math.max(0, -s))
  }

  #steerWeights(left, right) {
    for (const [name, weight] of [['driveL', left], ['driveR', right]]) {
      const action = this.actions[name]
      if (action) { action.play(); action.enabled = true; action.setEffectiveWeight(weight) }
    }
  }

  #locomotion(dt, free) {
    const { actions, weights, gaits } = this, speed = this.speed / this.size
    const target = gaitWeights(speed, gaits), rate = dt ? 9 : 0
    let sum = 0
    for (const name in weights) { weights[name] = rate ? approach(weights[name], target[name], rate, dt) : target[name]; sum += weights[name] }
    for (const name in weights) weights[name] /= sum
    this.phase = (((this.phase + cadence(speed, weights, gaits) * dt) % 1) + 1) % 1
    this.airborne = approach(this.airborne, this.grounded ? 0 : 1, this.grounded ? 14 : 9, dt)
    const turn = { L: turnInPlace(speed, Math.max(0, this.turning), this.turnRate.L), R: turnInPlace(speed, Math.min(0, this.turning), this.turnRate.R) }
    for (const side of ['L', 'R']) this.spot[side] = approach(this.spot[side], turn[side].weight, 8, dt)
    const ground = free * (1 - this.airborne), spin = Math.min(1, this.spot.L + this.spot.R)
    const set = (name, weight, time) => {
      const action = actions[name]
      if (!action) return
      if (weight > .0005) { action.play(); action.enabled = true; if (time !== undefined) action.time = time }
      action.setEffectiveWeight(weight > .0005 ? weight : 0)
    }
    set('idle', ground * weights.idle * (1 - spin), this.clock % actions.idle.getClip().duration)
    for (const name of GAITS) set(name, ground * weights[name] * (1 - spin), this.phase * actions[name].getClip().duration)
    for (const side of ['L', 'R']) {
      const name = `turn${side}`, length = actions[name].getClip().duration
      this[name] = this.spot[side] > .01 ? ((this[name] || 0) + dt * turn[side].rate) % length : 0
      set(name, ground * this.spot[side] * (spin ? 1 / Math.max(1, this.spot.L + this.spot.R) : 0), this[name])
    }
    set('air', free * this.airborne, this.clock % actions.air.getClip().duration)
    // Standing still for a while: look around.
    const still = !this.current && Math.abs(speed) < .05 && Math.abs(this.turning) < .1 && this.grounded
    this.nextLook = still ? this.nextLook - dt : Math.max(this.nextLook, 5)
    if (this.nextLook <= 0) { this.nextLook = 9 + Math.random() * 12; if (actions.look) this.play('look', { fade: .3 }) }
  }

  #details(dt, free) {
    this.steer = approach(this.steer, clamp(this.turning, -1, 1), 7, dt)
    this.roll = approach(this.roll, this.grounded ? lean(this.speed, this.turning) * free : 0, 6, dt)
    this.body.rotation.z = this.roll
    // A half-idle, half-walking pose sinks a little: idle legs are straighter than walking ones.
    const { idle } = this.weights
    this.body.position.y = this.lift + .085 * idle * (1 - idle) * free * (1 - this.airborne)
    // The head leads the body into a turn.
    this.glance = approach(this.glance, clamp(this.turning * .22, -.45, .45), 7, dt)
    if (Math.abs(this.glance) > .002) { this.neck.rotateX(this.glance * .5); this.head.rotateX(this.glance * .5) }
    if (this.lids.length) {
      this.nextBlink -= dt
      if (this.nextBlink < -.16) this.nextBlink = Math.random() < .15 ? .12 : 2 + Math.random() * 3.5
      const shut = this.nextBlink < 0 ? Math.sin(Math.PI * clamp(-this.nextBlink / .16, 0, 1)) : 0
      // Down, and slightly forward over the curve of the eye.
      for (const { node, open } of this.lids) node.position.set(open.x - .012 * shut, open.y * (1 + .035 * shut), open.z)
    }
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.model)
    this.skeletons.forEach(skeleton => skeleton.dispose())
    this.object.removeFromParent()
    this.current = null; this.fading = []
    this.onDispose?.(); this.onDispose = null
  }
}
