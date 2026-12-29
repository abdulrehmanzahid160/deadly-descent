// The president's panel: money and taxes, decisions, and in the bunker the simulation and the launch.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ALERTS, BUDGETS, COUNTRY, estimate, MISSILE_COST, STEPS, TARGETS, TAXES, YIELDS } from '../government/country.js'
import { useGame, useHud, useOverlayKeys } from './store.js'

const money = value => `${value < 0 ? '−' : ''}$${Math.abs(Math.round(value)).toLocaleString('en-US')}M`
const signed = value => `${value < 0 ? '−' : '+'}$${Math.abs(Math.round(value))}M`
const feeling = mood => mood < 35 ? 'Angry' : mood < 50 ? 'Unhappy' : mood < 65 ? 'Content' : mood < 80 ? 'Happy' : 'Delighted'
const WATCHING = new Set(['lift', 'flight', 'impact'])
const REAL = TARGETS.filter(target => target.real)

function Meter({ label, value, share, tone = '' }) {
  return <div className={`dd-meter ${tone}`}><span>{label}</span><b>{value}</b>{share !== undefined && <i style={{ '--v': Math.min(1, Math.max(0, share)) }} />}</div>
}

function CountryPage({ gov, bunker }) {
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
      {bunker && <button type="button" className="dd-link" aria-disabled={gov.missiles >= 4 || gov.treasury < MISSILE_COST} onClick={() => government.buyMissile()}>Buy a missile, {money(MISSILE_COST)} ({gov.missiles} of 4)</button>}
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
  return <ul className="dd-options">{targets.map(target => <li key={target.id}><button type="button" className="dd-place" aria-pressed={value === target.id} onClick={() => onPick(target.id)}>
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
  const { game: { government } } = useGame(), [target, setTarget] = useState(null), [power, setPower] = useState('medium'), [turned, setTurned] = useState([false, false]), [code, setCode] = useState('')
  const field = useRef(null), ready = target && turned[0] && turned[1] && code === gov.code && gov.missiles > 0
  useEffect(() => { if (turned[0] && turned[1]) field.current?.focus() }, [turned])
  if (gov.phase === 'countdown') return <div className="dd-countdown" role="alert"><p>Launching at {gov.target}</p><b>{gov.left}</b><button type="button" className="dd-action is-danger" onClick={() => government.abort()}>Call it off</button></div>
  if (gov.phase === 'result' && gov.result) return <Report lines={gov.result} again="Done" onClose={() => { government.clear(); setTarget(null); setTurned([false, false]); setCode('') }} />
  return <>
    <p>This is real. Only enemy bases and test sites can be hit. Missiles ready: <b>{gov.missiles}</b></p>
    <h3>1. Target</h3><TargetList targets={REAL} value={target} onPick={setTarget} />
    <h3>2. Size</h3><Size value={power} onPick={setPower} />
    <h3>3. Turn both keys</h3>
    <div className="dd-choice dd-keys" role="group" aria-label="Launch keys">{['Your key', "The general's key"].map((name, i) => <button key={name} type="button" aria-pressed={turned[i]} onClick={() => setTurned(list => list.map((on, k) => k === i ? !on : on))}><i aria-hidden="true" />{name}<small>{turned[i] ? 'Turned' : 'Locked'}</small></button>)}</div>
    <h3>4. Code</h3>
    <label className="dd-code"><span>Your card says <b>{gov.code}</b></span><input ref={field} inputMode="numeric" maxLength={4} autoComplete="off" aria-label="Launch code" placeholder="••••" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /></label>
    <button type="button" className="dd-action is-danger" aria-disabled={!ready} onClick={() => { if (ready) { government.launch(target, power, code); setCode('') } }}>{gov.missiles ? 'Launch' : 'No missile ready'}</button>
  </>
}

const PAGES = { country: ['Country', CountryPage], decisions: ['Decisions', DecisionPage], simulation: ['Simulation', SimulationPage], launch: ['Launch', LaunchPage] }

export default function Command({ keysRef }) {
  const { game } = useGame(), gov = useHud(hud => hud.government), bunker = gov.panel === 'command', names = bunker ? ['launch', 'simulation', 'decisions', 'country'] : ['country', 'decisions']
  const [page, setPage] = useState(() => gov.decision ? 'decisions' : names[0]), root = useRef(null), watching = WATCHING.has(gov.phase), locked = gov.phase === 'countdown'
  const shown = locked || watching || gov.phase === 'result' ? 'launch' : gov.phase === 'simulation' ? 'simulation' : names.includes(page) ? page : names[0], Page = PAGES[shown][1]
  useLayoutEffect(() => { (root.current?.querySelector('[role=tab][aria-selected=true]') || root.current)?.focus({ preventScroll: true }) }, [])
  useOverlayKeys(keysRef, event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { code, key } = event, at = document.activeElement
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
    <header><h2 id="dd-command-title" className="dd-display">{bunker ? 'War room' : COUNTRY}</h2>{!locked && <button type="button" className="dd-link" onClick={() => game.government.close()}>Leave</button>}</header>
    <div className="dd-tabs" role="tablist">{names.map(name => <button key={name} type="button" role="tab" aria-selected={shown === name} aria-disabled={locked} onClick={() => { if (locked) return; if (gov.phase !== 'idle') game.government.clear(); setPage(name) }}>{PAGES[name][0]}{name === 'decisions' && gov.decision && <i aria-label="waiting" />}</button>)}</div>
    <div className="dd-command-page"><Page gov={gov} bunker={bunker} /></div>
  </section>
}
