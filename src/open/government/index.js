// Running the country: the government house with office and bunker, the bodyguards, the people outside, and the launches.
// The game calls update() every step and asks for the camera shot and the prompt; the screens over the game call the actions.
import * as THREE from 'three'
import { CAPITAL } from '../core/mapData.js'
import { ALERTS, BUDGETS, COUNTRY, createCountry, DECISIONS, estimate, EVENTS, INTERCEPTORS_MAX, MISSILE_COST, SPEECHES, STEPS, TARGETS, TAXES, YIELDS } from './country.js'
import { createBodyguards, createPosts, outsidePosts } from './crew.js'
import { createDefence, REACH } from './defence.js'
import { createEvents, createSkyFight } from './events.js'
import { createRooms, origin, ROOMS, SEATS, SPOTS } from './rooms.js'
import { createScreens } from './screens.js'
import { createSparks } from './sparks.js'
import { COUNTDOWN, createStrike } from './strike.js'

const DOOR = 2.6, FADE = .36, LIFT_RIDE = 2.7

/** host: { refresh(), toast(text), event(data), save(), renderWorld(camera, target, focus), night(), hours(), guards(), avatar, hour } */
export function createGovernment({ scene, renderer, camera, map, colliders, people, walker, rig, audio, saved, host, makeJet }) {
  const country = createCountry(saved), view = new THREE.WebGLRenderTarget(1024, 434, { type: THREE.HalfFloatType, samples: 4 }), screens = createScreens()
  const rooms = createRooms({ scene, colliders, screens: screens.materials, view: view.texture })
  const state = { where: null, panel: null, cover: false }
  const floorAt = (x, z, y) => { const roof = colliders.roofAt(x, z, y), base = state.where ? ROOMS[state.where].y : map.heightAt(x, z); return roof !== null && roof > base ? roof : base }
  const guards = createBodyguards({ scene, colliders, people, floorAt })
  const strike = createStrike({ scene, map, screens, country, audio, camera, renderer, tell })
  // Things in the sky are heard late and faintly when they are far away.
  const ear = { x: 0, y: 0, z: 0 }, sparks = createSparks({ scene, sound(name, { x, y, z, volume = 1, rate = 1 }) { if (state.where) return; const d = Math.hypot(x - ear.x, y - ear.y, z - ear.z), loud = volume * Math.min(1, 260 / (d + 60)); if (loud > .02) sparks.later(d / 343, () => audio.play(name, { volume: loud, rate, pan: Math.max(-.7, Math.min(.7, ((x - ear.x) * Math.cos(rig.yaw) + (z - ear.z) * Math.sin(rig.yaw)) / (d + 40))) })) } })
  const events = createEvents({ scene, map, people, walker, sparks, audio, country, makeJet, host: { ...host, look(yaw, pitch) { rig.snap(yaw); rig.pitch = pitch } } }), skyFight = createSkyFight({ map, sparks })
  const defence = createDefence({ country, tell(kind, detail) {
    const { drill } = defence.state
    if (kind === 'warning') { skyFight.clear(); if (!drill) { host.toast(state.where === 'bunker' ? 'Korvath is firing missiles. Take the command desk' : state.where ? 'Korvath is firing missiles. The lift takes you to the war room' : 'Missile warning! Korvath is firing at the country'); host.save() } } else if (kind === 'fired') { audio.play(state.where ? 'whoosh' : 'rocket', { volume: state.where ? 1 : .25 }); if (!drill) skyFight.fired(detail) } else if (kind === 'missed') audio.play('busted', { volume: .5 }); else if (kind === 'down') { if (state.where) audio.play('escaped', { volume: .6 }); if (!drill && !state.where) skyFight.down(detail) } else if (kind === 'hit') { if (state.where && detail.worth) audio.play('boom', { volume: drill ? .2 : .55 }); if (!drill && !state.where) skyFight.hit(detail) } else if (kind === 'over') { host.toast(defence.state.result[0].replace(/^/, 'Attack over: ')); host.save() }
    host.refresh()
  } })
  const outside = outsidePosts({ people, map }), sentries = createPosts({ scene, spots: outside.sentries }), crowd = createPosts({ scene, spots: outside.crowd })
  const inOffice = (x, z, heading, more) => { const o = origin('office'); return { x: o.x + x, y: o.y, z: o.z + z, heading, make: () => people.createOfficer(), ...more } }
  const inBunker = (x, z, heading, more) => { const o = origin('bunker'); return { x: o.x + x, y: o.y, z: o.z + z, heading, make: () => people.createOfficer(), ...more } }
  const staff = {
    office: createPosts({ scene, spots: [inOffice(-7.7, -1.7, Math.PI / 2, { still: true }), inOffice(3.6, 3.2, -Math.PI / 2, { make: () => people.createCivilian(1) })] }),
    bunker: createPosts({ scene, spots: [
      ...SEATS.map(([x, z], i) => inBunker(x, z + .06, 0, { seat: .5, make: () => i % 3 === 1 ? people.createOfficer() : people.createCivilian([2, 3, 4, 0, 1, 2][i] + (i > 3 ? 5 : 0)) })),
      { ...inBunker(2.7, 4.4, -.5), y: origin('bunker').y + .34 }, inBunker(-7.8, 8, 0, { still: true }), inBunker(7.4, 3.2, Math.PI / 2, { make: () => people.createCivilian(8), act: 'talk', still: true }),
    ] }),
  }
  const sun = scene.getObjectByName('sun or moon'), hidden = [], roomShot = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 50 }
  const windowCamera = new THREE.PerspectiveCamera(52, 1024 / 434, .5, 14000)
  let move = null, wail = 0, alarm = 0, drawn = 0, sides = 0, siren = 0, saveIn = 20, code = '', worldShown = true, time = 0
  sentries.show(true)

  function tell(kind, detail) {
    if (kind === 'phase') { if (detail === 'lift') showWorld(true); else if (detail === 'flight') showWorld(false); host.refresh() } else if (kind === 'struck') { if (detail.kind === 'Enemy base') defence.provoke(); host.toast(detail.kind === 'Test site' ? `Test finished: ${detail.name}` : `${detail.name} was hit`); newCode(); host.save(); host.refresh() } else if (kind === 'aborted') { host.toast('Launch called off'); newCode() } else if (kind === 'simulated') host.refresh()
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
    if (state.where) staff[state.where].show(!on)
    host.avatar.visible = !on || !state.where
  }
  function lightRoom() {
    const o = origin(state.where), { hx, hz } = ROOMS[state.where], r = Math.max(hx, hz) + 1.5, cam = sun.shadow.camera
    renderer.toneMappingExposure = state.where === 'office' ? 1 : .95; scene.environmentIntensity = state.where === 'office' ? .34 : .34 * (1 - alarm * .6)
    sun.color.setRGB(1, .97, .92); sun.intensity = state.where === 'office' ? .9 : .5 * (1 - alarm * .8); sun.target.position.set(o.x, o.y, o.z); sun.position.set(o.x + 7, o.y + 34, o.z + 9); sun.target.updateMatrixWorld()
    if (cam.right !== r) { Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, far: 80 }); cam.updateProjectionMatrix(); sun.shadow.bias = -.0012; sun.shadow.normalBias = .02 }
  }
  function lookOutside() {
    const { house, square } = CAPITAL, y = map.pads.capital.y; windowCamera.position.set(house.x, y + 9.6, house.z + 15); windowCamera.lookAt(house.x, y + 5, house.z + 80); windowCamera.updateMatrixWorld()
    host.renderWorld(windowCamera, view, { x: square.x, y, z: square.z })
  }
  function arrive(name, from) {
    const was = state.where
    if (name && (events.state.id || events.crowd.shown)) events.reset()
    if (name) {
      if (name === 'office') { showWorld(true); lookOutside() }
      if (was) { staff[was].show(false) }
      if (!worldShown) showWorld(true)
      state.where = name; rooms.show(name); showWorld(false)
      const o = origin(name), spot = name === 'office' && from === 'bunker' ? ROOMS.office.fromLift : ROOMS[name].arrive
      walker.inside = rig.inside = { y: o.y, top: o.y + ROOMS[name].height, surface: ROOMS[name].surface }; walker.place(o.x + spot.x, o.z + spot.z, spot.heading, o.y + .1); rig.snap(spot.heading); staff[name].show(true)
    } else {
      if (was) staff[was].show(false)
      strike.clear(); showWorld(true); state.where = null; rooms.show(null); walker.inside = rig.inside = null
      const { door } = CAPITAL; walker.place(door.x, door.z, door.heading, map.pads.capital.y + 2); rig.snap(door.heading)
    }
    if (host.guards() > 0) guards.join(host.guards(), walker); else guards.dismiss()
    if (state.where) for (const g of guards.team) g.avatar.object.visible = g.out
  }
  /** then: called when the player stands in the new place. */
  function go(name, ride = false, then = null) { if (move) return; if (name !== 'bunker') defence.stop(); state.panel = null; state.cover = true; move = { t: 0, name, then, from: state.where, done: false, hold: ride ? LIFT_RIDE : FADE + (then ? .7 : .15) }; audio.play(ride ? 'lift' : 'door'); host.refresh() }
  function spot() {
    if (move || state.panel || strike.busy() || events.state.watching) return null
    if (!state.where) { const { door } = CAPITAL; return Math.hypot(walker.x - door.x, walker.z - door.z) < DOOR && Math.abs(walker.y - map.pads.capital.y - 1.4) < 1.5 ? { id: 'enter', text: 'Enter the government house' } : null }
    const o = origin(state.where); let best = null, d = 99
    for (const item of SPOTS[state.where]) { const k = Math.hypot(walker.x - o.x - item.x, walker.z - o.z - item.z) - item.r; if (k < 0 && k < d) { d = k; best = item } }
    return best
  }
  /** The use key. Returns true when there was something to do here. */
  function use() {
    if (events.skip()) { host.refresh(); return true }
    if (strike.state.phase === 'lift' || strike.state.phase === 'flight' || strike.state.phase === 'impact') { strike.skip(); return true }
    const at = spot(); if (!at) return !!state.where
    if (at.id === 'enter') go('office'); else if (at.id === 'exit') go(null); else if (at.id === 'down') go('bunker', true); else if (at.id === 'up') go('office', true)
    else { state.panel = at.id === 'command' ? 'command' : 'desk'; audio.play('click'); if (state.panel === 'command') strike.clear(); host.refresh(); host.event({ type: 'panel' }) }
    return true
  }
  function close() { if (strike.busy()) return; state.panel = null; host.refresh() }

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
      if (!move.done && move.t >= FADE) { move.done = true; arrive(move.name, move.from); move.then?.() }
      if (move.t >= move.hold) { move = null; state.cover = false; host.refresh() }
    }
    country.indoors = !!state.where && !strike.outside
    strike.update(dt, host.night())
    const attacked = defence.active() && !defence.state.drill
    defence.update(dt, { manual: state.where === 'bunker' && state.panel === 'command', free: !move && !strike.busy() && !events.state.id && strike.state.phase !== 'result' })
    if (!state.where && (attacked || defence.state.phase === 'attack')) skyFight.update(dt, defence.state.drill ? [] : defence.state.tracks, REACH, !state.where)
    if (attacked && (wail -= dt) <= 0) { wail = state.where ? 1.5 : 4.6; audio.play(state.where ? 'alarm' : 'airraid', { volume: state.where ? .6 : 1 }) } else if (!attacked) wail = 0
    if (!state.where) events.update(dt, player)
    ear.x = camera.position.x; ear.y = camera.position.y; ear.z = camera.position.z
    sparks.update(dt, host.pixels(), 1 - host.night())
    const busy = strike.busy() && strike.state.real || attacked, goal = busy ? 1 : [0, .12, .55][country.state.alert]; alarm += (goal - alarm) * (1 - Math.exp(-3 * dt))
    if (busy && strike.state.phase === 'countdown' && (siren -= dt) <= 0) { siren = 1.5; audio.play('alarm') } else if (!busy) siren = 0
    guards.update(dt, events.speaking ? { ...player, z: player.z - 3.7, speed: 0, heading: Math.PI } : player)
    if (state.where) {
      rooms.update(dt, alarm); staff[state.where].update(dt, player)
      if (state.where === 'bunker') {
        drawn -= dt; sides -= dt
        if (strike.state.phase === 'impact') screens.renderDrone(renderer, strike.state.t, strike.state.yield.kt)
        else if (drawn <= 0) { drawn = strike.busy() || strike.state.phase === 'simulation' ? .05 : .12; screens.drawMap(defence.state.phase === 'quiet' || strike.busy() ? strike.view() : { time, raid: defence.hud(), reach: REACH, state: defence.state }) }
        if (sides <= 0) { sides = .5; screens.drawSides({ time, country, hours: host.hours(), rates: { income: country.income(), spending: country.spending() } }) }
      }
    } else { sentries.update(dt, player); crowd.show(country.protest); crowd.update(dt, player) }
  }
  /** Where the camera has to be instead of behind the player, or null. */
  function shot() {
    if (strike.shot) return strike.shot
    if (events.shot && !state.where) return events.shot
    if (!state.where || move && !move.done) return null
    const o = origin(state.where), { eye, aim } = roomShot, at = (v, x, y, z) => v.set(o.x + x, o.y + y, o.z + z)
    const { phase, t } = strike.state
    if (state.where === 'bunker' && (phase === 'impact' || phase === 'flight' || phase === 'countdown')) {
      const k = phase === 'impact' ? 1 : phase === 'flight' ? .55 : .25 + Math.min(t, COUNTDOWN) * .02; at(eye, 0, 2.9 + .55 * k, 7.6 - 6.7 * k); at(aim, 0, 3.1 + .3 * k, -8.7); roomShot.fov = 50; return roomShot
    }
    if (!state.panel) return null
    if (state.where === 'bunker') { at(eye, 2.2, 3.5, 7.9); at(aim, 3.1, 2.7, -8.7); roomShot.fov = 56 } else { at(eye, -3.1, 2.25, -2.6); at(aim, 1.5, 1.35, 3.6); roomShot.fov = 56 }
    return roomShot
  }
  const inBunkerNow = () => state.where === 'bunker' && !move
  const changed = fn => (...args) => { const result = fn(...args); audio.play('click'); host.save(); host.refresh(); return result }
  const actions = {
    close, use,
    setTax: changed((id, rate) => country.setTax(id, rate)), setBudget: changed((id, step) => country.setBudget(id, step)), setAlert: changed(level => { if (state.where) country.setAlert(level) }),
    decide: changed(index => { if (!state.where) return null; const option = country.decide(index); if (!option) host.toast('Not enough money for that'); return option }),
    buyMissile: changed(() => { const ok = country.buyMissile(); if (!ok) host.toast(country.state.treasury < MISSILE_COST ? 'Not enough money in the treasury' : 'All silos are full'); return ok }),
    paySalary() { const pay = country.paySalary(); if (pay) host.earn(pay); else host.toast('The treasury is empty'); host.refresh(); return pay },
    /** id: 'speech' with a topic, 'fireworks' or 'flypast'. The player walks out of the house and it begins. */
    hold(id, topic) {
      if (!state.where || move || strike.busy() || defence.active() || (id === 'speech' ? !SPEECHES[topic] : !EVENTS[id])) return false
      if (id !== 'speech' && country.state.treasury < EVENTS[id].cost) { host.toast('Not enough money in the treasury'); return false }
      go(null, false, () => events.begin(id, topic)); return true
    },
    drill() { const ok = inBunkerNow() && !strike.busy() && defence.begin(true); if (ok) strike.clear(); host.refresh(); return ok },
    intercept(id) { const ok = inBunkerNow() && defence.fire(id); if (!ok && defence.stock() <= 0) host.toast('No interceptors left'); host.refresh(); return ok },
    buyInterceptor: changed(() => { const ok = defence.buy(); if (!ok) host.toast(country.state.interceptors >= INTERCEPTORS_MAX ? 'The launchers are full' : 'Not enough money in the treasury'); return ok }),
    endDefence() { defence.clear(); host.refresh() },
    simulate(target, power) { const ok = inBunkerNow() && !defence.active() && strike.start({ target, power, real: false }); host.refresh(); return ok },
    /** Needs the code from the president's card. The target list itself holds only enemy bases and test sites. */
    launch(target, power, typed) { if (!inBunkerNow() || defence.active() || typed !== code || !country.canLaunch(target)) { audio.play('busted', { volume: .4 }); return false } const ok = strike.start({ target, power, real: true }); host.refresh(); return ok },
    abort() { const ok = strike.abort(); host.refresh(); return ok }, skip() { strike.skip() }, clear() { strike.clear(); host.refresh() },
  }
  function hud() {
    const { treasury, mood, tension, missiles, taxes, budgets, alert, decision, news } = country.state, income = country.income(), spending = country.spending()
    return {
      where: state.where, panel: state.panel, cover: state.cover, phase: strike.state.phase, real: strike.state.real, left: strike.state.phase === 'countdown' ? Math.max(0, COUNTDOWN - Math.floor(strike.state.t)) : 0, target: strike.state.target?.name || '', result: strike.state.result, code: state.panel === 'command' ? code : '',
      treasury, mood, goal: country.moodGoal(), tension, missiles, income, spending, taxes: { ...taxes }, budgets: { ...budgets }, alert, decision, news: [...news], protest: country.protest,
      raid: defence.hud(), interceptors: country.state.interceptors, watching: events.state.watching ? events.state.id : null, caption: events.caption,
    }
  }
  return {
    state, country, guards, strike, rooms, crowd, events, defence, sparks, actions, hud, update, shot, spot, use, go, lightRoom, code: () => code,
    get frozen() { return !!move || !!state.panel || strike.busy() || events.state.watching }, get indoors() { return !!state.where && !worldShown }, get focus() { if (!strike.outside) return null; const s = CAPITAL.silos[strike.state.silo]; return { x: s.x, y: map.pads.silo.y, z: s.z } },
    reset() { events.reset(); defence.stop(); if (state.where) { staff[state.where].show(false); showWorld(true); state.where = null; rooms.show(null); walker.inside = rig.inside = null } move = null; state.panel = null; state.cover = false; guards.dismiss() },
    destroy() { guards.destroy(); events.destroy(); sparks.destroy(); sentries.destroy(); crowd.destroy(); staff.office.destroy(); staff.bunker.destroy(); strike.destroy(); rooms.destroy(); screens.destroy(); view.dispose() },
  }
}
export const LISTS = { EVENTS, SPEECHES, COUNTRY, TAXES, BUDGETS, STEPS, TARGETS, YIELDS, ALERTS, MISSILE_COST, DECISIONS, estimate }
