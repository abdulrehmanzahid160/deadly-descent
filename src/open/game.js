import { PHONE } from './device.js'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FilmPass } from './film.js'
import { WET } from './wet.js'
import { createWorldMap } from './core/worldMap.js'
import { createColliders } from './core/colliders.js'
import { bodyOverlap, resolveContact } from './core/dynamics.js'
import { clamp, wrapAngle } from './core/noise.js'
import { HOUSE, HOME_AIRFIELD, AIRPORT, CITY_GARAGES, BEACH_GARAGES, STATE_GARAGE, CAPITAL, STATE_ONE, AIR_BASE, BATTERIES, BOATS } from './core/mapData.js'
import { createCar, TUNINGS } from './cars/drive.js'
import { loadPeople } from './person/index.js'
import { createPedestrians } from './person/pedestrians.js'
import { createScenery } from './scenery/index.js'
import { createBuildings, extendGround } from './buildings/index.js'
import { createTowers } from './towers/index.js'
import { createWorks } from './government/works.js'
import { createAirports } from './airports/index.js'
import { createEffects } from './cars/effects.js'
import { CAR_MODELS, STATE_CARS, loadCarModel, loadPoliceModel, loadTrafficModels, disposeCarModels } from './cars/models.js'
import { createTraffic } from './traffic/traffic.js'
import { createPolice } from './traffic/police.js'
import { createEscort } from './traffic/escort.js'
import { createAutopilot } from './traffic/autopilot.js'
import { createClearway } from './traffic/clearway.js'
import { createOverwatch } from './traffic/overwatch.js'
import { createGuards } from './traffic/guards.js'
import { createHelicopter, createPlane } from './aircraft/index.js'
import { createAutoland, PADS } from './aircraft/autoland.js'
import { createCombat, REWARD } from './aircraft/combat.js'
import { createWeather, WEATHER } from './weather.js'
import { createMissions } from './missions.js'
import { createRescueScene } from './rescue.js'
import { createParachute, JUMP_FROM } from './parachute.js'
import { RIDES, createPickup } from './pickup.js'
import { createShuttle } from './aircraft/shuttle.js'
import { createReception } from './aircraft/reception.js'
import { createJet } from './aircraft/jets.js'
import { createWingmen } from './aircraft/wingmen.js'
import { createAudio } from './audio/index.js'
import { createInput } from './input.js'
import { createCameraRig, CAMERA_MODES } from './camera.js'
import { createArms, TANK } from './arms.js'
import { createFire } from './fire.js'
import { createFootIk, createHandIk } from './person/ik.js'
import { createWalker } from './walker.js'
import { createStaff } from './staff.js'
import { createGlow } from './traffic/police-glow.js'
import { createGovernment } from './government/index.js'
import { createBoatSim } from './boats/boat-sim.js'
import { createBoatModel } from './boats/boat-model.js'
import { createWake } from './boats/wake.js'
import { THREAT } from './government/defence.js'
import { BOUNTY, SALVO, createUltra } from './government/ultra.js'
import { createDogfights } from './aircraft/dogfights.js'
import { createSecurity } from './government/security.js'

const SAVE = 'deadly-descent-open-1'
const TRAFFIC = PHONE ? { low: 9, medium: 14, high: 22 } : { low: 14, medium: 22, high: 30 }
// Picture points for each point of the page. A phone has small points, so less than 1.5 looks blurred there.
const SHARP = PHONE ? { low: 1.6, medium: 2, high: 2.5 } : { low: .85, medium: 1.1, high: 1.5 }
const PACE = PHONE ? { slow: 38, fast: 54 } : { slow: 50, fast: 58 } // Frames a second: below the first the picture gets coarser, above the second finer again.
// Own cars that wait in the city garages: model, and which of its finishes. Two in each garage, the third bay stays free.
const CITY_CARS = [['eclass', 1], ['defender', 2], ['ferrari', 2], ['eclass', 2], ['challenger', 1], ['defender', 1], ['eclass', 0], ['challenger', 2], ['ferrari', 1], ['defender', 0]]
const GARAGES = [...CITY_GARAGES, ...BEACH_GARAGES]
const AIRCRAFT = [['turboprop', 'TBM turboprop'], ['bizjet', 'Falcon business jet'], ['fighter', 'Mirage fighter jet'], ['fighter2', 'Second Mirage'], ['airliner', 'Boeing 737 airliner']]
const OFFICIAL = [['limo', STATE_GARAGE.bays[0], 'limo-state'], ['state-suv', STATE_GARAGE.bays[1], 'suv-state'], ['limo', HOUSE.stateSlot, 'limo-home']] // Car, where it stands, and its own name.
const FLEET = [...CAPITAL.aircraft, ...AIR_BASE.aircraft] // The state's own aircraft in the halls of the capital and at the air base.
const DESK = PHONE ? { suvs: [0, 6, 3], police: [0, 4, 2], guards: [0, 8, 3], bodyguards: [0, 4, 2], soldiers: [0, 2, 1], heli: [0, 1, 1] } : { suvs: [0, 10, 6], police: [0, 6, 4], guards: [0, 12, 6], bodyguards: [0, 6, 4], soldiers: [0, 2, 2], heli: [0, 1, 1] } // Least, most, and what the player starts with.
const HOUR = 150 // Real seconds per hour of game time.
const STATS = {
  super: { speed: 1, acceleration: 1, grip: .95, offroad: .2 }, sedan: { speed: .8, acceleration: .72, grip: .8, offroad: .35 }, pickup: { speed: .55, acceleration: .5, grip: .55, offroad: .9 }, muscle: { speed: .82, acceleration: .8, grip: .6, offroad: .35 },
  tank: { speed: .3, acceleration: .3, grip: .9, offroad: 1 }, suv: { speed: .62, acceleration: .6, grip: .65, offroad: .95 }, classic: { speed: .6, acceleration: .55, grip: .75, offroad: .4 },
}
// What is hidden needs no place in the world: whole cars and aircraft are skipped until they show again, and then they are worked out anew.
const placeAll = THREE.Object3D.prototype.updateMatrixWorld
THREE.Object3D.prototype.updateMatrixWorld = function (force) { if (this.visible || this.isCamera || this.isLight || this.isBone) placeAll.call(this, force); else this.matrixWorldNeedsUpdate = true }
const KMH = 3.6, COMBAT_REWARD = REWARD

function readSave() { try { return JSON.parse(localStorage.getItem(SAVE)) || {} } catch { return {} } }

export async function createOpenWorld(canvas, callbacks) {
  const report = (fraction, label) => callbacks.onProgress?.(fraction, label)
  // Lets the browser paint the loading screen between heavy steps.
  const breathe = () => new Promise(resolve => setTimeout(resolve, 0))
  const mobile = PHONE || innerWidth < 800
  const saved = readSave()
  const state = {
    phase: 'loading', mode: 'foot', quality: mobile ? 'low' : 'medium', cash: saved.cash ?? 2500, paints: saved.paints || {},
    hours: 9.2, fps: 60, scale: 1, busy: false, muted: false, place: '', waypoint: null, combo: 0, comboUntil: 0, elapsed: 0, over: false,
    threat: saved.threat in THREAT ? saved.threat : 'normal', weather: saved.weather in WEATHER ? saved.weather : 'auto', film: 'full', tired: false, kills: Math.max(0, Math.round(saved.kills) || 0),
  }
  let disposed = false, government = null, missions = null, works = null, towers = null
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ cash: Math.round(state.cash), paints: state.paints, threat: state.threat, weather: state.weather, kills: state.kills, desk, missions: missions?.save() ?? saved.missions, country: government?.country.save() ?? saved.country, towers: towers?.save() ?? saved.towers })) } catch { /* Private browsing. */ } }

  report(.03, 'Surveying the valley'); await breathe()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.debug.checkShaderErrors = !!import.meta.env?.DEV // Asking after every program makes the browser wait for each one in turn.
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .2, 14000)
  scene.add(camera)
  const map = createWorldMap(), colliders = createColliders()
  const audio = createAudio()
  report(.1, 'Raising the mountains'); await breathe()
  const scenery = createScenery({ scene, renderer, map, colliders, quality: state.quality })
  report(.28, 'Building Marlow Town'); await breathe()
  const buildings = createBuildings({ scene, map, colliders, quality: state.quality })
  const airports = createAirports({ scene, map, colliders, quality: state.quality })
  // Raised pavements, porches and steps: everyone stands on them.
  extendGround(map, buildings.surfaceAt); extendGround(map, airports.surfaceAt)
  report(.4, 'Rolling out the cars'); await breathe()
  let done = 0
  const step = (promise, label) => promise.then(value => { report(.4 + .5 * ++done / 13, label); return value })
  const [carGroups, policeModel, trafficModels, people, helicopters, planes, jets, cityGroups, stateGroups, fleet, ownPlane] = await Promise.all([
    Promise.all(CAR_MODELS.map(item => step(loadCarModel(item.id), item.name))),
    step(loadPoliceModel(), 'Briefing the police'), step(loadTrafficModels(), 'Filling the roads'), step(loadPeople(), 'Waking the town'),
    step(Promise.all([createHelicopter({ map, colliders, emit }), createHelicopter({ map, colliders, emit })]), 'Fuelling the helicopters'),
    step(Promise.all([createPlane({ map, colliders, emit }), createPlane({ map, colliders, emit })]), 'Preparing the runway'),
    step(Promise.all(AIRCRAFT.map(([id]) => createJet(id.replace('2', ''), { map, colliders, emit }))), 'Rolling out the jets'),
    step(Promise.all(CITY_CARS.map(([id]) => loadCarModel(id))), 'Stocking the city garages'),
    step(Promise.all(OFFICIAL.map(([id]) => loadCarModel(id))), 'Polishing the state cars'),
    step(Promise.all(FLEET.map(({ type }) => type === 'heli' ? createHelicopter({ map, colliders, emit }) : type === 'plane' ? createPlane({ map, colliders, emit }) : createJet(type, { map, colliders, emit }))), 'Opening the state hangars'),
    createJet('airliner', { map, colliders, emit }),
  ])
  airports.staffBase(people)
  report(.93, 'Opening the garage'); await breathe()

  const effects = createEffects({ scene, map })
  const vehicles = []
  const addCar = (item, group, slot, finish, id = item.id) => {
    const type = item.tuning || 'sedan'
    const body = createCar({ map, colliders, emit, dims: group.userData.dims || item.dims, tuning: TUNINGS[type] })
    const color = state.paints[id] || finish.color
    group.userData.paint?.color.set(color); scene.add(group)
    if (item.official) Object.assign(body, { phase: 0, siren: false, lampAhead: body.hl - .1, lampHeight: .62 })
    vehicles.push({ id, name: item.name, kind: 'car', official: !!item.official, city: id !== item.id, type, item, body, model: group, slot, color, door: group.userData.door, seat: group.userData.seat })
  }
  CAR_MODELS.forEach((item, i) => addCar(item, carGroups[i], HOUSE.carSlots[i], item.finishes[0]))
  CITY_CARS.forEach(([id, finish], i) => {
    const item = CAR_MODELS.find(car => car.id === id), garage = GARAGES[Math.floor(i / 2)]
    addCar(item, cityGroups[i], garage.bays[i % 2], item.finishes[finish % item.finishes.length], `${garage.id}-${i % 2}`)
  })
  OFFICIAL.forEach(([id, slot, own], i) => { const item = STATE_CARS.find(car => car.id === id); addCar(item, stateGroups[i], slot, item.finishes[0], own) })
  const addAircraft = (id, name, body, slot, sound = body.kind) => { scene.add(body.model); vehicles.push({ id, name, kind: body.kind, type: sound, body, model: body.model, slot, door: body.door, seat: body.seat }) }
  addAircraft('heli-home', 'Helicopter', helicopters[0], HOUSE.helipad)
  addAircraft('plane-home', 'Private plane', planes[0], HOME_AIRFIELD.planeSlot)
  addAircraft('heli-airport', 'Airport helicopter', helicopters[1], AIRPORT.helicopterSlot)
  addAircraft('plane-airport', 'Airport plane', planes[1], AIRPORT.planeSlot)
  AIRCRAFT.forEach(([id, name], i) => addAircraft(id, name, jets[i], HOME_AIRFIELD.jetSlots[id] || AIRPORT.airlinerSlot, id === 'turboprop' ? 'plane' : 'jet'))
  FLEET.forEach((item, i) => addAircraft(item.id, item.name, fleet[i], item, item.type === 'heli' ? 'heli' : item.type === 'plane' || item.type === 'turboprop' ? 'plane' : 'jet'))
  addAircraft(STATE_ONE.ids[1], 'State Two', ownPlane, { ...HOME_AIRFIELD.hall, heading: Math.PI }, 'jet')
  const boats = BOATS.map(slot => {
    const { body } = createBoatSim({ map, colliders, emit }), model = createBoatModel(THREE); body.model = model; scene.add(model.group)
    vehicles.push({ id: slot.id, name: slot.name, kind: 'boat', type: 'muscle', body, model: model.group, slot, door: { x: -1.9, z: .15 }, seat: { x: -.485, y: 1.22, z: -.66 } }); return { body, model, wake: createWake(scene) }
  })
  const aloft = vehicle => !!vehicle && vehicle.kind !== 'car' && vehicle.kind !== 'boat' // Something that flies.
  const pose = vehicle => vehicle.kind === 'car' ? vehicle.body.applyTo(vehicle.model) : vehicle.body.applyToModel()
  function park(vehicle) { if (vehicle.official) vehicle.body.siren = false; vehicle.body.place(vehicle.slot.x, vehicle.slot.z, vehicle.slot.heading); vehicle.body.repair(); vehicle.awake = 1.5; vehicle.wrecked = 0; pose(vehicle) }

  const traffic = createTraffic({ scene, map, colliders, emit, models: trafficModels, count: TRAFFIC[state.quality] })
  let policeUsed = false
  const makePolice = () => { if (!policeUsed) { policeUsed = true; return policeModel } return policeModel.userData.make?.() || policeModel.clone(true) }
  const makeSuv = () => trafficModels.find(item => item.id === 'suv').make('#0a0b0d')
  const police = createPolice({ scene, map, colliders, emit, traffic, makeModel: makePolice })
  // The player's own people: the motorcade, the aircraft that fly along, the chauffeur, and the guards at the house.
  const desk = {}
  for (const [name, [least, most, usual]] of Object.entries(DESK)) desk[name] = clamp(Math.round(saved.desk?.[name] ?? usual), least, most)
  const escort = createEscort({ scene, map, colliders, emit, traffic, makePolice, makeSuv })
  const clearway = createClearway({ scene, map, colliders, traffic, makePolice, makeOfficer: () => people.createOfficer() }) // Everybody makes way for the motorcade.
  const autopilot = createAutopilot({ map, network: traffic.network, colliders })
  const autoland = createAutoland({ map, occupied: (pad, pilot) => vehicles.some(({ body }) =>
    body !== pilot && Math.abs(body.y - map.heightAt(pad.x, pad.z)) < 8 && Math.hypot(body.x - pad.x, body.z - pad.z) < pad.r + body.hw) })
  const guards = createGuards({ scene, map, colliders, people, makePolice, makeSuv, max: DESK.guards[1] }); guards.setCount(desk.guards)
  const security = createSecurity({ scene, map, colliders, people }); security.setLevel(desk.soldiers) // Soldiers, barriers and searchlights at every guarded place.
  const quiet = { map, colliders, emit: () => {} }
  const wingmen = createWingmen({ scene, map, makeHeli: () => createHelicopter(quiet), makeJet: () => createJet('fighter', quiet) })
  const overwatch = createOverwatch({ scene, map, colliders, makeHeli: () => createHelicopter(quiet) })
  const crowd = createPedestrians({ scene, map, colliders, library: people, sidewalks: [...(buildings.sidewalks || []), ...(airports.sidewalks || [])], quality: state.quality })
  const avatar = people.createPlayer(); scene.add(avatar.object)
  const hands = createHandIk(avatar)
  const staff = createStaff({ scene, people })
  const walker = createWalker({ map, colliders })
  const rig = createCameraRig(camera, { map, colliders })
  const pixels = new THREE.Vector2()
  government = createGovernment({
    scene, renderer, camera, map, colliders, people, walker, rig, audio, saved: saved.country, makeJet: () => createJet('fighter', { map, colliders, emit: () => {} }),
    doors: buildings.doors,
    host: {
      stateOne: boarding, stateOneAt: () => stateOneAt(), landStateOne, aboard(jet) { boarded = jet }, chased: () => police.state.status !== 'clear', pilot() { enter(boarded || statePlanes[0]) },
      threat: () => state.threat, at: () => current ? current.body : walker, guide(point) { state.waypoint = point ? { x: point.x, z: point.z } : null }, readyPlane,
      setHours(hours) { state.hours = hours }, act(name) { if (name) avatar.play(name); else avatar.stop() }, pixels: () => { renderer.getDrawingBufferSize(pixels); return pixels.y / (2 * Math.tan(camera.fov * Math.PI / 360)) },
      avatar: avatar.object, hour: HOUR, guards: () => desk.bodyguards, night: () => scenery.night, hours: () => state.hours, toast: text => toast(text), event: data => callbacks.onEvent?.(data), save, refresh: () => sendHud(), earn, works: () => works,
      renderWorld(eye, into, focus) { showWorldTo(eye, focus); renderer.setRenderTarget(into); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null) },
    },
  })
  // Jumping out in the air, and the battles of the fighter jets.
  const chute = createParachute({ scene, map, colliders, walker, person: avatar.object, play: (name, options) => audio.play(name, options), onLand({ water, x, z }) {
    const { waypoint } = state, far = waypoint ? Math.hypot(waypoint.x - x, waypoint.z - z) : Infinity
    if (water) toast('Splash! You swam to the shore'); else if (far < 60) { const prize = far < 12 ? 1000 : far < 30 ? 500 : 200; earn(prize); toast(`Landed ${Math.round(far)} m from your marker: $${prize}`) } else toast('Safe landing')
    government.guards.join(desk.bodyguards, walker)
    if (pickup.stranded(walker)) pickup.call(null, walker)
  }, onWater(x, z) { const coming = pickup.callBoat({ x, y: map.waterAt(x, z), z, heading: walker.heading }); if (coming) government.guards.dismiss(); return coming } })
  const pickup = createPickup({
    scene, map, colliders, traffic, people, pose, park, vehicles: () => vehicles, current: () => current, busy: vehicle => shuttle.has(vehicle), play: (name, options) => audio.play(name, options), tell: text => toast(text), dust: effects.dust,
    sendHome(vehicle) { vehicle.away = 14; vehicle.body.onGround = false }, onBoat(vehicle) { chute.end(); enter(vehicle); toast('Safe on board. The speedboat is yours') },
  })
  /** kind: one of RIDES, or null for whatever can reach the player. */
  function callRide(kind = null) {
    if (state.phase !== 'playing' || current || action || state.busy || government.state.where || chute.state.on) return false
    return pickup.call(kind, walker)
  }
  const makeFighter = () => createJet('fighter', { map, colliders, emit: () => {} })
  // Ultra war: missiles and dogfights around the player, wherever that is, as long as it is outside.
  // Every blast has burning gas in its middle, and what is wrecked goes on burning.
  const fire = createFire({ scene }); fire.setQuality(state.quality)
  government.sparks.fire = (x, y, z, size, ground) => fire.explode(x, ground ? map.heightAt(x, z) : y, z, Math.min(46, size * .42), { ground })
  // The proving ground, the tank, and everything that breaks.
  const arms = createArms({
    scene, map, colliders, emit, quality: state.quality, sparks: government.sparks, fire, earn, tell: text => toast(text), play: (name, options) => audio.play(name, options), shake(amount) { rig.shake = Math.max(rig.shake, amount) },
    bodies: () => around,
    /** A shell hits something that moves: it is thrown aside, and that has to be paid for. */
    struck(target, hit) {
      target.vx += hit.dx * 11; target.vz += hit.dz * 11; target.yawRate = (target.yawRate || 0) + (Math.random() - .5) * 4
      const own = vehicles.find(vehicle => vehicle.body === target)
      if (own) { own.awake = 3; if (own.kind === 'car') { target.health = Math.max(0, target.health - 60); if (!target.health) target.engineOn = false } return }
      if (traffic.cars.includes(target)) traffic.knock?.(target, 14)
      const cost = Math.min(state.cash, 400); earn(-cost); toast(`You hit a car. Repairs cost $${cost}`); if (!escort.state.on && !current?.official) police.provoke(Math.min(5, police.state.level + 1))
    },
  })
  // The skyscrapers that the president orders. They stand in the towns and pay rent.
  towers = createTowers({ scene, map, colliders, quality: state.quality, sound: (name, options) => arms.sound(name === 'scrape' ? 'sparkle' : name, options), event: (name, at) => works?.event(name, at) }); extendGround(map, towers.surfaceAt); towers.load(saved.towers)
  works = createWorks({ towers, country: government.country, map, sparks: government.sparks, toast: text => toast(text), save, refresh: () => sendHud() })
  vehicles.push({ id: 'tank', name: TANK.name, kind: 'car', official: false, city: false, type: 'tank', item: TANK, body: arms.tank.body, model: arms.tank.model, slot: arms.range.spots.tank, color: state.paints.tank || TANK.finishes[0].color, door: arms.tank.door, seat: arms.tank.seat })
  arms.tank.body.camera.free = true; if (state.paints.tank) arms.tank.model.userData.paint.color.set(state.paints.tank)
  const inTank = () => current?.type === 'tank', blastFire = government.sparks.fire
  government.sparks.fire = (x, y, z, size, ground) => { blastFire(x, y, z, size, ground); arms.blast(x, y, z, size) }
  function fireGun() { if (inTank() && !action && !state.busy && state.phase === 'playing') arms.fire() }
  const ashes = vehicle => (vehicle.kind === 'car' ? vehicle.body.health <= 0 : vehicle.kind !== 'boat' && (vehicle.wrecked || vehicle.body.crashed))
  function burnWrecks() {
    const alight = (key, body, along, up, size) => { if (Math.hypot(body.x - camera.position.x, body.z - camera.position.z) < 900 && map.waterAt(body.x, body.z) === null) fire.burn(key, body.x + Math.sin(body.heading) * along, body.y + up, body.z - Math.cos(body.heading) * along, size) }
    for (const vehicle of vehicles) if (ashes(vehicle)) alight(vehicle, vehicle.body, vehicle.kind === 'car' ? vehicle.body.hl * .62 : 0, vehicle.kind === 'car' ? .55 : .3, vehicle.kind === 'car' ? .95 : 2.6)
    for (const unit of police.units) if (unit.wrecked) alight(unit, unit, unit.hl * .6, .55, .9)
  }
  const dogfights = createDogfights({ scene, map, sparks: government.sparks, makeJet: makeFighter, bail: jet => combat.bail(jet) })
  const ultra = createUltra({ map, sparks: government.sparks, places: BATTERIES, play: (name, options) => audio.play(name, options), onHit(target) { if (!target.other) { earn(BOUNTY); return } combat.bail(target); state.kills++; earn(COMBAT_REWARD) } })
  const focus = () => { const at = current ? current.body : walker; return { x: at.x, z: at.z, vx: at.vx || 0, vz: at.vz || 0, heading: rig.yaw } }
  function salvo() {
    if (state.threat !== 'ultra' || !ultra.state.on) return
    if (ultra.state.reload > 0) return
    const n = ultra.salvo(focus(), dogfights.targets()); toast(n ? `${n} missile${n > 1 ? 's' : ''} away` : 'Nothing to shoot at right now')
  }
  const combat = createCombat({
    scene, camera, map, sparks: government.sparks, makeJet: makeFighter, others: () => dogfights.targets(), play: (name, options) => audio.play(name, options), tell: text => toast(text),
    onHurt(amount) { const { body } = current; body.health = Math.max(.01, body.health - amount); rig.shake = 1.5; audio.play('crash', { volume: .8 }); if (body.health < .1) jump(true); else toast('You are hit') },
    onDown(mine) { if (mine) { state.kills++; earn(COMBAT_REWARD) } toast(mine ? `Jet shot down: $${COMBAT_REWARD}. The pilot is safe` : 'Your wingman shot one down') },
    onEnd({ won, down }) { if (won) { government.country.change({ mood: 3, tension: 3 }); audio.play('escaped'); toast(`The sky is ours. ${state.kills} jets shot down in total`) } else if (down) save() },
  })
  const fighting = () => current?.body.type === 'fighter' && !current.body.onGround && !current.body.crashed && !current.wrecked ? current.body : null
  /** How many jets come: more with every five shot down, and in a war. */
  const wave = () => state.threat === 'ultra' ? 6 : Math.min(4, 2 + Math.floor(state.kills / 5) + (state.threat === 'war' ? 1 : 0))
  function airBattle(name) {
    const body = fighting(); if (!body || action || state.busy) return
    if (name === 'fire') combat.fire(body, state.threat === 'ultra' ? SALVO : 1); else if (combat.state.on) combat.flares(body); else if (combat.begin(body, wave(), 1 + Math.floor(state.kills / 5))) { autoland.stop(); toast('Korvath jets ahead') }
  }
  /** Out of the aircraft in the air. The co-pilot flies it home, or it is lost when it was shot down. */
  function jump(shot = false) {
    const vehicle = current, { body } = vehicle
    if (autoland.state.on) autoland.stop()
    if (wingmen.state.on) wingmen.stop()
    current = null; state.mode = 'foot'; action = null; prompt = null; input.clear(); avatar.stop(); avatar.passenger = false; avatar.object.visible = true
    chute.start(body, shot); rig.snap(body.heading); rig.pitch = shot ? .1 : .5; rig.shake = shot ? 1.2 : 0
    if (shot) { government.sparks.blast(body.x, body.y, body.z, 40); park(vehicle); earn(-Math.min(state.cash, 800)); toast('Your jet is lost. You got out in time') } else { vehicle.away = 14; toast('Your co-pilot flies it home') }
  }
  function flyHome(vehicle, dt) {
    const { body } = vehicle, k = 1 - Math.exp(-dt), level = Math.max(8, map.heightAt(body.x + body.vx * 3, body.z + body.vz * 3) + 90 - body.y > 0 ? 24 : 5)
    vehicle.away -= dt; body.vy += (level - body.vy) * k; body.roll -= body.roll * k; body.pitch += ((vehicle.kind === 'heli' ? -.08 : .1) - body.pitch) * k; if (vehicle.kind === 'heli') { body.vx += (Math.sin(body.heading) * 30 - body.vx) * k; body.vz += (-Math.cos(body.heading) * 30 - body.vz) * k }
    body.x += body.vx * dt; body.y += body.vy * dt; body.z += body.vz * dt; pose(vehicle)
    if (vehicle.away <= 0) { vehicle.away = 0; park(vehicle) }
  }
  const weather = createWeather({ scene, map, quality: state.quality, play: (name, options) => audio.play(name, options) }); weather.set(state.weather)
  /** Under a roof nothing falls on the camera: buildings, hangars and garages. */
  const covered = () => { const { x, y, z } = camera.position; let roof = false; colliders.query(x, z, .1, shape => { if (shape.kind === 'circle' || shape.minY <= y || shape.minY > y + 40) return false; const dx = x - shape.x, dz = z - shape.z, c = shape.cos ?? 1, s = shape.sin ?? 0; roof = Math.abs(dx * c + dz * s) < shape.hx && Math.abs(dz * c - dx * s) < shape.hz && Math.min(shape.hx, shape.hz) > 2; return roof }); return roof }
  const breeze = new THREE.Vector3(), before = new THREE.Vector3()
  // One beam that follows whichever vehicle is driven. It always exists, so materials never recompile when it turns on.
  const beam = new THREE.SpotLight(0xfff0d6, 0, 95, .5, .65, 1.1); scene.add(beam, beam.target)

  let current = null, action = null, prompt = null
  const player = { mode: 'foot', body: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, parked: [] }
  const playerView = { mode: 'foot', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vz: 0, speed: 0, boost: false, model: null, seat: null, hint: null, length: 0 }

  let boarded = null
  /** The foot of the stairs of one of the president's planes while it stands somewhere with nobody at the controls, or null. */
  function boarding() {
    let best = null, d = 1e9
    for (const jet of statePlanes) {
      if (jet === current || jet.wrecked || jet.away > 0 || shuttle.has(jet) || !jet.body.onGround || Math.hypot(jet.body.vx, jet.body.vz) > .5) continue
      const p = local(jet.body, jet.door.x, jet.door.z), k = Math.hypot(p.x - walker.x, p.z - walker.z); if (k < d) { d = k; best = { ...p, y: map.heightAt(p.x, p.z), heading: jet.body.heading - Math.PI / 2, name: jet.name, jet } }
    }
    return best
  }
  function stateOneAt(jet = boarded || statePlanes[0]) { const { body } = jet; return STATE_ONE.stops.find(stop => [stop, stop.own].some(p => p && Math.hypot(p.x - body.x, p.z - body.z) < 40))?.id || null }
  /** Puts the plane the player is in down at a stop, with a state limousine at its stairs. */
  function landStateOne(stop) {
    const jet = boarded || statePlanes[0], { body } = jet, stand = standOf(jet, stop)
    clearStand(stand, jet)
    body.place(stand.x, stand.z, stop.heading ?? Math.PI); body.repair(); jet.awake = 1.5; jet.wrecked = 0; pose(jet)
    const car = vehicles.filter(vehicle => vehicle.item?.id === 'limo' && !vehicle.wrecked).sort((a, b) => Math.hypot(b.body.x - stand.x, b.body.z - stand.z) - Math.hypot(a.body.x - stand.x, a.body.z - stand.z))[0]
    if (car) for (const [x, z] of [[-6, -3], [-6, 3], [-8, -6], [-9, 0], [-7, -10], [2, -14]]) { const p = local(body, jet.door.x + x, jet.door.z + z), probe = { x: p.x, y: map.heightAt(p.x, p.z) + .05, z: p.z, heading: body.heading, hl: car.body.hl + .3, hw: car.body.hw + .3, height: 1.5 }; if (!colliders.bodyContact(probe) && !vehicles.some(({ body: b }) => b !== car.body && b !== body && Math.hypot(b.x - p.x, b.z - p.z) < b.hl + car.body.hl)) { car.body.place(p.x, p.z, body.heading); car.body.repair(); car.awake = 1.5; car.wrecked = 0; pose(car); break } }
    const p = local(body, jet.door.x, jet.door.z); return { ...p, y: map.heightAt(p.x, p.z), heading: body.heading - Math.PI / 2 }
  }
  /** The state jet is flown to a control tower while the player is on the way there. It stays where it is when the player is close enough to see it. */
  function readyPlane(spot) {
    const jet = ['bizjet', 'turboprop', 'plane-home'].map(id => vehicles.find(vehicle => vehicle.id === id)).find(vehicle => vehicle && vehicle !== current && !vehicle.wrecked && Math.hypot(vehicle.body.x - player.x, vehicle.body.z - player.z) > 60)
    if (!jet || Math.hypot(spot.x - player.x, spot.z - player.z) < 20 || vehicles.some(({ body }) => body !== jet.body && Math.hypot(body.x - spot.x, body.z - spot.z) < 14)) return false
    jet.body.place(spot.x, spot.z, spot.heading); jet.body.repair(); jet.awake = 1.5; jet.wrecked = 0; pose(jet); return true
  }
  const shuttle = createShuttle({ map, pose, play: (name, options) => audio.play(name, options) }), statePlanes = STATE_ONE.ids.map(id => vehicles.find(vehicle => vehicle.id === id))
  const standOf = (jet, stop) => stop.own?.id === jet.id ? stop.own : stop, distanceTo = p => Math.hypot(p.x - player.x, p.z - player.z)
  const nearestStop = () => [...STATE_ONE.stops].sort((a, b) => Math.min(distanceTo(a), a.own ? distanceTo(a.own) : 1e9) - Math.min(distanceTo(b), b.own ? distanceTo(b.own) : 1e9))[0]
  const clearStand = (stand, jet) => { for (const other of vehicles) if (other !== jet && other !== current && Math.hypot(other.body.x - stand.x, other.body.z - stand.z) < 15) { shuttle.cancel(other); park(other) } }
  /** One of the president's planes comes to the airfield that is nearest to the player. */
  function callPlane() {
    if (state.phase !== 'playing' || state.busy || government.state.where) return false
    const stop = nearestStop(), coming = statePlanes.find(jet => shuttle.has(jet)); if (coming) { toast(`${coming.name} is already on its way`); return false }
    const here = statePlanes.find(jet => jet !== current && !jet.wrecked && jet.body.onGround && stateOneAt(jet) === stop.id)
    if (here) { state.waypoint = { x: here.body.x, z: here.body.z }; toast(`${here.name} is waiting at ${stop.name}`); return true }
    const jet = statePlanes.filter(item => item !== current).sort((a, b) => distanceTo(b.body) - distanceTo(a.body))[0], stand = standOf(jet, stop); if (!jet) return false
    if (current && Math.hypot(current.body.x - stand.x, current.body.z - stand.z) < 24) { toast('Move out of the way of the plane first'); return false }
    clearStand(stand, jet); jet.away = 0; jet.wrecked = 0; state.waypoint = { x: stand.x, z: stand.z }
    shuttle.send(jet, stop.runway, stand, () => { if (distanceTo(jet.body) < 2500) toast(`${jet.name} is ready. Go to the stairs to board`) }); toast(`${jet.name} is coming to ${stop.name}`); return true
  }
  // Rescues and state errands: the logic, and what one sees of them.
  const helper = { x: 0, y: 0, z: 0, speed: 0, mode: 'foot', onGround: true, wanted: 0 }
  missions = createMissions({ map, saved: saved.missions, tell(kind, detail = {}) {
    const view = missions?.hud(); if (kind === 'started' || kind === 'leg') state.waypoint = view && !view.hidden ? { x: view.target.x, z: view.target.z } : null // Someone who is lost has to be found first.
     if (kind === 'done' || kind === 'failed' || kind === 'cancelled') state.waypoint = null
    if (kind === 'done') { state.cash += detail.reward; government.country.change({ mood: 2 }); government.country.say(detail.text); toast(`${detail.text} +$${detail.reward.toLocaleString('en-US')}`); audio.play('cheer', { volume: .5 }) } else if (kind === 'failed') { toast(detail.text); audio.play('busted', { volume: .5 }) } else if (kind === 'aboard') audio.play('escaped', { volume: .5 })
    save(); sendHud()
  } })
  const rescue = createRescueScene({ scene, map, people, sparks: government.sparks, makeCar: () => trafficModels.find(item => item.id !== 'suv').make('#7a2f2a') })
  function updateMissions(dt) {
    const body = current?.body || walker
    if (!government.state.where && !chute.state.on) { Object.assign(helper, { x: body.x, y: body.y, z: body.z, speed: Math.abs(player.speed), mode: state.mode, onGround: body.onGround ?? body.grounded ?? true, wanted: police.state.level }); missions.update(dt, helper) }
    rescue.update(dt, missions.hud(), missions.state.active, player)
  }
  function toast(text, extra) { callbacks.onEvent?.({ type: 'toast', text, ...extra }) }
  function earn(amount) { if (amount > 0) audio.play('cash'); state.cash = Math.max(0, state.cash + amount); save() }
  function emit(type, data = {}) {
    if (disposed) return
    const near = data.x === undefined ? 1 : clamp(1 - Math.hypot(data.x - player.x, data.z - player.z) / 160, 0, 1)
    if (type === 'impact') {
      if (near <= 0) return
      if (data.speed > 8 && !data.ground && (data.body?.kind || 'car') === 'car') arms.debris(data.x, data.y + .3, data.z, { kind: 'glass', count: Math.min(16, Math.round(data.speed * .6)), speed: 2 + data.speed * .25, size: .09 })
      effects.sparks(data.x, data.y, data.z, data.nx || 0, data.nz || 0, clamp(data.speed / 22, .1, 1), data.body?.vx || 0, data.body?.vz || 0)
      audio.play(data.speed > 5 ? 'crash' : 'scrape', { volume: clamp(data.speed / 24, .12, 1) * near })
      if (current && (data.body === current.body || data.other === current.body)) { rig.shake = Math.max(rig.shake, clamp(data.speed / 16, 0, 1.4)); state.combo = 0 }
    } else if (type === 'nearMiss') {
      state.combo = state.elapsed < state.comboUntil ? state.combo + 1 : 1; state.comboUntil = state.elapsed + 6
      const cash = Math.round(20 * Math.min(8, state.combo) * (data.headOn ? 2 : 1)); earn(cash)
      callbacks.onEvent?.({ ...data, type, cash, combo: state.combo }); audio.play('whoosh', { volume: .6 })
    } else if (type === 'busted') { if (!state.busy) bust(data.fine || 500) }
    else if (type === 'escaped') { earn(data.reward || 0); audio.play('escaped'); callbacks.onEvent?.({ ...data, type }) }
    else if (type === 'horn') audio.play('horn', { volume: near * .5 })
    else if (type === 'splash') { if (near > 0) audio.play('splash', { volume: near }) }
    else if (type === 'crashed' && data.kind === 'car') { if (current?.kind === 'car' && current.body.health <= 0) { rig.shake = 1.6; const { x, y, z, heading, hl } = current.body; government.sparks.blast(x + Math.sin(heading) * hl * .6, y + .8, z - Math.cos(heading) * hl * .6, 8, true); toast('Your car is wrecked. Press R to recover it') } }
    else if (type === 'crashed') { if (current && !current.wrecked) { current.wrecked = state.elapsed; rig.shake = 1.6; if (current.kind !== 'boat') government.sparks.blast(current.body.x, current.body.y + 1, current.body.z, 30, true); callbacks.onEvent?.({ ...data, type }) } }
    else callbacks.onEvent?.({ ...data, type })
  }

  function standAt(x, z, heading, y = null) { walker.place(x, z, heading, y); avatar.object.visible = true; syncAvatar(0) }
  const feet = createFootIk(avatar, walker.footing)
  function syncAvatar(dt) {
    avatar.head.scale.setScalar(1)
    if (!action || dt === 0) { avatar.object.position.set(walker.x, walker.y, walker.z); avatar.object.rotation.set(0, -walker.heading, 0) }
    if (!action) avatar.setMotion(walker.speed, { grounded: walker.grounded, turning: walker.turning })
    avatar.update(action ? dt * 1.5 : dt) // Getting in and out is played a little faster than it was captured.
    feet.update(dt, !action && walker.grounded && walker.surface !== 'water' && !avatar.current)
  }
  /** The driver stays visible at the wheel, except from inside the car. */
  // With the motorcade on there is a driver at the wheel, the secretary in front and the player in the back, or at the wheel if they
  // like. The driving keys always work: from the back seat the driver does what the player asks.
  const usher = people.createOfficer(); usher.object.visible = false; scene.add(usher.object)
  const reception = createReception({ map, colliders, pads: PADS, officer: usher, cars: () => vehicles.filter(vehicle => vehicle.item?.id === 'limo' && vehicle !== current && !vehicle.wrecked) })
  const stateGlow = createGlow(scene, 1), flashing = [] // The blue lights of the state car.
  let limousine = null, front = false, stopping = false, backing = null
  const riding = () => current?.kind === 'car' && escort.state.on, inBack = () => riding() && !front
  function setSeat(value) {
    if (!riding() || action) return
    front = !!value; avatar.stop(); avatar.placeAtCar(current.model, 'drive', front ? chair(current) : staff.seat(current)); avatar.play('drive')
    rig.snap(current.body.heading); toast(front ? 'You are at the wheel' : 'You are in the back seat')
  }
  function seatDriver(dt) {
    const list = CAMERA_MODES[current.kind], camera_ = list[rig.modes[current.kind] % list.length]
    // From the driver's eyes the player sees their own arms and legs; the head would be in the way.
    const own = camera_ === 'cockpit' && current.kind === 'car' && !inBack()
    avatar.object.visible = !aloft(current) && !inTank() && (own || camera_ !== 'cockpit' && camera_ !== 'hood'); avatar.head.scale.setScalar(own ? .001 : 1)
    if (!avatar.object.visible) return
    avatar.passenger = inBack()
    avatar.placeAtCar(current.model, 'drive', avatar.passenger ? staff.seat(current) : chair(current)); avatar.setMotion(0, { turning: avatar.passenger ? 0 : (current.body.steerAngle ?? (current.kind === 'boat' ? current.body.steer * .4 : 0)) * 2 }); avatar.update(dt)
    if (!avatar.passenger && !action) hands.update(current.model)
  }
  /** The escort's SUVs near the player: the bodyguards ride in them. */
  const suvs = () => escort.state.on ? escort.units.filter(unit => !unit.police && Math.hypot(unit.x - player.x, unit.z - player.z) < 60).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)).slice(0, 4) : []
  const local = (body, x, z) => ({ x: body.x + Math.cos(body.heading) * x - Math.sin(body.heading) * z, z: body.z + Math.sin(body.heading) * x + Math.cos(body.heading) * z })
  function closest() {
    let best = null, distance = 2.1
    for (const vehicle of vehicles) {
      const { body } = vehicle
      if (Math.abs(body.y - walker.y) > 2.2) continue
      const p = local(body, 0, 0), dx = walker.x - p.x, dz = walker.z - p.z, c = Math.cos(body.heading), s = Math.sin(body.heading)
      const lx = Math.max(0, Math.abs(dx * c + dz * s) - body.hw), lz = Math.max(0, Math.abs(-dx * s + dz * c) - body.hl), d = Math.hypot(lx, lz)
      if (d < distance) { distance = d; best = vehicle }
    }
    return best
  }
  // Where the driver sits. Models give the eye position; the hips are about 70 cm lower.
  const chair = vehicle => ({ x: vehicle.seat?.x ?? -.37, z: vehicle.seat?.z ?? -.04, hip: Math.max(.2, (vehicle.seat?.y ?? 1.05) - .7) })
  const once = fn => { let called = false; return () => { if (!called && !disposed) { called = true; fn() } } }
  function enter(vehicle) {
    const door = local(vehicle.body, vehicle.door?.x ?? -1.4, vehicle.door?.z ?? 0)
    walker.place(door.x, door.z, vehicle.body.heading + Math.PI / 2, vehicle.body.y + .2)
    prompt = null; audio.unlock(); audio.play('door'); const rides = suvs(); government.guards.dismiss(rides.length || vehicle.kind !== 'car' ? rides : [vehicle.body])
    const finish = once(() => {
      action = null; current = vehicle; state.mode = vehicle.kind; vehicle.awake = 2
      if (!aloft(vehicle)) { vehicle.body.engineOn = true; avatar.placeAtCar(vehicle.model, 'drive', chair(vehicle)); avatar.play('drive') } else avatar.stop()
      fitCamera(); rig.snap(vehicle.body.heading, .06); input.clear(); audio.play('engineStart')
    })
    // The timer is a safety net: a clip that never finishes must not trap the player.
    action = { name: 'enter', left: 2.6, finish }
    if (vehicle.kind !== 'car' || vehicle.type === 'tank' || escort.state.on) { action.left = .45; syncAvatar(0); return }
    pose(vehicle); avatar.placeAtCar(vehicle.model, 'enterCar', chair(vehicle)); avatar.play('enterCar', { onDone: finish })
  }
  /** Somewhere to step to from a boat: a jetty, the sand, or water one can stand in. */
  function ashore(body) {
    const ground = {}; let best = null, near = Infinity
    for (let z = -5.5; z <= 5.5; z += .5) for (let x = -4.5; x <= 4.5; x += .5) {
      const d = Math.hypot(Math.max(0, Math.abs(x) - body.hw), Math.max(0, Math.abs(z) - body.hl)); if (d < .55 || d >= near) continue
      const p = local(body, x, z), roof = colliders.roofAt(p.x, p.z, body.y + 2.5); map.groundAt(p.x, p.z, ground)
      const y = Math.max(roof ?? -Infinity, ground.y); if (y < body.y - .9 || y > body.y + 2.5 || colliders.pushCircle({ x: p.x, y: y + .1, z: p.z }, .36)) continue
      near = d; best = { ...p, y }
    }
    return best
  }
  function leaveBoat(vehicle) {
    const { body } = vehicle, p = body.canExit || vehicle.wrecked ? ashore(body) : null
    if (!p) { toast(body.canExit ? 'Bring the boat to a jetty or a beach to get out' : 'Stop the boat to get out'); return }
    audio.play('door'); vehicle.awake = 3; body.vx = body.vz = 0; standAt(p.x, p.z, body.heading, p.y + .3); rig.snap(body.heading); current = null; state.mode = 'foot'; input.clear(); avatar.passenger = false; avatar.stop()
    government.guards.join(desk.bodyguards, walker, [])
  }
  function leave() {
    const vehicle = current, { body } = vehicle
    if (vehicle.kind === 'boat') { leaveBoat(vehicle); return }
    if (autopilot.state.on) autoDrive(null)
    if (vehicle.kind === 'car' ? Math.abs(body.speed) > 2.5 : !(body.canExit || vehicle.wrecked)) { toast(vehicle.kind === 'car' ? 'Slow down to get out' : 'Land and stop to get out'); return }
    autoland.stop()
    const side = vehicle.door?.x ?? -1.4, along = vehicle.door?.z ?? 0
    const rear = inBack() ? staff.eye(vehicle).z : 0 // From the back seat one gets out at the back door.
    const spots = rear ? [[-side, rear], [side, rear], [0, -body.hl - 1]] : [[side, along], [-side, along], [side, body.hl + .8], [0, body.hl + 1], [0, -body.hl - 1]]
    const free = spots.find(([x, z]) => {
      const p = local(body, x, z), probe = { x: p.x, y: body.y + .1, z: p.z }
      return !colliders.pushCircle(probe, .36) && Math.abs(map.heightAt(p.x, p.z) - body.y) < 2.5
    }) || spots[0]
    const p = local(body, free[0], free[1])
    if (vehicle.kind === 'car') { body.stop(); body.siren = false }
    audio.play('door'); vehicle.awake = 3
    standAt(p.x, p.z, body.heading, body.y + .3); rig.snap(body.heading)
    current = null; state.mode = 'foot'; input.clear()
    const rides = suvs(); government.guards.join(desk.bodyguards, walker, rides.length || vehicle.kind !== 'car' ? rides : [body])
    avatar.passenger = false
    if (vehicle.kind !== 'car' || vehicle.type === 'tank' || rear || free !== spots[0]) { avatar.stop(); return }
    const finish = once(() => { action = null; walker.place(avatar.object.position.x, avatar.object.position.z, body.heading - Math.PI / 2, body.y + .3) })
    action = { name: 'leave', left: 2.4, finish }
    pose(vehicle); avatar.placeAtCar(vehicle.model, 'exitCar', chair(vehicle)); avatar.play('exitCar', { onDone: finish })
  }
  const canJump = () => !current.wrecked && !current.body.crashed && !current.body.onGround && current.body.altitude > JUMP_FROM
  function interact() {
    if (action || state.busy) return
    if (chute.state.on) { chute.open(); return }
    if (aloft(current) && canJump()) { jump(); return }
    if (current) { leave(); return }
    if (government.use()) return
    const vehicle = pickup.hatch(walker) || closest()
    if (vehicle) { if (vehicle.wrecked) { park(vehicle); toast(`${vehicle.name} was towed home`) } else enter(vehicle); return }
    const other = traffic.cars.find(car => Math.hypot(car.x - walker.x, car.z - walker.z) < car.hl + 1.6)
    if (other) toast('Not your car. You can only drive your own.')
  }
  const escorted = () => aloft(current) ? wingmen.state.on : escort.state.on
  /** The motorcade on the road, two helicopters or four jets in the air. Always the player's choice. */
  function setEscort(on) {
    if (!on) {
      const drove = riding(); if (escorted()) toast(drove ? 'Motorcade dismissed. You have the wheel' : 'Escort dismissed')
      if (drove && autopilot.state.on) { autopilot.stop('player'); escort.setRoute(null) }
      escort.stop(); wingmen.stop(); return
    }
    if (state.phase !== 'playing' || !current || action || state.busy || escorted()) return
    if (current.kind === 'boat') { toast('The escort waits for you on land'); return }
    if (current.kind !== 'car') { wingmen.start(current.kind, player); toast(current.kind === 'heli' ? 'Two helicopters are joining you' : 'Four fighter jets are joining you'); return }
    if (police.state.status !== 'clear') { toast('Lose the police first'); return }
    if (!desk.suvs && !desk.police) { toast('Choose at least one escort car first'); return }
    if (escort.start(player, desk) === false) { toast('No road close enough for the escort'); return }
    if (autopilot.state.on || backing) { toast('Your driver takes over. The road is being cleared'); return }
    front = false; toast('The road is being cleared. Pick a place, or drive with the keys'); callbacks.onEvent?.({ type: 'desk' })
  }
  /** The chauffeur: a place id or a point to be driven to, null to take the wheel again. */
  function autoDrive(target) {
    backing = null
    if (!target) { if (autopilot.state.on) { const keys = STEERING.some(name => input.held[name]); stopping = escort.state.on && !keys; toast(stopping ? 'Your driver is stopping' : 'You are driving') } autopilot.stop('player'); escort.setRoute(null); return }
    if (current?.kind !== 'car' || action || state.busy) { toast('Get in one of your cars first'); return }
    if (autopilot.start(current.body, target) === false) {
      // Nose to a wall: back out first, then look for the way again.
      if (Math.abs(current.body.speed) < 2 && map.nearestRoad(current.body.x, current.body.z, 120)) { backing = { target, left: 5, look: 1 }; stopping = false; toast('Backing out first') } else toast('There is no road to that place')
      return
    }
    escort.setRoute(autopilot.route); stopping = false; toast(`Driving you to ${autopilot.state.name}`)
  }
  const STEERING = ['forward', 'back', 'left', 'right', 'arrowUp', 'arrowDown', 'arrowLeft', 'arrowRight', 'space']
  const road = []
  /** The escort in front keeps its distance by itself. The driver only brakes for one that gets really close, or the convoy crawls. */
  function clearOfEscort(body) {
    road.length = 0
    const fx = Math.sin(body.heading), fz = -Math.cos(body.heading)
    for (const o of traffic.bodies) {
      if (o.kind === 'escort') {
        const closing = Math.max(0, body.speed - (o.vx * fx + o.vz * fz))
        if (Math.hypot(o.x - body.x, o.z - body.z) > body.hl + o.hl + 2 + closing * .4 + closing * closing / 11) continue
      }
      road.push(o)
    }
    return road
  }
  function drive(dt, body) {
    const steering = STEERING.some(name => input.held[name])
    if (steering) { stopping = false; backing = null }
    if (backing) {
      backing.left -= dt; backing.look -= dt
      if (backing.look <= 0) { backing.look = .4; if (autopilot.start(body, backing.target) !== false) { escort.setRoute(autopilot.route); toast(`Driving you to ${autopilot.state.name}`); backing = null } }
      if (backing?.left <= 0) { backing = null; stopping = true; toast('There is no way out from here. Drive a little first') }
      if (backing) return { throttle: 0, brake: body.speed < -3.5 ? 0 : .7, steer: 0, handbrake: false, boost: false }
    }
    if (autopilot.state.on && steering) { autoDrive(null); stopping = false }
    if (stopping && !autopilot.state.on) { // "Stop here": brake until the car stands.
      if (Math.abs(body.speed) < .5) stopping = false
      return { throttle: 0, brake: .55, steer: 0, handbrake: false, boost: false }
    }
    if (!autopilot.state.on) return input.car()
    const controls = autopilot.controls(dt, body, clearOfEscort(body), { escorted: escort.state.on, cleared: clearway.state.full })
    if (autopilot.state.arrived) { toast(`You have arrived: ${autopilot.state.name}`); autopilot.stop('arrived'); escort.setRoute(null) }
    return controls
  }
  function setAutoland(on, place = null) {
    if (!on) { autoland.stop(); return }
    if (state.phase !== 'playing' || !aloft(current) || action || state.busy || current.body.onGround) return
    if (!autoland.start(current.body, place)) toast(place && current.kind === 'heli' ? `${place} is occupied` : 'No way to land there from here')
    else toast(`Landing at ${autoland.state.name}`)
  }
  const FLIGHT_KEYS = ['forward', 'back', 'left', 'right', 'arrowUp', 'arrowDown', 'arrowLeft', 'arrowRight', 'q', 'e']
  function fly(dt, body) {
    if (autoland.state.on) {
      if (FLIGHT_KEYS.some(name => input.held[name]) || (body.kind === 'heli' ? input.held.space || input.held.shift : input.held.brake)) {
        setAutoland(false); toast('You have the controls')
      } else return autoland.controls(dt, body)
    }
    return body.kind === 'heli' ? input.heli() : input.plane()
  }
  function toHome() {
    for (const vehicle of vehicles) vehicle.away = 0
    shuttle.clear(); pickup.clear(); clearway.reset(); overwatch.reset()
    arms.reset(); chute.reset(); combat.end(); ultra.clear(); dogfights.clear(); government.reset(); reception.reset(); backing = null; stopping = false; escort.reset(); wingmen.reset(); autopilot.stop('home'); autoland.stop(); escort.setRoute(null)
    current = null; action = null; state.mode = 'foot'; state.combo = 0; avatar.stop()
    police.reset(); crowd.reset(); vehicles.forEach(park)
    standAt(HOUSE.spawn.x, HOUSE.spawn.z, HOUSE.spawn.heading); rig.snap(HOUSE.spawn.heading); input.clear(); refreshPlayer()
    government.guards.join(desk.bodyguards, walker)
  }
  function later(seconds, fn) { setTimeout(() => { if (!disposed) fn() }, seconds * 1000) }
  function bust(fine) {
    state.busy = true; const paid = Math.min(state.cash, fine); earn(-paid)
    audio.play('busted'); callbacks.onEvent?.({ type: 'busted', fine: paid })
    later(3.4, () => { toHome(); traffic.reset(); state.busy = false })
  }
  /** Back on its wheels on the nearest road, for a fee. */
  function recover() {
    if (current?.kind === 'boat' && !action && !state.busy) { park(current); rig.snap(current.body.heading); toast('Back at its jetty'); return }
    if (action || state.busy || current?.kind !== 'car') return
    if (police.state.status === 'pursuit') { toast('No recovery during a chase'); return }
    const near = map.nearestRoad(current.body.x, current.body.z, 600); if (!near) return
    const dir = Math.abs(wrapAngle(current.body.heading - near.heading)) < Math.PI / 2 ? 1 : -1
    const p = map.roadPose(near.road, near.s, map.laneOffset(near.road, near.road.lanes - 1, dir))
    const cost = Math.min(state.cash, Math.round((100 - current.body.health) * 6)); earn(-cost)
    current.body.place(p.x, p.z, dir > 0 ? p.heading : p.heading + Math.PI); current.body.repair(); current.body.engineOn = true
    rig.snap(current.body.heading); toast(cost ? `Recovered and repaired for $${cost}` : 'Back on the road')
  }

  /** Only aircraft with a cabin have the cabin view. */
  function fitCamera() { const names = CAMERA_MODES[state.mode]; if (names[rig.modes[state.mode] % names.length] === 'cabin' && !current?.body.cabin) rig.cycle(state.mode) }
  const input = createInput(canvas, {
    isPlaying: () => state.phase === 'playing',
    onPress(name) {
      if (name === 'pause') { if (state.phase === 'playing') pause(); else if (state.phase === 'paused') resume(); return }
      if (state.phase !== 'playing') return
      if (name === 'use') interact()
      else if (name === 'camera') { rig.cycle(state.mode); fitCamera() }
      else if (name === 'escort') setEscort(!escorted())
      else if (name === 'land') { if (autoland.state.on) { setAutoland(false); toast('You have the controls') } else if (aloft(current) && !current.body.onGround) callbacks.onEvent?.({ type: 'desk' }) }
      else if (name === 'plane') callPlane()
      else if (name === 'ride') callRide()
      else if (name === 'salvo') salvo()
      else if (name === 'fire') fireGun()
      else if (name === 'flares') airBattle('flares')
      else if (name === 'seat') setSeat(!front)
      else if (name === 'desk') callbacks.onEvent?.({ type: 'desk' })
      else if (name === 'reset') recover()
    },
  })
  function setPhase(phase) { state.phase = phase; input.clear(); callbacks.onPhase?.(phase) }
  function start() { if (state.phase !== 'ready') return; toHome(); audio.unlock(); setPhase('playing') }
  function pause() { if (state.phase !== 'playing') return; if (document.pointerLockElement === canvas) document.exitPointerLock(); setPhase('paused') }
  function resume() { if (state.phase !== 'paused') return; audio.unlock(); setPhase('playing') }

  // ---- Simulation -------------------------------------------------------------------------------------------------
  const idleCar = { throttle: 0, brake: 0, steer: 0, handbrake: true, boost: false }
  function refreshPlayer() {
    const body = current ? current.body : walker
    player.mode = state.mode; player.body = current?.body || null
    player.heading = body.heading; player.x = body.x; player.y = body.y; player.z = body.z; player.vx = body.vx; player.vz = body.vz; player.speed = Math.hypot(body.vx, body.vz)
    player.parked.length = 0
    for (const vehicle of vehicles) if (vehicle !== current && Math.hypot(vehicle.body.x - player.x, vehicle.body.z - player.z) < 500) player.parked.push(vehicle.body)
    for (const body of guards.bodies) if (Math.hypot(body.x - player.x, body.z - player.z) < 500) player.parked.push(body)
    player.escorted = escort.state.on || !!current?.official // Nobody stops a state car.
    player.parade = riding() // People on the pavement stop and wave.
  }
  function touching(a, b) {
    const contact = bodyOverlap(a, b)
    if (!contact) return
    const speed = resolveContact(a, b, contact)
    if (speed > 1.5) emit('impact', { x: contact.px, y: a.y + .5, z: contact.pz, speed, nx: contact.nx, nz: contact.nz, kind: 'vehicle', body: a, other: b })
  }
  const nearBodies = [], around = [], reach = { x: 0, y: 0, z: 0, vx: 0, vz: 0, heading: 0 } // reach: where somebody who comes for the player has to go.
  let joy = 4
  function simulate(dt) {
    state.elapsed += dt; state.hours = (state.hours + dt / HOUR) % 24
    if (action) { action.left -= dt; if (action.left <= 0) action.finish() }
    const frozen = state.busy
    if (government.state.where) { // In the office or the bunker the world outside stands still.
      if (!government.frozen) walker.update(dt, input.foot(), rig.yaw)
      else { walker.speed = 0; walker.vx = walker.vz = 0 }
      syncAvatar(dt); refreshPlayer(); government.update(dt, player)
      const at = government.spot(); prompt = at ? { key: 'F', text: at.text } : null
      return
    }
    if (!action) { const { x, y, z, vx, vz, heading } = walker; Object.assign(reach, { x, y, z, vx, vz, heading }) }
    for (const vehicle of vehicles) {
      const { body } = vehicle, driven = vehicle === current
      if (vehicle.away > 0) { flyHome(vehicle, dt); continue }
      if (shuttle.has(vehicle)) { shuttle.step(vehicle, dt); continue }
      if (!driven && pickup.has(vehicle)) { pickup.step(vehicle, dt, reach); continue }
      const sent = driven ? null : reception.drive(vehicle)
      if (vehicle.kind === 'boat' && !driven && Math.hypot(body.x - player.x, body.z - player.z) < 160) vehicle.awake = 1 // It rocks on the waves.
      if (!driven && !sent && (vehicle.awake || 0) <= 0 && Math.hypot(body.vx, body.vz) < .05) continue
      vehicle.awake = driven ? 2 : (vehicle.awake || 0) - dt
      if (vehicle.kind === 'car') {
        const keys = driven && !frozen ? drive(dt, body) : sent || idleCar; arms.sweep(body, dt)
        if (driven && inTank()) { if (input.held.space) { fireGun(); keys.handbrake = false } } // The same key as in the fighter.
        body.update(dt, keys)
      }
      else body.update(dt, driven && !frozen && !vehicle.wrecked ? vehicle.kind === 'boat' ? input.car() : fly(dt, body) : null)
      pose(vehicle)
    }
    if (current) {
      seatDriver(dt)
      for (const vehicle of vehicles) if (vehicle !== current && Math.hypot(vehicle.body.x - current.body.x, vehicle.body.z - current.body.z) < 20) { touching(current.body, vehicle.body); if (Math.hypot(vehicle.body.vx, vehicle.body.vz) > .05) vehicle.awake = 2 }
      if (current.wrecked && state.elapsed - current.wrecked > 3 && !state.busy) {
        const lost = current.kind; earn(-Math.min(state.cash, 800)); toHome(); toast(`${{ plane: 'Plane', boat: 'Boat' }[lost] || 'Helicopter'} lost. Insurance cost $800`)
      }
    } else {
      nearBodies.length = 0
      for (const vehicle of vehicles) if (Math.hypot(vehicle.body.x - walker.x, vehicle.body.z - walker.z) < vehicle.body.hl + 10) nearBodies.push(vehicle.body)
      for (const car of traffic.cars) if (Math.hypot(car.x - walker.x, car.z - walker.z) < 8) nearBodies.push(car)
      for (const list of [police.units, escort.units, clearway.posts, guards.bodies]) for (const unit of list) if (Math.hypot(unit.x - walker.x, unit.z - walker.z) < 8) nearBodies.push(unit)
      if (chute.state.on) chute.update(dt, input.foot()); else { chute.update(dt); if (!action && !frozen && !government.frozen) walker.update(dt, input.foot(), rig.yaw, nearBodies) }
      syncAvatar(dt); chute.show(dt)
      const board = !action && !frozen && !chute.state.on && government.spot()?.id === 'board', lift = action || frozen || chute.state.on ? null : pickup.hatch(walker), vehicle = action || current || frozen || chute.state.on || board ? null : lift || closest() // Getting in may have finished during this very step.
      prompt = vehicle ? { key: 'F', text: lift ? 'Climb up to the helicopter' : vehicle.wrecked ? `Tow ${vehicle.name}` : `${aloft(vehicle) ? 'Fly' : 'Drive'} ${vehicle.name}` } : null
      const at = action || vehicle ? null : government.spot(); if (at) prompt = { key: 'F', text: at.text }
      if (chute.state.on) prompt = chute.state.phase === 'fall' ? { key: 'F', text: `Open the parachute (${Math.round(chute.state.height / 5) * 5} m)` } : null
    }
    if (current) prompt = aloft(current) && canJump() && !combat.busy && !autoland.state.on ? { key: 'F', text: 'Jump with a parachute' } : null
    const jet = fighting(); combat.update(dt, jet, { helpers: wingmen.state.on, armed: THREAT[state.threat] > 0 && !autoland.state.on && !state.busy, hurry: THREAT[state.threat], count: wave(), level: 1 + Math.floor(state.kills / 5) })
    if (jet && input.held.space && !state.trigger) airBattle('fire')
    const hot = state.threat === 'ultra' && !government.state.where, middle = hot ? focus() : null; ultra.update(dt, hot, middle); dogfights.update(dt, hot, middle)
    state.trigger = input.held.space
    around.length = 0; for (const vehicle of vehicles) around.push(vehicle.body)
    reception.update(dt, current, around)
    refreshPlayer(); government.update(dt, player); updateMissions(dt)
    clearway.update(dt, player, { on: riding() || !!current?.body.siren, full: riding(), route: autopilot.state.on ? autopilot.route : null, left: autopilot.state.left, units: escort.units, night: scenery.night })
    traffic.update(dt, player, scenery.night)
    if (!frozen) police.update(dt, player, scenery.night)
    if (current?.kind === 'car') limousine = current
    staff.update(dt, escort.state.on ? limousine : null, CAMERA_MODES.car[rig.modes.car % CAMERA_MODES.car.length] === 'cockpit' && riding(), riding() && front)
    pickup.update(dt, player, { escorted: escort.state.on })
    escort.update(dt, player, scenery.night, clearway.state.full); overwatch.update(dt, player, { on: riding() && desk.heli > 0, night: scenery.night }); wingmen.update(dt, player, scenery.night); guards.update(dt, player, scenery.night)
    flashing.length = 0; if (current?.body.siren) flashing.push(current.body); stateGlow.update(flashing, state.elapsed, scenery.night)
    around.length = 0; for (const vehicle of vehicles) around.push(vehicle.body); for (const car of traffic.cars) around.push(car); for (const list of [police.units, escort.units, clearway.posts]) for (const unit of list) around.push(unit)
    crowd.update(dt, player, camera, around)
    if (player.parade && (joy -= dt) < 0) { const fans = crowd.people.filter(p => p.state === 'greet').length; joy = fans ? 5 + Math.random() * 5 : 1; if (fans) audio.play('cheer', { volume: Math.min(.3, .1 + fans * .03) }) }
    if (current?.kind === 'car') tyreEffects(current, dt)
    for (const { body, wake } of boats) { wake.update(dt, body, map.waterAt(body.x, body.z) ?? body.y, scenery.night); if (body.speed > 9 && body === current?.body) spray(body, dt) }
    arms.update(dt, player, camera, rig.yaw)
    effects.update(dt)
  }
  /** White water thrown aside where the bow cuts through it. */
  function spray(body, dt) {
    const s = Math.sin(body.heading), c = Math.cos(body.heading), force = clamp((body.speed - 8) / 18, 0, 1), shade = 1 - scenery.night * .8
    for (const side of [-1, 1]) for (let n = dt * 46 * force + Math.random(); n >= 1; n--) { const along = 1.2 + Math.random() * 1.6, out = side * (2.4 + Math.random() * 2.6); government.sparks.smoke.add(body.x + s * along + c * side * 1.15, body.y + .1, body.z - c * along + s * side * 1.15, body.vx * .55 + c * out, 1.6 + Math.random() * 1.8 * force, body.vz * .55 + s * out, { life: .75, size: .16, grow: 1.1, fall: 7, color: [.93 * shade, .96 * shade, shade] }) }
  }
  function tyreEffects(vehicle, dt) {
    const { body } = vehicle
    effects.follow(body, dt, vehicles.indexOf(vehicle))
    if (body.health < 35) effects.smoke(body.x + Math.sin(body.heading) * body.hl * .7, body.y + 1, body.z - Math.cos(body.heading) * body.hl * .7, dt * 30 * (1 - body.health / 35), 0x3a3a3a)
  }

  // ---- Presentation -----------------------------------------------------------------------------------------------
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const composer = new EffectComposer(renderer, target), film = new FilmPass(scene, camera, state.quality)
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .5, 1)
  composer.addPass(film); composer.addPass(bloom); composer.addPass(new OutputPass())
  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(devicePixelRatio || 1, SHARP[state.quality]) * state.scale
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); composer.setPixelRatio(ratio); composer.setSize(width, height)
    film.setSize(Math.floor(width * ratio), Math.floor(height * ratio))
    camera.aspect = width / height; camera.updateProjectionMatrix()
  }
  function setQuality(quality) {
    if (!(quality in TRAFFIC)) return
    state.quality = quality; state.scale = 1; state.tired = false; film.setQuality(quality); fire.setQuality(quality); arms.setQuality(quality); towers.setQuality(quality)
    weather.setQuality(quality); scenery.setQuality(quality); buildings.setQuality(quality); airports.setQuality(quality); traffic.setQuality(quality); crowd.setQuality(quality); resize(); sendHud()
  }
  const listener = { distance: 0, pan: 0 }
  function nearestSiren() {
    if (current?.body.siren) { listener.distance = 16; listener.pan = 0; return listener } // One's own, heard from inside.
    listener.distance = Infinity
    const list = police.state.status !== 'clear' ? police.units : escort.state.loud > 0 ? escort.units : null
    if (!list) return null
    for (const unit of list) {
      if (!unit.siren) continue
      const dx = unit.x - camera.position.x, dz = unit.z - camera.position.z, d = Math.hypot(dx, dz)
      if (d < listener.distance) { listener.distance = d; listener.pan = clamp((dx * Math.cos(rig.yaw) + dz * Math.sin(rig.yaw)) / Math.max(d, 1), -1, 1) }
    }
    return listener.distance < 600 ? listener : null
  }
  /** Everything outdoors for one camera. */
  function showWorldTo(eye, focus) {
    scenery.setTimeOfDay(state.hours); scenery.update(0, focus, eye); buildings.setNight(scenery.night); buildings.update(0, focus, eye); airports.setNight(scenery.night); airports.update(0, focus, eye); towers.setNight(scenery.night); towers.update(0, focus, eye)
  }
  function present(dt) {
    const playing = state.phase === 'playing', view = playerView
    if (state.phase === 'ready') rig.title(dt, { x: HOUSE.garage.x, y: map.pads.house.y, z: HOUSE.garage.z - 3 })
    else if (playing) {
      const body = current ? current.body : walker
      Object.assign(view, { mode: state.mode, x: body.x, y: body.y, z: body.z, heading: body.heading, pitch: body.pitch || 0, roll: body.roll || 0, vx: body.vx, vz: body.vz, speed: body.speed ?? player.speed, wide: chute.state.on ? ({ fall: 5.6, float: 7.5 }[chute.state.phase] || 12.5) : 0, model: current?.model, seat: inBack() ? staff.eye(current) : current?.seat, cabin: current?.body.cabin || null, hint: current?.body.camera || null, length: current ? body.hl * 2 : 0, boost: current?.kind === 'car' && input.held.shift && body.boost > .02 })
      const name = rig.update(dt, view, input.look), shot = government.shot(); state.shot = !!shot
      if (shot) { camera.position.copy(shot.eye); camera.lookAt(shot.aim); camera.fov = shot.fov + (camera.aspect < 1 ? 22 : 0); camera.updateProjectionMatrix() }
      if (state.mode === 'foot') avatar.object.visible = !government.state.where || government.indoors && !(shot && name)
    }
    if (government.indoors) { government.lightRoom(); beam.intensity = 0; hear(dt, playing, 0); draw(dt); return }
    const night = scenery.night, focus = state.phase === 'ready' ? HOUSE.spawn : government.focus || player
    if (dt > 0) { breeze.copy(camera.position).sub(before).divideScalar(dt); if (breeze.length() > 400) breeze.set(0, 0, 0) } before.copy(camera.position)
    renderer.getDrawingBufferSize(pixels); weather.update(playing ? dt : 0, camera.position, breeze, { night: scenery.night, scale: pixels.y / (2 * Math.tan(camera.fov * Math.PI / 360)), sheltered: covered() })
    scenery.setWeather(weather.state.cover, weather.state.flash, dt * (weather.wet > .1 ? .12 : -.02)); WET.uRain.value = weather.wet; WET.uDrip.value = (WET.uDrip.value + dt) % 600; scenery.setTimeOfDay(state.hours)
    scenery.update(dt, { x: focus.x, y: focus.y ?? map.pads.house.y, z: focus.z }, camera)
    if (playing && !government.state.where) security.update(dt, player, camera, around, scenery.night)
    effects.setNight(night); buildings.setNight(night); buildings.update(dt, focus, camera); airports.setNight(night); airports.update(dt, focus, camera); towers.setNight(night); towers.update(playing ? dt : 0, focus, camera)
    for (const vehicle of vehicles) {
      // Parked cars and aircraft are too small to see from far away, and cost drawing time.
      vehicle.model.visible = vehicle === current || Math.hypot(vehicle.body.x - camera.position.x, vehicle.body.z - camera.position.z) < vehicle.body.hl * 170
      const lights = vehicle.model.userData.headLights
      if (lights) lights.emissiveIntensity = vehicle === current || pickup.has(vehicle) ? 1.2 + night * 5 : .15
      if (vehicle.kind !== 'car') vehicle.body.setNight(night)
    }
    const lit = current?.kind === 'car' ? night : 0
    beam.intensity = lit * 260
    if (lit) {
      const { body } = current, fx = Math.sin(body.heading), fz = -Math.cos(body.heading)
      beam.position.set(body.x + fx * body.hl, body.y + .8, body.z + fz * body.hl)
      beam.target.position.set(body.x + fx * 40, body.y + Math.sin(body.pitch || 0) * 40 - .5, body.z + fz * 40)
    }
    arms.setNight(night); arms.present(camera, playing && inTank() && !state.shot); if (playing) burnWrecks(); fire.update(playing && !state.busy ? dt : 0, camera, { night, wind: .6 + weather.wind * 3 })
    hear(dt, playing, night); draw(dt)
  }
  /** The rotor of the helicopter above the motorcade, or of the one that comes for the player. */
  const rotor = { on: false, distance: 0, pan: 0 }
  function nearestRotor() {
    const body = overwatch.state.here ? overwatch.body : pickup.state.kind === 'heli' ? pickup.state.vehicle.body : null; rotor.on = !!body; if (!body) return null
    const dx = body.x - camera.position.x, dz = body.z - camera.position.z; rotor.distance = Math.hypot(dx, body.y - camera.position.y, dz); rotor.pan = clamp((dx * Math.cos(rig.yaw) + dz * Math.sin(rig.yaw)) / Math.max(rotor.distance, 1), -1, 1); return rotor
  }
  function hear(dt, playing, night) {
    const body = current?.body, siren = playing && !government.state.where ? nearestSiren() : null
    audio.update(dt, {
      mode: playing ? state.mode : 'menu',
      engine: { type: current?.type || 'super', rpm: body ? body.rpm ?? body.engine ?? 0 : 0, load: body?.throttle ?? (current?.kind === 'car' ? Number(!!(input.held.forward || input.held.arrowUp)) : .6), on: playing && !!current && !current.wrecked },
      speed: playing ? player.speed : 0, slip: body?.slip || 0, surface: body?.surface || walker.surface, wind: clamp(player.speed / 70, 0, 1), rain: government.state.where ? 0 : weather.wet, storm: government.state.where ? 0 : weather.wind,
      siren: { on: !!siren, distance: siren?.distance || 0, pan: siren?.pan || 0 }, rotor: playing && !government.state.where ? nearestRotor() : null, night, foot: { speed: playing && !current ? walker.speed : 0, surface: walker.surface },
    })
    if (playing && input.held.horn && !state.horn && current?.kind === 'car') {
      if (current.official) { current.body.siren = !current.body.siren; toast(current.body.siren ? 'Siren on. Traffic makes way for you' : 'Siren off') } else audio.play('horn')
    }
    state.horn = input.held.horn
  }
  /** The person on foot, as something that moves with the camera and so stays sharp. */
  const figure = { x: 0, y: 0, z: 0, heading: 0, hw: .6, hl: .8, height: 1.9 }, NOBODY = []
  let odd = false, blind = false // Everything is put in its place, but nothing is drawn yet.
  function draw(dt = 0) {
    if (blind) return
    const look = state.quality === 'low' || state.tired ? 'off' : state.film
    if (PHONE) { // At walking pace every second picture can keep the shadows of the one before.
      odd = !odd; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = odd || player.speed > 2.5
    }
    if (look === 'off' && state.quality !== 'high') { renderer.render(scene, camera); return }
    const { x, y, z, heading } = walker; Object.assign(figure, { x, y, z, heading })
    film.blur = look === 'full' && !state.shot; film.strength = current || chute.state.on ? .5 : .28 // Less when one only looks round on foot.
    film.track(government.state.where ? NOBODY : around, current?.body || figure, dt)
    if (state.quality === 'high') { bloom.enabled = true; film.renderToScreen = false; composer.render(dt) } else { film.renderToScreen = true; film.render(renderer, null) }
  }
  /** Prepares the materials of everything that the camera sees now. Resolves when the graphics card has them. */
  function warmUp() {
    camera.updateMatrixWorld(); scene.updateMatrixWorld()
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), seen = new Set(), jobs = []
    scene.traverseVisible(object => {
      if (!object.material || object.frustumCulled && object.geometry && !view.intersectsObject(object)) return
      const key = [object.material].flat().map(material => material.uuid).join() + (object.isSkinnedMesh ? 's' : object.isInstancedMesh ? 'i' : ''); if (seen.has(key)) return
      seen.add(key); jobs.push(renderer.compileAsync(object, camera, scene).catch(() => {}))
    })
    return Promise.all(jobs)
  }
  function sendHud() {
    const body = current?.body, limit = current?.kind === 'car' ? map.speedLimitAt(body.x, body.z) : null, speed = player.speed * KMH
    const place = { office: 'Government House', bunker: 'War Room' }[government.state.where] || government.title || map.placeName(player.x, player.z)
    if (place !== state.place) { state.place = place; if (state.phase === 'playing') callbacks.onEvent?.({ type: 'place', text: place }) }
    const minutes = Math.floor(state.hours * 60)
    const names = CAMERA_MODES[state.mode], { level, status, evade, busted } = police.state
    callbacks.onHud?.({
      ultra: ultra.hud(), threat: state.threat, weather: state.weather, battle: { on: combat.hud(), can: !!fighting() && !combat.busy && !autoland.state.on }, government: government.hud(), mode: state.mode, place, time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`, cash: Math.round(state.cash),
      camera: names[rig.modes[state.mode] % names.length], fps: state.fps, quality: state.quality, prompt, wanted: { level, status, evade, busted },
      ride: pickup.hud(), canRide: !current && !action && !government.state.where && !chute.state.on && pickup.state.phase === 'none' && pickup.stranded(walker),
      mission: missions.hud(), call: !government.state.where && (!current || current.kind === 'car') && distanceTo(nearestStop()) < 900 ? nearestStop().name : null,
      escort: { can: !!current && current.kind !== 'boat' || escort.state.on, on: escorted(), kind: current?.kind || 'car', front: riding() ? front : null }, desk: { ...desk }, auto: { on: autopilot.state.on, name: autopilot.state.name, left: autopilot.state.left },
      landing: { ...autoland.state, can: aloft(current) && !body.onGround && !body.crashed },
      tank: inTank() ? { loaded: current.body.reload >= 1, far: Math.round(arms.state.far / 10) * 10, score: arms.state.score } : null,
      car: current?.kind === 'car' ? { name: current.name, speed, limit, over: limit !== null && speed > limit + 3, gear: body.gear, rpm: body.rpm, boost: body.boost, health: body.health, handbrake: !!input.held.space } : current?.kind === 'boat' ? { name: current.name, speed, limit: null, over: false, gear: body.reversing ? 'R' : 'D', rpm: body.engine, boost: Number(body.boosting), health: body.health * 100, handbrake: false } : null,
      air: aloft(current) ? { name: current.name, speed: body.airspeed * KMH, altitude: body.altitude, climb: body.verticalSpeed, throttle: body.throttle ?? body.engine, stall: (body.stall || 0) > .5, onGround: body.onGround, health: body.health * 100 } : null,
    })
  }

  // ---- Loop -------------------------------------------------------------------------------------------------------
  let frameId, last = performance.now(), hudTime = 0, window_ = 0, frames = 0, slow = 0
  function loop(now) {
    if (disposed) return
    const elapsed = Math.max(0, (now - last) / 1000), dt = Math.min(elapsed, .1); last = now
    window_ += elapsed; frames++
    if (window_ >= 1) {
      state.fps = Math.round(frames / window_); window_ = 0; frames = 0
      // Trade resolution for smoothness on slow graphics chips, and win it back when there is room.
      if (state.phase === 'playing' && !document.hidden) {
        slow = state.fps < PACE.slow ? slow + 1 : state.fps > PACE.fast ? slow - .25 : slow
        if (slow >= 2 && state.scale > .66) { state.scale = Math.max(.66, state.scale - .1); slow = 0; resize() } else if (slow >= 5 && !state.tired) { state.tired = true; slow = 0 /* Still too slow: leave out the film step. */ } else if (slow <= -4 && state.scale < 1) { state.scale = Math.min(1, state.scale + .05); slow = 0; resize() }
      }
    }
    if (state.phase === 'playing') simulate(dt)
    else if (state.phase === 'ready') { traffic.update(dt, player, scenery.night); avatar.update(dt) }
    present(state.phase === 'paused' ? 0 : dt)
    hudTime += elapsed; if (hudTime > .08) { hudTime = 0; sendHud() }
    frameId = requestAnimationFrame(loop)
  }
  const hidden = () => { if (document.hidden) pause() }
  const lost = event => { event.preventDefault(); pause(); toast('Graphics connection lost. Reload the page to continue.') }
  addEventListener('resize', resize); addEventListener('blur', pause); document.addEventListener('visibilitychange', hidden); canvas.addEventListener('webglcontextlost', lost)
  toHome(); resize()
  report(.97, 'Warming up'); await breathe()
  scenery.setTimeOfDay(state.hours)
  // First only the materials of what is in view, all at the same time; the rest of the country follows while the title is on the screen.
  state.phase = 'ready'; blind = true; present(0); blind = false
  await Promise.race([warmUp(), new Promise(resolve => setTimeout(resolve, 12000))])
  state.phase = 'ready'; present(0); frameId = requestAnimationFrame(loop)
  report(1, 'Ready'); callbacks.onPhase?.('ready'); setTimeout(() => { if (!disposed) renderer.compile(scene, camera) }, 700)

  const game = {
    cars: vehicles.filter(vehicle => vehicle.kind === 'car' && !vehicle.city).map(({ id, name, item, color, type }) => ({ id, name, tagline: item.tagline, finishes: item.finishes, color, stats: STATS[type] })),
    start, pause, resume, setQuality, fireGun, airBattle, salvo, callPlane, callRide, getRides: () => RIDES, getMissions: () => missions.list(player), startMission: id => missions.start(id), cancelMission: () => missions.cancel(),
    setWeather(name) { if (name in WEATHER) { state.weather = name; weather.set(name); save(); sendHud() } },
    setFilm(look) { if (['full', 'calm', 'off'].includes(look)) { state.film = look; state.tired = false } },
    setThreat(threat) { if (threat in THREAT) { state.threat = threat; save(); sendHud() } },
    setMuted(muted) { state.muted = muted; audio.setMuted(muted) }, setVolume(volume) { audio.setVolume(volume) },
    setPaint(id, color) { const vehicle = vehicles.find(item => item.id === id); if (!vehicle?.model.userData.paint) return; vehicle.model.userData.paint.color.set(color); vehicle.color = color; state.paints[id] = color; save() },
    setTimeOfDay(hours) { state.hours = ((hours % 24) + 24) % 24 },
    goHome() { if (police.state.status === 'pursuit') { toast('Lose the police first'); return false } toHome(); return true },
    government: government.actions, setEscort, setSeat, autoDrive, setAutoland, getLandingSites: () => aloft(current) ? autoland.sites(current.body) : [], getPlaces: () => autopilot.places.map(({ id, name, x, z }) => ({ id, name, x, z })),
    setDesk(change) {
      for (const [name, [least, most]] of Object.entries(DESK)) if (Number.isFinite(change?.[name])) desk[name] = clamp(Math.round(change[name]), least, most)
      if (guards.state.count !== desk.guards) guards.setCount(desk.guards)
      if (security.state.level !== desk.soldiers) security.setLevel(desk.soldiers)
      if (!current && !action && state.phase !== 'ready' && government.guards.state.count !== desk.bodyguards) government.guards.join(desk.bodyguards, walker)
      save(); sendHud()
    },
    setWaypoint(x, z) { state.waypoint = x === null || x === undefined ? null : { x, z } },
    setControl(name, value) { if (state.phase === 'playing') input.setControl(name, value) },
    getMapState() {
      const body = current ? current.body : walker
      return { x: body.x, z: body.z, heading: body.heading, mode: state.mode, vehicles: vehicles.map(({ id, name, kind, body: b }) => ({ id, name, kind, x: b.x, z: b.z })), police: police.state.status === 'clear' ? [] : police.units.map(({ x, z, heading }) => ({ x, z, heading })), waypoint: state.waypoint, enemies: [...combat.enemies(), ...dogfights.targets()] }
    },
    destroy() {
      disposed = true; cancelAnimationFrame(frameId); input.destroy()
      removeEventListener('resize', resize); removeEventListener('blur', pause); document.removeEventListener('visibilitychange', hidden); canvas.removeEventListener('webglcontextlost', lost)
      rescue.destroy(); weather.destroy(); chute.destroy(); combat.destroy(); for (const { wake, model } of boats) { wake.destroy(); model.dispose() } dogfights.destroy(); government.destroy(); stateGlow.destroy(); reception.destroy(); staff.destroy(); crowd.destroy(); pickup.destroy(); overwatch.destroy(); clearway.destroy(); escort.destroy(); wingmen.destroy(); guards.destroy(); security.destroy(); police.destroy(); traffic.destroy(); buildings.destroy(); airports.destroy(); scenery.destroy(); effects.destroy(); people.dispose(); disposeCarModels(); audio.destroy()
      towers.destroy(); arms.destroy(); fire.destroy(); composer.dispose(); film.dispose(); target.dispose(); renderer.dispose()
    },
  }
  if (import.meta.env?.DEV) window.__open = game
  if (import.meta.env?.DEV) game.debug = { towers, works, arms, fireGun, avatar, feet, fire, film, WET, clearway, overwatch, pickup, callRide, ultra, dogfights, salvo, missions, doors: buildings.doors, shuttle, statePlanes, weather, chute, combat, jump, government, reception, autoland, standAt, THREE, scene, camera, renderer, map, colliders, state, vehicles, walker, police, traffic, crowd, escort, autopilot, guards, security, wingmen, desk, setEscort, autoDrive, player, rig, input, enter, interact, toHome, simulate, present, info: () => ({ ...renderer.info.render, scale: state.scale, fps: state.fps }) }
  return game
}
