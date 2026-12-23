import { useRef, useState } from 'react'
import type { Store } from '../store'
import { addDays, fmt, todayIso } from '../dates'
import { Badge, Icon } from '../icons'
import DayHeader from './DayHeader'
import { celebrateThanks } from '../celebrate'
import { MoodPicker, MoodTrend } from './Mood'
import { Sheet } from './Food'

export default function Thanks({ store, date, setDate }: { store: Store; date: string; setDate: (d: string) => void }) {
  const today = todayIso()
  const [text, setText] = useState('')
  const [showEarlier, setShowEarlier] = useState(false)
  const [adding, setAdding] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const items = store.thoughts[date] ?? []
  // Days before the one on screen that have thoughts, newest first.
  const pastDays = Object.keys(store.thoughts).filter((d) => d < date && store.thoughts[d].length).sort().reverse()
  const close = () => { setAdding(false); setText('') }

  function add() {
    const v = text.trim()
    if (!v || !store.thoughtsReady) return
    void store.addThought(date, v)
    if (items.length === 2) celebrateThanks(date)
    setText('')
    input.current?.focus()
  }

  return (
    <>
      <DayHeader store={store} title="Soul" date={date} setDate={setDate} />

      <MoodPicker store={store} date={date} />

      <MoodTrend store={store} />

      {/* What's on your mind: a white card of flat rows, like Eaten today on Food. */}
      <section className="section tone-butter" aria-label="In my mind">
        <div className="section-head">
          <Badge name="heart" />
          <div><h2>In my mind</h2></div>
          <span className="counter">{items.length}</span>
        </div>
        {!store.thoughtsReady ? (
          <p className="empty-line">Thoughts can't be saved yet: the database needs its one-time update (the SQL from setup).</p>
        ) : items.length === 0 ? (
          <p className="empty-line">Nothing yet. Tap the plus to add what's on your mind.</p>
        ) : (
          items.map((t) => (
            <div key={t.id} className="food-row">
              <span className="food-body"><span className="food-name thought-name" dir="auto">{t.text}</span></span>
              <button className="icon-btn" aria-label={`Remove: ${t.text}`} onClick={() => void store.removeThought(date, t.id)}><Icon name="x" size={18} /></button>
            </div>
          ))
        )}
      </section>

      <button className="fab" aria-label="Add a thought" disabled={!store.thoughtsReady} onClick={() => setAdding(true)}>
        <Icon name="plus" size={26} />
      </button>

      {adding && (
        <Sheet label="Add a thought" onClose={close} footer={<button className="btn-primary" onClick={close}>Done</button>}>
          <div className="row">
            <h2 className="grow">In my mind</h2>
            <button className="icon-btn" aria-label="Close" onClick={close}><Icon name="x" /></button>
          </div>
          <form className="add-form food-bar" onSubmit={(e) => { e.preventDefault(); add() }}>
            <label className="sr-only" htmlFor="thought-input">A thought to note</label>
            <input id="thought-input" ref={input} autoFocus dir="auto" value={text} onChange={(e) => setText(e.target.value)}
              placeholder="What's on your mind?" maxLength={500} enterKeyHint="send" autoComplete="off" />
            <button className="bar-icon" aria-label="Add" disabled={!text.trim()}><Icon name="plus" /></button>
          </form>
          {items.length > 0 && (
            <div className="food-picker tone-butter">
              {items.map((t) => (
                <div key={t.id} className="food-row">
                  <span className="food-body"><span className="food-name thought-name" dir="auto">{t.text}</span></span>
                </div>
              ))}
            </div>
          )}
        </Sheet>
      )}

      {pastDays.length > 0 && (
        showEarlier ? (
          <>
            {pastDays.map((d) => (
              <section key={d} className="section tone-butter" aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
                <h3 className="part-label">{d === addDays(today, -1) ? 'Yesterday' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</h3>
                {store.thoughts[d].map((t) => (
                  <div key={t.id} className="food-row">
                    <span className="food-body"><span className="food-name thought-name" dir="auto">{t.text}</span></span>
                  </div>
                ))}
              </section>
            ))}
            <button className="earlier-btn" onClick={() => setShowEarlier(false)}>Hide earlier days</button>
          </>
        ) : (
          <button className="earlier-btn" onClick={() => setShowEarlier(true)}>Show earlier days</button>
        )
      )}
    </>
  )
}
