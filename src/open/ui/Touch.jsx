import { useEffect, useRef } from 'react'
import { clamp } from '../core/noise.js'
import { useGame, useHud } from './store.js'
import { BUTTONS, STICKS, TOUCH_NAMES } from './controls.js'
import Icon from './Icon.jsx'

export function HoldButton({ name, className = '', label, children }) {
  const { game, hud } = useGame()
  function set(event, held) {
    event.preventDefault()
    if (held) event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.classList.toggle('is-held', held); if (held) navigator.vibrate?.(8)
    if (held && (name === 'left' || name === 'right')) {
      const { mode, auto } = hud.get()
      if (mode === 'car' && auto?.on) game.autoDrive?.(null)
    }
    game.setControl(name, held ? 1 : 0)
  }
  return (
    <button type="button" tabIndex={-1} className={`dd-touch ${className}`} aria-label={label} onContextMenu={event => event.preventDefault()}
      onPointerDown={event => set(event, true)} onPointerUp={event => set(event, false)} onPointerCancel={event => set(event, false)}>
      {children || label}
    </button>
  )
}

/** The stick comes to wherever the thumb lands on the left side, and goes home again when it is let go. */
function Stick({ map }) {
  const { game } = useGame(), baseRef = useRef(null), knobRef = useRef(null), sent = useRef({}), middle = useRef({ x: 0, y: 0, r: 1 })
  function send(x, y, run = 0) {
    const values = { [map.left]: Math.max(0, -x), [map.right]: Math.max(0, x), [map.up]: Math.max(0, -y), [map.down]: Math.max(0, y), ...(map.run && { run }) }
    for (const name in values) if (sent.current[name] !== values[name]) { sent.current[name] = values[name]; game.setControl(name, values[name]) }
  }
  function down(event) {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId)
    const zone = event.currentTarget.getBoundingClientRect(), base = baseRef.current; base.style.translate = ''
    const home = base.getBoundingClientRect(), r = home.width / 2, x = clamp(event.clientX, zone.left + r * .9, zone.right - r), y = clamp(event.clientY, zone.top + r, zone.bottom - r * .9)
    base.style.translate = `${x - home.left - r}px ${y - home.top - r}px`; base.classList.add('is-on'); middle.current = { x, y, r: r * .78 }; move(event)
  }
  function move(event) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const { x: cx, y: cy, r } = middle.current; let x = (event.clientX - cx) / r, y = (event.clientY - cy) / r
    const far = Math.hypot(x, y), size = Math.min(1, far); if (far > 1) { x /= far; y /= far }
    knobRef.current.style.translate = `${x * r * .72}px ${y * r * .72}px`
    // Nothing near the middle, and a push straight up is not also a little turn.
    const force = clamp((size - .14) / .74, 0, 1) / (size || 1), straight = v => Math.abs(v) < .16 ? 0 : v, round = v => Math.round(v * 25) / 25
    send(round(straight(x) * force), round(straight(y) * force), Number(far > .96))
  }
  function release() { knobRef.current.style.translate = baseRef.current.style.translate = ''; baseRef.current.classList.remove('is-on'); send(0, 0) }
  return (
    <div className="dd-stick-zone" role="img" aria-label={map.label} onContextMenu={event => event.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
      <div className="dd-stick" ref={baseRef}><i ref={knobRef} /></div>
    </div>
  )
}

export default function Touch({ onPause, onMap }) {
  const { game } = useGame(), mode = useHud(hud => hud.mode)
  // Nothing may stay pressed when the layout changes under a finger.
  useEffect(() => () => {
    for (const name of TOUCH_NAMES) game.setControl(name, 0)
  }, [game, mode])
  return (
    <div className="dd-touches" key={mode}>
      <div className="dd-touch-top">
        <button type="button" className="dd-round" onClick={onPause} aria-label="Pause"><Icon name="pause" /></button>
        <button type="button" className="dd-round" onClick={onMap} aria-label="Map"><Icon name="map" /></button>
        {mode !== 'foot' && <HoldButton name="camera" label="Change camera" className="dd-round"><Icon name="camera" /></HoldButton>}
        {mode !== 'foot' && <HoldButton name="use" label="Get out" className="dd-round"><Icon name="exit" /></HoldButton>}
      </div>
      {STICKS[mode] && <Stick map={STICKS[mode]} />}
      <div className="dd-touch-left">
        {!STICKS[mode] && <>
          <HoldButton name="left" label="Steer left" className="is-steer"><Icon name="left" size="2em" /></HoldButton>
          <HoldButton name="right" label="Steer right" className="is-steer"><Icon name="right" size="2em" /></HoldButton>
        </>}
      </div>
      <div className="dd-touch-right">
        {(BUTTONS[mode] || []).map(([name, label, size, icon]) => <HoldButton key={name} name={name} label={label} className={`is-key ${size && `is-${size}`}`}><Icon name={icon} size="1.7em" /><small>{label}</small></HoldButton>)}
      </div>
    </div>
  )
}
