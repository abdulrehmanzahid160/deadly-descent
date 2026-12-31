import { useEffect, useRef } from 'react'
import { clamp, lerp } from '../core/noise.js'
import { useGame } from './store.js'
import { around, clampToCircle, groupMarkers, placeBox, project } from './mapView.js'
import { formatDistance } from './format.js'

const RANGE = { foot: 105, car: 190, boat: 260, heli: 430, plane: 560 } // Metres from the centre to the rim.
const FONT = "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', Arial, sans-serif"

export default function MiniMap() {
  const { hud, game, world, reducedMotion } = useGame()
  const canvasRef = useRef(null), distanceRef = useRef(null)

  useEffect(() => {
    if (!game || !world) return
    const canvas = canvasRef.current, ctx = canvas.getContext('2d'), { painter, route } = world
    const view = { x: 0, z: 0, px: 0, py: 0, scale: 1, turn: 0 }, p = {}
    let frame, range = RANGE[hud.get().mode] || 190, size = 0, dpr = 1, last = 0, way = null, wayKey = '', wayAt = 0, shown = ''
    const resize = () => {
      // Past its normal size the whole drawing is magnified, so icons grow with the rest of the interface.
      const wide = canvas.clientWidth, zoom = Math.max(1, wide / 208)
      size = wide / zoom; dpr = Math.min(2, devicePixelRatio || 1) * zoom
      canvas.width = canvas.height = Math.max(1, Math.round(size * dpr))
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas); resize()

    function draw(now) {
      frame = requestAnimationFrame(draw)
      const dt = Math.min(.1, (now - last) / 1000), state = game.getMapState(), value = hud.get()
      last = now
      if (!state || !size) return
      const speed = value.car?.speed || value.air?.speed || 0, flying = state.mode === 'heli' || state.mode === 'plane'
      const wanted = (RANGE[state.mode] || 190) * (1 + clamp(speed / 260, 0, 1) * .7)
      range = lerp(range, wanted, 1 - Math.exp(-dt * 2))
      const r = size / 2, ahead = state.mode === 'foot' ? 0 : r * .3 // Sit low when driving, to see further ahead.
      Object.assign(view, { x: state.x, z: state.z, px: r, py: r + ahead, scale: r / range, turn: state.heading })

      // The route is worked out again only when the target or the player has moved enough to matter.
      const target = state.waypoint, key = target ? `${target.x},${target.z},${flying}` : ''
      if (key !== wayKey || (target && now - wayAt > 900)) {
        wayKey = key; wayAt = now
        const found = target && !flying ? route(state, target) : null
        way = target ? { length: found?.length, path: painter.routePath(found?.points || [state.x, state.z, target.x, target.z]) } : null
      }
      const text = target ? formatDistance(way?.length ?? Math.hypot(target.x - state.x, target.z - state.z)) : ''
      if (text !== shown) { shown = text; if (distanceRef.current) { distanceRef.current.textContent = text; distanceRef.current.parentNode.hidden = !text } }

      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.save(); ctx.beginPath(); ctx.arc(r * dpr, r * dpr, r * dpr, 0, Math.PI * 2); ctx.clip()
      ctx.fillStyle = '#121c1e'; ctx.fillRect(0, 0, canvas.width, canvas.height)
      painter.world(ctx, view, dpr, { route: way?.path })
      const rim = r - 11, badge = clamp(r * .1, 8.5, 12)
      // Home always shows, on the rim when it is far. Vehicles come next, then other places where there is room.
      const taken = [], near = [], mark = place => painter.badge(ctx, place.icon, p.x, p.y, badge, { color: '#c3ccc5', ring: 'rgba(243,245,238,.3)' })
      const [home, ...others] = painter.places
      project(view, home.x, home.z, p)
      const homeFar = clampToCircle(p, r, r, rim)
      taken.push({ x: p.x, y: p.y, w: badge * 2, h: badge * 2 }); mark(home)
      for (const item of state.vehicles || []) {
        const q = project(view, item.x, item.z)
        if (Math.hypot(q.x - r, q.y - r) < rim + 4) near.push({ ...q, kind: item.kind })
      }
      // Parked vehicles close together share one pill, and it fades when the player stands among them.
      for (const { x, y, items } of groupMarkers(near, badge * 2.4)) {
        const w = painter.pillWidth(items, badge * 2), h = badge * 2, spot = placeBox(taken, [{ x, y, w, h }, ...homeFar ? [] : around(x, y, badge * .8, w, h)], 1)
        if (spot) painter.pill(ctx, items, spot.x, spot.y, h, clamp((Math.hypot(spot.x - view.px, spot.y - view.py) - 10) / 22, .3, 1))
      }
      for (const place of others) {
        project(view, place.x, place.z, p)
        if (Math.hypot(p.x - r, p.y - r) < rim && placeBox(taken, [{ x: p.x, y: p.y, w: badge * 2, h: badge * 2 }], 1)) mark(place)
      }
      for (const unit of state.police || []) {
        project(view, unit.x, unit.z, p); clampToCircle(p, r, r, rim + 3)
        painter.police(ctx, p.x, p.y, 5, now / 1000, reducedMotion)
      }
      for (const jet of state.enemies || []) {
        project(view, jet.x, jet.z, p); clampToCircle(p, r, r, rim); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(jet.heading - state.heading)
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fillStyle = '#ff5a4f'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#1a0806'; ctx.stroke(); ctx.restore()
      }
      if (target) { project(view, target.x, target.z, p); clampToCircle(p, r, r, rim); painter.waypoint(ctx, p.x, p.y, 7.5) }
      painter.arrow(ctx, view.px, view.py, clamp(r * .1, 9, 13), 0)
      ctx.restore()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.beginPath(); ctx.arc(r, r, r - 1, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(243,245,238,.34)'; ctx.stroke()
      const nx = r - Math.sin(state.heading) * (r - 9), ny = r - Math.cos(state.heading) * (r - 9)
      ctx.beginPath(); ctx.arc(nx, ny, 8.5, 0, Math.PI * 2); ctx.fillStyle = '#f3f5ee'; ctx.fill()
      ctx.fillStyle = '#0b1316'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', nx, ny + .5)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [hud, game, world, reducedMotion])

  return (
    <>
      <canvas ref={canvasRef} className="dd-mini" role="img" aria-label="Minimap" />
      <p className="dd-waydist" hidden><i aria-hidden="true" /><span ref={distanceRef} /></p>
    </>
  )
}
