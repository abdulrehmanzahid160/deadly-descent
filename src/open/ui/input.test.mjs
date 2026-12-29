import test from 'node:test'
import assert from 'node:assert/strict'
import { createInput } from '../input.js'

test('escort and desk are one-shot actions, and desk focus releases driving controls', t => {
  const listeners = new Map()
  const previous = { addEventListener: globalThis.addEventListener, removeEventListener: globalThis.removeEventListener, document: globalThis.document }
  globalThis.addEventListener = (type, listener) => listeners.set(type, listener)
  globalThis.removeEventListener = type => listeners.delete(type)
  globalThis.document = {}
  t.after(() => Object.assign(globalThis, previous))

  const actions = []
  const canvas = new EventTarget()
  const input = createInput(canvas, { isPlaying: () => true, onPress: action => actions.push(action) })
  const deskButton = { closest: selector => selector === '[data-game-input-block]' }
  const press = (code, options = {}) => listeners.get('keydown')({ code, preventDefault() {}, ...options })

  press('KeyG')
  press('KeyG', { repeat: true })
  press('KeyT')
  assert.deepEqual(actions, ['escort', 'desk'])

  press('KeyW')
  input.setControl('left', 1)
  assert.equal(input.car().throttle, 1)
  assert.equal(input.car().steer, -1)
  listeners.get('focusin')({ target: deskButton })
  assert.equal(input.car().throttle, 0)
  assert.equal(input.car().steer, 0)

  press('ArrowRight', { target: deskButton })
  press('ArrowRight', { repeat: true })
  assert.equal(input.car().steer, 0)
  press('ArrowRight')
  assert.equal(input.car().steer, 1)
  input.destroy()
  assert.equal(listeners.size, 0)
})
