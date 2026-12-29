import { useEffect, useState } from 'react'
import { useGame } from './store.js'
import { describeEvent, nextCombo } from './format.js'

const LIFE = { toast: 4200, pop: 1700, banner: 3600 }

/** Toasts, near-miss pops and the big banners. */
export default function Feed() {
  const { feed } = useGame()
  const [items, setItems] = useState([])
  useEffect(() => {
    let id = 0, combo = null
    const timers = new Set()
    const stop = feed.subscribe(event => {
      if (event.type === 'nearMiss') combo = nextCombo(combo, performance.now())
      const message = describeEvent(event, combo)
      if (!message) return
      const item = { ...message, id: ++id }
      // One pop and one banner at a time, at most three toasts, and no repeats.
      setItems(list => [...list.filter(other => other.slot !== item.slot || (item.slot === 'toast' && other.title !== item.title)), item].slice(-5))
      const timer = setTimeout(() => { timers.delete(timer); setItems(list => list.filter(other => other.id !== item.id)) }, LIFE[item.slot])
      timers.add(timer)
    })
    return () => { stop(); timers.forEach(clearTimeout) }
  }, [feed])

  const pop = items.find(item => item.slot === 'pop'), banner = items.find(item => item.slot === 'banner')
  return (
    <>
      <div className="dd-toasts" role="status" aria-live="polite">
        {items.filter(item => item.slot === 'toast').slice(-3).map(item => <p key={item.id} className={`dd-toast tone-${item.tone}`}>{item.title}{item.detail && <b>{item.detail}</b>}</p>)}
      </div>
      {pop && !banner && <div className="dd-pop" key={pop.id}><span className="dd-display">{pop.title}{pop.count > 1 && <em>&times;{pop.count}</em>}</span>{pop.detail && <b>{pop.detail}</b>}</div>}
      {banner && <div className={`dd-banner tone-${banner.tone}`} key={banner.id} role="alert"><strong className="dd-display">{banner.title}</strong>{banner.detail && <span>{banner.detail}</span>}</div>}
    </>
  )
}
