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

/** country: the running country. tell(kind, detail): 'warning', 'attack', 'fired', 'missed', 'down', 'hit', 'over', 'drill over'. */
export function createDefence({ country, tell = () => {}, random = Math.random }) {
  const state = { phase: 'quiet', drill: false, t: 0, warning: 0, tracks: [], spare: 0, result: null }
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
  function begin(drill = false, count = drill ? 4 : clamp(3 + Math.floor((country.state.tension - 55) / 14) + (random() < .4 ? 1 : 0), 3, 6)) {
    if (active()) return false
    Object.assign(state, { drill, t: 0, warning: drill ? 3 : WARNING[country.state.alert], tracks: plan(count), result: null, spare: drill ? 8 : 0, phase: 'warning' }); tell('warning', { drill, count })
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
  function update(dt, { manual = false, free = true } = {}) {
    calm = Math.max(0, calm - dt); if (revenge > 0) revenge -= dt
    if (!active()) {
      if (state.phase === 'over' && (end += dt) > 30) clear()
      if (free && revenge < 0) { revenge = 0; begin(); return }
      if ((look -= dt) <= 0) { look = 20; const { tension } = country.state; if (free && !calm && tension >= 58 && random() < (tension - 55) * .0035) begin() }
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
      if (!manual && !state.drill && track.status === 'coming' && track.worth && track.u > .66 + track.id * .012 && track.missed < 2) fire(track.id, CREW[country.state.alert])
    }
    if (state.tracks.every(track => track.ended)) { if ((end += dt) > 1.6) finish() } else end = 0
  }
  function clear() { if (active()) return; state.phase = 'quiet'; state.tracks = []; state.result = null; state.drill = false }
  return {
    state, update, begin, fire, clear, active, stock,
    /** Korvath thinks about an answer to a real strike on one of its bases. */
    provoke() { if (random() < .75) { revenge = 45 + random() * 60; calm = 0 } },
    /** Ends a drill, for example when the player leaves. */
    stop() { if (state.drill) { state.phase = 'quiet'; clear() } },
    buy() { const { state: c } = country; if (c.interceptors >= INTERCEPTORS_MAX || c.treasury < INTERCEPTOR_COST) return false; c.treasury -= INTERCEPTOR_COST; c.interceptors++; return true },
    hud() {
      const { phase, drill, tracks, warning, t, result } = state
      return { phase, drill, stock: stock(), left: phase === 'warning' ? Math.max(0, Math.ceil(warning - t)) : 0, result, down: tracks.filter(k => k.status === 'down').length, hit: tracks.filter(k => k.status === 'hit' && k.worth).length, coming: tracks.filter(k => !k.ended).length, tracks: tracks.map(({ id, name, worth, u, status, missed, start, flight }) => ({ id, name, worth, u, status, missed, left: Math.max(0, start + flight - (phase === 'attack' ? t : 0)) })) }
    },
  }
}
