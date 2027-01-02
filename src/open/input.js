// Keyboard, mouse look and touch, turned into one set of intentions per mode.
const HELD = {
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right', KeyQ: 'q', KeyE: 'e', KeyB: 'brake', KeyH: 'horn',
  ArrowUp: 'arrowUp', ArrowDown: 'arrowDown', ArrowLeft: 'arrowLeft', ArrowRight: 'arrowRight', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift',
}
const PRESSED = { KeyF: 'use', Enter: 'use', KeyC: 'camera', KeyR: 'reset', KeyP: 'pause', Escape: 'pause', KeyG: 'escort', KeyT: 'desk', KeyL: 'land', KeyV: 'seat', KeyX: 'flares', KeyJ: 'plane', KeyN: 'salvo', KeyU: 'ride' }
const TOUCH = { up: 'space', down: 'shift', run: 'shift', jump: 'space', handbrake: 'space', boost: 'shift' }
const inDesk = event => event.target?.closest?.('[data-game-input-block]')

export function createInput(canvas, { onPress, isPlaying }) {
  const held = Object.create(null)
  const look = { x: 0, y: 0, last: 0 }
  let dragging = null
  const typing = event => /^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName)
  function key(event, down) {
    if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return
    const press = PRESSED[event.code], hold = HELD[event.code]
    if (down && (event.repeat || inDesk(event))) return
    if (press) {
      // Enter also activates focused buttons in menus, so it only counts while playing.
      if (down && (event.code !== 'Enter' || isPlaying())) onPress(press)
      return
    }
    if (!hold) return
    if (isPlaying()) event.preventDefault()
    held[hold] = down && isPlaying()
  }
  const down = event => key(event, true), up = event => key(event, false)
  const clear = () => { for (const name in held) held[name] = false }
  function focus(event) {
    if (!inDesk(event)) return
    clear()
    dragging = null
    look.x = look.y = 0
  }
  function turn(dx, dy) { look.x += dx; look.y += dy; look.last = performance.now() }
  function pointerDown(event) {
    if (!isPlaying()) return
    if (event.pointerType === 'mouse') { if (document.pointerLockElement === canvas && !event.button) onPress('fire'); if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}) }
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }
  function pointerMove(event) {
    if (document.pointerLockElement === canvas) { turn(event.movementX * .0024, event.movementY * .0024); return }
    if (!dragging || dragging.id !== event.pointerId) return
    turn((event.clientX - dragging.x) * .005, (event.clientY - dragging.y) * .005)
    dragging.x = event.clientX; dragging.y = event.clientY
  }
  const pointerUp = event => { if (dragging?.id === event.pointerId) dragging = null }
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear); addEventListener('focusin', focus)
  canvas.addEventListener('pointerdown', pointerDown); addEventListener('pointermove', pointerMove)
  addEventListener('pointerup', pointerUp); addEventListener('pointercancel', pointerUp)
  const part = value => Math.min(1, Math.max(0, Number(value) || 0)) // A key is all or nothing, a stick sends part values.
  const axis = (plus, minus) => part(plus) - part(minus)
  return {
    held, look, clear,
    foot: () => ({ forward: axis(held.forward || held.arrowUp, held.back || held.arrowDown), right: axis(held.right || held.arrowRight, held.left || held.arrowLeft), run: !!held.shift, jump: !!held.space }),
    car: () => ({ throttle: part(held.forward || held.arrowUp), brake: part(held.back || held.arrowDown || held.brake), steer: axis(held.right || held.arrowRight, held.left || held.arrowLeft), handbrake: !!held.space, boost: !!held.shift }),
    heli: () => ({ forward: axis(held.forward || held.arrowUp, held.back || held.arrowDown), turn: axis(held.right || held.arrowRight, held.left || held.arrowLeft), strafe: axis(held.e, held.q), lift: axis(held.space, held.shift) }),
    // Arrow down pulls the nose up, like a stick.
    plane: () => ({ throttle: axis(held.forward, held.back), pitch: axis(held.arrowDown, held.arrowUp), roll: axis(held.arrowRight || held.right, held.arrowLeft || held.left), rudder: axis(held.e, held.q), brake: held.brake ? 1 : 0 }),
    setControl(name, value) {
      if (name === 'use' || name === 'camera') { if (value) onPress(name); return }
      held[TOUCH[name] || name] = value > 0 && value < 1 ? value : !!value
    },
    destroy() {
      removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); removeEventListener('focusin', focus)
      canvas.removeEventListener('pointerdown', pointerDown); removeEventListener('pointermove', pointerMove)
      removeEventListener('pointerup', pointerUp); removeEventListener('pointercancel', pointerUp)
      if (document.pointerLockElement === canvas) document.exitPointerLock()
    },
  }
}
