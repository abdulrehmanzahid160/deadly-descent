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
    event.currentTarget.classList.toggle('is-held', held)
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

function Stick({ map }) {
  const { game } = useGame(), knobRef = useRef(null), sent = useRef({})
  function send(x, y) {
    const values = { [map.left]: Math.max(0, -x), [map.right]: Math.max(0, x), [map.up]: Math.max(0, -y), [map.down]: Math.max(0, y) }
    for (const name in values) if (sent.current[name] !== values[name]) { sent.current[name] = values[name]; game.setControl(name, values[name]) }
  }
  function move(event) {
    if (event.type !== 'pointerdown' && !event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.preventDefault()
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId)
    const box = event.currentTarget.getBoundingClientRect(), r = box.width / 2
    let x = (event.clientX - box.left - r) / (r * .72), y = (event.clientY - box.top - r) / (r * .72)
    const length = Math.hypot(x, y)
    if (length > 1) { x /= length; y /= length }
    knobRef.current.style.transform = `translate(${x * r * .55}px, ${y * r * .55}px)`
    const ease = v => Math.abs(v) < .3 ? 0 : +(Math.sign(v) * clamp((Math.abs(v) - .2) / .7, 0, 1)).toFixed(2) // Wide enough that a push up is not also a turn.
    send(ease(x), ease(y))
  }
  function release() { if (knobRef.current) knobRef.current.style.transform = ''; send(0, 0) }
  return (
    <div className="dd-stick" role="img" aria-label={map.label} onContextMenu={event => event.preventDefault()} onPointerDown={move} onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
      <i ref={knobRef} />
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
      <div className="dd-touch-left">
        {STICKS[mode] ? <Stick map={STICKS[mode]} /> : <>
          <HoldButton name="left" label="Steer left" className="is-steer"><Icon name="left" size="2em" /></HoldButton>
          <HoldButton name="right" label="Steer right" className="is-steer"><Icon name="right" size="2em" /></HoldButton>
        </>}
      </div>
      <div className="dd-touch-right">
        {(BUTTONS[mode] || []).map(([name, label, size = '']) => <HoldButton key={name} name={name} label={label} className={size && `is-${size}`} />)}
      </div>
    </div>
  )
}
