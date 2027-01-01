import { useEffect, useRef, useState } from 'react'
import { useGame, useHud, useOverlayKeys } from './store.js'
import { carType, dayPart, formatClock, linkify, parseClock } from './format.js'
import { ALWAYS, CONTROLS } from './controls.js'
import { Keys } from './Hud.jsx'
import Icon from './Icon.jsx'
import { Security } from './Desk.jsx'

const QUALITY = [['low', 'Performance', 'For older laptops'], ['medium', 'Balanced', 'Good on most machines'], ['high', 'Ultra', 'Needs a fast graphics card']]
const TIMES = [[6.5, 'Dawn'], [12, 'Midday'], [18.75, 'Sunset'], [23, 'Night']]
const STATS = [['speed', 'Top speed'], ['acceleration', 'Acceleration'], ['grip', 'Grip'], ['offroad', 'Off road']]

function Garage({ settings, onPaint }) {
  const { game } = useGame(), [current, setCurrent] = useState(game.cars[0]?.id), car = game.cars.find(item => item.id === current)
  const colorOf = item => settings.paints[item.id] || item.color
  if (!car) return null
  const color = colorOf(car), finish = car.finishes.find(item => item.color === color)
  return (
    <>
      <div className="dd-tabs" role="group" aria-label="Cars">
        {game.cars.map(item => <button key={item.id} aria-pressed={item.id === current} onClick={() => setCurrent(item.id)}><i style={{ '--paint': colorOf(item) }} /><span>{item.name}<small>{carType(item)}</small></span></button>)}
      </div>
      <div className="dd-paint" style={{ '--paint': color }}><div><h3 className="dd-display">{car.name}</h3><p>{car.tagline}</p></div></div>
      <div className="dd-garage-row">
        <div>
          <h4>Colour<b>{finish?.name || ''}</b></h4>
          <div className="dd-swatches" role="group" aria-label={`${car.name} colour`}>
            {car.finishes.map(item => <button key={item.name} aria-label={item.name} title={item.name} aria-pressed={item.color === color} style={{ '--paint': item.color }} onClick={() => onPaint(car.id, item.color)} />)}
          </div>
        </div>
        <dl className="dd-stats">
          {STATS.map(([key, label]) => <div key={key}><dt>{label}</dt><dd role="img" aria-label={`${Math.round((car.stats?.[key] || 0) * 10)} out of 10`}><i style={{ '--v': (car.stats?.[key] || 0) * 100 }} /></dd></div>)}
        </dl>
      </div>
    </>
  )
}

const FILMS = [['full', 'Full'], ['calm', 'No motion blur'], ['off', 'Off']]
const WEATHERS = [['auto', 'Changing'], ['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow']]
const THREATS = [['peace', 'Peace', 'Nobody attacks'], ['normal', 'Normal', 'A surprise now and then'], ['war', 'War', 'Constant attacks'], ['ultra', 'Ultra war', 'Missiles and dogfights everywhere']]
function Settings({ settings, onChange }) {
  const { game } = useGame()
  const quality = useHud(hud => hud.quality) || settings.quality || 'medium', fps = useHud(hud => Math.round((hud.fps || 0) / 5) * 5), live = useHud(hud => hud.time), threat = useHud(hud => hud.threat || ''), weather = useHud(hud => hud.weather || '')
  const [hours, setHours] = useState(() => parseClock(live) ?? 12), [full, setFull] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  const time = value => { setHours(value); game.setTimeOfDay(value) }
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  const volume = Math.round(settings.volume * 100)
  return (
    <div className="dd-settings">
      <section>
        <h3>Graphics{fps > 0 && <small>about {fps} frames per second</small>}</h3>
        <div className="dd-choices" role="group" aria-label="Graphics">
          {QUALITY.map(([id, name, note]) => <button key={id} aria-pressed={quality === id} onClick={() => onChange({ quality: id })}><b>{name}</b><small>{note}</small></button>)}
        </div>
      </section>
      {quality !== 'low' && game.setFilm && <section>
        <h3>Film look<small>wet reflections and motion blur</small></h3>
        <div className="dd-chips" role="group" aria-label="Film look">{FILMS.map(([id, name]) => <button key={id} aria-pressed={(settings.film || 'full') === id} onClick={() => onChange({ film: id })}>{name}</button>)}</div>
      </section>}
      {threat && <section>
        <h3>Korvath</h3>
        <div className="dd-choices" role="group" aria-label="Korvath">
          {THREATS.map(([id, name, note]) => <button key={id} aria-pressed={threat === id} onClick={() => onChange({ threat: id })}><b>{name}</b><small>{note}</small></button>)}
        </div>
      </section>}
      <section>
        <h3><label htmlFor="dd-time">Time of day</label><small>{formatClock(hours)}, {dayPart(hours).toLowerCase()}</small></h3>
        <input id="dd-time" className="dd-range is-sky" type="range" min="0" max="23.75" step=".25" value={hours} aria-valuetext={formatClock(hours)} onChange={event => time(+event.target.value)} style={{ '--v': hours / 23.75 * 100 }} />
        <div className="dd-chips" role="group" aria-label="Time presets">{TIMES.map(([value, name]) => <button key={name} aria-pressed={Math.abs(hours - value) < .01} onClick={() => time(value)}>{name}</button>)}</div>
      </section>
      {weather && <section>
        <h3>Weather</h3>
        <div className="dd-chips" role="group" aria-label="Weather">{WEATHERS.map(([id, name]) => <button key={id} aria-pressed={weather === id} onClick={() => onChange({ weather: id })}>{name}</button>)}</div>
      </section>}
      <section>
        <h3><label htmlFor="dd-volume">Volume</label><small>{settings.muted ? 'Muted' : `${volume}%`}</small></h3>
        <div className="dd-volume">
          <button className="dd-round" aria-pressed={settings.muted} aria-label="Mute" onClick={() => onChange({ muted: !settings.muted })}><Icon name={settings.muted ? 'mute' : 'sound'} /></button>
          <input id="dd-volume" className="dd-range" type="range" min="0" max="100" step="5" value={volume} aria-valuetext={`${volume} percent`} onChange={event => onChange({ volume: +event.target.value / 100, muted: false })} style={{ '--v': settings.muted ? 0 : volume }} />
        </div>
      </section>
      {document.fullscreenEnabled && <div className="dd-chips"><button aria-pressed={full} onClick={toggleFull}>{full ? 'Leave full screen' : 'Full screen'}</button></div>}
    </div>
  )
}

const Controls = () => (
  <div className="dd-controls">
    {useGame().touch && <p className="dd-note is-wide">On a touch screen, use the buttons over the game. With a keyboard:</p>}
    {CONTROLS.map(list => <section key={list.mode}><h3 className="dd-display">{list.title}</h3><Keys keys={list.keys} /></section>)}
    <section className="is-wide"><h3 className="dd-display">Any time</h3><Keys keys={[ALWAYS[0], [['P', 'Esc'], 'Pause'], [['K'], 'Controls on screen']]} /></section>
  </div>
)

const FILES = ['/credits.txt', '/credits-cars.txt', '/credits-people.txt', '/credits-aircraft.txt', '/credits-helicopter.txt', '/credits-police.txt', '/credits-traffic.txt', '/credits-jets.txt', '/credits-airliner.txt']
function Credits() {
  const [files, setFiles] = useState(null)
  useEffect(() => {
    const stop = new AbortController()
    // Some servers answer a missing file with the page itself. Leave those out.
    Promise.all(FILES.map(url => fetch(url, { signal: stop.signal }).then(r => r.ok ? r.text() : '').then(text => /^\s*</.test(text) ? '' : text.trim()).catch(() => '')))
      .then(texts => { if (!stop.signal.aborted) setFiles(texts.filter(Boolean)) })
    return () => stop.abort()
  }, [])
  if (!files) return <p className="dd-note" role="status">Loading credits</p>
  if (!files.length) return <p className="dd-note">The credits files could not be loaded.</p>
  return (
    <div className="dd-credits" tabIndex={0} role="region" aria-label="Credits text">
      {files.map(text => {
        const [title, ...lines] = text.split(/\r?\n/)
        return <section key={title}><h3>{title}</h3>{lines.map((line, i) => <p key={i}>{linkify(line).map((part, k) => part.href ? <a key={k} href={part.href} target="_blank" rel="noreferrer">{part.text}</a> : part.text)}</p>)}</section>
      })}
    </div>
  )
}

const SECTIONS = { garage: ['Garage', Garage], settings: ['Settings', Settings], controls: ['Controls', Controls], security: ['Security', Security], credits: ['Credits', Credits] }

/** Pause menu, and the same pages behind the title screen. */
export default function Menu({ paused, section, onSection, onClose, onMap, onHome, keysRef, ...page }) {
  const rootRef = useRef(null), paneRef = useRef(null)
  const { game } = useGame()
  const hasSecurity = useHud(hud => !!hud.desk) && typeof game.setDesk === 'function'
  const items = paused
    ? [['resume', 'Resume', onClose], ['map', 'Map', onMap], 'garage', 'settings', 'controls', ...(hasSecurity ? ['security'] : []), ['home', 'Go home', onHome], 'credits']
    : ['garage', 'settings', 'controls', 'credits', ['back', 'Back', onClose]]
  const [title, Page] = SECTIONS[section] || []
  useEffect(() => {
    const active = rootRef.current.querySelector('.dd-nav [aria-current="page"]') || rootRef.current.querySelector('.dd-nav button')
    active.focus({ preventScroll: true })
  }, [])

  useOverlayKeys(keysRef, event => {
    const { key } = event, focused = document.activeElement, inPane = !!paneRef.current?.contains(focused), range = focused?.type === 'range'
    const navs = [...rootRef.current.querySelectorAll('.dd-nav button')], controls = [...paneRef.current?.querySelectorAll('button, input, a, [tabindex="0"]') || []]
    const current = navs.find(button => button.getAttribute('aria-current')) || navs[0], list = inPane ? controls : navs, at = list.indexOf(focused)
    const go = element => { if (element) { event.preventDefault(); element.focus() } }
    if (key === 'Escape') { event.preventDefault(); if (inPane) go(current); else onClose() }
    else if (paused && !event.repeat && event.code === 'KeyP') { event.preventDefault(); onClose() }
    else if (paused && !event.repeat && event.code === 'KeyM') { event.preventDefault(); onMap() }
    else if (key === 'ArrowDown') go(at < 0 ? list[0] : list[at + 1] || (inPane ? null : list[0]))
    else if (key === 'ArrowUp') go(at > 0 ? list[at - 1] : inPane ? null : list.at(-1))
    else if (key === 'ArrowRight' && !range) go(inPane ? list[at + 1] : controls[0])
    else if (key === 'ArrowLeft' && !range && inPane) go(at > 0 ? list[at - 1] : current)
    else if (key === 'Tab') {
      const all = [...navs, ...controls], edge = event.shiftKey ? all[0] : all.at(-1)
      if (focused === edge || !all.includes(focused)) go(event.shiftKey ? all.at(-1) : all[0])
    }
  })
  return (
    <section ref={rootRef} className={`dd-menu ${section ? 'has-pane' : ''}`} role="dialog" aria-modal="true" aria-label={paused ? 'Paused' : 'Menu'}>
      <nav className="dd-nav" aria-label={paused ? 'Pause menu' : 'Menu'}>
        <p className="dd-mark" aria-hidden="true">D<i>/</i>D</p>
        <ul>
          {items.map(item => {
            const [id, label, action] = typeof item === 'string' ? [item, SECTIONS[item][0], () => onSection(item)] : item
            return <li key={id}><button className="dd-display" aria-current={section === id ? 'page' : undefined} onClick={event => { event.currentTarget.focus(); action() }}>{label}</button></li>
          })}
        </ul>
      </nav>
      {Page && <div ref={paneRef} className="dd-pane" key={section}><h2 className="dd-display">{title}</h2><Page {...page} /></div>}
    </section>
  )
}
