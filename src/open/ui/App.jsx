import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createWorldMap } from '../core/worldMap.js'
import { createFeed, createStore, GameContext, IDLE_HUD, readSettings, writeSettings } from './store.js'
import { createPainter } from './mapPaint.js'
import { createRouter } from './mapView.js'
import Hud from './Hud.jsx'
import Icon from './Icon.jsx'
import FullMap from './FullMap.jsx'
import Menu from './Menu.jsx'
import Desk from './Desk.jsx'
import Command, { Occasion } from './Command.jsx'
import './ui.css'

const loadGame = async (...args) => (await import('../game.js')).createOpenWorld(...args)
const idle = task => window.requestIdleCallback ? requestIdleCallback(task, { timeout: 1500 }) : setTimeout(task, 200)
const REDUCED = '(prefers-reduced-motion: reduce)'
const watchMotion = listener => { const query = matchMedia(REDUCED); query.addEventListener('change', listener); return () => query.removeEventListener('change', listener) }

function Loading({ progress, done, error }) {
  const { fraction, label } = useSyncExternalStore(progress.subscribe, progress.get), value = Math.round(Math.min(1, Math.max(0, fraction || 0)) * 100)
  return (
    <section className={`dd-loading ${done ? 'is-done' : ''}`} aria-hidden={done}>
      <div className="dd-loading-text">
        <p className="dd-mark" aria-hidden="true">F<i>/</i>A</p>
        {error
          ? <div role="alert"><h1 className="dd-display">It did not start</h1><p>{error}</p><button className="dd-start dd-display" onClick={() => location.reload()}><span>Try again</span></button></div>
          : <><h1 className="dd-display">Full <em>Authority</em></h1><p role="status">{label || 'Getting ready'}</p></>}
      </div>
      {!error && <>
        <p className="dd-loading-number dd-display" aria-hidden="true">{value}</p>
        <div className="dd-loading-bar" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><i style={{ '--v': value }} /></div>
      </>}
    </section>
  )
}

function Title({ onStart, onOpen }) {
  const startRef = useRef(null)
  useEffect(() => { startRef.current.focus({ preventScroll: true }) }, [])
  return (
    <section className="dd-title" aria-label="Full Authority">
      <p className="dd-mark" aria-hidden="true">F<i>/</i>A</p>
      <div className="dd-title-main">
        <h1 className="dd-display">Full <em>Authority</em></h1>
        <p>Your country, your cars, your planes.<br />And the enemy is watching.</p>
        <button ref={startRef} className="dd-start dd-display" onClick={onStart}><span>Start</span></button>
        <div className="dd-title-links">
          <button className="dd-link" onClick={() => onOpen('garage')}>Garage</button>
          <button className="dd-link" onClick={() => onOpen('settings')}>Settings</button>
          <button className="dd-link" onClick={() => onOpen('controls')}>Controls</button>
          <button className="dd-link" onClick={() => onOpen('credits')}>Credits</button>
        </div>
      </div>
    </section>
  )
}

/** The whole screen, and lying on its side. iPhones allow neither; there the player turns the phone. */
async function sideways() {
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape') } catch { /* Not every browser lets a page do this. */ }
}

/** createGame and touch are only for the demo page; the real game loads itself and touch is detected. */
export default function App({ createGame = loadGame, touch: forceTouch }) {
  const canvasRef = useRef(null), keysRef = useRef(null), overlayRef = useRef(null)
  const deskEvent = useRef(null), deskOpener = useRef(null)
  const [hud] = useState(() => createStore(IDLE_HUD)), [feed] = useState(createFeed), [progress] = useState(() => createStore({ fraction: 0, label: '' }))
  const [phase, setPhase] = useState('loading'), [game, setGame] = useState(null), [world, setWorld] = useState(null), [error, setError] = useState('')
  const [panel, setPanel] = useState(null) // null, 'map' or a menu page.
  const [deskOpen, setDeskOpen] = useState(false)
  const commandOpen = useSyncExternalStore(hud.subscribe, () => !!hud.get().government?.panel), covered = useSyncExternalStore(hud.subscribe, () => !!hud.get().government?.cover)
  const [loaderGone, setLoaderGone] = useState(false), [upright, setUpright] = useState(false)
  const [settings, setSettings] = useState(() => ({ volume: .8, muted: false, paints: {}, ...readSettings() }))
  const [coarse, setCoarse] = useState(() => matchMedia('(pointer: coarse)').matches), touch = forceTouch ?? coarse
  const reducedMotion = useSyncExternalStore(watchMotion, () => matchMedia(REDUCED).matches)

  useEffect(() => {
    let disposed = false, instance
    const canvas = canvasRef.current
    // The wait lets React's development double mount cancel the first try before it touches the canvas.
    Promise.resolve().then(async () => {
      if (disposed) return
      const saved = readSettings()
      instance = await createGame(canvas, {
        onProgress(fraction, label) { if (!disposed) progress.set({ fraction, label }) },
        onPhase(value) {
          if (disposed) return
          setPhase(value)
          if (value !== 'playing') setDeskOpen(false)
          if (value === 'playing') { setPanel(null); document.activeElement?.blur() }
        },
        onHud(value) { if (!disposed) hud.set(value) },
        onEvent(event) {
          if (disposed) return
          if (event.type === 'desk') deskEvent.current?.()
          else if (event.type === 'panel') { if (document.pointerLockElement) document.exitPointerLock?.() }
          else feed.push(event)
        },
      })
      if (disposed) { instance.destroy(); return }
      instance.setVolume(saved.volume ?? .8); instance.setMuted(!!saved.muted)
      if (saved.quality) instance.setQuality(saved.quality)
      if (saved.film) instance.setFilm?.(saved.film)
      if (saved.weather) instance.setWeather?.(saved.weather)
      if (saved.threat) instance.setThreat?.(saved.threat)
      for (const [id, color] of Object.entries(saved.paints || {})) if (instance.cars.some(car => car.id === id)) instance.setPaint(id, color)
      setGame(instance)
      setPhase(value => value === 'loading' ? 'ready' : value)
      setTimeout(() => { if (!disposed) setLoaderGone(true) }, 900)
      idle(() => {
        if (disposed) return
        const map = instance.map || createWorldMap(), painter = createPainter(map)
        painter.prepare()
        setWorld({ painter, route: createRouter(map) })
      })
    }).catch(reason => { console.error(reason); if (!disposed) setError(reason?.message || 'The graphics engine is not available.') })
    return () => { disposed = true; instance?.destroy() }
  }, [createGame, feed, hud, progress])

  function change(patch) {
    setSettings(previous => ({ ...previous, ...patch })); writeSettings(patch)
    if ('quality' in patch) game.setQuality(patch.quality)
    if ('film' in patch) game.setFilm(patch.film)
    if ('weather' in patch) game.setWeather(patch.weather)
    if ('threat' in patch) game.setThreat(patch.threat)
    if ('volume' in patch) game.setVolume(patch.volume)
    if ('muted' in patch) game.setMuted(patch.muted)
  }
  function paint(id, color) {
    const paints = { ...settings.paints, [id]: color }
    setSettings(previous => ({ ...previous, paints })); writeSettings({ paints }); game.setPaint(id, color)
  }
  const openMap = () => {
    if (!world) return
    document.exitPointerLock?.(); setPanel('map')
    if (phase === 'playing') game.pause()
  }
  const resume = () => { if (touch) sideways(); setPanel(null); game.resume() }
  const start = () => { if (touch) sideways(); setPanel(null); game.start() }

  const closeDesk = () => setDeskOpen(false)
  const openDesk = () => {
    if (phase !== 'playing' || deskOpen) return
    const { mode, escort, desk, auto, landing } = hud.get()
    if (mode === 'car' && auto?.on && !escort?.on) { game.autoDrive?.(null); return }
    const canRide = mode === 'car' && (escort || desk || auto) && game.getPlaces && game.autoDrive
    const canAdjust = (mode === 'car' || mode === 'foot') && desk && game.setDesk
    if (!landing?.can && !canRide && !canAdjust) return
    deskOpener.current = document.activeElement
    if (document.pointerLockElement) document.exitPointerLock?.()
    setDeskOpen(true)
  }
  useLayoutEffect(() => { deskEvent.current = openDesk })
  useLayoutEffect(() => {
    if (deskOpen || !deskOpener.current) return
    if (phase === 'playing') deskOpener.current.focus({ preventScroll: true })
    deskOpener.current = null
  }, [deskOpen, phase])

  useLayoutEffect(() => {
    keysRef.current = event => {
      if (deskOpen || commandOpen && phase === 'playing') { overlayRef.current?.(event); event.stopImmediatePropagation(); return }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      // While a menu is open the game must not see any key: Esc would close two levels at once.
      if (overlayRef.current) { overlayRef.current(event); event.stopImmediatePropagation(); return }
      if (phase !== 'playing') return
      if ((event.code === 'Enter' || event.code === 'Space') && event.target?.closest?.('.dd-services button')) {
        event.stopImmediatePropagation()
        return
      }
      if (!event.repeat && /^(Key[AD]|Arrow(Left|Right))$/.test(event.code)) {
        const { mode, auto } = hud.get()
        if (mode === 'car' && auto?.on) game.autoDrive?.(null)
      }
      if (/^(Key|Arrow|Space)/.test(event.code)) setCoarse(false) // A keyboard is in use, so put the touch buttons away.
      if (event.code === 'KeyM' && !event.repeat) { event.preventDefault(); event.stopImmediatePropagation(); openMap() }
    }
  })
  useEffect(() => {
    // Capture, and added before the game exists, so this always runs before the game's own listener.
    const onKey = event => keysRef.current(event), onPointer = event => { if (event.pointerType === 'touch') setCoarse(true) }
    window.addEventListener('keydown', onKey, true); window.addEventListener('pointerdown', onPointer, true)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onPointer, true) }
  }, [])

  const context = useMemo(() => ({ hud, feed, game, world, touch, reducedMotion }), [hud, feed, game, world, touch, reducedMotion])
  const mapOpen = panel === 'map' && phase === 'paused' && world
  const page = { settings, onChange: change, onPaint: paint, keysRef: overlayRef }
  return (
    <GameContext value={context}>
      <main className={`dd is-${phase} ${touch ? 'is-touch' : ''}`}>
        <canvas ref={canvasRef} className="dd-view" aria-label="The game world" />
        {game && (phase === 'playing' || phase === 'paused') && <div inert={phase === 'paused' || deskOpen || commandOpen} hidden={commandOpen && phase === 'playing'} className={phase === 'paused' ? 'is-dimmed' : ''}><Hud onPause={() => game.pause()} onMap={openMap} onDesk={openDesk} deskOpen={deskOpen} /></div>}
        {game && <div className={`dd-cover ${covered && phase === 'playing' ? 'is-on' : ''}`} />}
        {phase === 'playing' && touch && !upright && <div className="dd-turn" role="status"><Icon name="phone" size="5em" /><p className="dd-display">Turn your phone sideways</p><button type="button" className="dd-link" onClick={() => setUpright(true)}>Play like this</button></div>}
        {phase === 'playing' && <Occasion />}
        {phase === 'playing' && commandOpen && <Command keysRef={overlayRef} />}
        {phase === 'playing' && deskOpen && <Desk onClose={closeDesk} keysRef={overlayRef} />}
        {game && phase === 'ready' && !panel && <Title onStart={start} onOpen={setPanel} />}
        {game && phase === 'ready' && panel && <Menu section={panel} onSection={setPanel} onClose={() => setPanel(null)} {...page} />}
        {phase === 'paused' && !mapOpen && <Menu paused section={panel === 'map' ? null : panel} onSection={setPanel} onClose={resume} onMap={openMap} onHome={() => { game.goHome(); resume() }} {...page} />}
        {mapOpen && <FullMap onClose={resume} keysRef={overlayRef} />}
        {!loaderGone && <Loading progress={progress} done={!!game} error={error} />}
      </main>
    </GameContext>
  )
}
