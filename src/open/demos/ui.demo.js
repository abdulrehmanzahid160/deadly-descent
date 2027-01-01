// The whole interface over a still image, driven by a fake game with the same API as the real one.
// node scripts/shot.mjs ui [--only car,map] [--size 390x844 --query "touch=1"]
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../ui/App.jsx'
import { HOUSE, HOME_AIRFIELD, AIRPORT, PLACES } from '../core/mapData.js'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const CLEAR = { level: 0, status: 'clear', evade: 0, busted: 0 }
const FINISHES = [['Rosso', '#a91621'], ['Glacier', '#c3d2d5'], ['Obsidian', '#182529'], ['Saffron', '#c79638'], ['Racing green', '#1d4a35'], ['Cobalt', '#1f3f8f']].map(([name, color]) => ({ name, color }))
const CARS = [
  ['italia', '458 Italia', 'Sports car, 4.5 litre V8', '#a91621', [.96, .9, .88, .2]], ['muscle', 'Mustang GT', 'Muscle car, loud and heavy', '#1f3f8f', [.8, .76, .58, .3]],
  ['suv', 'G-Class', 'SUV that goes anywhere', '#182529', [.6, .56, .62, .95]], ['sedan', 'M5', 'Fast sedan with room for four', '#c79638', [.66, .6, .7, .35]],
].map(([id, name, tagline, color, [speed, acceleration, grip, offroad]]) => ({ id, name, tagline, color, finishes: FINISHES, stats: { speed, acceleration, grip, offroad } }))
const VEHICLES = [
  ...HOUSE.carSlots.map((slot, i) => ({ id: CARS[i].id, name: CARS[i].name, kind: 'car', x: slot.x, z: slot.z })),
  { id: 'heli', name: 'Helicopter', kind: 'heli', x: HOUSE.helipad.x, z: HOUSE.helipad.z }, { id: 'heli2', name: 'Airport helicopter', kind: 'heli', x: AIRPORT.helicopterSlot.x, z: AIRPORT.helicopterSlot.z },
  { id: 'plane', name: 'Light plane', kind: 'plane', x: HOME_AIRFIELD.planeSlot.x, z: HOME_AIRFIELD.planeSlot.z }, { id: 'plane2', name: 'Airport plane', kind: 'plane', x: AIRPORT.planeSlot.x, z: AIRPORT.planeSlot.z },
]
const CAR = { name: '458 Italia', speed: 64, limit: 70, over: false, gear: 3, rpm: .52, boost: .8, health: 100, handbrake: false }
const BASE = { mode: 'foot', place: 'Home', time: '18:40', cash: 12450, camera: 'chase', fps: 58, quality: 'medium', prompt: null, wanted: CLEAR, car: null, air: null, desk: { suvs: 6, police: 4, guards: 8 } }

export default async ({ params }) => {
  localStorage.removeItem('deadly-descent-open')
  // Vite shows errors from any module to every open page; other people's unfinished files must not cover these shots.
  document.head.appendChild(document.createElement('style')).textContent = 'vite-error-overlay { display: none }'
  const picture = new Image(); picture.src = '/images/full-authority-cover.jpg'; await picture.decode()
  let on, canvas, release, hud = BASE, state = { x: HOUSE.spawn.x, z: HOUSE.spawn.z, heading: Math.PI, mode: 'foot', vehicles: VEHICLES, police: [], waypoint: null }
  const loaded = new Promise(resolve => { release = resolve }), calls = []
  function backdrop(kind) {
    const w = canvas.width = innerWidth, h = canvas.height = innerHeight, ctx = canvas.getContext('2d')
    const zoom = kind === 'air' ? 1.9 : 1, k = Math.max(w / picture.width, h / picture.height) * zoom
    ctx.drawImage(picture, (w - picture.width * k) * (kind === 'air' ? .9 : .45), (h - picture.height * k) * (kind === 'air' ? .25 : .5), picture.width * k, picture.height * k)
    // Snow and white sky are the hardest test for thin white text.
    if (kind === 'bright') { ctx.fillStyle = 'rgba(236, 242, 246, .82)'; ctx.fillRect(0, 0, w, h) }
  }
  const phase = value => { calls.push(value); on.onPhase(value) }
  const updateHud = patch => { hud = { ...hud, ...patch }; on.onHud(hud) }
  async function createGame(element, handlers) {
    canvas = element; on = handlers; backdrop(); on.onProgress(.64, 'Building Marlow Town'); on.onHud(hud)
    await loaded
    const log = name => (...args) => calls.push([name, ...args].join(' '))
    const setEscort = active => { if (hud.escort?.can) updateHud({ escort: { ...hud.escort, on: active } }) }
    const autoDrive = destination => {
      const place = typeof destination === 'string' ? PLACES.find(item => item.id === destination) : destination
      updateHud({ auto: place ? { on: true, name: place.name, left: Math.hypot(state.x - place.x, state.z - place.z) } : null })
    }
    const onKey = event => {
      if (event.repeat || calls.findLast(item => /^(playing|paused|ready)$/.test(item)) !== 'playing') return
      if (event.code === 'KeyT') on.onEvent({ type: 'desk' })
      if (event.code === 'KeyG') setEscort(!hud.escort?.on)
    }
    window.addEventListener('keydown', onKey)
    setTimeout(() => phase('ready'))
    return {
      start: () => phase('playing'), pause: () => phase('paused'), resume: () => phase('playing'), setQuality: log('quality'), setMuted: log('muted'), setVolume: log('volume'), setPaint: log('paint'),
      setTimeOfDay: log('time'), goHome: log('home'), setControl: log('control'),
      setWaypoint(x, z) { calls.push('waypoint'); state = { ...state, waypoint: x === null ? null : { x, z } } }, getMapState: () => state, cars: CARS,
      setEscort, setDesk: patch => updateHud({ desk: { ...hud.desk, ...patch } }), autoDrive, getPlaces: () => PLACES,
      destroy() { window.removeEventListener('keydown', onKey) },
    }
  }
  const host = document.body.appendChild(document.createElement('div'))
  createRoot(host).render(createElement(App, { createGame, touch: params.has('touch') ? true : params.has('auto') ? undefined : false }))
  while (!on) await wait(20)

  const key = (code, name = code) => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code, key: name, bubbles: true, cancelable: true })); return wait(60) }
  const click = async text => { [...document.querySelectorAll('.dd button')].find(button => button.textContent.trim().startsWith(text)).click(); await wait(80) }
  async function ready() { release(); while (!document.querySelector('.dd-title, .dd-menu, .dd-hud')) await wait(30); await wait(1500) }
  /** Puts the interface in play with this HUD and position. */
  async function play(next, position = {}, { back = '', hints = false } = {}) {
    if (!document.querySelector('.dd-hud, .dd-title')) await ready()
    if (document.querySelector('.dd-desk')) await key('Escape', 'Escape')
    if (!hints) localStorage.setItem('deadly-descent-open', JSON.stringify({ hints: { foot: 1, car: 1, heli: 1, plane: 1 } }))
    const mode = next.mode || BASE.mode
    const escort = mode === 'foot' ? null : { can: true, on: mode !== 'car', kind: mode }
    hud = { ...BASE, escort, ...next }; state = { ...state, police: [], waypoint: null, mode, ...position }
    if (calls.findLast(item => /^(playing|paused|ready)$/.test(item)) !== 'playing') phase('playing')
    backdrop(back); on.onHud(hud); await wait(1500); on.onHud(hud)
  }
  const pause = async page => { await play({ mode: 'car', place: 'Valley Road', car: CAR }, { x: -300, z: 400 }); phase('paused'); await wait(200); if (page) await click(page); await wait(400) }
  const openMap = async () => { if (params.has('touch')) document.querySelector('button[aria-label="Map"]').click(); else await key('KeyM', 'm'); await wait(500) }
  const police = [{ x: 430, z: 252, heading: 1.5 }, { x: 395, z: 249, heading: 1.5 }, { x: 640, z: 249, heading: -1.5 }]
  const chase = { mode: 'car', place: 'Marlow Town', car: { ...CAR, speed: 143, limit: 50, over: true, gear: 5, rpm: .93, boost: .35, health: 71 }, wanted: { level: 3, status: 'pursuit', evade: 0, busted: 0 } }
  const air = { name: 'Helicopter', speed: 148, altitude: 236, climb: 3.4, throttle: .66, stall: false, onGround: false, health: 100 }
  return {
    shots: {
      loading: () => wait(500),
      title: ready,
      foot: () => play({ prompt: { key: 'F', text: 'Drive 458 Italia' } }, { x: HOUSE.spawn.x, z: HOUSE.spawn.z, heading: Math.PI }, { hints: true }),
      car: () => play({ mode: 'car', place: 'Valley Road', car: CAR }, { x: 60, z: 294, heading: 1.2, waypoint: { x: 540, z: 1370 } }),
      desk: async () => {
        await play({ mode: 'car', place: 'Valley Road', car: CAR }, { x: 60, z: 294, waypoint: { x: 540, z: 1370 } })
        await key('KeyT', 't')
      },
      footDesk: async () => { await play({}); await key('KeyT', 't') },
      chauffeur: () => play({ mode: 'car', place: 'Valley Road', car: CAR, camera: 'cabin', auto: { on: true, name: 'Valley International', left: 2400 } }),
      snow: async () => {
        await play({ mode: 'car', place: 'Col de la Mort', car: { ...CAR, speed: 88, limit: 60, over: true, handbrake: true } }, { x: -180, z: -1520, heading: 1.5 }, { back: 'bright' })
        for (const cash of [25, 50]) on.onEvent({ type: 'nearMiss', cash })
        on.onEvent({ type: 'toast', text: 'Handbrake turn', cash: 40 }); on.onHud({ ...hud, cash: 12565 }); await wait(450)
      },
      pursuit: async () => { await play(chase, { x: 520, z: 252, heading: 1.57, police }); on.onEvent({ type: 'wanted', level: 1 }); await wait(450) },
      caught: () => play({ ...chase, car: { ...chase.car, speed: 3, over: false, rpm: .12, gear: 1, health: 28 }, wanted: { level: 4, status: 'pursuit', evade: 0, busted: .6 } }, { x: 520, z: 252, heading: 1.57, police: police.map(p => ({ ...p, x: 520 + (p.x - 520) * .15 })) }),
      searching: () => play({ ...chase, car: { ...chase.car, speed: 72 }, wanted: { level: 2, status: 'searching', evade: .45, busted: 0 } }, { x: 500, z: 90, heading: 0, police: police.slice(0, 1) }),
      busted: async () => { await play({ ...chase, wanted: CLEAR }, { x: 520, z: 252, heading: 1.57 }); on.onEvent({ type: 'busted', fine: 500 }); await wait(600) },
      escaped: async () => { await play({ ...chase, wanted: CLEAR }, { x: 520, z: 252, heading: 1.57 }); on.onEvent({ type: 'escaped', reward: 750 }); await wait(600) },
      heli: () => play({ mode: 'heli', place: 'Mirror Lake', air }, { x: -520, z: 300, heading: -.6, waypoint: { x: -180, z: -1520 } }, { back: 'air', hints: true }),
      plane: () => play({ mode: 'plane', place: 'Valley International', air: { ...air, name: 'Light plane', speed: 96, altitude: 118, climb: -6.2, throttle: .3, stall: true, health: 82 } }, { x: 300, z: 1500, heading: 1.2 }, { back: 'bright' }),
      parked: () => play({ mode: 'plane', place: 'Home Airfield', prompt: { key: 'F', text: 'Get out' }, air: { ...air, name: 'Light plane', speed: 0, altitude: 0, climb: 0, throttle: 0, onGround: true } }, { x: -790, z: 836, heading: 3.14 }),
      pause: () => pause(), garage: () => pause('Garage'), settings: () => pause('Settings'), security: () => pause('Security'), controls: () => pause('Controls'), credits: async () => { await pause('Credits'); await wait(400) },
      map: async () => { await play({ mode: 'car', place: 'Valley Road', car: CAR }, { x: 60, z: 294, heading: 1.2, waypoint: { x: 540, z: 1370 }, police: police.slice(0, 2) }); await openMap() },
      mapHome: async () => { await play({}, { x: HOUSE.spawn.x, z: HOUSE.spawn.z, heading: Math.PI }); await openMap(); await click('Home'); for (let i = 0; i < 4; i++) document.querySelector('[aria-label="Zoom in"]').click(); await wait(400) },
      cost: async () => {
        await play({ mode: 'car', place: 'Marlow Town', car: CAR }, { x: 520, z: 252, heading: 1.57, police, waypoint: { x: 540, z: 1370 } })
        const native = window.requestAnimationFrame, times = []
        window.requestAnimationFrame = task => native(now => { const t = performance.now(); task(now); times.push(performance.now() - t) })
        let changes = 0
        const watch = new MutationObserver(list => { changes += list.length }); watch.observe(document.querySelector('.dd'), { subtree: true, childList: true, attributes: true, characterData: true })
        let spent = 0
        for (let i = 0; i < 36; i++) { // Three seconds of driving at 12 updates a second.
          state = { ...state, x: 520 - i * 4, heading: 1.57 + i * .02 }
          const t = performance.now(); on.onHud({ ...hud, car: { ...CAR, speed: 64 + i, rpm: .4 + i / 80, boost: 1 - i / 40 } }); spent += performance.now() - t
          await wait(83)
        }
        watch.disconnect(); window.requestAnimationFrame = native
        times.sort((a, b) => a - b)
        console.log(`# cost: minimap ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms average, ${times[Math.floor(times.length * .95)].toFixed(2)} ms at 95%, over ${times.length} frames; HUD update ${(spent / 36).toFixed(2)} ms, ${(changes / 36).toFixed(1)} DOM changes each`)
      },
      // Keyboard and focus rules, checked in the real page.
      keys: async () => {
        const results = [], seen = [], check = (name, ok) => results.push(`${ok ? 'ok' : 'FAILED'} ${name}`), focus = () => document.activeElement.textContent.trim()
        await play({ mode: 'car', place: 'Valley Road', car: CAR })
        const spy = event => seen.push(event.code)
        window.addEventListener('keydown', spy)
        await key('KeyP', 'p'); check('P in play reaches the game', seen.includes('KeyP'))
        phase('paused'); await wait(100); check('Resume is focused', focus() === 'Resume')
        await key('ArrowDown'); await key('ArrowDown'); check('arrows move through the menu', focus() === 'Garage')
        document.activeElement.click(); await wait(80); await key('ArrowRight'); check('right enters the page', !!document.activeElement.closest('.dd-pane'))
        seen.length = 0
        await key('Escape'); check('Esc goes back to the list first', focus() === 'Garage' && !!document.querySelector('.dd-menu'))
        await key('Escape'); check('Esc again resumes', !document.querySelector('.dd-menu')); check('the game never saw those keys', !seen.length)
        await key('KeyM', 'm'); check('M opens the map', !!document.querySelector('.dd-map'))
        await key('KeyM', 'm'); check('M closes the map', !document.querySelector('.dd-map') && document.activeElement === document.body)
        await key('KeyT', 't'); check('T opens the desk in play', !!document.activeElement.closest('.dd-desk') && !document.querySelector('.dd-menu'))
        const firstPlace = focus()
        await key('ArrowDown'); check('arrows move through places', focus() !== firstPlace)
        await key('Enter'); check('Enter starts the ride', !!hud.auto?.on && !document.querySelector('.dd-desk'))
        await key('KeyT', 't'); check('T cancels the ride', !hud.auto?.on)
        await key('KeyT', 't'); await key('Enter'); await key('KeyA', 'a'); check('steering cancels the ride', !hud.auto?.on)
        await click('Take me there'); seen.length = 0
        await key('KeyW', 'w'); await key('Escape'); check('desk keys stay out of the game', !seen.length && !document.querySelector('.dd-menu, .dd-desk'))
        const list = !!document.querySelector('.dd-hints'); await key('KeyK', 'k'); check('K toggles the controls list', list !== !!document.querySelector('.dd-hints')); await key('KeyK', 'k'); check('and back', list === !!document.querySelector('.dd-hints'))
        await key('KeyM', 'm')
        const canvas = document.querySelector('.dd-map-canvas'), spot = { clientX: innerWidth * .6, clientY: innerHeight * .47, pointerId: 1, bubbles: true }
        canvas.setPointerCapture = () => {}
        const tap = () => { for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, spot)); return wait(80) }
        await tap(); check('a click sets a waypoint', !!state.waypoint); await tap(); check('a second click there clears it', !state.waypoint); await key('Escape')
        window.removeEventListener('keydown', spy); console.log(`# keys: ${results.join('; ')}`)
      },
    },
  }
}
