import { AIRPORT, CITY_GARAGES, HOUSE, LAKE } from './core/mapData.js'

const HELI = ['heli'], CAR = ['car'], HOSPITAL = CITY_GARAGES.find(garage => garage.id === 'south').helipad
const HOME = HOUSE.helipad, VALLEY = AIRPORT.helicopterSlot
const PILOT = { west: 700, east: 1450, north: -1500, south: -950 }
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const SLOPE_LIMIT = Math.tan(12 * Math.PI / 180), EPSILON = 1e-9
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const timeLimit = mission => mission.legs[0].minutes ? mission.legs[0].minutes * 60 : null

export const MISSIONS = [
  { id: 'climbers', name: 'Climber rescue', text: 'Rescue two climbers at Col de la Mort.', reward: 10000, vehicle: 'Helicopter', pickup: 'Both climbers are aboard.', legs: [
    { kind: 'reach', text: 'Land near the smoke at Col de la Mort.', x: -240, z: -1524, r: 24, modes: HELI, slow: 2, smoke: true },
    { kind: 'hold', text: 'Wait for the climbers to board.', x: -240, z: -1524, r: 24, modes: HELI, slow: 2, seconds: 6, smoke: true },
    { kind: 'deliver', text: 'Land at the Marlow Town hospital helipad.', x: HOSPITAL.x, z: HOSPITAL.z, r: HOSPITAL.r, modes: HELI, slow: 2 },
  ] },
  { id: 'boat', name: 'Boat rescue', text: 'Help a crew stranded on Mirror Lake.', reward: 8000, vehicle: 'Helicopter', pickup: 'The boat crew is aboard.', legs: [
    { kind: 'hold', text: 'Hover low over the boat for 10 seconds.', x: LAKE.x, z: LAKE.z, r: 18, modes: HELI, slow: 3, seconds: 10, hover: 14 },
    { kind: 'deliver', text: 'Land at the home helipad.', x: HOME.x, z: HOME.z, r: HOME.r, modes: HELI, slow: 2 },
  ] },
  { id: 'pilot', name: 'Pilot rescue', text: 'Find the pilot who bailed out over the valley.', reward: 12000, vehicle: 'Helicopter', pickup: 'The pilot is aboard.', legs: [
    { kind: 'reach', text: 'Land near the pilot’s smoke.', x: 1075, z: -1225, r: 16, modes: HELI, slow: 2, smoke: true },
    { kind: 'deliver', text: 'Land at Valley International.', x: VALLEY.x, z: VALLEY.z, r: 18, modes: HELI, slow: 2 },
  ] },
  { id: 'medicine', name: 'Medicine delivery', text: 'Take medicine to Whitecrown in nine minutes.', reward: 6000, vehicle: 'Car', pickup: 'The medicine is loaded.', legs: [
    { kind: 'hold', text: 'Stop at the airport gate to load the medicine.', x: 500, z: 1292, r: 12, modes: CAR, slow: 1, seconds: 3, minutes: 9 },
    { kind: 'deliver', text: 'Take the medicine to Whitecrown square.', x: -220, z: -1712, r: 15, modes: CAR, slow: 2 },
  ] },
  { id: 'ambassador', name: 'Ambassador’s ride', text: 'Give the ambassador a smooth ride home.', reward: 9000, vehicle: 'Car', pickup: 'The ambassador is aboard.', legs: [
    { kind: 'reach', text: 'Stop by the government house.', x: -220, z: -1712, r: 12, modes: CAR, slow: 1 },
    { kind: 'deliver', text: 'Drive smoothly to the home forecourt.', x: -784, z: 680, r: 15, modes: CAR, slow: 2 },
  ] },
  { id: 'family', name: 'Roadside pickup', text: 'Help a family whose car broke down.', reward: 4000, vehicle: 'Car', pickup: 'The family is aboard.', legs: [
    { kind: 'hold', text: 'Stop beside the family and wait for them.', x: 500, z: 1130, r: 10, modes: CAR, slow: 1, seconds: 5 },
    { kind: 'deliver', text: 'Take the family to Marlow Town.', x: 500, z: 250, r: 15, modes: CAR, slow: 2 },
  ] },
]

function pilotSpot(map, random) {
  const { west, east, north, south } = PILOT, ground = {}
  const suitable = (x, z) => {
    const { surface, road } = map.groundAt(x, z, ground)
    if (surface === 'water' || road) return false
    return [.8, 4].every(e => {
      const dx = map.heightAt(x + e, z) - map.heightAt(x - e, z)
      const dz = map.heightAt(x, z + e) - map.heightAt(x, z - e)
      return Math.hypot(dx, dz) < 2 * e * SLOPE_LIMIT
    })
  }
  for (let i = 0; i < 40; i++) {
    const x = west + random() * (east - west), z = north + random() * (south - north)
    if (suitable(x, z)) return { x, z }
  }
  // A fixed random source can keep picking the same unsuitable spot.
  for (let z = north; z <= south; z += 25) for (let x = west; x <= east; x += 25) {
    if (suitable(x, z)) return { x, z }
  }
  return null
}

export function createMissions({ map, random = Math.random, tell = () => {}, saved = {} }) {
  const state = { active: null, done: { ...saved.done } }, offers = {}, speeds = []
  const position = { x: NaN, z: NaN }
  const pickSpot = {
    boat: () => ({ x: map.lake.x, z: map.lake.z }),
    pilot: () => pilotSpot(map, random),
    family: () => {
      const road = map.roadById.highway
      const { x, z, heading } = map.roadPose(road, random() * road.length, road.halfWidth + 1.4, {}) // Their car stands beside the hard shoulder.
      return { x, z, heading }
    },
  }
  const offer = id => pickSpot[id] ? offers[id] ??= pickSpot[id]() : null

  function list(player) {
    Object.assign(position, { x: player.x, z: player.z })
    return MISSIONS.map(({ id, name, text, reward, vehicle, legs }) => {
      const spot = state.active?.id === id ? state.active.spot : offer(id)
      return { id, name, text, reward, vehicle, far: distance(player, spot ?? legs[0]), done: state.done[id] ?? 0 }
    })
  }

  function start(id) {
    const mission = MISSIONS.find(item => item.id === id)
    if (!mission || state.active) return false
    const spot = offer(id)
    if (pickSpot[id] && !spot) return false
    delete offers[id]; speeds.length = 0
    state.active = { id, leg: 0, time: 0, held: 0, aboard: false, comfort: id === 'ambassador' ? 100 : null, spot }
    tell('started', { id, text: hud().text })
    return true
  }

  function end(kind, detail = {}) {
    const { id } = state.active
    state.active = null
    tell(kind, { id, ...detail })
  }

  function cancel() {
    if (!state.active) return false
    end('cancelled', { text: 'Mission cancelled.' })
    return true
  }

  function roughRide(time, speed) {
    const cutoff = time - 1
    speeds.push({ time, speed })
    while (speeds.length > 1 && speeds[1].time <= cutoff) speeds.shift()
    const [first, next] = speeds
    // Estimate the speed at the edge of the one-second window between frames.
    if (first.time < cutoff) {
      const atCutoff = first.speed + (next.speed - first.speed) * (cutoff - first.time) / (next.time - first.time)
      if (Math.abs(speed - atCutoff) > 7 + EPSILON) return true
    }
    return speeds.some(sample => sample.time >= cutoff && Math.abs(speed - sample.speed) > 7 + EPSILON)
  }

  function update(dt, player) {
    Object.assign(position, { x: player.x, z: player.z })
    const active = state.active
    if (!active || !Number.isFinite(dt) || dt < 0) return
    const mission = MISSIONS.find(item => item.id === active.id), leg = mission.legs[active.leg], limit = timeLimit(mission)
    const target = active.leg === 0 && active.spot ? active.spot : leg
    active.time += dt
    if (limit !== null && active.time + EPSILON >= limit) { end('failed', { text: 'Time ran out.' }); return }
    if (active.comfort !== null && active.aboard && dt > 0) {
      const loss = (roughRide(active.time, player.speed) ? 25 : 0) + (player.wanted > 0 ? 20 : 0)
      const comfort = active.comfort - loss * dt
      active.comfort = comfort > EPSILON ? comfort : 0
      if (!active.comfort) { end('failed', { text: 'The ambassador ended the ride.' }); return }
    }
    const lowEnough = leg.hover ? !player.onGround && player.y > map.lake.y && player.y < map.lake.y + leg.hover : player.mode !== 'heli' || player.onGround
    if (!leg.modes.includes(player.mode) || player.speed >= leg.slow || distance(player, target) > leg.r || !lowEnough) { active.held = 0; return }
    if (leg.kind === 'hold' && (active.held += dt) + EPSILON < leg.seconds) return
    if (leg.kind === 'deliver') {
      if (!active.aboard) return
      const bonus = .5 * Math.max(0, 1 - active.time / (limit ?? 300))
      const reward = Math.round(mission.reward * (1 + bonus))
      state.done[active.id] = (state.done[active.id] ?? 0) + 1
      end('done', { reward, text: 'Mission complete.' })
      return
    }
    active.leg++; active.held = 0
    if (mission.legs[active.leg].kind === 'deliver') {
      active.aboard = true
      if (active.comfort !== null) speeds.push({ time: active.time, speed: player.speed })
      tell('aboard', { id: active.id, text: mission.pickup })
    }
    if (state.active === active) tell('leg', { id: active.id, leg: active.leg, text: mission.legs[active.leg].text })
  }

  function hud() {
    const active = state.active
    if (!active) return null
    const mission = MISSIONS.find(item => item.id === active.id), leg = mission.legs[active.leg], limit = timeLimit(mission)
    const { x, z } = active.leg === 0 && active.spot ? active.spot : leg
    const target = { x, z }, range = distance(position, target), search = active.id === 'pilot' && active.leg === 0
    let text = leg.text
    if (search && range > 500) {
      const heading = Math.atan2(x - position.x, position.z - z)
      const direction = COMPASS[(Math.round(heading / (Math.PI / 4)) + 8) % 8]
      text = `Pilot: ${Math.round(range / 100) * 100} m ${direction}.`
    } else if (search && Number.isNaN(range)) text = 'Search the wide valley for the pilot.'
    return { name: mission.name, text, left: limit === null ? null : Math.max(0, limit - active.time), progress: leg.kind === 'hold' ? Math.min(1, active.held / leg.seconds) : null,
      comfort: active.comfort, target, hidden: search && !(range <= 500), smoke: leg.smoke && (!search || range <= 500) ? { x, y: map.heightAt(x, z), z } : null }
  }

  return { state, list, start, cancel, update, hud, save: () => ({ done: { ...state.done } }) }
}
