import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import type { Store } from '../store'
import { todayIso } from '../dates'
import { Badge, CAT_STYLE, Icon } from '../icons'
import DayHeader from './DayHeader'
import { partOfDay, type FoodEntry, type FoodIdea, type FoodInput, type FoodPhoto, type PartOfDay, type SavedFood } from '../types'
import type { IconName } from '../icons'

const SAVED_SHOWN = 5
/** Hebrew alphabet without final forms (no word starts with one). */
const HEBREW_LETTERS = [...'אבגדהוזחטיכלמנסעפצקרשת']
/** Below this many grams to go, no "ideas" nudge. */
const GAP_MIN = 5
const PHOTO_MAX_SIDE = 1280

const PART: Record<PartOfDay, { icon: IconName; label: string }> = {
  morning: { icon: 'sunrise', label: 'Morning' },
  afternoon: { icon: 'sun', label: 'Afternoon' },
  evening: { icon: 'moon', label: 'Evening' },
}

const PART_TONE: Record<PartOfDay, string> = { morning: 'butter', afternoon: 'peach', evening: 'lilac' }

/** A progress ring for the hero, with its numbers inside. */
function Ring({ label, value, goal, tone, big, sub }: { label: string; value: number; goal: number; tone: string; big: string; sub: ReactNode }) {
  const size = 120, stroke = 10, r = (size - stroke) / 2, c = 2 * Math.PI * r
  const frac = goal > 0 ? Math.min(1, value / goal) : 0
  return (
    <div className={`ring tone-${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        {frac > 0 && <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeDasharray={`${c * frac} ${c}`} />}
      </svg>
      <div className="ring-in">
        <span className="ring-label">{label}</span>
        <span className="ring-big">{big}</span>
        <span className="ring-sub">{sub}</span>
      </div>
    </div>
  )
}

/** Saved meals, most eaten first (by name, in the loaded history), then most recently used. */
function rankSaved(saved: SavedFood[], food: FoodEntry[]) {
  const uses = new Map<string, number>()
  for (const f of food) uses.set(f.name, (uses.get(f.name) ?? 0) + 1)
  return [...saved].sort((a, b) => (uses.get(b.name) ?? 0) - (uses.get(a.name) ?? 0) || b.last_used.localeCompare(a.last_used))
}

/** Shrinks a photo to at most PHOTO_MAX_SIDE px and re-encodes it as JPEG, so uploads stay small. */
// The browser's own speech-to-text (Chrome on Android, Safari on iPhone). Not in every browser,
// so the mic only shows where it's there.
type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null; onerror: (() => void) | null
  start: () => void; stop: () => void
}
const RecognitionCtor = (window as unknown as Record<string, (new () => Recognition) | undefined>).SpeechRecognition
  ?? (window as unknown as Record<string, (new () => Recognition) | undefined>).webkitSpeechRecognition

/** Speak into the text box: what you say is added after what's already typed, live as you talk. */
function useDictation(text: string, setText: (t: string) => void) {
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => () => rec.current?.stop(), [])
  function startListening() {
    if (!RecognitionCtor || rec.current) return
    const r = new RecognitionCtor()
    const before = text.trim()
    // Hebrew when it's one of the phone's languages (meal names are mostly Hebrew), else the phone's own.
    r.lang = navigator.languages.find((l) => l.startsWith('he')) ?? navigator.language
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      const said = Array.from(e.results, (res) => res[0].transcript).join('').trim()
      setText([before, said].filter(Boolean).join(' ').slice(0, 300))
    }
    r.onend = r.onerror = () => { rec.current = null; setListening(false) }
    rec.current = r
    setListening(true)
    r.start()
  }
  return { canListen: Boolean(RecognitionCtor), listening, startListening, stopListening: () => rec.current?.stop() }
}

async function shrinkPhoto(file: File): Promise<FoodPhoto> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return { data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1], media_type: 'image/jpeg' }
}

/** Protein to one decimal, without a trailing ".0". */
const g1 = (n: number) => String(Math.round(n * 10) / 10)
const num = (n: number) => Math.round(n).toLocaleString('en-US')
const meta = (f: FoodInput) => `${Math.round(f.kcal)} kcal · ${g1(f.protein)} g protein · ${g1(f.carbs)} g carbs · ${g1(f.fat)} g fat`

/** What the confirm sheet is editing: a new meal (from an estimate or typed in), one already logged, or a saved meal's defaults. */
interface Draft {
  entry?: FoodEntry
  saved?: SavedFood
  name: string
  kcal: string
  protein: string
  carbs: string
  fat: string
  items?: (FoodInput & { basis?: string })[]
  basis?: string
  note?: string
}

/** Text in a number field -> number, or null if it isn't one (commas count as decimal points). */
const parseNum = (t: string, max: number) => {
  const n = Number(t.replace(',', '.'))
  return t.trim() !== '' && n >= 0 && n <= max ? n : null
}

export default function Food({ store, date, setDate }: { store: Store; date: string; setDate: (d: string) => void }) {
  const isToday = date === todayIso()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [ideasOpen, setIdeasOpen] = useState(false)
  const [managing, setManaging] = useState(false)
  const goals = store.foodGoals

  const entries = store.food.filter((f) => f.date === date)
  const kcal = Math.round(entries.reduce((s, f) => s + f.kcal, 0))
  const protein = Math.round(entries.reduce((s, f) => s + f.protein, 0) * 10) / 10
  const carbs = Math.round(entries.reduce((s, f) => s + f.carbs, 0) * 10) / 10
  const fat = Math.round(entries.reduce((s, f) => s + f.fat, 0) * 10) / 10

  return (
    <>
      <DayHeader store={store} title="Food" date={date} setDate={setDate} />

      <section className="hero food-hero" aria-label="Totals for the day">
        <div className="food-rings">
          <Ring label="Calories" value={kcal} goal={goals.kcal} tone="peach"
            big={kcal.toLocaleString('en-US')}
            sub={goals.kcal - kcal >= 0 ? `${(goals.kcal - kcal).toLocaleString('en-US')} left` : <span className="over">{(kcal - goals.kcal).toLocaleString('en-US')} over</span>} />
          <Ring label="Protein" value={protein} goal={goals.protein} tone="sage"
            big={`${g1(protein)} g`}
            sub={goals.protein - protein > 0 ? `${g1(Math.round((goals.protein - protein) * 10) / 10)} g to go` : 'Goal reached'} />
        </div>
        <div className="food-macros">
          <span>Carbs <strong>{g1(carbs)} g</strong></span>
          <span>Fat <strong>{g1(fat)} g</strong></span>
        </div>
        {/* Ideas are about the rest of today, so only on today. */}
        {store.foodReady && isToday && goals.protein - protein >= GAP_MIN && (
          <button className="hint-chip food-ideas" onClick={() => setIdeasOpen(true)}><Icon name="sparkle" size={14} />Get protein ideas</button>
        )}
      </section>

      {!store.foodReady && (
        <p className="banner small">The food log can't be saved yet: the database needs its one-time update (the SQL from setup).</p>
      )}


      <section className={`section tone-${CAT_STYLE.FOOD.tone}`}>
        <div className="section-head">
          <Badge name="apple" />
          <div>
            <h2>{isToday ? 'Eaten today' : 'Eaten'}</h2>
          </div>
          <span className="counter">{entries.length}</span>
        </div>
        {entries.length === 0 ? (
          <p className="empty-line">{isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}</p>
        ) : (
          entries.map((f) => (
            <div key={f.id} className="food-row">
              <span className={`part-icon tone-${PART_TONE[partOfDay(f.created_at)]}`} aria-hidden="true">
                <Icon name={PART[partOfDay(f.created_at)].icon} />
              </span>
              <button className="food-body food-edit" onClick={() => setEditing(f)} aria-label={`Edit ${f.name}`}>
                <span className="food-name" dir="auto">{f.name}</span>
                <span className="food-meta">{Math.round(f.kcal)} kcal · Protein {g1(f.protein)} · Carbs {g1(f.carbs)} · Fat {g1(f.fat)} g</span>
              </button>
            </div>
          ))
        )}
      </section>

      {store.savedFoods.length > 0 && (
        <button className="text-btn more-btn" onClick={() => setManaging(true)}>My meals ({store.savedFoods.length})</button>
      )}

      <button className="fab" aria-label="Add food" onClick={() => setAdding(true)} disabled={!store.foodReady}>
        <Icon name="plus" size={26} />
      </button>

      {managing && <MyMealsSheet store={store} onClose={() => setManaging(false)} />}
      {adding && <AddSheet store={store} date={date} onClose={() => setAdding(false)} />}
      {ideasOpen && (
        <IdeasSheet store={store} date={date} kcalLeft={Math.max(0, goals.kcal - kcal)}
          proteinLeft={Math.max(0, goals.protein - protein)} onClose={() => setIdeasOpen(false)} />
      )}
      {editing && (
        <Sheet label="Edit meal" onClose={() => setEditing(null)}>
          <FoodForm
            draft={{ entry: editing, name: editing.name, kcal: String(editing.kcal), protein: g1(editing.protein), carbs: g1(editing.carbs), fat: g1(editing.fat) }}
            onCancel={() => setEditing(null)}
            onRemove={() => { void store.removeFood(editing.id); setEditing(null) }}
            onSave={(f) => { void store.updateFood({ ...editing, ...f }); setEditing(null) }}
          />
        </Sheet>
      )}
    </>
  )
}

/** Every saved meal in one list: search, tap to change its numbers, or remove it. */
function MyMealsSheet({ store, onClose }: { store: Store; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<SavedFood | null>(null)
  const list = rankSaved(store.savedFoods, store.food).filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()))

  if (editing) {
    const s = editing
    return (
      <Sheet label="Edit saved meal" onClose={onClose}>
        <FoodForm
          draft={{ saved: s, name: s.name, kcal: String(s.kcal), protein: g1(s.protein), carbs: g1(s.carbs), fat: g1(s.fat) }}
          onCancel={() => setEditing(null)}
          cancelLabel="Back"
          onRemove={() => { if (confirm('Remove this from My meals?')) { void store.removeSavedFood(s.id); setEditing(null) } }}
          onSave={(f) => { void store.updateSavedFood({ ...s, ...f }); setEditing(null) }}
        />
      </Sheet>
    )
  }
  return (
    <Sheet label="My meals" onClose={onClose} footer={<button className="btn-primary" onClick={onClose}>Done</button>}>
      <h2>My meals</h2>
      <input type="search" dir="auto" placeholder="Search my meals" aria-label="Search my meals" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length === 0 ? (
        <p className="empty-line">{store.savedFoods.length === 0 ? 'No saved meals yet.' : 'No meals match.'}</p>
      ) : (
        list.map((s) => (
          <div key={s.id} className="food-row">
            <button className="food-body food-edit" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
              <span className="food-name" dir="auto">{s.name}</span>
              <span className="food-meta">{meta(s)}</span>
            </button>
            <button className="icon-btn" aria-label={`Remove ${s.name}`}
              onClick={() => { if (confirm('Remove this from My meals?')) void store.removeSavedFood(s.id) }}>
              <Icon name="x" />
            </button>
          </div>
        ))
      )}
    </Sheet>
  )
}

/** With a footer the sheet is a fixed 90% of the screen: the middle scrolls, the footer stays at the bottom. */
export function Sheet({ label, onClose, footer, children }: { label: string; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className={`dialog ${footer ? 'sheet-tall' : 'stack'}`} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {footer ? <><div className="sheet-body stack">{children}</div><div className="sheet-footer">{footer}</div></> : children}
      </div>
    </div>
  )
}

/** Everything about adding food: type and estimate, enter numbers, or pick from My meals. */
function AddSheet({ store, date, onClose }: { store: Store; date: string; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [showAll, setShowAll] = useState(false)
  /** how many of each saved meal were added while the sheet is open (shown on the stepper) */
  const [added, setAdded] = useState<Record<string, number>>({})
  const [editingSaved, setEditingSaved] = useState<SavedFood | null>(null)

  // Most eaten first: how many times each name was logged in the loaded history (last 120 days),
  // then the most recently used. Typing narrows the list down.
  // Ranked once when the sheet opens, so a row doesn't jump while you tap +.
  const [order] = useState(() => rankSaved(store.savedFoods, store.food).map((s) => s.id))
  const ranked = [...store.savedFoods].sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id)
    return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib) // newly saved ones first
  })
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const { canListen, listening, startListening, stopListening } = useDictation(text, (t) => { setText(t); setShowAll(false) })

  function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so picking the same photo again still fires
    if (!file) return
    shrinkPhoto(file).then((p) => estimate(p), () => setDraft({
      name: text.trim(), kcal: '', protein: '', carbs: '', fat: '', note: "Couldn't read that photo, so fill in the numbers yourself.",
    }))
  }
  const q = text.trim().toLowerCase()
  const [letter, setLetter] = useState<string | null>(null)
  // Hebrew first letters your saved meals start with, in alphabet order.
  // Which letters your saved meals start with; the whole alphabet shows, the rest disabled.
  const used = new Set(store.savedFoods.map((s) => s.name.trim()[0]))
  const matches = ranked.filter((s) =>
    (!q || s.name.toLowerCase().includes(q)) && (!letter || s.name.trim().startsWith(letter)))
  const shown = showAll ? matches : matches.slice(0, SAVED_SHOWN)

  async function estimate(photo?: FoodPhoto) {
    const v = text.trim()
    if ((!v && !photo) || busy) return
    setBusy(true)
    try {
      const e = await store.estimateFood(v, photo)
      if (!e.items.length && !e.kcal) throw new Error("couldn't spot any food")
      setDraft({ name: e.name || v, kcal: String(Math.round(e.kcal)), protein: g1(e.protein), carbs: g1(e.carbs), fat: g1(e.fat), items: e.items, basis: e.basis })
    } catch (e) {
      const why = e instanceof Error && e.message ? ` (${e.message})` : ''
      setDraft({ name: v, kcal: '', protein: '', carbs: '', fat: '', note: `Couldn't estimate this right now${why}, so fill in the numbers yourself.` })
    } finally {
      setBusy(false)
    }
  }

  if (editingSaved) {
    const s = editingSaved
    return (
      <Sheet label="Edit saved meal" onClose={onClose}>
        <FoodForm
          draft={{ saved: s, name: s.name, kcal: String(s.kcal), protein: g1(s.protein), carbs: g1(s.carbs), fat: g1(s.fat) }}
          onCancel={() => setEditingSaved(null)}
          cancelLabel="Back"
          onRemove={() => { if (confirm('Remove this from My meals?')) { void store.removeSavedFood(s.id); setEditingSaved(null) } }}
          onSave={(f) => { void store.updateSavedFood({ ...s, ...f }); setEditingSaved(null) }}
        />
      </Sheet>
    )
  }

  if (draft?.items && draft.items.length > 1) {
    return (
      <Sheet label="Check the numbers" onClose={onClose}>
        <ItemsForm
          name={draft.name}
          items={draft.items}
          onBack={() => setDraft(null)}
          onSave={(list, remember) => {
            // One after another, so they show up in the order they were listed.
            void (async () => { for (const f of list) await store.addFood(date, f, remember) })()
            onClose()
          }}
        />
      </Sheet>
    )
  }

  if (draft) {
    return (
      <Sheet label="Add a meal" onClose={onClose}>
        <FoodForm
          draft={draft}
          onCancel={() => setDraft(null)}
          cancelLabel="Back"
          onSave={(f, remember) => { void store.addFood(date, f, remember); onClose() }}
        />
      </Sheet>
    )
  }

  return (
    <Sheet label="Add food" onClose={onClose} footer={<button className="btn-primary" onClick={onClose}>Done</button>}>
      <div className="row">
        <h2 className="grow">Add food</h2>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
      </div>
      <form className="add-form food-bar" onSubmit={(e) => { e.preventDefault(); stopListening(); void estimate() }}>
        <button type="button" className="bar-icon" aria-label="Enter the numbers myself" disabled={busy}
          onClick={() => setDraft({ name: text.trim(), kcal: '', protein: '', carbs: '', fat: '' })}>
          <Icon name="plus" />
        </button>
        <button type="button" className="bar-icon" aria-label="Take a photo" disabled={busy}
          onClick={() => cameraInput.current?.click()}>
          <Icon name="camera" />
        </button>
        <button type="button" className="bar-icon" aria-label="Pick a photo from the gallery" disabled={busy}
          onClick={() => galleryInput.current?.click()}>
          <Icon name="image" />
        </button>
        {canListen && (
          <button type="button" className={`bar-icon ${listening ? 'listening' : ''}`} aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Say what you ate'} disabled={busy}
            onClick={() => (listening ? stopListening() : startListening())}>
            <Icon name="mic" />
          </button>
        )}
        <label className="sr-only" htmlFor="food-input">What did you eat?</label>
        <input id="food-input" dir="auto" value={text} onChange={(e) => { setText(e.target.value); setShowAll(false) }}
          placeholder={listening ? 'Listening…' : 'What did you eat?'} maxLength={300} enterKeyHint="send" autoComplete="off" autoFocus disabled={busy} />
        <button className="bar-icon" aria-label="Estimate calories and protein" disabled={!q || busy}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="sparkle" />}
        </button>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
        <input ref={galleryInput} type="file" accept="image/*" hidden onChange={onPhoto} />
      </form>
      {busy && <p className="muted small" role="status">Estimating…</p>}

      <div className={`food-picker tone-${CAT_STYLE.FOOD.tone}`}>
        {store.savedFoods.length > 0 && (
          <div className="letter-row" role="group" aria-label="Filter by first letter" dir="rtl">
            {HEBREW_LETTERS.map((l) => (
              <button key={l} type="button" className={`letter ${letter === l ? 'on' : ''}`} aria-pressed={letter === l} disabled={!used.has(l)}
                onClick={() => { setLetter(letter === l ? null : l); setShowAll(false) }}>
                {l}
              </button>
            ))}
          </div>
        )}
        {store.savedFoods.length === 0 ? (
          <p className="empty-line">Meals you add are kept here, so next time it's one tap.</p>
        ) : matches.length === 0 ? null : (
          <>
            {shown.map((s) => {
              return (
                <div key={s.id} className="food-row">
                  <button className="food-body food-edit" aria-label={`Edit ${s.name}`} onClick={() => setEditingSaved(s)}>
                    <span className="food-name" dir="auto">{s.name}</span>
                    <span className="food-meta">{meta(s)}</span>
                  </button>
                  {showAll && (
                    <button className="icon-btn" aria-label={`Forget ${s.name}`}
                      onClick={() => { if (confirm('Remove this from My meals?')) void store.removeSavedFood(s.id) }}>
                      <Icon name="x" />
                    </button>
                  )}
                  <Stepper name={s.name} count={added[s.name] ?? 0}
                    onAdd={() => {
                      void store.addFood(date, { name: s.name, kcal: s.kcal, protein: s.protein, carbs: s.carbs, fat: s.fat }, true)
                      setAdded((p) => ({ ...p, [s.name]: (p[s.name] ?? 0) + 1 }))
                    }}
                    onRemove={() => {
                      if (removeLatest(store, date, s.name)) setAdded((p) => ({ ...p, [s.name]: Math.max(0, (p[s.name] ?? 0) - 1) }))
                    }} />
                </div>
              )
            })}
            {(matches.length > SAVED_SHOWN || showAll) && (
              <button className="text-btn more-btn" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show less' : `Show all ${matches.length} (or remove)`}
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

/** Takes back the most recently logged meal with this name on this day. False if it's still being saved. */
function removeLatest(store: Store, date: string, name: string) {
  const last = store.food.filter((f) => f.date === date && f.name === name).pop()
  if (!last || last.id.startsWith('temp-')) return false
  void store.removeFood(last.id)
  return true
}

/** A + button that becomes − 2 + once something was added, so you can log two portions or take one back. */
function Stepper({ name, count, onAdd, onRemove }: { name: string; count: number; onAdd: () => void; onRemove: () => void }) {
  if (count === 0) {
    return (
      <button className="add-small" aria-label={`Add ${name}`} onClick={onAdd}><Icon name="plus" /></button>
    )
  }
  return (
    <div className="stepper" role="group" aria-label={name}>
      <button aria-label={`Remove one ${name}`} onClick={onRemove}><Icon name="minus" /></button>
      <span className="stepper-count" aria-live="polite">{count}</span>
      <button aria-label={`Add another ${name}`} onClick={onAdd}><Icon name="plus" /></button>
    </div>
  )
}

function FoodForm({ draft, onCancel, cancelLabel = 'Cancel', onSave, onRemove }: {
  draft: Draft
  onCancel: () => void
  cancelLabel?: string
  onSave: (f: FoodInput, remember: boolean) => void
  onRemove?: () => void
}) {
  const [name, setName] = useState(draft.name)
  const [kcalText, setKcal] = useState(draft.kcal)
  const [proteinText, setProtein] = useState(draft.protein)
  const [carbsText, setCarbs] = useState(draft.carbs)
  const [fatText, setFat] = useState(draft.fat)
  const [remember, setRemember] = useState(true)
  const isNew = !draft.entry && !draft.saved
  const kcal = Number(kcalText.replace(',', '.'))
  const protein = Number(proteinText.replace(',', '.'))
  const carbs = Number(carbsText.replace(',', '.'))
  const fat = Number(fatText.replace(',', '.'))
  const valid = name.trim() !== '' && kcalText.trim() !== '' && proteinText.trim() !== '' && carbsText.trim() !== '' && fatText.trim() !== ''
    && kcal >= 0 && kcal <= 10000 && protein >= 0 && protein <= 1000 && carbs >= 0 && carbs <= 1000 && fat >= 0 && fat <= 1000

  return (
    <form className="stack"
      onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ name: name.trim(), kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, carbs: Math.round(carbs * 10) / 10, fat: Math.round(fat * 10) / 10 }, remember) }}>
      <h2>{draft.saved ? 'Edit saved meal' : isNew ? (draft.note || !draft.kcal ? 'Add a meal' : 'Check the numbers') : 'Edit meal'}</h2>
      {draft.note && <p className="banner small">{draft.note}</p>}
      {draft.saved && <p className="muted small">Changes what one tap adds from now on. Meals already logged stay as they are.</p>}
      {isNew && draft.kcal && !draft.note && <p className="muted small">{draft.basis ? `Worked out from ${draft.basis}. ` : ''}An estimate, so tweak anything that looks off.</p>}
      <label>What you ate
        <input dir="auto" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus={!name} />
      </label>
      <div className="grid2">
        <label>Calories (kcal)
          <input inputMode="numeric" value={kcalText} onChange={(e) => setKcal(e.target.value)} placeholder="e.g. 350" autoFocus={Boolean(name) && !kcalText} />
        </label>
        <label>Protein (g)
          <input inputMode="decimal" value={proteinText} onChange={(e) => setProtein(e.target.value)} placeholder="e.g. 25" />
        </label>
        <label>Carbs (g)
          <input inputMode="decimal" value={carbsText} onChange={(e) => setCarbs(e.target.value)} placeholder="e.g. 40" />
        </label>
        <label>Fat (g)
          <input inputMode="decimal" value={fatText} onChange={(e) => setFat(e.target.value)} placeholder="e.g. 12" />
        </label>
      </div>
      {isNew && (
        <button type="button" className="remember" aria-pressed={remember} onClick={() => setRemember(!remember)}>
          <span className={`check ${remember ? 'on' : ''}`} aria-hidden="true">{remember && <Icon name="tick" size={16} strokeWidth={3} />}</span>
          Save to My meals
        </button>
      )}
      <div className="row end">
        {onRemove && <button type="button" className="btn btn-danger" onClick={onRemove}>Remove</button>}
        <span className="grow" />
        <button type="button" className="btn btn-muted" onClick={onCancel}>{cancelLabel}</button>
        <button className="btn btn-ink" disabled={!valid}>{isNew ? 'Add' : 'Save'}</button>
      </div>
    </form>
  )
}

interface ItemRow { key: number; name: string; kcal: string; protein: string; carbs: string; fat: string; basis?: string }

/** A meal estimated as several foods: fix any item, then log it as one meal or item by item. */
function ItemsForm({ name: initialName, items, onBack, onSave }: {
  name: string
  items: (FoodInput & { basis?: string })[]
  onBack: () => void
  onSave: (list: FoodInput[], remember: boolean) => void
}) {
  const [name, setName] = useState(initialName)
  const [rows, setRows] = useState<ItemRow[]>(() =>
    items.map((i, n) => ({ key: n, name: i.name, kcal: String(Math.round(i.kcal)), protein: g1(i.protein), carbs: g1(i.carbs), fat: g1(i.fat), basis: i.basis })))
  const [separate, setSeparate] = useState(false)
  const [remember, setRemember] = useState(true)

  const parsed = rows.map((r) => ({ name: r.name.trim(), kcal: parseNum(r.kcal, 10000), protein: parseNum(r.protein, 1000), carbs: parseNum(r.carbs, 1000), fat: parseNum(r.fat, 1000) }))
  const rowValid = parsed.map((p) => p.name !== '' && p.kcal != null && p.protein != null && p.carbs != null && p.fat != null)
  const totalKcal = Math.round(parsed.reduce((s, p) => s + (p.kcal ?? 0), 0))
  const totalProtein = Math.round(parsed.reduce((s, p) => s + (p.protein ?? 0), 0) * 10) / 10
  const totalCarbs = Math.round(parsed.reduce((s, p) => s + (p.carbs ?? 0), 0) * 10) / 10
  const totalFat = Math.round(parsed.reduce((s, p) => s + (p.fat ?? 0), 0) * 10) / 10
  const valid = rows.length > 0 && rowValid.every(Boolean) && (separate || name.trim() !== '')

  const set = (key: number, patch: Partial<ItemRow>) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function save() {
    if (!valid) return
    const list = parsed.map((p) => ({ name: p.name, kcal: Math.round(p.kcal!), protein: Math.round(p.protein! * 10) / 10, carbs: Math.round(p.carbs! * 10) / 10, fat: Math.round(p.fat! * 10) / 10 }))
    onSave(separate ? list : [{ name: name.trim(), kcal: totalKcal, protein: totalProtein, carbs: totalCarbs, fat: totalFat }], remember)
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}>
      <h2>Check the numbers</h2>
      <p className="muted small">An estimate, so fix any item that looks off.</p>

      <div className="food-items-edit" aria-label="Items">
        {rows.map((r, i) => (
          <div key={r.key} className="item-edit">
            <div className="row item-edit-top">
              <label className="sr-only" htmlFor={`item-name-${r.key}`}>Item {i + 1}</label>
              <input id={`item-name-${r.key}`} dir="auto" value={r.name} maxLength={200} placeholder="Food"
                className={r.name.trim() ? '' : 'invalid'} onChange={(e) => set(r.key, { name: e.target.value })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name || 'item'}`}
                onClick={() => setRows((p) => p.filter((x) => x.key !== r.key))}>
                <Icon name="x" />
              </button>
            </div>
            {r.basis && <p className="muted small">{r.basis}</p>}
            <div className="item-edit-nums">
              <label className="unit-field">
                <span className="sr-only">Calories for {r.name}</span>
                <input inputMode="numeric" value={r.kcal} placeholder="0" className={parsed[i].kcal == null ? 'invalid' : ''}
                  onChange={(e) => set(r.key, { kcal: e.target.value })} />
                <span aria-hidden="true">kcal</span>
              </label>
              <label className="unit-field">
                <span className="sr-only">Protein for {r.name}</span>
                <input inputMode="decimal" value={r.protein} placeholder="0" className={parsed[i].protein == null ? 'invalid' : ''}
                  onChange={(e) => set(r.key, { protein: e.target.value })} />
                <span aria-hidden="true">g protein</span>
              </label>
              <label className="unit-field">
                <span className="sr-only">Carbs for {r.name}</span>
                <input inputMode="decimal" value={r.carbs} placeholder="0" className={parsed[i].carbs == null ? 'invalid' : ''}
                  onChange={(e) => set(r.key, { carbs: e.target.value })} />
                <span aria-hidden="true">g carbs</span>
              </label>
              <label className="unit-field">
                <span className="sr-only">Fat for {r.name}</span>
                <input inputMode="decimal" value={r.fat} placeholder="0" className={parsed[i].fat == null ? 'invalid' : ''}
                  onChange={(e) => set(r.key, { fat: e.target.value })} />
                <span aria-hidden="true">g fat</span>
              </label>
            </div>
          </div>
        ))}
        <button type="button" className="text-btn add-item-btn"
          onClick={() => setRows((p) => [...p, { key: Math.max(-1, ...p.map((x) => x.key)) + 1, name: '', kcal: '', protein: '', carbs: '', fat: '' }])}>
          + Add an item
        </button>
        <div className="items-total" aria-live="polite">
          <span className="grow">Total</span>
          <strong>{num(totalKcal)} kcal</strong>
          <strong>{g1(totalProtein)} g protein</strong>
          <strong>{g1(totalCarbs)} g carbs</strong>
          <strong>{g1(totalFat)} g fat</strong>
        </div>
      </div>

      <div className="stack-tight">
        <span className="label">Add as</span>
        <div className="segmented segmented-2" role="group" aria-label="Add as">
          <button type="button" aria-pressed={!separate} onClick={() => setSeparate(false)}>One meal</button>
          <button type="button" aria-pressed={separate} onClick={() => setSeparate(true)}>Separate items</button>
        </div>
      </div>
      {!separate && (
        <label>Meal name
          <input dir="auto" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </label>
      )}

      <button type="button" className="remember" aria-pressed={remember} onClick={() => setRemember(!remember)}>
        <span className={`check ${remember ? 'on' : ''}`} aria-hidden="true">{remember && <Icon name="tick" size={16} strokeWidth={3} />}</span>
        {separate ? `Save each item to My meals` : 'Save to My meals'}
      </button>
      <div className="row end">
        <span className="grow" />
        <button type="button" className="btn btn-muted" onClick={onBack}>Back</button>
        <button className="btn btn-ink" disabled={!valid}>{separate ? `Add ${rows.length} items` : 'Add'}</button>
      </div>
    </form>
  )
}

/** Ideas for the rest of the day that fit the calories left, your own meals first. */
function IdeasSheet({ store, date, kcalLeft, proteinLeft, onClose }: {
  store: Store; date: string; kcalLeft: number; proteinLeft: number; onClose: () => void
}) {
  const [ideas, setIdeas] = useState<FoodIdea[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<Record<number, number>>({})
  const started = useRef(false)

  const request = () => {
    // Your 40 most eaten saved meals, so ideas can come from what you actually eat.
    const meals = rankSaved(store.savedFoods, store.food).slice(0, 40).map(({ name, kcal, protein, carbs, fat }) => ({ name, kcal, protein, carbs, fat }))
    store.suggestFood(Math.round(kcalLeft), Math.round(proteinLeft * 10) / 10, meals)
      .then(setIdeas, (e) => setError(e instanceof Error ? e.message : String(e)))
  }
  const ask = () => { setIdeas(null); setError(null); request() }
  // Ask once when the sheet opens (the ref keeps a double-mounted effect from asking twice).
  useEffect(() => {
    if (started.current) return
    started.current = true
    request()
  })

  return (
    <Sheet label="Ideas" onClose={onClose}>
      <div className="row">
        <h2 className="grow">Ideas</h2>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
      </div>
      <p className="muted small">{g1(proteinLeft)} g protein to go, {num(kcalLeft)} kcal left today.</p>
      {error ? (
        <p className="banner small">Couldn't get ideas right now ({error}).</p>
      ) : !ideas ? (
        <p className="empty-line row"><span className="spinner spinner-ink" aria-hidden="true" />Thinking…</p>
      ) : (
        <div className={`food-picker tone-${CAT_STYLE.FOOD.tone}`}>
          {ideas.map((i, n) => (
            <div key={n} className="food-row">
              <span className="food-body">
                <span className="food-name" dir="auto">{i.name}</span>
                <span className="food-meta">{meta(i)}{i.mine ? ' · My meals' : ''}</span>
              </span>
              <Stepper name={i.name} count={added[n] ?? 0}
                onAdd={() => {
                  void store.addFood(date, { name: i.name, kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat }, true)
                  setAdded((p) => ({ ...p, [n]: (p[n] ?? 0) + 1 }))
                }}
                onRemove={() => {
                  if (removeLatest(store, date, i.name)) setAdded((p) => ({ ...p, [n]: Math.max(0, (p[n] ?? 0) - 1) }))
                }} />
            </div>
          ))}
        </div>
      )}
      <div className="row end">
        <button className="btn btn-muted" onClick={ask} disabled={!error && !ideas}>Other ideas</button>
        <button className="btn btn-ink" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  )
}
