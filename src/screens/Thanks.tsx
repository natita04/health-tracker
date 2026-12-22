import { useRef, useState } from 'react'
import type { Store } from '../store'
import { addDays, fmt, todayIso } from '../dates'
import { Icon } from '../icons'
import DayHeader from './DayHeader'
import { PROMPTS } from '../thanks'
import { celebrateThanks } from '../celebrate'
import { MoodPicker, MoodTrend } from './Mood'

/** A random prompt, never the same one twice in a row. */
const randomPrompt = (current: string | null) => {
  const pool = PROMPTS.filter((p) => p !== current)
  return pool[Math.floor(Math.random() * pool.length)]
}

export default function Thanks({ store, date, setDate }: { store: Store; date: string; setDate: (d: string) => void }) {
  const today = todayIso()
  const [text, setText] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const [showEarlier, setShowEarlier] = useState(false)
  const [adding, setAdding] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const items = store.thoughts[date] ?? []
  // Days before the one on screen that have thoughts, newest first.
  const pastDays = Object.keys(store.thoughts).filter((d) => d < date && store.thoughts[d].length).sort().reverse()

  // A prompt to answer (in any language), shown next to the nudge button.
  function nudge() {
    setHint(randomPrompt(hint))
    input.current?.focus()
  }

  return (
    <>
      <DayHeader store={store} title="Soul" date={date} setDate={setDate} />

      <MoodPicker store={store} date={date} />

      <MoodTrend store={store} />

      {/* What's on your mind, as bubbles under the trend. */}
      <section className="mind" aria-label="In my mind">
        <h2 className="mind-title">In my mind</h2>
        {!store.thoughtsReady ? (
          <p className="empty-line">Thoughts can't be saved yet: the database needs its one-time update (the SQL from setup).</p>
        ) : items.length === 0 ? (
          <p className="empty-line">Nothing yet. Tap the plus to add what's on your mind.</p>
        ) : (
          <ul className="bubbles tone-butter">
            {items.map((t) => (
              <li key={t.id} className="bubble">
                <span dir="auto">{t.text}</span>
                <button className="bubble-x" aria-label={`Remove: ${t.text}`} onClick={() => void store.removeThought(date, t.id)}><Icon name="x" size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button className="fab" aria-label="Add a thought" disabled={!store.thoughtsReady} onClick={() => setAdding(true)}>
        <Icon name="plus" size={26} />
      </button>

      {adding && (
        <div className="overlay" onClick={() => setAdding(false)}>
          <form className="dialog stack" role="dialog" aria-modal="true" aria-label="Add a thought" onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              const v = text.trim()
              if (!v || !store.thoughtsReady) return
              void store.addThought(date, v)
              if (items.length === 2) celebrateThanks(date)
              setText('')
              setHint(null)
              input.current?.focus()
            }}
          >
            <div className="row">
              <h2 className="grow">In my mind...</h2>
              <button type="button" className="hint-chip" onClick={nudge}>
                <Icon name="sparkle" size={14} />{hint ? 'Another nudge' : 'Need a nudge?'}
              </button>
            </div>
            {hint && <p className="nudge-text" aria-live="polite">{hint}</p>}
            <label className="sr-only" htmlFor="thought-input">A thought to note</label>
            <input id="thought-input" ref={input} autoFocus dir="auto" value={text} onChange={(e) => setText(e.target.value)}
              placeholder="Something good..." maxLength={500} enterKeyHint="done" autoComplete="off" />
            <div className="row end">
              <span className="grow" />
              <button type="button" className="btn btn-muted" onClick={() => setAdding(false)}>Done</button>
              <button className="btn btn-ink" disabled={!text.trim()}>Add</button>
            </div>
          </form>
        </div>
      )}

      {pastDays.length > 0 && (
        showEarlier ? (
          <section className="entries" aria-label="Earlier days">
            {pastDays.map((d) => (
              <div key={d} className="past-day">
                <div className="past-date">{d === addDays(today, -1) ? 'Yesterday' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                <ul className="bubbles tone-butter">
                  {store.thoughts[d].map((t) => <li key={t.id} className="bubble" dir="auto">{t.text}</li>)}
                </ul>
              </div>
            ))}
            <button className="more" onClick={() => setShowEarlier(false)}>Hide earlier days</button>
          </section>
        ) : (
          <button className="earlier-btn" onClick={() => setShowEarlier(true)}>Show earlier days</button>
        )
      )}
    </>
  )
}
