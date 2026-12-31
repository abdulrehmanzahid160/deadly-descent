// Pure text and number helpers for the interface. No DOM, so they run in Node tests.
import { clamp } from '../core/noise.js'

export const formatCash = value => {
  const n = Math.round(Number(value) || 0)
  return `${n < 0 ? '\u2212' : ''}$${Math.abs(n).toLocaleString('en-US')}`
}
export const formatDistance = metres => {
  if (!Number.isFinite(metres)) return ''
  if (metres < 995) return `${Math.max(0, Math.round(metres / 10) * 10)} m`
  return `${(metres / 1000).toFixed(metres < 9950 ? 1 : 0)} km`
}
/** 18.67 -> '18:40' */
export const formatClock = hours => {
  const minutes = Math.round((((hours % 24) + 24) % 24) * 60) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
/** '18:40' -> 18.67, or null when the text is not a time. */
export const parseClock = text => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text || '')
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + +m[2] / 60 : null
}
export const dayPart = hours => {
  const h = ((hours % 24) + 24) % 24
  return h < 5 ? 'Night' : h < 8 ? 'Dawn' : h < 11.5 ? 'Morning' : h < 14 ? 'Midday' : h < 17.5 ? 'Afternoon' : h < 20.5 ? 'Sunset' : 'Night'
}
export const formatClimb = value => {
  const v = Math.abs(value) < .05 ? 0 : value
  return `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(1)}`
}
export const percent = (value, max = 1) => clamp((Number(value) || 0) / max, 0, 1) * 100

const COMBO_WINDOW = 5000
/** Near misses close together build a multiplier. */
export const nextCombo = (previous, now) => ({ count: previous && now - previous.at <= COMBO_WINDOW ? previous.count + 1 : 1, at: now })

const signed = value => value ? `${value > 0 ? '+' : ''}${formatCash(value)}` : ''
const VEHICLE = { car: 'Your car is wrecked', boat: 'Your boat is wrecked', heli: 'The helicopter is down', plane: 'The plane is down' }

/** Turns a game event into something to show: { slot: 'toast'|'pop'|'banner', tone, title, detail } or null. */
export function describeEvent(event, combo) {
  const amount = event.reward ?? event.cash
  switch (event.type) {
    case 'toast': return event.text ? { slot: 'toast', tone: 'plain', title: event.text, detail: signed(amount) } : null
    case 'nearMiss': return { slot: 'pop', tone: 'good', title: 'Near miss', count: event.combo || combo?.count || 1, detail: signed(event.cash ?? event.reward) }
    case 'wanted': return event.level === 1 ? { slot: 'toast', tone: 'alert', title: 'Police are after you. Break their line of sight.', detail: '' } : null
    case 'busted': return { slot: 'banner', tone: 'bad', title: 'Busted', detail: event.fine ? `${formatCash(Math.abs(event.fine))} fine` : '' }
    case 'escaped': return { slot: 'banner', tone: 'good', title: 'Escaped', detail: signed(amount) }
    case 'crashed': return { slot: 'banner', tone: 'bad', title: 'Wrecked', detail: [VEHICLE[event.kind], event.fine ? `${formatCash(Math.abs(event.fine))} repairs` : ''].filter(Boolean).join('. ') }
    case 'place': {
      const name = event.name || event.place || event.text
      return name && amount ? { slot: 'toast', tone: 'good', title: `Discovered ${name}`, detail: signed(amount) } : null
    }
    default: return null
  }
}

const TYPES = [[/\bsuv\b|off-?road|4x4/i, 'SUV'], [/pick-?up|truck/i, 'Pickup'], [/sedan|saloon/i, 'Sedan'], [/muscle/i, 'Muscle'], [/hatch/i, 'Hatchback'], [/estate|wagon/i, 'Estate'], [/classic|vintage/i, 'Classic'], [/sport|super|coup|roadster|track/i, 'Sports']]
/** 'Sedan', 'SUV', ... worked out from the car's own words. The body style wins, so a sports sedan is a sedan. '' when unknown. */
export const carType = ({ tagline = '', name = '' }) => (TYPES.find(([word]) => word.test(tagline)) || TYPES.find(([word]) => word.test(name)))?.[1] || ''

/** Credits files are plain text: split them into lines and turn addresses into links. */
export const linkify = line => line.split(/(https?:\/\/[^\s)]+)/).filter(Boolean).map(part => /^https?:/.test(part) ? { href: part, text: part.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') } : { text: part })
