// Running the country: the government house with office and bunker, the bodyguards, the people outside, and the launches.
// The game calls update() every step and asks for the camera shot and the prompt; the screens over the game call the actions.
import * as THREE from 'three'
import { BATTERIES, CAPITAL, STATE_ONE, TOWERS } from '../core/mapData.js'
import { clamp } from '../core/noise.js'
import { ALERTS, BUDGETS, COUNTRY, createCountry, DECISIONS, estimate, EVENTS, SPEECHES, STEPS, TARGETS, TAXES, YIELDS } from './country.js'
import { createBodyguards, createPosts, outsidePosts } from './crew.js'
import { createDefence, createSurprise, REACH, THREAT } from './defence.js'
import { createEvents, createSkyFight } from './events.js'
import { CABIN, HOMES } from './homes.js'
import { createRooms, origin, ROOMS, SEATS, SPOTS } from './rooms.js'
import { createScreens } from './screens.js'
import { createSparks } from './sparks.js'
import { COUNTDOWN, createStrike } from './strike.js'

/** The captain's flight, in seconds: off the ground, on the way down, and back on the ground. */
const TRIP = { up: 7, down: 40, end: 50 }
const DOOR = 2.6, FADE = .36, LIFT_RIDE = 2.7

/** host: { refresh(), toast(text), event(data), save(), renderWorld(camera, target, focus), night(), hours(), guards(), avatar, hour } */
export function createGovernment({ scene, renderer, camera, map, colliders, people, walker, rig, audio, saved, host, makeJet, doors = [] }) {
  const country = createCountry(saved), view = new THREE.WebGLRenderTarget(1024, 434, { type: THREE.HalfFloatType, samples: 4 }), screens = createScreens()
  const rooms = createRooms({ scene, colliders, screens: screens.materials, view: view.texture })
  const state = { where: null, panel: null, cover: false, tower: null, trip: null }
  const floorAt = (x, z, y) => { const roof = colliders.roofAt(x, z, y), base = state.where ? ROOMS[state.where].y : map.heightAt(x, z); return roof !== null && roof > base ? roof : base }
  const footing = (x, z, y) => { const roof = colliders.roofAt(x, z, y - .4, .05), base = state.where ? ROOMS[state.where].y : map.heightAt(x, z); return roof !== null && roof > base ? roof : base }
  const guards = createBodyguards({ scene, colliders, people, floorAt, footing })
  const strike = createStrike({ scene, map, screens, country, audio, camera, renderer, tell })
  // Things in the sky are heard late and faintly when they are far away.
  const ear = { x: 0, y: 0, z: 0 }, sparks = createSparks({ scene, sound(name, { x, y, z, volume = 1, rate = 1 }) { if (state.where) return; const d = Math.hypot(x - ear.x, y - ear.y, z - ear.z), loud = volume * Math.min(1, 260 / (d + 60)); if (loud > .02) sparks.later(d / 343, () => audio.play(name, { volume: loud, rate, pan: Math.max(-.7, Math.min(.7, ((x - ear.x) * Math.cos(rig.yaw) + (z - ear.z) * Math.sin(rig.yaw)) / (d + 40))) })) } })
  const events = createEvents({ scene, map, people, walker, sparks, audio, country, makeJet, host: { ...host, look(yaw, pitch) { rig.snap(yaw); rig.pitch = pitch } } }), skyFight = createSkyFight({ map, sparks }), surpriseSky = createSkyFight({ map, sparks, near: true })
  const the = place => place.id === 'home' ? 'your home' : place.name
  const surprise = createSurprise({ places: BATTERIES, tell(kind, detail) {
    if (kind === 'siren') { surpriseSky.clear(detail); howl = 0; host.toast(`Missile warning at ${the(detail)}`) } else if (kind === 'fired') { surpriseSky.fired(detail); const { x, z } = surprise.state.place, d = Math.hypot(x - ear.x, z - ear.z); if (!state.where) audio.play('rocket', { volume: .7 * Math.min(1, 240 / (d + 80)) }) } else if (kind === 'down') { if (!state.where) surpriseSky.down(detail) } else if (kind === 'clear') host.toast(`The missile over ${the(detail)} was destroyed`)
  } })
  const nearest = p => TOWERS.map(tower => ({ tower, d: Math.hypot(p.x - tower.door.x, p.z - tower.door.z) })).sort((a, b) => a.d - b.d)[0]
  // Whoever is outside has to reach the nearest control tower, so the time depends on the way there.
  const limit = () => { if (state.where === 'bunker' || state.tower) return null; if (state.where) return 40; const { d } = nearest(host.at()); return Math.round(clamp(45 + d * .075 + country.state.alert * 12, 50, 260)) }
  const defence = createDefence({ country, limit, tell(kind, detail) {
    const { drill, field } = defence.state
    if (kind === 'warning') {
      goal = null
      if (field && !state.where) { goal = state.tower || nearest(host.at()).tower; if (!state.tower) { host.guide(goal.door); host.readyPlane(goal.plane) } }
      surprise.stop(); skyFight.clear(BATTERIES.find(battery => battery.id === (goal?.id || 'capital'))); if (field) { const who = drill ? 'Exercise' : 'Korvath is attacking'; host.toast(state.where === 'bunker' ? `${who}: take the command desk` : state.where ? `${who}: take the lift to the war room` : `${who}: get to the control tower at ${goal.name}`) } if (!drill) host.save()
    } else if (kind === 'attack') { if (field && !commanding()) host.toast(goal ? `Too late, the crew fires alone. The tower at ${goal.name} is still open to you` : 'Too late, the crew fires alone') } else if (kind === 'fired') { audio.play(state.where ? 'whoosh' : 'rocket', { volume: state.where ? 1 : .25 }); if (field || state.tower) skyFight.fired(detail) } else if (kind === 'missed') audio.play('busted', { volume: .5 }); else if (kind === 'down') { if (state.where) audio.play('escaped', { volume: .6 }); if ((field || state.tower) && !state.where) skyFight.down(detail) } else if (kind === 'hit') { if (state.where && detail.worth) audio.play('boom', { volume: drill ? .2 : .55 }); if (!drill && !state.where) skyFight.hit(detail) } else if (kind === 'over') { host.toast(defence.state.result[0].replace(/^/, 'Attack over: ')); host.save() }
    if ((kind === 'over' || kind === 'drill over') && goal) { host.guide(null); goal = null; if (drill && !state.tower) host.toast(`Exercise over: ${defence.state.result[0]}`) }
    host.refresh()
  } })
  const outside = outsidePosts({ people, map }), sentries = createPosts({ scene, spots: outside.sentries }), crowd = createPosts({ scene, spots: outside.crowd })
  const inOffice = (x, z, heading, more) => { const o = origin('office'); return { x: o.x + x, y: o.y, z: o.z + z, heading, make: () => people.createOfficer(), ...more } }
  const inBunker = (x, z, heading, more) => { const o = origin('bunker'); return { x: o.x + x, y: o.y, z: o.z + z, heading, make: () => people.createOfficer(), ...more } }
  const inside = (room, x, z, heading, more) => { const o = origin(room); return { x: o.x + x, y: o.y, z: o.z + z, heading, make: () => people.createOfficer(), ...more } }, civilian = i => ({ make: () => people.createCivilian(i) })
  const staff = {
    flat0: createPosts({ scene, spots: [inside('flat0', -.4, -1.2, -Math.PI / 2, civilian(3))] }), flat1: createPosts({ scene, spots: [inside('flat1', -2.2, 3.4, Math.PI, civilian(6))] }), flat2: createPosts({ scene, spots: [inside('flat2', .8, .2, -Math.PI / 2, civilian(9)), inside('flat2', -5.2, -3.9, .8, civilian(12))] }),
    cabin: createPosts({ scene, spots: [inside('cabin', .95, 6, -Math.PI / 2, civilian(8)), inside('cabin', 2.2, -4.9 - 5.6, -Math.PI / 2, { still: true }), inside('cabin', .1, CABIN.hz - .7, 0, { still: true })] }),
    office: createPosts({ scene, spots: [inOffice(-7.7, -1.7, Math.PI / 2, { still: true }), inOffice(3.6, 3.2, -Math.PI / 2, { make: () => people.createCivilian(1) })] }),
    bunker: createPosts({ scene, spots: [
      ...SEATS.map(([x, z], i) => inBunker(x, z + .06, 0, { seat: .5, make: () => i % 3 === 1 ? people.createOfficer() : people.createCivilian([2, 3, 4, 0, 1, 2][i] + (i > 3 ? 5 : 0)) })),
      { ...inBunker(2.7, 4.4, -.5), y: origin('bunker').y + .34 }, inBunker(-7.8, 8, 0, { still: true }), inBunker(7.4, 3.2, Math.PI / 2, { make: () => people.createCivilian(8), act: 'talk', still: true }),
    ] }),
  }
  const sun = scene.getObjectByName('sun or moon'), hidden = [], roomShot = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 50 }, towerShot = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 60, yaw: Math.PI / 2, pitch: .16 }
  const windowCamera = new THREE.PerspectiveCamera(52, 1024 / 434, .5, 14000)
  let planeName = 'State One', way = null, move = null, goal = null, howl = 0, wail = 0, alarm = 0, drawn = 0, sides = 0, siren = 0, saveIn = 20, code = '', worldShown = true, time = 0
  sentries.show(true)

  function tell(kind, detail) {
    if (kind === 'phase') { if (detail === 'lift') showWorld(true); else if (detail === 'flight') showWorld(false); host.refresh() } else if (kind === 'struck') { const [first, second] = detail; if (detail.some(target => target.kind === 'Enemy base')) defence.provoke(); host.toast(second ? `All ${detail.length} missiles hit their targets` : first.kind === 'Test site' ? `Test finished: ${first.name}` : `${first.name} was hit`); newCode(); host.save(); host.refresh() } else if (kind === 'aborted') { host.toast('Launch called off'); newCode() } else if (kind === 'simulated') host.refresh()
  }
  function newCode() { code = String(Math.floor(1000 + Math.random() * 9000)) }
  newCode()
  /** The landscape and everything on it are switched off while the player is in a room, so a room costs little to draw. */
  function showWorld(on) {
    if (on === worldShown) return
    worldShown = on
    if (on) { for (const item of hidden.splice(0)) item.visible = true; rooms.dim(true) } else {
      const keep = new Set([sun, sun?.target, camera, host.avatar, ...rooms.objects, ...guards.team.map(g => g.avatar.object)])
      for (const item of scene.children) if (item.visible && !item.isLight && !keep.has(item) && !item.userData.indoors) { item.visible = false; hidden.push(item) }
      rooms.dim(false)
    }
    for (const g of guards.team) if (state.where) g.avatar.object.visible = !on && g.out
    if (state.where) staff[state.where]?.show(!on)
    host.avatar.visible = !on || !state.where
  }
  function lightRoom() {
    const cosy = state.where !== 'bunker', o = origin(state.where), { hx, hz } = ROOMS[state.where], r = Math.max(hx, hz) + 1.5, cam = sun.shadow.camera
    renderer.toneMappingExposure = cosy ? 1 : .95; scene.environmentIntensity = cosy ? .34 : .34 * (1 - alarm * .6)
    sun.color.setRGB(1, .97, .92); sun.intensity = state.where === 'cabin' ? .35 : cosy ? .9 : .5 * (1 - alarm * .8); sun.target.position.set(o.x, o.y, o.z); sun.position.set(o.x + 7, o.y + 34, o.z + 9); sun.target.updateMatrixWorld()
    if (cam.right !== r) { Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, far: 80 }); cam.updateProjectionMatrix(); sun.shadow.bias = -.0012; sun.shadow.normalBias = .02 }
  }
  function lookOutside() {
    const { house, square } = CAPITAL, y = map.pads.capital.y; windowCamera.position.set(house.x, y + 9.6, house.z + 15); windowCamera.lookAt(house.x, y + 5, house.z + 80); windowCamera.updateMatrixWorld()
    host.renderWorld(windowCamera, view, { x: square.x, y, z: square.z })
  }
  /** The street in front of a house, as seen from its windows. */
  function lookDown({ x, y, z, heading }) { windowCamera.position.set(x, y + 4.2, z); windowCamera.lookAt(x + Math.sin(heading) * 30, y + 2.4, z - Math.cos(heading) * 30); windowCamera.updateMatrixWorld(); host.renderWorld(windowCamera, view, { x, y, z }) }
  function arrive(name, from, home) {
    const was = state.where
    if (name && (events.state.id || events.crowd.shown)) events.reset()
    if (name) {
      if (name === 'office') { showWorld(true); lookOutside() }
      if (home) { showWorld(true); lookDown(home) }
      if (was) staff[was]?.show(false)
      if (!worldShown) showWorld(true)
      state.where = name; rooms.show(name); showWorld(false)
      const o = origin(name), spot = name === 'office' && from === 'bunker' ? ROOMS.office.fromLift : ROOMS[name].arrive
      walker.inside = rig.inside = { y: o.y, top: o.y + ROOMS[name].height, surface: ROOMS[name].surface }; walker.place(o.x + spot.x, o.z + spot.z, spot.heading, o.y + .1); rig.snap(spot.heading); staff[name]?.show(true)
      if (!was) way = home || null; if (name === 'cabin') { rooms.flight.on = false; rooms.flight.night = host.night() }
    } else {
      if (was) staff[was]?.show(false)
      strike.clear(); showWorld(true); state.where = null; rooms.show(null); walker.inside = rig.inside = null
      const door = way || { ...CAPITAL.door, y: map.pads.capital.y + 1.5 }; walker.place(door.x, door.z, door.heading, door.y + .5); rig.snap(door.heading); way = null; state.trip = null
    }
    if (host.guards() > 0) guards.join(host.guards(), walker); else guards.dismiss()
    if (state.where) for (const g of guards.team) g.avatar.object.visible = g.out
  }
  /** Up into the cab of a control tower, or down again with null. The player stays at its door; only the view goes up. */
  function climb(tower) { if (move) return; state.panel = null; state.cover = true; audio.play('lift'); move = { t: 0, done: false, hold: FADE + .5, act() { state.tower = tower; state.panel = tower ? 'tower' : null; if (tower) { towerShot.yaw = Math.PI / 2; towerShot.pitch = .16; defence.hurry() } else { defence.stop(); if (!defence.active() && goal) { host.guide(null); goal = null } } } }; host.refresh() }
  /** then: called when the player stands in the new place. */
  function go(name, ride = false, then = null, home = null) { if (move) return; if (name !== 'bunker' && !defence.state.field) defence.stop(); state.panel = null; state.cover = true; move = { t: 0, name, then, home, from: state.where, done: false, hold: ride ? LIFT_RIDE : FADE + (then ? .7 : .15) }; audio.play(ride ? 'lift' : 'door'); host.refresh() }
  function nearDoor() { let best = null, d = 1.5; for (const door of doors) { const k = Math.hypot(walker.x - door.x, walker.z - door.z); if (k < d && Math.abs(walker.y - door.y) < 1.6) { d = k; best = door } } return best }
  /** The captain flies State One. The world outside waits; the aircraft stands at its new place when the cabin door opens again. */
  function trip(dt) {
    const k = state.trip; if (!k) return
    const before = k.t; k.t += dt; const past = t => before < t && k.t >= t
    if (k.t < 10) rig.shake = Math.max(rig.shake, k.t > 2 ? .22 : 0); if (past(.6)) audio.play('engineStart'); if (past(2)) audio.play('flyby', { volume: .5, rate: .7 })
    if (past(TRIP.up)) { rooms.flight.on = true; rooms.flight.escort = false } if (past(TRIP.up + 5)) rooms.flight.escort = true; if (past(TRIP.down)) rooms.flight.escort = false
    if (past(TRIP.end - 1.2)) { rig.shake = .6; rooms.flight.on = false; audio.play('crash', { volume: .12 }) }
    rooms.flight.night = host.night()
    if (k.t >= TRIP.end) { state.trip = null; way = host.landStateOne(k.to); host.toast(`Welcome to ${k.to.name}. Your car is waiting`); audio.play('escaped', { volume: .5 }); host.refresh() }
  }
  const captain = () => { const k = state.trip; if (!k) return null; return k.t < TRIP.up ? `Captain: Welcome aboard. We are taking off for ${k.to.name}` : k.t < TRIP.up + 9 ? 'Captain: Two fighters are with us. Feel free to walk around' : k.t < TRIP.down ? null : `Captain: We are landing at ${k.to.name}` }
  function spot() {
    if (move || state.panel || strike.busy() || events.state.watching || works()?.shot) return null
    if (!state.where) {
      const tower = TOWERS.find(({ door }) => Math.hypot(walker.x - door.x, walker.z - door.z) < 3.4); if (tower && Math.abs(walker.y - map.heightAt(walker.x, walker.z)) < 2) return { id: 'tower', tower, text: 'Go up the control tower' }
      const jet = host.stateOne(); if (jet && Math.hypot(walker.x - jet.x, walker.z - jet.z) < 3.6) return { id: 'board', jet, text: `Board ${jet.name}` }
      const house = nearDoor(); if (house) return { id: 'home', house, text: 'Go inside' }
      const { door } = CAPITAL; return Math.hypot(walker.x - door.x, walker.z - door.z) < DOOR && Math.abs(walker.y - map.pads.capital.y - 1.4) < 1.5 ? { id: 'enter', text: 'Enter the government house' } : null
    }
    if (state.where === 'cabin' && state.trip) { const o = origin('cabin'); return Math.hypot(walker.x - o.x + .9, walker.z - o.z + 5.6) < 1.9 && state.trip.t < TRIP.down ? { id: 'land', text: 'Ask the captain to land now' } : null }
    const o = origin(state.where); let best = null, d = 99
    for (const item of SPOTS[state.where]) { const k = Math.hypot(walker.x - o.x - item.x, walker.z - o.z - item.z) - item.r; if (k < 0 && k < d) { d = k; best = item } }
    return best
  }
  /** The use key. Returns true when there was something to do here. */
  function use() {
    if (events.skip() || works()?.skip()) { host.refresh(); return true }
    if (strike.state.phase === 'lift' || strike.state.phase === 'flight' || strike.state.phase === 'impact') { strike.skip(); return true }
    const at = spot(); if (!at) return !!state.where
    if (at.id === 'board' || at.id === 'home') {
      if (defence.active() && defence.state.field) host.toast('Not now, the country is under attack'); else if (host.chased()) host.toast('Lose the police first')
      else if (at.id === 'board') { host.aboard(at.jet.jet); planeName = at.jet.name; go('cabin', false, null, at.jet) } else go(HOMES[doors.indexOf(at.house) % HOMES.length], false, null, at.house)
    } else if (at.id === 'captain') { state.panel = 'cabin'; audio.play('click'); host.refresh(); host.event({ type: 'panel' }) } else if (at.id === 'land') { state.trip.t = Math.max(state.trip.t, TRIP.down - .01) } else if (at.id === 'cockpit') go(null, false, () => host.pilot())
    else if (at.id === 'tower') climb(at.tower); else if (at.id === 'enter') go('office'); else if (at.id === 'exit') go(null); else if (at.id === 'down') go('bunker', true); else if (at.id === 'up') go('office', true)
    else { state.panel = at.id === 'command' ? 'command' : 'desk'; audio.play('click'); if (state.panel === 'command') strike.clear(); host.refresh(); host.event({ type: 'panel' }) }
    return true
  }
  function close() { if (strike.busy()) return; if (state.tower) { climb(null); return } state.panel = null; host.refresh() }

  function update(dt, player) {
    time += dt
    const event = country.update(dt, host.hour)
    if (event === 'decision') host.toast(state.where === 'bunker' ? 'A decision is waiting for you' : `Decision needed at the government house: ${country.state.decision.title}`)
    else if (event === 'protest') host.toast('People protest in Whitecrown against you')
    else if (event === 'calm') host.toast('The protest in Whitecrown is over')
    else if (event === 'broke') host.toast('The treasury is empty')
    if ((saveIn -= dt) <= 0) { saveIn = 20; host.save() }
    if (move) {
      move.t += dt
      if (!move.done && move.t >= FADE) { move.done = true; if (move.act) move.act(); else { arrive(move.name, move.from, move.home); move.then?.() } }
      if (move.t >= move.hold) { move = null; state.cover = false; host.refresh() }
    }
    country.indoors = !!state.where && !strike.outside
    strike.update(dt, host.night())
    const attacked = defence.active() && defence.state.field
    defence.update(dt, { manual: commanding(), free: !visiting() && !move && !strike.busy() && !events.state.id && strike.state.phase !== 'result', threat: Math.min(3, THREAT[host.threat()]) })
    if (!state.where && defence.state.phase === 'attack') skyFight.update(dt, defence.state.tracks, REACH, true)
    surprise.update(dt, { near: host.at(), free: !defence.active() && !events.state.id && !state.where && !state.tower && !strike.busy(), threat: host.threat() === 'ultra' ? 0 : THREAT[host.threat()] })
    if (surprise.state.phase !== 'quiet' && !state.where) {
      surpriseSky.update(dt, surprise.state.tracks, REACH, true)
      if ((howl -= dt) <= 0) { howl = 4.6; const { x, z } = surprise.state.place.guards; audio.play('airraid', { volume: clamp(500 / (Math.hypot(x - ear.x, z - ear.z) + 100), .06, 1) }) }
    }
    if (state.tower) followFight(dt)
    if (attacked && (wail -= dt) <= 0) { wail = state.where ? 1.5 : 4.6; audio.play(state.where ? 'alarm' : 'airraid', { volume: state.where ? .6 : 1 }) } else if (!attacked) wail = 0
    if (!state.where) { events.update(dt, player); works()?.update(dt) }
    ear.x = camera.position.x; ear.y = camera.position.y; ear.z = camera.position.z
    sparks.update(dt, host.pixels(), 1 - host.night())
    const busy = strike.busy() && strike.state.real || attacked, goal = busy ? 1 : [0, .12, .55][country.state.alert]; alarm += (goal - alarm) * (1 - Math.exp(-3 * dt))
    if (busy && strike.state.phase === 'countdown' && (siren -= dt) <= 0) { siren = 1.5; audio.play('alarm') } else if (!busy) siren = 0
    guards.update(dt, events.speaking ? { ...player, z: player.z - 3.7, speed: 0, heading: Math.PI } : player, camera.position)
    if (state.where) {
      rooms.update(dt, alarm); staff[state.where]?.update(dt, player); trip(dt)
      if (state.where === 'bunker') {
        drawn -= dt; sides -= dt
        if (strike.state.phase === 'impact') screens.renderDrone(renderer, strike.state.t, strike.state.yield.kt)
        else if (drawn <= 0) { drawn = strike.busy() || strike.state.phase === 'simulation' ? .05 : .12; screens.drawMap(defence.state.phase === 'quiet' || strike.busy() ? strike.view() : { time, raid: defence.hud(), reach: REACH, state: defence.state }) }
        if (sides <= 0) { sides = .5; screens.drawSides({ time, country, hours: host.hours(), rates: { income: country.income(), spending: country.spending() } }) }
      }
    } else { sentries.update(dt, player); crowd.show(country.protest); crowd.update(dt, player) }
  }
  /** The view from the cab: over the consoles to the east, turning slowly with what comes down. */
  function followFight(dt) {
    const { tower } = state, y = map.heightAt(tower.x, tower.z) + 28.35 - tower.drop, v = towerShot.aim; let yaw = Math.PI / 2, pitch = .13
    if (skyFight.middle(defence.state.tracks, v)) { yaw = Math.atan2(v.x - tower.x, -(v.z - tower.z)); pitch = clamp(Math.atan2(v.y - y, Math.hypot(v.x - tower.x, v.z - tower.z)) * .82, .05, .5) }
    const k = 1 - Math.exp(-.9 * dt); towerShot.yaw += (clamp(yaw, .4, Math.PI - .4) - towerShot.yaw) * k; towerShot.pitch += (pitch - towerShot.pitch) * k
    const h = towerShot.yaw + .2, s = Math.sin(h), c = -Math.cos(h) // A little to the right, because the panel covers that side.
    towerShot.eye.set(tower.x + s * 3.55, y, tower.z + c * 3.55); v.set(towerShot.eye.x + s * 10, y + Math.tan(towerShot.pitch) * 10, towerShot.eye.z + c * 10)
  }
  /** Where the camera has to be instead of behind the player, or null. */
  const works = () => host.works?.() // The building sites; they come after the government.
  function shot() {
    if (state.tower) return towerShot
    if (strike.shot) return strike.shot
    if (events.shot && !state.where) return events.shot
    if (works()?.shot && !state.where) return works().shot
    if (!state.where || move && !move.done) return null
    const o = origin(state.where), { eye, aim } = roomShot, at = (v, x, y, z) => v.set(o.x + x, o.y + y, o.z + z)
    const { phase, t } = strike.state
    if (state.where === 'bunker' && (phase === 'impact' || phase === 'flight' || phase === 'countdown')) {
      const k = phase === 'impact' ? 1 : phase === 'flight' ? .55 : .25 + Math.min(t, COUNTDOWN) * .02; at(eye, 0, 2.9 + .55 * k, 7.6 - 6.7 * k); at(aim, 0, 3.1 + .3 * k, -8.7); roomShot.fov = 50; return roomShot
    }
    if (!state.panel) return null
    if (state.where === 'bunker') { at(eye, 2.2, 3.5, 7.9); at(aim, 3.1, 2.7, -8.7); roomShot.fov = 56 } else if (state.where === 'office') { at(eye, -3.1, 2.25, -2.6); at(aim, 1.5, 1.35, 3.6); roomShot.fov = 56 } else { at(eye, 1.7, 1.75, -4.9); at(aim, -1.5, 1.05, -8.6); roomShot.fov = 62 }
    return roomShot
  }
  const inBunkerNow = () => state.where === 'bunker' && !move
  /** In somebody's home or in the air: nothing starts that the player could not answer. */
  function visiting() { return !!state.where && state.where !== 'office' && state.where !== 'bunker' }
  function commanding() { return state.where === 'bunker' && state.panel === 'command' || !!state.tower }
  const changed = fn => (...args) => { const result = fn(...args); audio.play('click'); host.save(); host.refresh(); return result }
  const actions = {
    close, use,
    setTax: changed((id, rate) => country.setTax(id, rate)), setBudget: changed((id, step) => country.setBudget(id, step)), setAlert: changed(level => { if (state.where) country.setAlert(level) }),
    decide: changed(index => { if (!state.where) return null; const option = country.decide(index); if (!option) host.toast('Not enough money for that'); return option }),
    paySalary() { const pay = country.paySalary(); if (pay) host.earn(pay); else host.toast('The treasury is empty'); host.refresh(); return pay },
    /** The captain takes the player to one of STATE_ONE.stops. */
    flyTo(id) {
      const to = STATE_ONE.stops.find(stop => stop.id === id); if (!to || state.where !== 'cabin' || state.trip || move) return false
      if (id === host.stateOneAt()) { host.toast('We are already there'); return false }
      state.panel = null; state.trip = { to, t: 0 }; audio.play('click'); host.refresh(); return true
    },
    /** id: 'speech' with a topic, 'fireworks' or 'flypast'. The player walks out of the house and it begins. */
    hold(id, topic) {
      if (!state.where || move || strike.busy() || defence.active() || (id === 'speech' ? !SPEECHES[topic] : !EVENTS[id])) return false
      if (id !== 'speech' && country.state.treasury < EVENTS[id].cost) { host.toast('Not enough money in the treasury'); return false }
      go(null, false, () => events.begin(id, topic)); return true
    },
    /** A skyscraper for a plot. From the office the player walks out and sees it grow. */
    offer: (id, style) => works()?.offer(id, style) || null, redesign(id) { audio.play('click'); works()?.again(id); host.refresh() },
    build(id, style) {
      if (!state.where || move || strike.busy() || defence.active()) return false
      const plan = works()?.order(id, style); if (!plan) { audio.play('busted', { volume: .25 }); return false }
      audio.play('cash', { volume: .7 }); host.toast(`${plan.name}: the builders have started`); go(null, false, () => works().look(id)); return true
    },
    lookAt(id) { if (!state.where || move || strike.busy() || defence.active() || !works()) return false; go(null, false, () => works().look(id)); return true },
    tearDown(id) { const ok = works()?.tearDown(id); if (ok) audio.play('break-concrete', { volume: .5 }); host.refresh(); return !!ok },
    /** A full exercise from the office: out of the house, and on to the control tower. */
    exercise() { if (state.where !== 'office' || move || defence.active()) return false; go(null, false, () => defence.begin(true, 5, true)); return true },
    drill() { const ok = (inBunkerNow() && !strike.busy() || !!state.tower) && defence.begin(true); if (ok) strike.clear(); host.refresh(); return ok },
    interceptAll() { const n = commanding() && !move ? defence.fireAll() : 0; host.refresh(); return n },
    intercept(id) { const ok = commanding() && !move && defence.fire(id); host.refresh(); return ok },
    endDefence() { defence.clear(); host.refresh() },
    simulate(target, power) { const ok = inBunkerNow() && !defence.active() && strike.start({ target, power, real: false }); host.refresh(); return ok },
    /** Needs the code from the president's card. The target list itself holds only enemy bases and test sites. */
    launch(target, power, typed) { if (!inBunkerNow() || defence.active() || typed !== code || ![target].flat().every(country.canLaunch)) { audio.play('busted', { volume: .4 }); return false } const ok = strike.start({ target, power, real: true }); host.refresh(); return ok },
    abort() { const ok = strike.abort(); host.refresh(); return ok }, skip() { strike.skip() }, clear() { strike.clear(); host.refresh() },
  }
  function hud() {
    const { treasury, mood, tension, taxes, budgets, alert, decision, news } = country.state, income = country.income(), spending = country.spending()
    return {
      where: state.where, panel: state.panel, cover: state.cover, phase: strike.state.phase, real: strike.state.real, left: strike.state.phase === 'countdown' ? Math.max(0, COUNTDOWN - Math.floor(strike.state.t)) : 0, target: strike.names, result: strike.state.result, code: state.panel === 'command' ? code : '',
      treasury, mood, goal: country.moodGoal(), tension, income, spending, taxes: { ...taxes }, budgets: { ...budgets }, alert, decision, news: [...news], protest: country.protest,
      surprise: surprise.hud(), raid: { ...defence.hud(), goal: goal && !state.tower ? { name: goal.name, far: Math.round(Math.hypot(host.at().x - goal.door.x, host.at().z - goal.door.z)) } : null }, watching: events.state.watching ? events.state.id : works()?.shot ? 'tower' : null, works: works()?.hud() || null, caption: events.caption || captain(), stateOne: state.where === 'cabin' ? { name: planeName, at: host.stateOneAt(), flying: !!state.trip } : null,
    }
  }
  return {
    get title() { return state.where === 'cabin' ? planeName : state.where ? ROOMS[state.where].title || null : null }, state, country, guards, strike, rooms, crowd, events, defence, surprise, sparks, towers: TOWERS, actions, hud, update, shot, spot, use, go, lightRoom, code: () => code,
    get frozen() { return !!move || !!state.panel || strike.busy() || events.state.watching || !!works()?.shot }, get indoors() { return !!state.where && !worldShown }, get focus() { if (works()?.shot && !state.where) return works().site; if (!strike.outside) return null; const s = CAPITAL.silos[strike.state.silo]; return { x: s.x, y: map.pads.silo.y, z: s.z } },
    reset() { events.reset(); works()?.skip(); defence.stop(); surprise.stop(); if (goal) host.guide(null); goal = null; state.tower = null; state.trip = null; way = null; if (state.where) { staff[state.where]?.show(false); showWorld(true); state.where = null; rooms.show(null); walker.inside = rig.inside = null } move = null; state.panel = null; state.cover = false; guards.dismiss() },
    destroy() { guards.destroy(); events.destroy(); sparks.destroy(); sentries.destroy(); crowd.destroy(); for (const posts of Object.values(staff)) posts.destroy(); strike.destroy(); rooms.destroy(); screens.destroy(); view.dispose() },
  }
}
export const LISTS = { EVENTS, SPEECHES, COUNTRY, TAXES, BUDGETS, STEPS, TARGETS, YIELDS, ALERTS, DECISIONS, estimate }
