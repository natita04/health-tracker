import { useState, type ReactNode } from 'react'
import { readHomeView } from '../prefs'
import { tasksFor, type Store } from '../store'
import { formatTime, todayIso } from '../dates'
import { Badge, CAT_STYLE, Icon, type IconName, type Tone } from '../icons'
import DayHeader from './DayHeader'
import { celebrateDone, celebrateEvening, celebrateMorning, celebrateWater, useRise } from '../celebrate'
import { catInfo, PARTS, partOf, WATER_MAX, WATER_PORTION_L, type Category, type Task } from '../types'

// Sections in page order (after the tiles). Steps and water are tiles of their own.
const SECTIONS: { cat: Category; title: string }[] = [
  { cat: 'MEDS', title: 'Meds and supplements' },
  { cat: 'BEAUTY', title: 'Beauty' },
  { cat: 'LIFESTYLE', title: 'Lifestyle' },
  { cat: 'WEIGH', title: 'Weigh-in' },
]


// The same items grouped by when they happen. Each part gets its own color so the day reads like a path.
const PART_STYLE: { id: string; label: string; tone: Tone; icon: IconName }[] = [
  { id: 'morning', label: 'Morning', tone: 'butter', icon: 'sunrise' },
  { id: 'afternoon', label: 'Afternoon', tone: 'peach', icon: 'sun' },
  { id: 'evening', label: 'Evening', tone: 'lilac', icon: 'moon' },
  { id: 'any', label: 'Any time', tone: 'sand', icon: 'check-circle' },
]

export default function Today({ store, date, setDate, onSettings }: {
  store: Store; date: string; setDate: (d: string) => void; onSettings: () => void
}) {
  // Grouping is a setting (Settings > Home layout), read when Habits opens.
  const [view] = useState(readHomeView)
  const list = tasksFor(store.tasks, date)
  const done = store.done[date] ?? new Set<string>()

  // The daily workout first, then any other workouts (45 min days).
  const workouts = list.filter((t) => t.category === 'WORKOUT')
  const mainWorkout = workouts.find((t) => t.steps?.length) ?? workouts[0]
  const workoutRows = mainWorkout ? [mainWorkout, ...workouts.filter((t) => t !== mainWorkout)] : []
  const walks = list.filter((t) => t.category === 'WALK')
  const waters = list.filter((t) => t.category === 'WATER')
  // Water, steps and workout are tiles on top; everything else is grouped below.
  const rest = list.filter((t) => !['WATER', 'WALK', 'WORKOUT'].includes(t.category))

  // Everything on today's plan ticked: a perfect day.
  const allDone = list.length > 0 && list.every((t) => done.has(t.id))
  useRise(allDone && date <= todayIso(), date, () => celebrateDone(date))
  // All of the morning's (or the evening's) items ticked.
  const partDone = (p: 'morning' | 'evening') => {
    const items = list.filter((t) => partOf(t) === p)
    return items.length > 0 && items.every((t) => done.has(t.id))
  }
  useRise(partDone('morning') && date <= todayIso(), date, () => celebrateMorning(date))
  useRise(partDone('evening') && date <= todayIso(), date, () => celebrateEvening(date))

  return (
    <>
      <DayHeader store={store} title="Habits" date={date} setDate={setDate} allowFuture />

      <div key={date} className="stack-section fade">
        {list.length === 0 && (
          <section className="section tone-sage">
            <div className="section-head">
              <Badge name="check-circle" />
              <div>
                <h2>Nothing planned{store.tasks.length ? ' this day' : ' yet'}</h2>
                <div className="sub">Add habits like water, supplements or steps in Settings.</div>
              </div>
            </div>
            <div className="row settings-actions">
              <button className="btn btn-white" onClick={onSettings}>Go to Settings</button>
            </div>
          </section>
        )}
        {(walks.length > 0 || waters.length > 0 || workoutRows.length > 0 ) && (
          <div className="stack-tiles">
            {waters.map((t) => (
              <WaterTile key={t.id} task={t} date={date} done={done} goal={store.waterGoal} onSet={(n) => store.setWater(date, t, n)} />
            ))}
            {(walks.length > 0 || workoutRows.length > 0) && (
              <div className="tile-pair">
                {walks.map((t) => (
                  <WalkTile key={t.id} task={t} done={done.has(t.id)} onToggle={() => store.toggle(date, t, !done.has(t.id))} />
                ))}
                {workoutRows.map((t) => (
                  <WorkoutTile key={t.id} task={t} done={done.has(t.id)} onToggle={() => store.toggle(date, t, !done.has(t.id))} />
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'time' && PART_STYLE.map(({ id, label, tone, icon }) => {
          const items = rest.filter((t) => (partOf(t) ?? 'any') === id)
          if (!items.length) return null
          return (
            <Section key={id} tone={tone} icon={icon} title={label} counter={`${items.filter((t) => done.has(t.id)).length}/${items.length}`}>
              {items.map((t) => <TaskRow key={t.id} task={t} done={done.has(t.id)} showCat onToggle={() => store.toggle(date, t, !done.has(t.id))} />)}
            </Section>
          )
        })}

        {view === 'category' && SECTIONS.map(({ cat, title }) => {
          const items = list.filter((t) => t.category === cat)
          if (!items.length) return null
          const { tone, icon } = CAT_STYLE[cat]
          return (
            <Section key={cat} tone={tone} icon={icon} title={title} counter={`${items.filter((t) => done.has(t.id)).length}/${items.length}`}>
              <Rows items={items} done={done} onToggle={(t) => store.toggle(date, t, !done.has(t.id))} />
            </Section>
          )
        })}

      </div>
    </>
  )
}

function Section({ tone, icon, title, sub, counter, children }: {
  tone: string; icon: Parameters<typeof Badge>[0]['name']; title: string; sub?: string; counter?: string; children: ReactNode
}) {
  return (
    <section className={`section tone-${tone}`}>
      <div className="section-head">
        <Badge name={icon} />
        <div>
          <h2>{title}</h2>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {counter && <span className="counter">{counter}</span>}
      </div>
      {children}
    </section>
  )
}

/** A section's items under Morning / Afternoon / Evening / Any time, once any of them has a timing. */
function Rows({ items, done, onToggle }: { items: Task[]; done: Set<string>; onToggle: (t: Task) => void }) {
  const row = (t: Task) => <TaskRow key={t.id} task={t} done={done.has(t.id)} onToggle={() => onToggle(t)} />
  if (items.every((t) => !partOf(t))) return <>{items.map(row)}</>
  const groups = [...PARTS, { id: null, label: 'Any time' }]
    .map((p) => ({ ...p, items: items.filter((t) => partOf(t) === p.id) }))
    .filter((g) => g.items.length)
  return (
    <>
      {groups.map((g) => (
        <div key={g.label} className="part-group">
          <h3 className="part-label">{g.label}</h3>
          {g.items.map(row)}
        </div>
      ))}
    </>
  )
}

function TaskRow({ task, done, onToggle, showCat }: { task: Task; done: boolean; onToggle: () => void; showCat?: boolean }) {
  const note = task.details.trim()
  const cat = CAT_STYLE[task.category]
  return (
    <button className={`task-row ${done ? 'is-done' : ''}`} aria-pressed={done} onClick={onToggle}>
      <span className={`check ${done ? 'on' : ''}`} aria-hidden="true">{done && <Icon name="tick" size={16} strokeWidth={3} />}</span>
      <span className="task-body">
        <span className="task-title">
          <span className="task-title-text">{task.title}</span>
        </span>
        {note && <span className="task-note">{note}</span>}
      </span>
      {task.time_minutes != null && <span className="task-time">{formatTime(task.time_minutes)}</span>}
      {showCat && <span className={`row-cat tone-${cat.tone}`} aria-label={catInfo(task.category).label} role="img"><Icon name={cat.icon} size={16} /></span>}
    </button>
  )
}

/** Steps tile: icon and check on top, then the goal (steps or minutes), big. */
function WalkTile({ task, done, onToggle }: { task: Task; done: boolean; onToggle: () => void }) {
  // The goal, big: "Walk 6,500 steps" -> 6,500 steps, "Walk 30 min" -> 30 min, "Walk 3 km" -> 3 km;
  // otherwise the item's minutes; otherwise the title as is.
  const t = /([\d,.]+)\s*(steps?|min(?:utes?)?|km|kilometers?)\b/i.exec(task.title)
  const m = t ? [t[0], t[1], t[2]] : task.duration_min ? ['', String(task.duration_min), 'min'] : null
  return (
    <section className={`tile tone-${CAT_STYLE.WALK.tone} small-tile ${done ? 'is-done' : ''}`}>
      <Badge name="steps" />
      <div className="tile-main">
        <h3>Steps</h3>
        <p className="tile-amount">{m ? <><strong>{m[1]}</strong> {m[2]}</> : task.title}</p>
      </div>
      <button className={`check check-round ${done ? 'on' : ''}`} aria-pressed={done} aria-label={`${task.title} done`} onClick={onToggle}>
        {done && <Icon name="tick" size={18} strokeWidth={3} />}
      </button>
    </section>
  )
}

/** Water tile: icon and -/+ (0.5 L steps) on top, then litres so far. */
function WaterTile({ task, date, done, goal, onSet }: { task: Task; date: string; done: Set<string>; goal: number; onSet: (n: number) => void }) {
  let count = 0
  while (count < WATER_MAX && done.has(`${task.id}#${count + 1}`)) count++
  const litres = (n: number) => (n * WATER_PORTION_L).toFixed(1)
  // The cheer comes at 2 L (or at your goal, if that is lower).
  const cheerAt = Math.min(goal, 2)
  useRise(count * WATER_PORTION_L >= cheerAt && date <= todayIso(), `${date}:${task.id}`, () => celebrateWater(date, cheerAt))
  return (
    <section className={`tile tone-${CAT_STYLE.WATER.tone} small-tile hero-tile ${count * WATER_PORTION_L >= goal ? 'is-done' : ''}`}>
      <Badge name="droplet" />
      <div className="tile-main">
        <h3>Water</h3>
        <p className="tile-amount" aria-live="polite">
          <strong>{litres(count)}</strong> L{goal > 0 && <> of {goal} L</>}
        </p>
      </div>
      <span className="tile-controls">
          <button className="round-btn" aria-label={`Less water, ${WATER_PORTION_L} L`} disabled={count === 0} onClick={() => onSet(count - 1)}>
            <Icon name="minus" />
          </button>
          <button className="round-btn round-ink" aria-label={`More water, ${WATER_PORTION_L} L`} disabled={count >= WATER_MAX} onClick={() => onSet(count + 1)}>
            <Icon name="plus" />
          </button>
      </span>
      <div className="tile-bar" aria-hidden="true"><i style={{ width: `${Math.min(1, goal > 0 ? count * WATER_PORTION_L / goal : 0) * 100}%` }} /></div>
    </section>
  )
}

/** Workout tile, like steps: icon, name and length, and a check. */
function WorkoutTile({ task, done, onToggle }: { task: Task; done: boolean; onToggle: () => void }) {
  // The length, set like the steps goal: the item's minutes, else a length in its name or note
  // ("45 minutes", "45 mins", "45m", "45 דקות").
  const LEN = /(\d+)\s*(?:minutes?|mins?|m|דקות|דק['׳]?)(?![a-z])/i
  const inTitle = LEN.exec(task.title)
  const min = task.duration_min ?? Number((inTitle ?? LEN.exec(task.details))?.[1] ?? 0)
  // A length in the name moves to the big line: "Pilates 45 minutes" -> Pilates / 45 min.
  const title = inTitle ? task.title.replace(inTitle[0], '').replace(/\s*[·,\-–]\s*$|^\s*[·,\-–]\s*/g, '').trim() || 'Workout' : task.title
  return (
    <section className={`tile tone-${CAT_STYLE.WORKOUT.tone} small-tile ${done ? 'is-done' : ''}`}>
      <Badge name="dumbbell" />
      <div className="tile-main">
        <h3>{title}</h3>
        <p className="tile-amount">{min ? <><strong>{min}</strong> min</> : task.details || 'Done for today?'}</p>
      </div>
      <button className={`check check-round ${done ? 'on' : ''}`} aria-pressed={done} aria-label={`${task.title} done`} onClick={onToggle}>
        {done && <Icon name="tick" size={18} strokeWidth={3} />}
      </button>
    </section>
  )
}

