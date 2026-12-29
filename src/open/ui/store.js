// The HUD arrives about 12 times a second. It goes into a small store instead of React state,
// so only the parts whose own value changed do any work.
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react'

export function createStore(initial) {
  let value = initial
  const listeners = new Set()
  return {
    get: () => value,
    set(next) { value = next; for (const listener of listeners) listener(next) },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
}
/** Game events go straight to the feed; nothing else re-renders. */
export function createFeed() {
  const listeners = new Set()
  return { push(event) { for (const listener of listeners) listener(event) }, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) } }
}
export const IDLE_HUD = {
  mode: 'foot', place: '', time: '', cash: 0, camera: '', fps: 0, quality: '', prompt: null,
  wanted: { level: 0, status: 'clear', evade: 0, busted: 0 }, car: null, air: null,
}

/** { hud, feed, game, world, touch, reducedMotion } for everything drawn over the game. */
export const GameContext = createContext(null)
export const useGame = () => useContext(GameContext)

/** Re-renders only when the picked value changes. `pick` must return a primitive. */
export function useHud(pick) {
  const { hud } = useGame()
  return useSyncExternalStore(hud.subscribe, () => pick(hud.get()))
}
/** Calls write(element, hud) on every update, outside React. `write` must be stable (module level). */
export function useLive(write) {
  const ref = useRef(null), { hud } = useGame()
  useEffect(() => {
    const run = value => { if (ref.current) write(ref.current, value) }
    run(hud.get())
    return hud.subscribe(run)
  }, [hud, write])
  return ref
}

/** The open menu or map answers every key press. App calls keysRef.current(event) before the game can see it. */
export function useOverlayKeys(keysRef, handler) {
  useEffect(() => { keysRef.current = handler; return () => { keysRef.current = null } })
}

const KEY = 'deadly-descent-open'
export function readSettings() { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
export function writeSettings(patch) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readSettings(), ...patch })) } catch { /* Private browsing. */ }
}
