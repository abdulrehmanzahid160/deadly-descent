// Missile defence: Korvath fires at the country, and the player (or the crew) shoots the missiles down. Pure logic, no graphics.
// Every attack is aimed at buildings that were cleared in time. It costs money and mood, never people.
import { clamp } from '../core/noise.js'
import { INTERCEPTOR_COST, INTERCEPTORS_MAX, TARGETS } from './country.js'

export const GREEN = [.58, .84], REACH = 2.4 // The part of a missile's way where a shot is nearly sure to hit; seconds an interceptor needs.
const FROM = TARGETS.filter(target => target.kind === 'Enemy base'), CREW = [.6, .72, .85], WARNING = [14, 20, 28], PEACE = 420
/** worth: millions to rebuild. 0: it comes down where nobody lives. */
const GOALS = [
  { name: 'Radar station', worth: 35, x: 150, z: -90 }, { name: 'Old power station', worth: 60, x: 60, z: 130 }, { name: 'Fuel depot', worth: 45, x: -90, z: 110 }, { name: 'Runway', worth: 40, x: 20, z: -25 }, { name: 'Water works', worth: 50, x: -160, z: -40 }, { name: 'Grain store', worth: 25, x: 130, z: 60 }, { name: 'TV tower', worth: 30, x: -40, z: 190 },
  { name: 'Empty mountains', worth: 0, x: -250, z: -120 }, { name: 'Open snow', worth: 0, x: -60, z: -170 }, { name: 'Empty forest', worth: 0, x: 170, z: 160 },
]

/** country: the running country. limit(): seconds until the first launch when the player has a way to go, or null. tell(kind, detail): 'warning', 'attack', 'fired', 'missed', 'down', 'hit', 'over', 'drill over'. */
export function createDefence({ country, tell = () => {}, random = Math.random, limit = () => null }) {
  const state = { phase: 'quiet', drill: false, field: false, t: 0, warning: 0, tracks: [], spare: 0, result: null }
  let look = 20, calm = 90, revenge = 0, end = 0
  const pick = (list, count) => [...list].map(item => ({ item, k: random() })).sort((a, b) => a.k - b.k).slice(0, count).map(({ item }) => item)

  function plan(count) {
    const dud = count > 3 ? 1 + (random() < .4 ? 1 : 0) : random() < .5 ? 1 : 0, goals = pick([...pick(GOALS.filter(g => g.worth), count - dud), ...pick(GOALS.filter(g => !g.worth), dud)], count); let start = 1
    return goals.map((goal, i) => {
      const from = FROM[Math.floor(random() * FROM.length) % FROM.length], flight = 20 + random() * 6; start += i ? 2.4 + random() * 3 : 0
      return { id: i + 1, name: goal.name, worth: goal.worth, to: { x: goal.x, z: goal.z }, from: { x: from.x, z: from.z }, start, flight, u: 0, status: 'waiting', shot: 0, good: false, missed: 0, ended: 0 }
    })
  }
  const active = () => state.phase === 'warning' || state.phase === 'attack'
  /** field: an exercise that is run like a real attack, with the way to the control tower. */
  function begin(drill = false, count = 0, field = false) {
    if (active()) return false
    count ||= field ? 5 : drill ? 4 : clamp(3 + Math.floor((country.state.tension - 55) / 14) + (random() < .4 ? 1 : 0), 3, 6)
    Object.assign(state, { drill, field: !drill || field, t: 0, warning: drill && !field ? 3 : limit() ?? WARNING[country.state.alert], tracks: plan(count), result: null, spare: drill ? 8 : 0, phase: 'warning' }); tell('warning', { drill, count })
    return true
  }
  const stock = () => state.drill && state.phase !== 'quiet' ? state.spare : country.state.interceptors
  function fire(id, skill = null) {
    const track = state.tracks.find(item => item.id === id)
    if (state.phase !== 'attack' || track?.status !== 'coming' || stock() <= 0) return false
    if (state.drill) state.spare--; else country.state.interceptors--
    const { u } = track, chance = skill ?? (u < GREEN[0] ? .12 + .4 * (u / GREEN[0]) ** 2 : u <= GREEN[1] ? .97 : .4)
    Object.assign(track, { status: 'locked', shot: state.t, good: random() < chance }); tell('fired', track)
    return true
  }
  function close(track, status) { track.status = status; track.ended = state.t; tell(status === 'down' ? 'down' : 'hit', track) }
  function finish() {
    const count = status => state.tracks.filter(track => track.status === status).length, hits = state.tracks.filter(track => track.status === 'hit' && track.worth), cost = hits.reduce((sum, track) => sum + track.worth, 0), down = count('down')
    const mood = hits.length ? -4 * hits.length + Math.min(2, down) : 7, lines = [`${down} shot down, ${hits.length ? `${hits.length} got through` : 'none got through'}`]
    if (state.drill) lines.push(hits.length ? `In a real attack: $${cost}M of damage` : 'In a real attack: no damage at all')
    else { lines.push(hits.length ? `Damage: $${cost}M (${hits.map(track => track.name.toLowerCase()).join(', ')})` : 'No damage at all', 'Everyone was in the shelters. Nobody was hurt.'); country.change({ money: -cost, mood, tension: -16 }); country.say(hits.length ? `Korvath attacked. ${hits.length} missile${hits.length > 1 ? 's' : ''} got through.` : 'Korvath attacked. Every missile was stopped.'); calm = PEACE }
    state.result = lines; state.phase = 'over'; end = 0; tell(state.drill ? 'drill over' : 'over', { down, hits: hits.length, cost, mood })
  }
  /** manual: the player sits at the defence desk and fires alone. free: nothing else is going on that an attack would cut into. */
  function update(dt, { manual = false, free = true, threat = 1 } = {}) {
    calm = Math.max(0, calm - dt); if (revenge > 0) revenge -= dt
    if (!active()) {
      if (state.phase === 'over' && (end += dt) > 30) clear()
      if (free && revenge < 0 && threat) { revenge = 0; begin(); return }
      if ((look -= dt) <= 0) { look = 20; const { tension } = country.state; if (free && threat && !calm && (tension >= 25 || threat > 1) && random() < (.004 + Math.max(0, tension - 30) * .0022) * threat) begin() }
      return
    }
    state.t += dt
    if (state.phase === 'warning') { if (state.t >= state.warning) { state.phase = 'attack'; state.t = 0; tell('attack', { drill: state.drill }) } return }
    for (const track of state.tracks) {
      if (track.status === 'waiting') { if (state.t < track.start) continue; track.status = 'coming' }
      if (track.ended) continue
      track.u = Math.min(1, (state.t - track.start) / track.flight)
      if (track.status === 'locked' && state.t - track.shot >= REACH) { if (track.good) { close(track, 'down'); continue } track.status = 'coming'; track.missed++; tell('missed', track) }
      if (track.u >= 1) { close(track, track.status === 'locked' && track.good ? 'down' : 'hit'); continue }
      if (!manual && state.field && track.status === 'coming' && track.worth && track.u > .66 + track.id * .012 && track.missed < 2) fire(track.id, CREW[country.state.alert])
    }
    if (state.tracks.every(track => track.ended)) { if ((end += dt) > 1.6) finish() } else end = 0
  }
  function clear() { if (active()) return; state.phase = 'quiet'; state.tracks = []; state.result = null; state.drill = state.field = false }
  return {
    state, update, begin, fire, clear, active, stock,
    /** Korvath thinks about an answer to a real strike on one of its bases. */
    provoke() { if (random() < .75) { revenge = 45 + random() * 60; calm = 0 } },
    /** The player is at the desk: no need to wait for the rest of the time. */
    hurry(seconds = 5) { if (state.phase === 'warning') state.warning = Math.min(state.warning, state.t + seconds) },
    /** Ends a drill, for example when the player leaves. */
    stop() { if (state.drill) { state.phase = 'quiet'; clear() } },
    buy() { const { state: c } = country; if (c.interceptors >= INTERCEPTORS_MAX || c.treasury < INTERCEPTOR_COST) return false; c.treasury -= INTERCEPTOR_COST; c.interceptors++; return true },
    hud() {
      const { phase, drill, tracks, warning, t, result } = state
      return { phase, drill, field: state.field, stock: stock(), left: phase === 'warning' ? Math.max(0, Math.ceil(warning - t)) : 0, result, down: tracks.filter(k => k.status === 'down').length, hit: tracks.filter(k => k.status === 'hit' && k.worth).length, coming: tracks.filter(k => !k.ended).length, tracks: tracks.map(({ id, name, worth, u, status, missed, start, flight }) => ({ id, name, worth, u, status, missed, left: Math.max(0, start + flight - (phase === 'attack' ? t : 0)) })) }
    },
  }
}

/**
 * Now and then a single missile comes out of nowhere, at any city. Its sirens ring, and its own battery destroys the missile.
 * places: BATTERIES. tell(kind, detail): 'siren', 'launched', 'fired', 'down', 'clear'.
 */
/** How often Korvath does something, for the setting Peace, Normal or War: 0 is never. */
export const THREAT = { peace: 0, normal: 1, war: 3 }
export function createSurprise({ places, tell = () => {}, random = Math.random }) {
  const state = { phase: 'quiet', place: null, t: 0, tracks: [] }, SIREN = 9, FLIGHT = 15
  let wait = 70 + random() * 80, serial = 0
  /** near: { x, z } of the player. Half of them come where the player is, so that they are seen. */
  function begin(near = null, place = null) {
    if (state.phase !== 'quiet') return false
    const closest = near && [...places].sort((a, b) => Math.hypot(a.guards.x - near.x, a.guards.z - near.z) - Math.hypot(b.guards.x - near.x, b.guards.z - near.z))[0]
    state.place = place || (closest && random() < .5 ? closest : places[Math.floor(random() * places.length) % places.length])
    state.tracks = Array.from({ length: random() < .35 ? 2 : 1 }, (_, i) => ({ id: ++serial, worth: 1, start: i * 2.2, flight: FLIGHT, u: 0, status: 'waiting', shot: 0, ended: 0 })); state.phase = 'siren'; state.t = 0; tell('siren', state.place)
    return true
  }
  function update(dt, { near = null, free = true, threat = 1 } = {}) {
    if (state.phase === 'quiet') { if (free && threat && (wait -= dt * threat) <= 0) { wait = 170 + random() * 260; begin(near) } return }
    state.t += dt
    if (state.phase === 'siren') { if (state.t < SIREN) return; state.phase = 'flying'; state.t = 0; tell('launched', state.place) }
    for (const track of state.tracks) {
      if (track.ended || state.t < track.start) continue
      if (track.status === 'waiting') { track.status = 'coming'; track.start -= FLIGHT * .32 } // It is first seen high up in the east.
      track.u = Math.min(1, (state.t - track.start) / FLIGHT)
      if (track.status === 'coming' && track.u > .5) { track.status = 'locked'; track.shot = state.t; tell('fired', track) } else if (track.status === 'locked' && state.t - track.shot >= REACH) { track.status = 'down'; track.ended = state.t; tell('down', track) }
    }
    if (state.tracks.every(track => track.ended && state.t - track.ended > 2.5)) { state.phase = 'quiet'; tell('clear', state.place) }
  }
  return { state, begin, update, stop() { state.phase = 'quiet'; state.tracks = [] }, hud: () => state.phase === 'quiet' ? null : { place: state.place.name, flying: state.phase === 'flying' } }
}
