import { useEffect, useMemo, useRef, useState } from 'react'
import { clamp } from '../core/noise.js'
import { useGame, useOverlayKeys } from './store.js'
import { around, groupMarkers, keepInside, placeBox, project, unproject, zoomAt } from './mapView.js'
import { formatDistance } from './format.js'
import Icon from './Icon.jsx'

const DISPLAY = "Impact, Haettenschweiler, 'Roboto Condensed', 'Arial Narrow', sans-serif"
const TEXT = "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', Arial, sans-serif"
const MAX = 3
const RADIUS = 13 // Badge radius, also how close a click must be to hit one.

/** Name along a road, drawn where the road is straightest near its middle. */
function roadLabels({ map, places }) {
  return map.roads.filter(road => road.length > 700 && places.every(place => place.name !== road.name)).map(road => {
    let best = null
    for (let k = .12; k < .9; k += .04) {
      const p = map.roadPose(road, road.length * k), a = map.roadPose(road, road.length * k - 90), b = map.roadPose(road, road.length * k + 90)
      const bend = Math.abs(Math.sin(a.heading - p.heading)) + Math.abs(Math.sin(b.heading - p.heading))
      if (!best || bend < best.bend) best = { bend, x: p.x, z: p.z, angle: p.heading - Math.PI / 2 }
    }
    if (Math.cos(best.angle) < 0) best.angle += Math.PI
    return { ...best, name: road.name, width: road.halfWidth }
  })
}

export default function FullMap({ onClose, keysRef }) {
  const { game, world, touch } = useGame()
  const rootRef = useRef(null), canvasRef = useRef(null), api = useRef(null)
  // The game is paused behind the map, so one reading is enough until a waypoint changes.
  const [state, setState] = useState(() => game.getMapState())
  const { waypoint } = state
  const labels = useMemo(() => roadLabels(world.painter), [world])
  const way = useMemo(() => {
    if (!waypoint) return null
    const flying = state.mode === 'heli' || state.mode === 'plane', found = flying ? null : world.route(state, waypoint)
    return { length: found?.length ?? Math.hypot(waypoint.x - state.x, waypoint.z - state.z), path: world.painter.routePath(found?.points || [state.x, state.z, waypoint.x, waypoint.z]) }
  }, [state, waypoint, world])

  const setWaypoint = target => {
    if (target) game.setWaypoint(target.x, target.z); else game.setWaypoint(null)
    setState(previous => ({ ...previous, waypoint: target && { x: target.x, z: target.z } }))
  }
  const act = useRef(null)
  useEffect(() => { act.current = { setWaypoint, state, way, labels } })

  // View, input and drawing live outside React: panning must not re-render anything.
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas.getContext('2d'), { painter } = world, { half } = painter.map
    const view = { x: 0, z: 0, px: 0, py: 0, scale: 0, turn: 0 }, p = {}
    let frame = 0, w = 0, h = 0, dpr = 1, min = .1, left = 0, bottom = 0, reserved = [], zoom = 1
    const redraw = () => { frame ||= requestAnimationFrame(draw) }
    function text(value, x, y, font, color, spacing) {
      ctx.font = font; ctx.letterSpacing = spacing; ctx.lineJoin = 'round'
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,19,22,.85)'; ctx.strokeText(value, x, y); ctx.fillStyle = color; ctx.fillText(value, x, y)
    }
    function draw() {
      frame = 0
      const now = act.current, small = w < 700
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0d1517'; ctx.fillRect(0, 0, canvas.width, canvas.height)
      painter.world(ctx, view, dpr, { route: now.way?.path, line: small ? .85 : 1.15, fade: '#0d1517' })
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      // Everything takes its room in order of importance: place badges, vehicles, place names, road names.
      // The buttons and the player come first, so no name ends up under them.
      const me = project(view, now.state.x, now.state.z), taken = [...reserved, { ...me, w: 24, h: 24 }], shown = []
      for (const place of painter.places) {
        const q = project(view, place.x, place.z)
        if (shown.every(other => Math.hypot(other.x - q.x, other.y - q.y) >= RADIUS * 2)) { shown.push({ ...q, place }); taken.push({ ...q, w: RADIUS * 2, h: RADIUS * 2 }) }
      }
      const cars = groupMarkers((now.state.vehicles || []).map(item => ({ ...project(view, item.x, item.z), kind: item.kind })), 26)
      for (const group of cars) {
        const width = painter.pillWidth(group.items, 22), spots = [{ x: group.x, y: group.y, w: width, h: 22 }, ...around(group.x, group.y, 14, width, 22).reverse(), ...around(group.x, group.y, 34, width, 22).reverse()]
        const spot = placeBox(taken, spots) || spots[0]
        painter.pill(ctx, group.items, spot.x, spot.y, 22)
      }
      const size = small ? 16 : 21
      const strips = painter.runways.map(strip => ({ ...project(view, strip.x, strip.z), w: Math.max(9, strip.w * view.scale), h: Math.max(9, strip.h * view.scale) }))
      for (const { x, y, place } of shown) {
        painter.badge(ctx, place.icon, x, y, RADIUS)
        const label = place.name.toUpperCase()
        ctx.font = `400 ${size}px ${DISPLAY}`; ctx.letterSpacing = '.6px'
        const spots = around(x, y, RADIUS + 4, ctx.measureText(label).width + 8, size).filter(s => s.x - s.w / 2 > left && s.x + s.w / 2 < w && s.y + s.h / 2 < h - bottom), clear = placeBox([...taken, ...strips], spots), spot = clear || placeBox(taken, spots)
        if (!spot) continue
        if (clear) taken.push(clear)
        ctx.save(); ctx.translate(spot.x, spot.y); ctx.transform(1, 0, -.09, 1, 0, 0)
        text(label, 0, 0, `400 ${size}px ${DISPLAY}`, '#f3f5ee', '.6px')
        ctx.restore()
      }
      if (view.scale > .2) for (const label of now.labels) {
        project(view, label.x, label.z, p)
        const wide = label.name.length * 7.5, flat = Math.abs(Math.cos(label.angle)), steep = Math.abs(Math.sin(label.angle))
        if (!placeBox(taken, [{ x: p.x, y: p.y, w: wide * flat + 24, h: wide * steep + 24 }])) continue
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(label.angle)
        text(label.name, 0, -Math.max(5, label.width * view.scale) - 11, `600 13px ${TEXT}`, '#b9c4bb', '.5px')
        ctx.restore()
      }
      for (const unit of now.state.police || []) { project(view, unit.x, unit.z, p); painter.police(ctx, p.x, p.y, 6, 0, true) }
      if (now.state.waypoint) { project(view, now.state.waypoint.x, now.state.waypoint.z, p); painter.waypoint(ctx, p.x, p.y, 11) }
      project(view, now.state.x, now.state.z, p); painter.arrow(ctx, p.x, p.y, 14, now.state.heading)
    }
    function resize() {
      const style = getComputedStyle(canvas), first = !w
      // On big screens the whole drawing is magnified, so icons and names grow with the rest of the interface.
      zoom = Math.max(1, parseFloat(style.fontSize) / 16)
      w = canvas.clientWidth / zoom; h = canvas.clientHeight / zoom; dpr = Math.min(2, devicePixelRatio || 1) * zoom
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      // The panel covers part of the canvas, so centre the map in what is left.
      left = parseFloat(style.getPropertyValue('--panel-left')) / 100 * w || 0; bottom = parseFloat(style.getPropertyValue('--panel-bottom')) / 100 * h || 0
      view.px = (w + left) / 2; view.py = (h - bottom) / 2
      min = Math.min(w - left, h - bottom) / 4250
      const frameBox = canvas.getBoundingClientRect()
      reserved = [...rootRef.current.querySelectorAll('.dd-close, .dd-map-tools button')].map(button => {
        const box = button.getBoundingClientRect()
        return { x: (box.x + box.width / 2 - frameBox.x) / zoom, y: (box.y + box.height / 2 - frameBox.y) / zoom, w: box.width / zoom + 8, h: box.height / zoom + 8 }
      })
      if (first) { view.x = 0; view.z = -20; view.scale = min * 1.1 }
      view.scale = clamp(view.scale, min, MAX)
      redraw()
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize()

    const pointers = new Map()
    let moved = 0, pinch = 0
    const spread = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    function down(event) {
      canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId, { x: event.offsetX / zoom, y: event.offsetY / zoom })
      if (pointers.size === 1) moved = 0; else { moved = 99; pinch = spread().d }
    }
    function move(event) {
      const last = pointers.get(event.pointerId)
      if (!last) return
      const dx = event.offsetX / zoom - last.x, dy = event.offsetY / zoom - last.y, count = pointers.size
      last.x = event.offsetX / zoom; last.y = event.offsetY / zoom; moved += Math.abs(dx) + Math.abs(dy)
      if (moved < 5) return
      view.x -= dx / view.scale / count; view.z -= dy / view.scale / count
      if (count === 2) { const now = spread(); zoomAt(view, now.x, now.y, now.d / (pinch || now.d), min, MAX); pinch = now.d }
      keepInside(view, half); canvas.classList.add('is-panning'); redraw()
    }
    function up(event) {
      if (!pointers.delete(event.pointerId)) return
      canvas.classList.remove('is-panning')
      if (event.type !== 'pointerup' || moved >= 5) return
      const now = act.current, mark = now.state.waypoint, hit = (x, z, r) => { project(view, x, z, p); return Math.hypot(p.x - event.offsetX / zoom, p.y - event.offsetY / zoom) < r }
      if (mark && hit(mark.x, mark.z, 18)) { now.setWaypoint(null); return }
      const place = painter.places.find(item => hit(item.x, item.z, RADIUS + 6)), at = place || unproject(view, event.offsetX / zoom, event.offsetY / zoom)
      if (Math.abs(at.x) < half && Math.abs(at.z) < half) now.setWaypoint({ x: at.x, z: at.z })
    }
    function wheel(event) {
      event.preventDefault()
      zoomAt(view, event.offsetX / zoom, event.offsetY / zoom, Math.exp(-clamp(event.deltaY, -240, 240) * .0016), min, MAX); keepInside(view, half); redraw()
    }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, up)
    canvas.addEventListener('wheel', wheel, { passive: false })
    api.current = {
      redraw,
      zoom(factor) { zoomAt(view, view.px, view.py, factor, min, MAX); keepInside(view, half); redraw() },
      pan(dx, dy) { view.x += dx * 90 / view.scale; view.z += dy * 90 / view.scale; keepInside(view, half); redraw() },
      goTo(x, z, scale) { view.x = x; view.z = z; view.scale = clamp(Math.max(view.scale, scale || 0), min, MAX); keepInside(view, half); redraw() },
    }
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [world])
  useEffect(() => { api.current.redraw() }, [state, way])
  useEffect(() => { rootRef.current.focus({ preventScroll: true }) }, [])

  useOverlayKeys(keysRef, event => {
    if (event.repeat && !event.key.startsWith('Arrow')) return
    if (['KeyM', 'KeyP', 'Escape'].includes(event.code)) { event.preventDefault(); onClose(); return }
    const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (event.key === 'Tab') {
      const all = [...rootRef.current.querySelectorAll('button')], edge = event.shiftKey ? all[0] : all.at(-1)
      if (document.activeElement === edge) { event.preventDefault(); (event.shiftKey ? all.at(-1) : all[0]).focus() }
    } else if (pan) { event.preventDefault(); api.current.pan(...pan) }
    else if (event.key === '+' || event.key === '=') api.current.zoom(1.4)
    else if (event.key === '-') api.current.zoom(1 / 1.4)
  })
  const away = item => formatDistance(Math.hypot(item.x - state.x, item.z - state.z))
  const same = item => waypoint && Math.hypot(item.x - waypoint.x, item.z - waypoint.z) < 1
  const choose = item => { if (same(item)) setWaypoint(null); else { setWaypoint(item); api.current.goTo(item.x, item.z) } }
  const row = (item, icon) => (
    <li key={item.id}>
      <button className="dd-place" aria-pressed={!!same(item)} onClick={() => choose(item)}><Icon name={icon} /><span>{item.name}</span><small>{away(item)}</small></button>
    </li>
  )

  return (
    <section ref={rootRef} tabIndex={-1} className="dd-map" role="dialog" aria-modal="true" aria-label="Map">
      <canvas ref={canvasRef} className="dd-map-canvas" role="img" aria-label="Map of the valley. Choose a place from the list to set a waypoint." />
      <div className="dd-map-panel">
        <h2 className="dd-display">Map</h2>
        <p className="dd-map-help">{waypoint ? <><b>Waypoint {formatDistance(way.length)}</b><button className="dd-link" onClick={() => setWaypoint(null)}>Clear</button></> : `${touch ? 'Tap' : 'Click'} the map or pick a place to set a waypoint.`}</p>
        <div className="dd-map-lists">
          <h3>Places</h3>
          <ul>{world.painter.places.map(place => row(place, place.icon))}</ul>
          <h3>Your vehicles</h3>
          <ul>{(state.vehicles || []).map(item => row(item, item.kind))}</ul>
        </div>
      </div>
      <div className="dd-map-tools">
        <button className="dd-round" onClick={() => api.current.zoom(1.5)} aria-label="Zoom in"><Icon name="plus" /></button>
        <button className="dd-round" onClick={() => api.current.zoom(1 / 1.5)} aria-label="Zoom out"><Icon name="minus" /></button>
        <button className="dd-round" onClick={() => api.current.goTo(state.x, state.z, .5)} aria-label="Show where I am"><Icon name="target" /></button>
      </div>
      <button className="dd-close" onClick={onClose}><Icon name="close" />{!touch && <kbd>M</kbd>}<span>Close</span></button>
    </section>
  )
}
