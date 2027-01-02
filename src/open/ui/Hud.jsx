import { useEffect, useRef, useState } from 'react'
import { useGame, useHud, useLive, readSettings, writeSettings } from './store.js'
import { formatCash, formatClimb, percent } from './format.js'
import { ALWAYS, CONTROLS } from './controls.js'
import Icon from './Icon.jsx'
import MiniMap from './MiniMap.jsx'
import Feed from './Feed.jsx'
import Touch, { HoldButton } from './Touch.jsx'
import { ServiceActions } from './Desk.jsx'

// Writers run outside React, about 12 times a second. They only touch the DOM when something changed.
const setText = (element, text) => { if (element.textContent !== text) element.textContent = text }
const setBar = (element, value) => {
  const v = value.toFixed(1)
  if (element.dataset.v !== v) { element.dataset.v = v; element.style.setProperty('--v', v) }
}
const carSpeed = (el, hud) => hud.car && setText(el, String(Math.round(Math.abs(hud.car.speed))))
const carGear = (el, hud) => hud.car && setText(el, String(hud.car.gear))
const carRevs = (el, hud) => hud.car && setBar(el, percent(hud.car.rpm))
const carBoost = (el, hud) => hud.car && setBar(el, percent(hud.car.boost))
const health = (el, hud) => setBar(el, percent((hud.car || hud.air)?.health ?? 100, 100))
const airSpeed = (el, hud) => hud.air && setText(el, String(Math.round(hud.air.speed)))
const airAltitude = (el, hud) => hud.air && setText(el, String(Math.max(0, Math.round(hud.air.altitude))))
const airClimb = (el, hud) => {
  if (!hud.air) return
  setText(el.lastChild, `${formatClimb(hud.air.climb)} m/s`)
  const way = hud.air.climb > .3 ? 'up' : hud.air.climb < -.3 ? 'down' : 'level'
  if (el.dataset.way !== way) el.dataset.way = way
}
const airThrottle = (el, hud) => hud.air && setBar(el, percent(hud.air.throttle))
const clock = (el, hud) => setText(el, hud.time || '')
const evade = (el, hud) => setBar(el, percent(hud.wanted?.evade))
const busted = (el, hud) => setBar(el, percent(hud.wanted?.busted))

function Damage() {
  const hurt = useHud(hud => ((hud.car || hud.air)?.health ?? 100) < 98), bad = useHud(hud => ((hud.car || hud.air)?.health ?? 100) < 35)
  const ref = useLive(health)
  return <div className={`dd-meter dd-health ${bad ? 'is-bad' : ''}`} hidden={!hurt}><span>Condition</span><i ref={ref} /></div>
}

function CarPanel({ children }) {
  const name = useHud(hud => hud.car?.name || ''), limit = useHud(hud => hud.car?.limit ?? 0), over = useHud(hud => !!hud.car?.over)
  const handbrake = useHud(hud => !!hud.car?.handbrake), boosting = useHud(hud => (hud.car?.boost ?? 0) > .02)
  const speed = useLive(carSpeed), gear = useLive(carGear), revs = useLive(carRevs), boost = useLive(carBoost)
  return (
    <section className="dd-panel dd-carpanel" aria-label={`Driving ${name}`}>
      {children}
      {limit > 0 && <div className={`dd-limit ${over ? 'is-over' : ''}`} role="img" aria-label={`Speed limit ${limit}${over ? ', you are over it' : ''}`} key={limit}><span>{limit}</span></div>}
      <div className="dd-cluster">
        <div className="dd-revs" ref={revs}><i /></div>
        <div className="dd-speed">
          <span className="dd-gear dd-display" ref={gear} aria-label="Gear" />
          <b className="dd-display" ref={speed} /><small>km/h</small>
        </div>
        <div className={`dd-meter ${boosting ? '' : 'is-empty'}`}><span>Boost</span><i ref={boost} /></div>
        <Damage />
        <p className="dd-ride"><span className={`dd-park ${handbrake ? 'is-on' : ''}`} aria-hidden={!handbrake}>P</span>{name}</p>
      </div>
    </section>
  )
}

function AirPanel({ children }) {
  const name = useHud(hud => hud.air?.name || ''), stall = useHud(hud => !!hud.air?.stall), ground = useHud(hud => !!hud.air?.onGround)
  const speed = useLive(airSpeed), altitude = useLive(airAltitude), climb = useLive(airClimb), throttle = useLive(airThrottle)
  return (
    <section className="dd-panel dd-airpanel" aria-label={`Flying ${name}`}>
      {children}
      <div className="dd-throttle"><i ref={throttle} /><span>Power</span></div>
      <div className="dd-cluster">
        <div className="dd-dials">
          <div><small>Speed</small><p><b className="dd-display" ref={speed} /><span>km/h</span></p></div>
          <div><small>Altitude</small><p><b className="dd-display" ref={altitude} /><span>m</span></p></div>
        </div>
        <p className="dd-climb" ref={climb}><i aria-hidden="true" /><span>0.0 m/s</span></p>
        <Damage />
        <p className="dd-ride">{name}{ground && <em>On the ground</em>}</p>
      </div>
      {stall && <p className="dd-stall dd-display" role="alert">Stall<small>Nose down, add power</small></p>}
    </section>
  )
}

/** In the tank: whether the gun is loaded, and how far away the thing in the middle of the picture is. */
function Gun() {
  const { game, touch } = useGame(), on = useHud(hud => !!hud.tank), loaded = useHud(hud => !!hud.tank?.loaded), far = useHud(hud => hud.tank?.far ?? 0)
  if (!on) return null
  return <div className="dd-battle">
    <p className={`dd-battle-note ${loaded ? 'is-hot' : ''}`}>{loaded ? <>Loaded, {far} m{!touch && <> <kbd>Click</kbd> or <kbd>Space</kbd></>}</> : 'Loading the gun'}</p>
    {touch && <div className="dd-battle-keys"><button type="button" className="dd-touch" onClick={() => game.fireGun()}>Fire</button></div>}
  </div>
}

/** The air battle: how many are left, the lock, and the missile that is coming. */
function AirBattle() {
  const { game, touch } = useGame(), can = useHud(hud => !!hud.battle?.can), on = useHud(hud => !!hud.battle?.on), left = useHud(hud => hud.battle?.on?.left ?? 0), loaded = useHud(hud => !!hud.battle?.on?.loaded)
  const danger = useHud(hud => !!hud.battle?.on?.danger), ready = useHud(hud => !!hud.battle?.on?.ready), locked = useHud(hud => (hud.battle?.on?.lock ?? 0) >= 1), far = useHud(hud => Math.round((hud.battle?.on?.far || 0) / 20) * 20)
  if (!on) return can ? <button type="button" className={`dd-battle-start ${touch ? 'dd-touch' : 'dd-link'}`} onClick={() => game.airBattle('flares')}>Find enemy jets {!touch && <kbd aria-hidden="true">X</kbd>}</button> : null
  return (
    <div className="dd-battle">
      <p><b>{left}</b> {left === 1 ? 'enemy jet' : 'enemy jets'}<span className={`dd-ammo ${loaded ? 'is-on' : ''}`} role="img" aria-label="Unlimited missiles"><i /><span aria-hidden="true">∞</span></span></p>
      {danger ? <p className="dd-battle-note is-red" role="alert">{ready ? <>Missile! Flares {!touch && <kbd>X</kbd>}</> : 'Missile!'}</p> : locked ? <p className="dd-battle-note is-hot">Locked, {far} m. Fire {!touch && <kbd>Space</kbd>}</p> : far > 0 ? <p className="dd-battle-note">Locking, {far} m</p> : null}
      {touch && <div className="dd-battle-keys"><button type="button" className="dd-touch" onClick={() => game.airBattle('fire')}>Fire</button><button type="button" className="dd-touch" onClick={() => game.airBattle('flares')}>Flares</button></div>}
    </div>
  )
}

/** The errand that is running: what to do next, the time, and how far one is. */
function Mission() {
  const name = useHud(hud => hud.mission?.name || ''), text = useHud(hud => hud.mission?.text || ''), left = useHud(hud => hud.mission?.left == null ? null : Math.ceil(hud.mission.left)), comfort = useHud(hud => hud.mission?.comfort == null ? null : Math.round(hud.mission.comfort)), progress = useHud(hud => hud.mission?.progress == null ? null : Math.round(hud.mission.progress * 20) * 5)
  if (!name) return null
  return (
    <section className="dd-mission" aria-label={`Mission: ${name}`}>
      <p><b>{name}</b>{left !== null && <span className={left < 30 ? 'is-red' : ''}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}</p>
      <p>{text}</p>
      {progress !== null && <i style={{ '--v': progress }} />}
      {comfort !== null && <p className={comfort < 40 ? 'is-red' : ''}>Comfort {comfort}%</p>}
    </section>
  )
}

function Wanted() {
  const level = useHud(hud => hud.wanted?.level || 0), status = useHud(hud => hud.wanted?.status || 'clear'), caught = useHud(hud => (hud.wanted?.busted || 0) > .02)
  const evadeRef = useLive(evade), bustedRef = useLive(busted), on = level > 0 && status !== 'clear'
  return (
    <>
      {on && <div className={`dd-edges is-${status}`} aria-hidden="true"><i /><i /></div>}
      <div className={`dd-wanted is-${status}`} hidden={!on} role="group" aria-label={`Wanted level ${level} of 5`}>
        <p className="dd-stars">{[1, 2, 3, 4, 5].map(n => <span key={n} className={n <= level ? 'is-on' : ''}><Icon name="star" size="1.9em" /></span>)}</p>
        <div className={`dd-chase ${caught ? 'is-caught' : ''}`}>
          <span>{caught ? 'Get moving' : status === 'searching' ? 'Stay out of sight' : 'Pursuit'}</span>
          <i ref={evadeRef} hidden={caught || status !== 'searching'} /><i ref={bustedRef} hidden={!caught} className="is-red" />
        </div>
      </div>
    </>
  )
}

function Cash() {
  const { hud } = useGame(), ref = useRef(null), deltaRef = useRef(null)
  useEffect(() => {
    let shown = null, timer
    const write = value => {
      const cash = value.cash || 0
      if (cash === shown) return
      if (shown !== null && deltaRef.current) {
        const change = cash - shown, element = deltaRef.current
        element.textContent = `${change > 0 ? '+' : ''}${formatCash(change)}`
        element.className = `dd-delta ${change > 0 ? 'is-up' : 'is-down'}`
        element.getAnimations().forEach(animation => { animation.cancel(); animation.play() })
        clearTimeout(timer); timer = setTimeout(() => { element.textContent = '' }, 2400)
      }
      shown = cash; ref.current.textContent = formatCash(cash)
    }
    write(hud.get())
    const stop = hud.subscribe(write)
    return () => { stop(); clearTimeout(timer) }
  }, [hud])
  return <p className="dd-cash" aria-label="Cash"><span ref={deltaRef} className="dd-delta" /><b ref={ref} /></p>
}

function Where() {
  const place = useHud(hud => hud.place || ''), time = useLive(clock)
  return (
    <div className="dd-where">
      <div className="dd-minibox"><MiniMap /></div>
      <div className="dd-where-text"><p className="dd-placename dd-display" key={place}>{place}</p><p className="dd-clock" ref={time} /></div>
    </div>
  )
}

function Prompt() {
  const { touch } = useGame(), key = useHud(hud => hud.prompt?.key || ''), text = useHud(hud => hud.prompt?.text || '')
  if (!text) return null
  if (touch) return <div className="dd-prompt"><HoldButton name="use" label={text} className="is-prompt" /></div>
  return <p className="dd-prompt" role="status"><kbd>{key}</kbd><span>{text}</span></p>
}

const HINT_TIME = 12000 // Matches dd-hints in ui.css, which fades the list out at the end.
/** The controls for each way of moving: shown the first time, then whenever the player presses K. */
function Hints() {
  const mode = useHud(hud => hud.tank ? 'tank' : hud.mode), [seen, setSeen] = useState(() => readSettings().hints || {}), [called, setCalled] = useState('')
  const list = CONTROLS.find(item => item.mode === mode), open = !!list && (called === mode || !seen[mode])
  useEffect(() => {
    const hide = () => { const next = { ...readSettings().hints, [mode]: 1 }; writeSettings({ hints: next }); setSeen(next); setCalled('') }
    const onKey = event => { if (event.code === 'KeyK' && !event.repeat) { if (open) hide(); else setCalled(mode) } }
    const timer = open ? setTimeout(hide, HINT_TIME) : 0
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey) }
  }, [mode, open])
  if (!open) return null
  return (
    <aside className="dd-hints" key={mode} aria-label={`${list.title} controls`}>
      <h2 className="dd-display">{list.title}</h2>
      <Keys keys={[...list.keys, ...ALWAYS]} />
    </aside>
  )
}
export function Keys({ keys }) {
  return <dl className="dd-keys">{keys.map(([caps, label]) => <div key={label}><dt>{caps.map(cap => <kbd key={cap}>{cap}</kbd>)}</dt><dd>{label}</dd></div>)}</dl>
}

/** Says which camera is on for a moment after it changes. */
function CameraNote() {
  const { hud } = useGame(), ref = useRef(null)
  useEffect(() => {
    let last = hud.get().camera, timer
    const stop = hud.subscribe(({ camera }) => {
      if (camera === last) return
      const first = !last
      last = camera
      if (first || !camera) return
      ref.current.textContent = `${camera[0].toUpperCase()}${camera.slice(1)} camera`
      clearTimeout(timer); timer = setTimeout(() => { if (ref.current) ref.current.textContent = '' }, 1600)
    })
    return () => { stop(); clearTimeout(timer) }
  }, [hud])
  return <p className="dd-camera" ref={ref} role="status" />
}

export default function Hud({ onPause, onMap, onDesk, deskOpen }) {
  const { touch } = useGame()
  const driving = useHud(hud => (hud.mode === 'car' || hud.mode === 'boat') && !!hud.car), flying = useHud(hud => (hud.mode === 'heli' || hud.mode === 'plane') && !!hud.air)
  const services = <ServiceActions onDesk={onDesk} open={deskOpen} />, watching = useHud(hud => !!hud.government?.watching)
  if (watching) return <div className="dd-hud"><div className="dd-top"><Feed /></div></div> // Nothing over the picture during a speech or a show.
  return (
    <div className="dd-hud">
      <div className="dd-top"><Wanted /><Feed /></div>
      <Cash />
      {!touch && <Hints />}
      <Where />
      <Prompt />
      {driving && <CarPanel>{!touch && services}</CarPanel>}
      {flying && <AirPanel>{!touch && services}</AirPanel>}
      <Mission />
      {flying && <AirBattle />}<Gun />
      {(touch || !driving && !flying) && services}
      <CameraNote />
      {touch && <Touch onPause={onPause} onMap={onMap} />}
    </div>
  )
}
