// The country the player runs: treasury, taxes, spending, the mood of the people, decisions, and the missile force.
// Pure logic, no graphics. Money is in millions. Everything and everyone here is made up.
import { clamp } from '../core/noise.js'

export const COUNTRY = 'Marlovia'
/** Rates in percent. fair: what people accept without grumbling; yield: millions per hour for each percent. */
export const TAXES = {
  income: { name: 'Income tax', fair: 22, max: 60, start: 22, yield: 1.7 },
  business: { name: 'Business tax', fair: 20, max: 60, start: 20, yield: 1.3 },
  fuel: { name: 'Fuel tax', fair: 12, max: 60, start: 12, yield: .8 },
}
/** Spending, five steps each. cost: millions per hour for each step. */
export const BUDGETS = {
  police: { name: 'Police', cost: 6, start: 2 }, roads: { name: 'Roads', cost: 5, start: 2 }, hospitals: { name: 'Hospitals', cost: 7, start: 2 }, military: { name: 'Military', cost: 9, start: 2 },
}
export const STEPS = 5
/** real: may be struck for real. Everything else can only be used in a simulation. Positions are kilometres from the capital. */
export const TARGETS = [
  { id: 'ice-range', name: 'Ice Range', kind: 'Test site', real: true, x: -310, z: -420 },
  { id: 'dry-sea', name: 'Dry Sea Range', kind: 'Test site', real: true, x: 420, z: 190 },
  { id: 'korvath-north', name: 'Fort Grask', kind: 'Enemy base', real: true, x: 640, z: -330 },
  { id: 'korvath-missile', name: 'Vorn Missile Base', kind: 'Enemy base', real: true, x: 830, z: -90 },
  { id: 'korvath-port', name: 'Black Harbour', kind: 'Enemy base', real: true, x: 730, z: 260 },
  { id: 'town', name: 'Marlow Town', kind: 'Own city', real: false, x: 34, z: 92 },
  { id: 'capital', name: 'Whitecrown', kind: 'Own city', real: false, x: 0, z: 0 },
]
export const YIELDS = [{ id: 'small', name: 'Small', kt: 20 }, { id: 'medium', name: 'Medium', kt: 150 }, { id: 'large', name: 'Large', kt: 800 }]
export const MISSILE_COST = 180, MISSILES_MAX = 4, INTERCEPTOR_COST = 20, INTERCEPTORS_MAX = 12, SALARY = 50000
export const ALERTS = ['Calm', 'Raised', 'High']

/** What each choice does: money (millions), mood (points), tension (points), missiles. */
export const DECISIONS = [
  { id: 'snow', title: 'The pass is snowed in', text: 'Trucks with food are stuck below Whitecrown.', options: [{ text: 'Send every plough', money: -40, mood: 5 }, { text: 'Clear one lane', money: -12, mood: 1 }, { text: 'Wait for the thaw', mood: -7 }] },
  { id: 'jets', title: 'Korvath jets at the border', text: 'Four fighters are flying along our airspace.', options: [{ text: 'Send our own jets up', money: -15, mood: 3, tension: 8 }, { text: 'Warn them on the radio', tension: -2 }, { text: 'Ignore it', mood: -4 }] },
  { id: 'nurses', title: 'Nurses ask for better pay', text: 'Hospitals may close wards next week.', options: [{ text: 'Raise their pay', money: -60, mood: 8 }, { text: 'Pay a one-time bonus', money: -20, mood: 3 }, { text: 'Refuse', mood: -9 }] },
  { id: 'dam', title: 'Cracks in the Mirror Lake dam', text: 'Engineers want to repair it now.', options: [{ text: 'Repair it at once', money: -75, mood: 4 }, { text: 'Lower the water level', money: -18, mood: -2 }, { text: 'Study it first', money: -4, mood: -5 }] },
  { id: 'talks', title: 'Korvath offers talks', text: 'Their envoy waits at the border post.', options: [{ text: 'Invite the envoy', money: -5, mood: 4, tension: -22 }, { text: 'Talk by phone only', tension: -8 }, { text: 'Send them away', mood: -1, tension: 12 }] },
  { id: 'gold', title: 'Gold found below the pass', text: 'A company wants to dig in the national park.', options: [{ text: 'Sell the rights', money: 160, mood: -8 }, { text: 'Dig with a state company', money: 70, mood: -2 }, { text: 'Protect the park', mood: 6 }] },
  { id: 'power', title: 'Power cuts in Marlow Town', text: 'The old power station keeps failing.', options: [{ text: 'Build a new one', money: -110, mood: 8 }, { text: 'Patch it up', money: -25, mood: 2 }, { text: 'Ration power', mood: -10 }] },
  { id: 'spy', title: 'A spy at the silo field', text: 'Guards caught someone taking pictures.', options: [{ text: 'Swap the spy for ours', mood: 3, tension: -10 }, { text: 'Hold a public trial', mood: 5, tension: 12 }, { text: 'Keep it quiet', mood: -1 }] },
  { id: 'games', title: 'Winter games in Whitecrown?', text: 'The city could host them this season.', options: [{ text: 'Host the games', money: -90, mood: 12, tension: -5 }, { text: 'Host a small cup', money: -25, mood: 4 }, { text: 'Not this year', mood: -2 }] },
]

/** cost: millions. mood: points the first time; a repeat soon after counts for less. */
export const EVENTS = { fireworks: { name: 'Fireworks', cost: 8, mood: 5, text: 'Over the government house, this evening' }, flypast: { name: 'Jet flypast', cost: 3, mood: 4, text: 'Five fighters with coloured smoke' } }
export const SPEECHES = {
  taxes: { name: 'Lower taxes', text: 'Every tax goes down by 5 points', lines: ['People of Marlovia. You work hard, and you have waited long enough.', 'From today, every tax in this country goes down.', 'That money is yours. Spend it on your families.', 'Marlovia grows when you do!'], mood: 8 },
  people: { name: 'Thank the people', text: 'Lifts the mood', lines: ['People of Marlovia. Look at this square. You built this.', 'You kept the roads open through the hardest winter.', 'You looked after your neighbours when it counted.', 'Thank you. I am proud to serve you!'], mood: 6 },
  strength: { name: 'Stand up to Korvath', text: 'Lifts the mood, raises the tension', lines: ['People of Marlovia. Korvath thinks that we are small.', 'Our jets are ready. Our soldiers are ready.', 'We want no war. But we will not step back.', 'Nobody will ever take this country from you!'], mood: 7, tension: 13 },
  peace: { name: 'Offer Korvath peace', text: 'Lowers the tension', lines: ['People of Marlovia. Tonight I also speak to Korvath.', 'Our children look at the same mountains.', 'Let us open the border post and sit down together.', 'Let us be the ones who chose peace!'], mood: 3, tension: -20 },
}

const average = (list, value) => list.reduce((sum, item) => sum + value(item), 0) / list.length
const taxes = Object.entries(TAXES), budgets = Object.entries(BUDGETS)

export function createCountry(saved = {}, random = Math.random) {
  const number = (value, usual, least, most) => Number.isFinite(value) ? clamp(value, least, most) : usual
  const state = {
    treasury: number(saved.treasury, 900, -500, 1e6), mood: number(saved.mood, 64, 0, 100), tension: number(saved.tension, 35, 0, 100), missiles: Math.round(number(saved.missiles, 3, 0, MISSILES_MAX)), interceptors: Math.round(number(saved.interceptors, 8, 0, INTERCEPTORS_MAX)),
    taxes: Object.fromEntries(taxes.map(([id, tax]) => [id, Math.round(number(saved.taxes?.[id], tax.start, 0, tax.max))])),
    budgets: Object.fromEntries(budgets.map(([id, item]) => [id, Math.round(number(saved.budgets?.[id], item.start, 0, STEPS))])),
    alert: Math.round(number(saved.alert, 0, 0, 2)), launched: Math.round(number(saved.launched, 0, 0, 1e6)), decision: null, news: [],
  }
  let next = 60 + random() * 60, protest = state.mood < 35
  let deck = []
  const say = text => { state.news.unshift(text); state.news.length = Math.min(5, state.news.length) }

  const income = () => taxes.reduce((sum, [id, tax]) => {
    // Very high rates bring in less than they promise: people work, buy and drive less.
    const rate = state.taxes[id]; return sum + rate * tax.yield * (1 - .55 * (rate / tax.max) ** 2)
  }, 0)
  const spending = () => budgets.reduce((sum, [id, item]) => sum + state.budgets[id] * item.cost, 0)
  /** Where the mood is heading with these taxes and this spending. */
  const moodGoal = () => {
    const burden = average(taxes, ([id, tax]) => { const over = state.taxes[id] - tax.fair; return over > 0 ? over * 1.55 : over * .8 })
    const care = average(budgets, ([id]) => (state.budgets[id] - 2) * (id === 'military' ? 3 : 9))
    return clamp(64 - burden + care - state.alert * 5 - (state.treasury < 0 ? 15 : 0) - Math.max(0, state.tension - 60) * .3, 2, 98)
  }
  /** dt in seconds, hour in seconds of game time. Returns what happened: 'decision', 'protest', 'calm', 'broke' or null. */
  function update(dt, hour = 150) {
    let event = null
    const before = state.treasury
    state.treasury += (income() - spending()) * dt / hour
    if (before >= 0 && state.treasury < 0) { say('The treasury is empty. The country is borrowing.'); event = 'broke' }
    state.mood += (moodGoal() - state.mood) * (1 - Math.exp(-dt / 70))
    state.tension += (30 + state.alert * 9 - state.tension) * (1 - Math.exp(-dt / 600))
    // It takes a while for an angry crowd to form, and a better mood to send it home.
    if (!protest && state.mood < 35) { protest = true; say('People protest outside the government house.'); event = 'protest' } else if (protest && state.mood > 42) { protest = false; say('The protest has ended.'); event = 'calm' }
    if (!state.decision && (next -= dt) <= 0) {
      if (!deck.length) deck = [...DECISIONS].sort(() => random() - .5)
      state.decision = deck.pop(); next = 150 + random() * 150; say(`Decision needed: ${state.decision.title}`); event = 'decision'
    }
    return event
  }
  function setTax(id, rate) { if (id in TAXES && Number.isFinite(rate)) state.taxes[id] = clamp(Math.round(rate), 0, TAXES[id].max) }
  function setBudget(id, step) { if (id in BUDGETS && Number.isFinite(step)) state.budgets[id] = clamp(Math.round(step), 0, STEPS) }
  function setAlert(level) { if (level in ALERTS) state.alert = Number(level) }
  const change = ({ money = 0, mood = 0, tension = 0 }) => { state.treasury += money; state.mood = clamp(state.mood + mood, 0, 100); state.tension = clamp(state.tension + tension, 0, 100) }
  /** Takes the open decision. Returns the chosen option, or null. */
  function decide(index) {
    const option = state.decision?.options[index]
    if (!option) return null
    if (option.money < 0 && state.treasury + option.money < -200) return null
    say(`${state.decision.title}: ${option.text.toLowerCase()}`); state.decision = null; change(option)
    return option
  }
  function buyMissile() {
    if (state.missiles >= MISSILES_MAX || state.treasury < MISSILE_COST) return false
    state.treasury -= MISSILE_COST; state.missiles++; say('A new missile is in its silo.')
    return true
  }
  /** The player's own pay out of the treasury. People notice. */
  function paySalary() {
    if (state.treasury < 10) return 0
    state.treasury -= SALARY / 1e6; state.mood = clamp(state.mood - .6, 0, 100)
    return SALARY
  }
  /** Only enemy bases and test sites can be struck for real. */
  const canLaunch = id => state.missiles > 0 && !!TARGETS.find(target => target.id === id)?.real
  function spendMissile(id) {
    if (!canLaunch(id)) return false
    const target = TARGETS.find(item => item.id === id), test = target.kind === 'Test site'
    state.missiles--; state.launched++
    change(test ? { mood: -2, tension: 9 } : { mood: -9, tension: 34 }); say(`${test ? 'Test' : 'Strike'}: ${target.name}`)
    return true
  }
  const save = () => { const { treasury, mood, tension, missiles, interceptors, taxes: rates, budgets: steps, alert, launched } = state; return { treasury: Math.round(treasury * 10) / 10, mood: Math.round(mood), tension: Math.round(tension), missiles, interceptors, taxes: { ...rates }, budgets: { ...steps }, alert, launched } }
  return { state, update, change, say, income, spending, moodGoal, setTax, setBudget, setAlert, decide, buyMissile, paySalary, canLaunch, spendMissile, save, get protest() { return protest } }
}

/** A rough, made-up estimate for the screen: distances in kilometres. */
export function estimate(target, kt, from = { x: 0, z: 0 }) {
  const root = Math.cbrt(kt), distance = Math.hypot(target.x - from.x, target.z - from.z)
  return {
    distance, flight: distance < 20 ? 90 : 60 + distance / 6 * 1.2, // Seconds in the simulated flight.
    rings: [{ name: 'Destroyed', km: root * .16 }, { name: 'Heavy damage', km: root * .42 }, { name: 'Broken windows', km: root * 1.25 }],
    result: target.kind === 'Own city' ? 'The city would be lost. Evacuate first, or do not fire.' : target.kind === 'Enemy base' ? kt > 100 ? 'Base out of action. Expect an answer from Korvath.' : 'Base damaged. Runways and radar stay partly in use.' : 'Test site clear. No people inside the zone.',
  }
}
