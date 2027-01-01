// The president's panel: money and taxes, decisions, and in the bunker the simulation and the launch.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ALERTS, BUDGETS, COUNTRY, estimate, EVENTS, SPEECHES, STEPS, SUPPLY, TARGETS, TAXES, YIELDS } from '../government/country.js'
import { STATE_ONE } from '../core/mapData.js'
import { STYLES } from '../towers/grammar.js'
import { GREEN } from '../government/defence.js'
import { useGame, useHud, useOverlayKeys } from './store.js'

const money = value => `${value < 0 ? '−' : ''}$${Math.abs(Math.round(value)).toLocaleString('en-US')}M`
const signed = value => `${value < 0 ? '−' : '+'}$${Math.abs(Math.round(value))}M`
const feeling = mood => mood < 35 ? 'Angry' : mood < 50 ? 'Unhappy' : mood < 65 ? 'Content' : mood < 80 ? 'Happy' : 'Delighted'
const WATCHING = new Set(['lift', 'flight', 'impact'])
const REAL = TARGETS.filter(target => target.real)

function Meter({ label, value, share, tone = '' }) {
  return <div className={`dd-meter ${tone}`}><span>{label}</span><b>{value}</b>{share !== undefined && <i style={{ '--v': Math.min(1, Math.max(0, share)) }} />}</div>
}

function CountryPage({ gov }) {
  const { game: { government } } = useGame(), net = gov.income - gov.spending, drift = gov.goal - gov.mood
  return <>
    <div className="dd-meters">
      <Meter label="Treasury" value={money(gov.treasury)} tone={gov.treasury < 0 ? 'is-bad' : ''} />
      <Meter label="Each hour" value={signed(net)} tone={net < 0 ? 'is-bad' : 'is-good'} />
      <Meter label={`The people: ${feeling(gov.mood)}${Math.abs(drift) < 3 ? '' : drift > 0 ? ', getting happier' : ', getting angrier'}`} value={`${Math.round(gov.mood)}%`} share={gov.mood / 100} tone={gov.mood < 35 ? 'is-bad' : gov.mood > 60 ? 'is-good' : ''} />
    </div>
    {gov.protest && <p className="dd-warning">People are protesting on the square. Lower the taxes or spend more on them.</p>}
    <h3>Taxes</h3>
    {Object.entries(TAXES).map(([id, tax]) => <label key={id} className="dd-tax">
      <span>{tax.name}</span><output>{gov.taxes[id]}%</output>
      <input className="dd-range" type="range" min="0" max={tax.max} step="1" value={gov.taxes[id]} style={{ '--v': gov.taxes[id] / tax.max }} onChange={event => government.setTax(id, Number(event.target.value))} />
    </label>)}
    <h3>Spending</h3>
    {Object.entries(BUDGETS).map(([id, item]) => <div key={id} className="dd-step dd-budget" role="group" aria-label={item.name}>
      <span>{item.name} <small>{gov.budgets[id] ? `${money(gov.budgets[id] * item.cost)} an hour` : 'nothing'}</small></span>
      <button type="button" className="dd-round" aria-label={`Less for ${item.name}`} aria-disabled={gov.budgets[id] <= 0} onClick={() => government.setBudget(id, gov.budgets[id] - 1)}>−</button>
      <output>{gov.budgets[id]}</output>
      <button type="button" className="dd-round" aria-label={`More for ${item.name}`} aria-disabled={gov.budgets[id] >= STEPS} onClick={() => government.setBudget(id, gov.budgets[id] + 1)}>+</button>
    </div>)}
    <div className="dd-command-row">
      <button type="button" className="dd-link" onClick={() => government.paySalary()}>Pay yourself $50,000</button>
    </div>
  </>
}

function DecisionPage({ gov }) {
  const { game: { government } } = useGame(), { decision } = gov
  return <>
    {decision ? <>
      <h3 className="dd-decision">{decision.title}</h3><p>{decision.text}</p>
      <ul className="dd-options">{decision.options.map((option, i) => <li key={option.text}><button type="button" className="dd-place" onClick={() => government.decide(i)}>
        <span>{option.text}</span><small>{[option.money && signed(option.money), option.mood && `people ${option.mood > 0 ? '+' : '−'}${Math.abs(option.mood)}`, option.tension && `tension ${option.tension > 0 ? '+' : '−'}${Math.abs(option.tension)}`].filter(Boolean).join(', ') || 'no cost'}</small>
      </button></li>)}</ul>
    </> : <p>Nothing needs your decision right now. You will be told when something comes up.</p>}
    <h3>Alert</h3>
    <div className="dd-choice" role="group" aria-label="Alert level">{ALERTS.map((name, i) => <button key={name} type="button" aria-pressed={gov.alert === i} onClick={() => government.setAlert(i)}>{name}</button>)}</div>
    {gov.news.length > 0 && <><h3>News</h3><ul className="dd-news">{gov.news.map((line, i) => <li key={`${i}${line}`}>{line}</li>)}</ul></>}
  </>
}

function TargetList({ targets, value, onPick }) {
  return <ul className="dd-options">{targets.map(target => <li key={target.id}><button type="button" className="dd-place" aria-pressed={Array.isArray(value) ? value.includes(target.id) : value === target.id} onClick={() => onPick(target.id)}>
    <span>{target.name}</span><small>{target.kind}, {Math.round(estimate(target, 20).distance)} km</small>
  </button></li>)}</ul>
}
const Size = ({ value, onPick }) => <div className="dd-choice" role="group" aria-label="Warhead size">{YIELDS.map(item => <button key={item.id} type="button" aria-pressed={value === item.id} onClick={() => onPick(item.id)}>{item.name}<small>{item.kt} kt</small></button>)}</div>
const Report = ({ lines, onClose, again }) => <div className="dd-report"><h3>{lines[0]}</h3>{lines.slice(1).map(line => <p key={line}>{line}</p>)}<button type="button" className="dd-action" onClick={onClose}>{again}</button></div>

function SimulationPage({ gov }) {
  const { game: { government } } = useGame(), [target, setTarget] = useState('korvath-missile'), [power, setPower] = useState('medium')
  if (gov.phase === 'simulation' && !gov.result) return <p className="dd-running">Running the simulation for {gov.target}. Watch the big screen.</p>
  if (gov.phase === 'simulation') return <Report lines={gov.result} again="Try another" onClose={() => government.clear()} />
  return <>
    <p>Nothing is fired here. See what would happen, even to your own cities.</p>
    <h3>Target</h3><TargetList targets={TARGETS} value={target} onPick={setTarget} />
    <h3>Size</h3><Size value={power} onPick={setPower} />
    <button type="button" className="dd-action" onClick={() => government.simulate(target, power)}>Run the simulation</button>
  </>
}

function LaunchPage({ gov }) {
  const { game: { government } } = useGame(), [targets, setTargets] = useState([]), [power, setPower] = useState('medium'), [turned, setTurned] = useState([false, false]), [code, setCode] = useState('')
  const field = useRef(null), ready = targets.length && turned[0] && turned[1] && code === gov.code
  useEffect(() => { if (turned[0] && turned[1]) field.current?.focus() }, [turned])
  if (gov.phase === 'countdown') return <div className="dd-countdown" role="alert"><p>Launching at {gov.target}</p><b>{gov.left}</b><button type="button" className="dd-action is-danger" onClick={() => government.abort()}>Call it off</button></div>
  if (gov.phase === 'result' && gov.result) return <Report lines={gov.result} again="Done" onClose={() => { government.clear(); setTargets([]); setTurned([false, false]); setCode('') }} />
  return <>
    <p>This is real. Only enemy bases and test sites can be hit. Missiles: <b>{SUPPLY.toLowerCase()}</b>.</p>
    <h3>1. Targets, one or more</h3><TargetList targets={REAL} value={targets} onPick={id => setTargets(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id])} />
    <button type="button" className="dd-link" onClick={() => setTargets(list => list.length === REAL.length ? [] : REAL.map(target => target.id))}>{targets.length === REAL.length ? 'Choose none' : 'Choose all of them'}</button>
    <h3>2. Size</h3><Size value={power} onPick={setPower} />
    <h3>3. Turn both keys</h3>
    <div className="dd-choice dd-keys" role="group" aria-label="Launch keys">{['Your key', "The general's key"].map((name, i) => <button key={name} type="button" aria-pressed={turned[i]} onClick={() => setTurned(list => list.map((on, k) => k === i ? !on : on))}><i aria-hidden="true" />{name}<small>{turned[i] ? 'Turned' : 'Locked'}</small></button>)}</div>
    <h3>4. Code</h3>
    <label className="dd-code"><span>Your card says <b>{gov.code}</b></span><input ref={field} inputMode="numeric" maxLength={4} autoComplete="off" aria-label="Launch code" placeholder="••••" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /></label>
    <button type="button" className="dd-action is-danger" aria-disabled={!ready} onClick={() => { if (ready) { government.launch(targets, power, code); setCode('') } }}>{targets.length > 1 ? `Launch ${targets.length} missiles` : 'Launch'}</button>
  </>
}

function EventsPage({ gov }) {
  const { game: { government } } = useGame()
  return <>
    <p>You walk out to the square and it begins. A repeat soon after counts for less.</p>
    <h3>Celebrate</h3>
    <ul className="dd-options">{Object.entries(EVENTS).map(([id, item]) => <li key={id}><button type="button" className="dd-place" aria-disabled={gov.treasury < item.cost} onClick={() => government.hold(id)}><span>{item.name}<small>{item.text}</small></span><small>{money(item.cost)}, people +{item.mood}</small></button></li>)}</ul>
    <h3>Be ready</h3>
    <ul className="dd-options"><li><button type="button" className="dd-place" onClick={() => government.exercise()}><span>Air raid exercise<small>Get to the control tower in time and shoot down the practice missiles</small></span><small>free</small></button></li></ul>
    <h3>Speak to the country</h3>
    <ul className="dd-options">{Object.entries(SPEECHES).map(([id, item]) => <li key={id}><button type="button" className="dd-place" onClick={() => government.hold('speech', id)}><span>{item.name}<small>{item.text}</small></span><small>{[`people +${item.mood}`, item.tension && `tension ${item.tension > 0 ? '+' : '−'}${Math.abs(item.tension)}`].filter(Boolean).join(', ')}</small></button></li>)}</ul>
  </>
}

const FATE = { down: 'Shot down', waiting: 'Not launched yet' }
function DefencePage({ gov }) {
  const { game: { government } } = useGame(), { raid } = gov
  if (raid.phase === 'over') return <Report lines={raid.result} again="Done" onClose={() => government.endDefence()} />
  if (raid.phase === 'warning') return <><p className="dd-running">{raid.drill ? 'Practice drill.' : 'Korvath is about to fire.'} First launch in {raid.left} s.</p><p>Press Fire while the marker is in the green part. You have <b>unlimited</b> interceptors. Let the ones go that fall on empty land.</p></>
  if (raid.phase === 'attack') return <>
    <p>{raid.drill ? 'Practice drill. ' : ''}Interceptors: <b>unlimited</b></p>
    <button type="button" className="dd-action is-danger" aria-disabled={!raid.tracks.some(track => track.status === 'coming' && track.u >= GREEN[0])} onClick={() => government.interceptAll()}>Fire at all of them</button>
    <ul className="dd-raid">{raid.tracks.map(track => {
      const ready = track.status === 'coming' && track.u >= GREEN[0] && track.u <= GREEN[1], over = track.status === 'down' || track.status === 'hit'
      return <li key={track.id} className={`is-${track.status} ${ready && track.worth ? 'is-ready' : ''} ${track.worth ? '' : 'is-safe'}`}>
        <span><kbd>{track.id}</kbd> {track.name}<small>{over ? FATE[track.status] || (track.worth ? 'Hit' : 'Fell on empty land') : track.status === 'waiting' ? FATE.waiting : track.status === 'locked' ? 'Interceptor on its way' : track.missed ? 'Missed. Fire again' : track.worth ? `${Math.ceil(track.left)} s, ${money(track.worth)}` : `${Math.ceil(track.left)} s, no damage`}</small></span>
        <button type="button" className="dd-fire" aria-label={`Fire at missile ${track.id}`} aria-disabled={track.status !== 'coming'} onClick={() => government.intercept(track.id)}>Fire</button>
        <i style={{ '--a': GREEN[0], '--b': GREEN[1] }}><b style={{ '--u': track.u }} /></i>
      </li>
    })}</ul>
  </>
  const { tension } = gov
  return <>
    <p>{tension < 25 ? 'The radar is quiet. Korvath is calm and will not attack.' : tension < 50 ? 'The radar is quiet. An attack is unlikely, but it can happen.' : tension < 65 ? 'Korvath is getting nervous. Watch the radar.' : 'Korvath may attack at any moment. Lower the tension, or be ready.'}</p>
    <div className="dd-meters"><Meter label="Interceptors" value="Unlimited" tone="is-good" /><Meter label="Tension" value={`${Math.round(tension)}%`} tone={tension >= 60 ? 'is-bad' : ''} /></div>
    <p className="dd-gap">Interceptors come from your own factory at the air base, and never run out. When missiles come, you fire from the war room or from any control tower. If you do not get there in time, the crew does it. A higher alert makes the crew better.</p>
    <button type="button" className="dd-action" onClick={() => government.drill()}>Start a practice drill</button>
  </>
}

function CabinPage({ gov }) {
  const { game: { government } } = useGame()
  return <>
    <p>The captain is ready. The flight takes less than a minute, and you can walk around on the way.</p>
    <h3>Fly to</h3>
    <ul className="dd-options">{STATE_ONE.stops.map(stop => <li key={stop.id}><button type="button" className="dd-place" aria-disabled={gov.stateOne?.at === stop.id} onClick={() => government.flyTo(stop.id)}><span>{stop.name}</span><small>{gov.stateOne?.at === stop.id ? 'You are here' : 'A car will be waiting'}</small></button></li>)}</ul>
  </>
}

const KINDS = Object.entries(STYLES)
function WorksPage({ gov }) {
  const { game: { government } } = useGame(), { works } = gov, free = works.plots.find(plot => !plot.built), [id, setId] = useState(free?.id || works.plots[0].id), [style, setStyle] = useState('twist')
  const plot = works.plots.find(item => item.id === id), plan = plot.built || government.offer(id, style), poor = gov.treasury < plan.cost
  return <>
    <div className="dd-meters"><Meter label="Treasury" value={money(gov.treasury)} tone={gov.treasury < 0 ? 'is-bad' : ''} /><Meter label="Rent an hour" value={signed(works.rent)} tone={works.rent ? 'is-good' : ''} /></div>
    <h3>Where</h3>
    <ul className="dd-options">{works.plots.map(item => <li key={item.id}><button type="button" className="dd-place" aria-pressed={item.id === id} onClick={() => setId(item.id)}><span>{item.name}</span><small>{!item.built ? 'free' : item.progress < 1 ? 'being built' : item.built.name}</small></button></li>)}</ul>
    {!plot.built && <><h3>What</h3><div className="dd-choice is-wide" role="group" aria-label="Kind of tower">{KINDS.map(([name, text]) => <button key={name} type="button" aria-pressed={style === name} onClick={() => setStyle(name)}>{text}</button>)}</div></>}
    <h3>{plan.name}</h3><p>{plan.floors} floors, {Math.round(plan.height)} m high. {plot.built ? `It brings in ${money(plan.cost * .06)} every hour.` : `It costs ${money(plan.cost)} and then brings in ${money(plan.cost * .06)} every hour.`}</p>
    <div className="dd-command-row">{plot.built ? <><button type="button" className="dd-action" onClick={() => government.lookAt(id)}>Look at it</button>{plot.progress >= 1 && <button type="button" className="dd-link" onClick={() => government.tearDown(id)}>Tear it down</button>}</>
      : <><button type="button" className="dd-action" aria-disabled={poor || works.busy} onClick={() => government.build(id, style)}>{works.busy ? 'The builders are busy' : poor ? 'Not enough money' : 'Build it and watch'}</button><button type="button" className="dd-link" onClick={() => government.redesign(id)}>Another design</button></>}</div>
  </>
}

const PAGES = { works: ['Build', WorksPage], cabin: ['Flight', CabinPage], events: ['Events', EventsPage], defence: ['Defence', DefencePage], country: ['Country', CountryPage], decisions: ['Decisions', DecisionPage], simulation: ['Simulation', SimulationPage], launch: ['Launch', LaunchPage] }

/** Over the picture while the player is outside: what is said, what is being watched, and an attack. */
export function Occasion() {
  const busy = useHud(({ government: gov }) => !!gov && !gov.panel && gov.where !== 'bunker' && !!(gov.caption || gov.watching || gov.surprise && !gov.where || gov.raid.field && /warning|attack/.test(gov.raid.phase)))
  return busy ? <Overlay /> : null
}
function Overlay() {
  const { game, touch } = useGame(), gov = useHud(hud => hud.government)
  const { raid, caption, watching, surprise } = gov, attack = raid.field && (raid.phase === 'warning' || raid.phase === 'attack'), clock = `${Math.floor(raid.left / 60)}:${String(raid.left % 60).padStart(2, '0')}`
  return <>
    {attack && <div className="dd-attack" role="alert"><b>{raid.drill ? 'Exercise' : 'Korvath attacks'}</b><span>{raid.phase === 'warning' ? raid.goal ? <>Control tower, {raid.goal.name}: {raid.goal.far.toLocaleString('en-US')} m</> : 'Take the lift to the war room' : `${raid.coming} coming, ${raid.down} shot down${raid.hit ? `, ${raid.hit} got through` : ''}`}</span>{raid.phase === 'warning' && <strong className="dd-display">{clock}</strong>}</div>}
    {surprise && !attack && !watching && <div className="dd-attack is-small"><b>Missile warning: {surprise.place}</b><span>{surprise.flying ? 'It comes from the east. Look up!' : 'Sirens on, air defence ready'}</span></div>}
    {caption && <p key={caption} className="dd-caption">{caption}</p>}
    {watching && <div className="dd-watch"><button type="button" className="dd-link" onClick={() => game.government.use()}>{watching === 'speech' ? 'End the speech' : watching === 'tower' ? 'Stop watching' : 'Look around yourself'}{!touch && <> <kbd aria-hidden="true">F</kbd></>}</button></div>}
  </>
}

export default function Command({ keysRef }) {
  const { game } = useGame(), gov = useHud(hud => hud.government), bunker = gov.panel === 'command', tower = gov.panel === 'tower', cabin = gov.panel === 'cabin', names = cabin ? ['cabin'] : tower ? ['defence'] : bunker ? ['launch', 'defence', 'simulation', 'decisions', 'country', 'works'] : ['country', 'works', 'decisions', 'events']
  const [page, setPage] = useState(() => gov.decision && !cabin ? 'decisions' : names[0]), root = useRef(null), watching = WATCHING.has(gov.phase), locked = gov.phase === 'countdown'
  const raided = (bunker || tower) && gov.raid.phase !== 'quiet', shown = locked || watching || gov.phase === 'result' ? 'launch' : raided ? 'defence' : gov.phase === 'simulation' ? 'simulation' : names.includes(page) ? page : names[0], Page = PAGES[shown][1]
  useLayoutEffect(() => { (root.current?.querySelector('[role=tab][aria-selected=true]') || root.current)?.focus({ preventScroll: true }) }, [])
  useOverlayKeys(keysRef, event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { code, key } = event, at = document.activeElement, digit = /^(?:Digit|Numpad)([1-6])$/.exec(code)
    if (digit && gov.raid.phase === 'attack' && shown === 'defence') { event.preventDefault(); if (!event.repeat) game.government.intercept(Number(digit[1])); return }
    if (watching) { if (/^(KeyF|Space|Enter|Escape)$/.test(code)) { event.preventDefault(); if (!event.repeat) game.government.skip() } return }
    if (key === 'Escape' || code === 'KeyF' && at?.tagName !== 'INPUT') { event.preventDefault(); if (event.repeat) return; if (locked) game.government.abort(); else game.government.close(); return }
    if (at?.type === 'range' && /^Arrow(Left|Right)$/.test(key)) return
    if (at?.tagName === 'INPUT' && at.type !== 'range' && key.length === 1) return
    const items = [...(root.current?.querySelectorAll('button, input') || [])], i = items.indexOf(at)
    if (key === 'Enter' || code === 'Space') { event.preventDefault(); if (!event.repeat) (at?.tagName === 'INPUT' ? items[i + 1] : items[i])?.click() } else if (key === 'Tab' || key.startsWith('Arrow')) {
      event.preventDefault(); const step = event.shiftKey || key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1; items[(i + step + items.length) % items.length]?.focus()
    }
  })
  if (watching) return <div className="dd-watch"><button type="button" className="dd-link" onClick={() => game.government.skip()}>Skip <kbd aria-hidden="true">F</kbd></button></div>
  return <section ref={root} className="dd-command" role="dialog" aria-modal="true" aria-labelledby="dd-command-title" tabIndex={-1} data-game-input-block>
    <header><h2 id="dd-command-title" className="dd-display">{cabin ? gov.stateOne?.name || 'State One' : tower ? 'Control tower' : bunker ? 'War room' : COUNTRY}</h2>{!locked && <button type="button" className="dd-link" onClick={() => game.government.close()}>{tower ? 'Go down' : cabin ? 'Back' : 'Leave'}</button>}</header>
    {names.length > 1 && <div className="dd-tabs" role="tablist">{names.map(name => <button key={name} type="button" role="tab" aria-selected={shown === name} aria-disabled={locked || raided} onClick={() => { if (locked || raided) return; if (gov.phase !== 'idle') game.government.clear(); setPage(name) }}>{PAGES[name][0]}{name === 'decisions' && gov.decision && <i aria-label="waiting" />}</button>)}</div>}
    <div className="dd-command-page"><Page gov={gov} /></div>
  </section>
}
