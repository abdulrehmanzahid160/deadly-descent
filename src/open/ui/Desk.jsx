import { useLayoutEffect, useRef, useState } from 'react'
import { useGame, useHud, useOverlayKeys } from './store.js'

const COUNTS = [
  ['suvs', 'SUVs in the motorcade', 10],
  ['police', 'Police cars in the motorcade', 6],
  ['heli', 'Helicopter above the motorcade', 1, ['Off', 'On']],
  ['guards', 'Security cars at home', 12],
  ['bodyguards', 'Bodyguards on foot', 6],
  ['soldiers', 'Soldiers on guard', 2, ['Normal', 'High', 'Highest']],
]

const kilometres = metres => `${(Math.max(0, metres) / 1000).toFixed(1)} km`

function Stepper({ field, label, max, names }) {
  const { game } = useGame()
  const value = useHud(hud => hud.desk?.[field])
  if (value == null) return null
  const step = change => {
    const next = value + change
    if (next >= 0 && next <= max) game.setDesk({ [field]: next })
  }
  return (
    <div className="dd-step" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className="dd-round" aria-label={`Fewer ${label}`} aria-disabled={value <= 0} onClick={() => step(-1)}>−</button>
      <output aria-label={label}>{names ? names[value] : value}</output>
      <button type="button" className="dd-round" aria-label={`More ${label}`} aria-disabled={value >= max} onClick={() => step(1)}>+</button>
    </div>
  )
}

export function Security() {
  return <div className="dd-security">{COUNTS.map(([field, label, max, names]) => <Stepper key={field} field={field} label={label} max={max} names={names} />)}</div>
}

export function ServiceActions({ onDesk, open }) {
  const { game, touch } = useGame()
  const mode = useHud(hud => hud.mode)
  const hasService = useHud(hud => !!(hud.escort || hud.desk || hud.auto))
  const escort = useHud(hud => !!hud.escort?.can)
  const escorted = useHud(hud => !!hud.escort?.on)
  const kind = useHud(hud => hud.escort?.kind)
  const front = useHud(hud => hud.escort?.front ?? null)
  const fallback = useHud(hud => hud.escort?.text)
  const suvs = useHud(hud => hud.desk?.suvs)
  const police = useHud(hud => hud.desk?.police)
  const hasDesk = useHud(hud => !!hud.desk)
  const auto = useHud(hud => !!hud.auto?.on)
  const name = useHud(hud => hud.auto?.name)
  const distance = useHud(hud => Number.isFinite(hud.auto?.left) ? kilometres(hud.auto.left) : '')
  const landing = useHud(hud => !!hud.landing?.on)
  const landingName = useHud(hud => hud.landing?.name)
  const landingDistance = useHud(hud => Number.isFinite(hud.landing?.left) ? kilometres(hud.landing.left) : '')
  const canLand = useHud(hud => !!hud.landing?.can) && typeof game.setAutoland === 'function'
  const canRide = hasService && mode === 'car' && typeof game.getPlaces === 'function' && typeof game.autoDrive === 'function'
  const canOpen = canRide || canLand || (hasDesk && typeof game.setDesk === 'function' && (mode === 'car' || mode === 'foot'))
  const canEscort = escort && typeof game.setEscort === 'function'
  const ride = useHud(hud => hud.ride || ''), stranded = useHud(hud => !!hud.canRide) && typeof game.callRide === 'function'
  const call = useHud(hud => hud.call ?? null), war = useHud(hud => !!hud.ultra), coming = useHud(hud => hud.ultra?.coming ?? 0), loaded = useHud(hud => !!hud.ultra?.loaded)
  if (!canEscort && !canOpen && !auto && !canLand && !landing && !call && !ride && !stranded) return null
  const count = kind === 'heli' ? '2 helicopters' : kind === 'plane' ? '4 jets'
    : suvs != null && police != null ? `${suvs} ${suvs === 1 ? 'SUV' : 'SUVs'}, ${police} police` : fallback
  const button = touch ? 'dd-touch' : 'dd-link'
  const cap = key => !touch && <kbd aria-hidden="true">{key}</kbd>
  return (
    <div className="dd-services">
      {auto && <div className="dd-auto">
        <p>Driving you to {name}{distance && `, ${distance}`}</p>
        {typeof game.autoDrive === 'function' && <button type="button" className={button} aria-keyshortcuts="T" onClick={() => game.autoDrive(null)}>{escorted ? 'Stop here' : <>Drive myself {cap('T')}</>}</button>}
      </div>}
      {landing && <div className="dd-auto"><p>Landing at {landingName}{landingDistance && `, ${landingDistance}`}</p></div>}
      {ride && <div className="dd-auto"><p>{ride}</p></div>}
      <div className="dd-service-buttons">
        {stranded && <button type="button" className={button} aria-keyshortcuts="U" onClick={() => game.callRide()}>Send me a ride {cap('U')}</button>}
        {war && typeof game.salvo === 'function' && <button type="button" className={button} aria-keyshortcuts="N" aria-disabled={!loaded} onClick={() => game.salvo()}><span>Fire missiles {cap('N')}</span><small>{coming} coming in</small></button>}
        {canEscort && <button type="button" className={`${button} dd-escort`} aria-keyshortcuts="G" onClick={() => game.setEscort(!escorted)}>
          <span>{escorted ? 'Dismiss escort' : 'Escort'} {cap('G')}</span>
          {count && <small>{count}</small>}
        </button>}
        {call && !auto && typeof game.callPlane === 'function' && <button type="button" className={button} aria-keyshortcuts="J" onClick={() => game.callPlane()}>Call my plane {cap('J')}</button>}
        {front !== null && typeof game.setSeat === 'function' && <button type="button" className={button} aria-keyshortcuts="V" onClick={() => game.setSeat(!front)}>
          {front ? 'Sit in the back' : 'Take the wheel'} {cap('V')}
        </button>}
        {(canLand || landing) && <button type="button" className={button} aria-keyshortcuts="L" onClick={() => landing ? game.setAutoland(false) : onDesk()}>
          {landing ? 'Fly myself' : 'Land for me'} {cap('L')}
        </button>}
        {(!auto || escorted) && canOpen && !canLand && <button type="button" className={button} aria-keyshortcuts="T" aria-haspopup="dialog" aria-expanded={open} onClick={onDesk}>
            {canRide ? auto ? 'Somewhere else' : 'Take me there' : 'Rides and security'} {cap('T')}
          </button>}
      </div>
    </div>
  )
}

/** What can come to the player on foot. */
function Rides({ onClose }) {
  const { game } = useGame(), [list] = useState(() => game.getRides?.() || [])
  if (!list.length) return null
  return (
    <section aria-label="Send me a ride">
      <h3>Send me a ride</h3>
      <ul>{list.map(({ id, name, text }) => <li key={id}><button type="button" className="dd-place" onClick={() => { game.callRide(id); onClose() }}><span>{name}</span><small>{text}</small></button></li>)}</ul>
    </section>
  )
}

/** Rescues and errands: pick one, or give up the one that is running. */
function Missions({ onClose }) {
  const { game } = useGame(), running = useHud(hud => hud.mission?.name || ''), [list] = useState(() => game.getMissions?.() || [])
  if (!list.length) return null
  return (
    <section aria-label="Missions">
      <h3>Missions</h3>
      {running ? <p>{running} is running. <button type="button" className="dd-link" onClick={() => { game.cancelMission(); onClose() }}>Give up</button></p>
        : <ul>{list.map(({ id, name, text, vehicle, reward, done }) => <li key={id}>
          <button type="button" className="dd-place dd-mission-pick" onClick={() => { game.startMission(id); onClose() }}><span>{name}<small>{text}</small></span><small>{vehicle}<br />{done ? `Done ${done}x` : `$${reward.toLocaleString('en-US')}`}</small></button>
        </li>)}</ul>}
    </section>
  )
}

// A new menu whenever the player gets in or out, so that the places always fit.
export default function Desk(props) {
  const mode = useHud(hud => hud.mode)
  return <DeskMenu key={mode} {...props} />
}

function DeskMenu({ onClose, keysRef }) {
  const { game } = useGame()
  const driving = useHud(hud => hud.mode === 'car'), flying = useHud(hud => hud.mode === 'plane' || hud.mode === 'heli')
  const hasDesk = useHud(hud => !!hud.desk) && typeof game.setDesk === 'function'
  const root = useRef(null)
  const [places] = useState(() => {
    if (!flying && (!driving || !game.autoDrive)) return []
    const { x = 0, z = 0, waypoint } = game.getMapState?.() || {}
    const destinations = ((flying ? game.getLandingSites?.() : game.getPlaces?.()) || []).map(place => ({ ...place, target: place.id }))
    if (waypoint && !flying) {
      const target = { x: waypoint.x, z: waypoint.z, name: 'Map marker' }
      destinations.push({ ...target, id: 'map-marker', target })
    }
    return destinations.map(place => ({ ...place, distance: Math.hypot(place.x - x, place.z - z) })).sort((a, b) => a.distance - b.distance)
  })
  useLayoutEffect(() => {
    root.current.querySelector('.dd-place, .dd-step button')?.focus({ preventScroll: true })
    if (!root.current.contains(document.activeElement)) root.current.focus({ preventScroll: true })
  }, [])

  useOverlayKeys(keysRef, event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { code, key } = event
    if (key === 'Escape' || code === 'KeyT' || (flying && code === 'KeyL')) {
      event.preventDefault()
      if (!event.repeat) onClose()
      return
    }
    const buttons = [...root.current.querySelectorAll('button')]
    const at = buttons.indexOf(document.activeElement)
    if (key === 'Enter' || code === 'Space') {
      event.preventDefault()
      if (!event.repeat) buttons[at]?.click()
    } else if (key === 'Tab' || key.startsWith('Arrow')) {
      event.preventDefault()
      const direction = event.shiftKey || key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
      const next = at < 0 ? (direction < 0 ? buttons.length - 1 : 0) : (at + direction + buttons.length) % buttons.length
      buttons[next]?.focus()
    }
  })

  return (
    <div className="dd-desk-layer">
      <section ref={root} className="dd-desk" role="dialog" aria-modal="true" aria-labelledby="dd-desk-title" tabIndex={-1} data-game-input-block>
        <header>
          <h2 id="dd-desk-title" className="dd-display">{flying ? 'Land where?' : driving ? 'Take me there' : 'Rides and security'}</h2>
          <button type="button" className="dd-link" onClick={onClose}>Close</button>
        </header>
        {!flying && typeof game.callPlane === 'function' && <button type="button" className="dd-link" onClick={() => { game.callPlane(); onClose() }}>Call my plane to the nearest airport {<kbd aria-hidden="true">J</kbd>}</button>}
        {places.length > 0 && <ul aria-label="Destinations">
          {places.map(({ id, name, distance, target }) => <li key={id}>
            <button type="button" className="dd-place" onClick={() => { if (flying) game.setAutoland(true, target); else game.autoDrive(target); onClose() }}>
              <span>{name}</span><small>{kilometres(distance)}</small>
            </button>
          </li>)}
        </ul>}
        {!flying && !driving && <Rides onClose={onClose} />}
        <Missions onClose={onClose} />
        {hasDesk && !flying && <section aria-label="Security">
          <h3>Security</h3>
          <Security />
        </section>}
      </section>
    </div>
  )
}
