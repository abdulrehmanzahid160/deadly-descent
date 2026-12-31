// Draws the world on a 2D canvas. The minimap and the full map share it, so they always agree.
import { HOUSE, HOME_AIRFIELD, AIRPORT, AIR_BASE, CAPITAL, PLACES } from '../core/mapData.js'
import { ICONS } from './icons.js'
import { buildShapes, project, reliefPixels, worldTransform } from './mapView.js'

const INK = '#0b1316', ACID = '#d5ed83'
const NUMBERS = "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', Arial, sans-serif"
const ROAD = {
  highway: { fill: '#f1f3e6', min: 4.6 }, pass: { fill: '#c3ccbf', min: 3 }, road: { fill: '#c3ccbf', min: 3.2 },
  street: { fill: '#9caaa0', min: 2.6 }, drive: { fill: '#7f8f86', min: 2 },
}
const pathOf = (points, closed) => {
  const path = new Path2D()
  for (let i = 0; i < points.length; i += 2) path[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1])
  if (closed) path.closePath()
  return path
}
const box = (path, { x, z, hx, hz }) => path.rect(x - hx, z - hz, hx * 2, hz * 2)

/** Everything that never changes, prepared once. */
export function createPainter(map) {
  const shapes = buildShapes(map), roads = shapes.roads.map(road => ({ ...road, path: pathOf(road.points, road.closed) }))
  const water = [pathOf(shapes.shore, true), pathOf(shapes.sea, true)], paved = new Path2D(), town = new Path2D(), buildings = new Path2D()
  box(town, map.pads.town); box(town, map.pads.amara)
  for (const area of shapes.areas) box(paved, area)
  for (const item of [HOUSE.building, HOUSE.garage, HOME_AIRFIELD.hangar, AIRPORT.terminal, ...AIRPORT.hangars, CAPITAL.house, AIR_BASE.factory, AIR_BASE.command, ...AIR_BASE.hangars.map(h => ({ ...h, hx: h.deep, hz: h.half }))]) box(buildings, item)
  const runways = [HOME_AIRFIELD.runway, AIRPORT.runway, CAPITAL.runway, AIR_BASE.runway].map(({ x, z, length, width, heading }) => {
    const dx = Math.sin(heading) * length / 2, dz = -Math.cos(heading) * length / 2, path = new Path2D()
    path.moveTo(x - dx, z - dz); path.lineTo(x + dx, z + dz)
    return { path, width, x, z, w: Math.abs(dx) * 2 + width, h: Math.abs(dz) * 2 + width }
  })
  const icons = Object.fromEntries(Object.entries(ICONS).map(([name, icon]) => [name, { path: new Path2D(icon.d), line: icon.line }]))
  let relief = null
  const RELIEF = 1024
  function getRelief() {
    if (relief) return relief
    relief = document.createElement('canvas'); relief.width = relief.height = RELIEF
    relief.getContext('2d').putImageData(new ImageData(reliefPixels(map, RELIEF), RELIEF, RELIEF), 0, 0)
    return relief
  }

  /** Terrain, water, roads and the route. Leaves the context in screen pixels. */
  function world(ctx, view, dpr, { route, line = 1, fade } = {}) {
    ctx.setTransform(...worldTransform(view, dpr))
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(getRelief(), -map.half, -map.half, map.size, map.size)
    const px = 1 / view.scale
    // The full map melts into the background instead of ending in a hard edge.
    if (fade) for (const [x, z] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const edge = map.half + 2 * px, inner = edge - 330, wash = ctx.createLinearGradient(x * inner, z * inner, x * edge, z * edge)
      wash.addColorStop(0, `${fade}00`); wash.addColorStop(1, fade); ctx.fillStyle = wash
      ctx.fillRect(x > 0 ? inner : -edge, z > 0 ? inner : -edge, x ? edge - inner : edge * 2, z ? edge - inner : edge * 2)
    }
    ctx.fillStyle = '#1d4a59'; ctx.lineWidth = 1.5 * px; ctx.strokeStyle = '#4d8c9b'
    for (const shore of water) { ctx.fill(shore); ctx.stroke(shore) }
    ctx.fillStyle = 'rgba(214, 226, 216, .11)'; ctx.fill(town)
    ctx.fillStyle = '#56645d'; ctx.fill(paved)
    // Runways keep a readable width when zoomed out.
    ctx.lineCap = 'butt'
    for (const { path, width } of runways) {
      const wide = Math.max(width, 7 * line * px)
      ctx.strokeStyle = '#93a399'; ctx.lineWidth = wide + 2.4 * px; ctx.stroke(path)
      ctx.strokeStyle = '#2a3532'; ctx.lineWidth = wide; ctx.stroke(path)
      ctx.strokeStyle = '#f1f3e6'; ctx.lineWidth = Math.max(1, 1.3 * px); ctx.setLineDash([8 * px, 7 * px]); ctx.stroke(path); ctx.setLineDash([])
    }
    ctx.lineJoin = ctx.lineCap = 'round'
    const widths = roads.map(road => Math.max(road.width, ROAD[road.type].min * line * px))
    // All the dark edges first, so junctions stay open.
    ctx.strokeStyle = INK
    roads.forEach((road, i) => { ctx.lineWidth = widths[i] + 3 * px; ctx.stroke(road.path) })
    roads.forEach((road, i) => { ctx.strokeStyle = ROAD[road.type].fill; ctx.lineWidth = widths[i]; ctx.stroke(road.path) })
    ctx.fillStyle = '#8b9b91'; ctx.strokeStyle = INK; ctx.lineWidth = px; ctx.fill(buildings); ctx.stroke(buildings)
    if (route) {
      ctx.strokeStyle = INK; ctx.lineWidth = 8 * line * px; ctx.stroke(route)
      ctx.strokeStyle = ACID; ctx.lineWidth = 4.6 * line * px; ctx.stroke(route)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  function glyph(ctx, name, x, y, size, color) {
    const icon = icons[name], k = size / 24
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k)
    if (icon.line) { ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.stroke(icon.path) } else { ctx.fillStyle = color; ctx.fill(icon.path, 'evenodd') }
    ctx.restore()
  }
  /** Icon on a dark disc: vehicles and places. */
  function badge(ctx, name, x, y, r, { color = '#f3f5ee', ring = 'rgba(243,245,238,.55)', fill = INK } = {}) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill()
    ctx.lineWidth = 1.4; ctx.strokeStyle = ring; ctx.stroke()
    glyph(ctx, name, x, y, r * 1.35, color)
  }
  /** Vehicles standing together share one pill: an icon for each kind, with a count when there are several. */
  function pillParts(items) {
    return ['car', 'heli', 'plane'].map(kind => ({ kind, count: items.filter(item => item.kind === kind).length })).filter(part => part.count)
  }
  const pillWidth = (items, h) => { const parts = pillParts(items); return items.length === 1 ? h : parts.reduce((w, part) => w + h * (part.count > 1 ? 1.22 : .84), h * .34) }
  function pill(ctx, items, x, y, h, alpha = 1) {
    const parts = pillParts(items), w = pillWidth(items, h)
    ctx.save(); ctx.globalAlpha = alpha
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = '#f3f5ee'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke()
    if (items.length === 1) glyph(ctx, items[0].kind, x, y, h * .7, INK)
    else {
      ctx.font = `700 ${Math.max(11, h * .6)}px ${NUMBERS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK
      let at = x - w / 2 + h * .17
      for (const { kind, count } of parts) {
        glyph(ctx, kind, at + h * .42, y, h * .7, INK); at += h * .84
        if (count > 1) { ctx.fillText(String(count), at + h * .13, y + .5); at += h * .38 }
      }
    }
    ctx.restore()
  }
  /** The player: an arrow that points where they face. `angle` 0 is up. */
  function arrow(ctx, x, y, size, angle, color = ACID) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle)
    ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * .74, size * .8); ctx.lineTo(0, size * .4); ctx.lineTo(-size * .74, size * .8); ctx.closePath()
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = color; ctx.fill()
    ctx.restore()
  }
  /** Red and blue swap twice a second; `still` is for people who prefer reduced motion. */
  function police(ctx, x, y, r, time, still) {
    const red = still || Math.floor(time * 4) % 2
    ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill()
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI / 2, Math.PI * 1.5); ctx.fillStyle = red ? '#ff4b40' : '#ffd9d6'; ctx.fill()
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2); ctx.fillStyle = red ? '#d3e2ff' : '#3f82ff'; ctx.fill()
  }
  function waypoint(ctx, x, y, size) {
    ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x + size, y); ctx.lineTo(x, y + size); ctx.lineTo(x - size, y); ctx.closePath()
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = ACID; ctx.fill()
    ctx.beginPath(); ctx.arc(x, y, size * .3, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill()
  }
  return { map, runways, places: PLACES, prepare: getRelief, world, badge, pill, pillWidth, arrow, police, waypoint, routePath: points => pathOf(points, false), project }
}
