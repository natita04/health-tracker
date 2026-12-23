import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isOn, type Store } from '../store'
import { Icon, type IconName } from '../icons'
import { ALL_DAYS, isReminder } from '../types'
import { readHomeView, saveHomeView, type HomeView } from '../prefs'
import { useSpotify } from '../workouts/spotify'
import Plan, { GoalsCard, LETTER, ReminderDevice, StepsGoalRows, WEEK } from './Plan'

export type MenuPage = 'hub' | 'habits' | 'home' | 'goals' | 'activity' | 'notifications'

const TITLES: Record<MenuPage, string> = {
  hub: 'Settings', habits: 'My habits', home: 'Home layout', goals: 'Water and food',
  activity: 'Steps and workouts', notifications: 'Reminders',
}

const FULL: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' }

const countDays = (mask: number | null) => WEEK.filter(([, b]) => (mask ?? ALL_DAYS) & (1 << b)).length
const daysHint = (mask: number | null) => { const n = countDays(mask); return n === 7 ? 'Every day' : n === 0 ? 'No days yet' : `${n} day${n === 1 ? '' : 's'} a week` }

/**
 * The menu: a hub of grouped rows, one page each.
 *   Plan            your habits and reminders
 *   Goals           amounts and weekdays for water, food, steps and workouts
 *   Reminders       the device switch and your reminders, together
 *   Account         backup, setup, log out
 */
export default function Settings({ store, page, go, back }: { store: Store; page: MenuPage; go: (p: MenuPage) => void; back: () => void }) {
  const intakeOn = isOn(store, 'WATER') || isOn(store, 'FOOD')
  const reminders = store.tasks.filter(isReminder).length

  // Move focus to the new page's title so keyboard and screen reader users aren't left on a removed button.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [page])

  return (
    <>
      <header className="page-head">
        <button className="circle-btn muted-bg" aria-label={page === 'hub' ? 'Close settings' : 'Back'} onClick={back}>
          <Icon name={page === 'hub' ? 'x' : 'chevron-left'} />
        </button>
        <h1 ref={title} tabIndex={-1} className="brand-name">{TITLES[page]}</h1>
      </header>

      {page === 'hub' && (
        <div className="settings stack-section fade">
          <Group title="Plan">
            <Row icon="list" label="Habits" onClick={() => go('habits')} />
            <Row icon="bell" label="Reminders" hint={reminders ? `${reminders} set` : undefined} onClick={() => go('notifications')} />
          </Group>
          {(intakeOn || isOn(store, 'WALK') || isOn(store, 'WORKOUT')) && (
            <Group title="Goals">
              {intakeOn && <Row icon="droplet" label="Water and food" onClick={() => go('goals')} />}
              {(isOn(store, 'WALK') || isOn(store, 'WORKOUT')) && <Row icon="steps" label="Steps and workouts" onClick={() => go('activity')} />}
            </Group>
          )}
          <Group title="App">
            <Row icon="layers" label="Home layout" hint={readHomeView() === 'time' ? 'By time' : 'By category'} onClick={() => go('home')} />
            <Row icon="download" label="Download backup"  onClick={() => void store.exportBackup()} action />
            <Row icon="sparkle" label="Run setup again" onClick={() => { back(); store.restartOnboarding() }} action />
            <Row icon="logout" label={store.isGuest ? 'Exit guest view' : 'Log out'} onClick={() => void store.signOut()} action danger />
          </Group>
        </div>
      )}

      {page === 'habits' && <div className="fade"><Plan store={store} mode="habits" /></div>}
      {page === 'home' && <div className="settings stack-section fade"><HomeLayout /></div>}
      {page === 'goals' && <div className="settings stack-section fade"><GoalsCard store={store} /></div>}
      {page === 'activity' && (
        <div className="settings stack-section fade">
          {isOn(store, 'WALK') && (
            <section className="section">
              <h2 className="menu-group-title">Steps</h2>
              <StepsGoalRows store={store} />
              <DaysRow store={store} kind="WALK" />
            </section>
          )}
          {isOn(store, 'WORKOUT') && (
            <section className="section">
              <h2 className="menu-group-title">Workouts</h2>
              <DaysRow store={store} kind="WORKOUT" />
              <SpotifyRow guest={store.isGuest} />
            </section>
          )}
        </div>
      )}
      {page === 'notifications' && (
        <div className="fade stack-section">
          <div className="settings">
            <section className="section">
              <ReminderDevice store={store} empty={false} />
            </section>
          </div>
          <Plan store={store} mode="reminders" />
        </div>
      )}
    </>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section menu-group">
      <h2 className="menu-group-title">{title}</h2>
      <div className="quiet-list">{children}</div>
    </section>
  )
}

function Row({ icon, label, hint, onClick, action, danger }: {
  icon: IconName; label: string; hint?: string; onClick: () => void; action?: boolean; danger?: boolean
}) {
  return (
    <button className={`quiet-row menu-row ${danger ? 'quiet-danger' : ''}`} onClick={onClick}>
      <Icon name={icon} size={20} />
      <span className="menu-label">{label}{hint && <small>{hint}</small>}</span>
      {!action && <Icon name="chevron-right" size={16} />}
    </button>
  )
}

/** How Habits groups the day's items. Kept on this device. */
function HomeLayout() {
  const [view, setView] = useState<HomeView>(readHomeView)
  const pick = (v: HomeView) => { setView(v); saveHomeView(v) }
  const options: [HomeView, IconName, string, string][] = [
    ['time', 'clock', 'By time of day', 'Morning, afternoon and evening'],
    ['category', 'layers', 'By category', 'Supplements, beauty and lifestyle'],
  ]
  return (
    <section className="section">
      <h2 className="menu-group-title">Group Habits</h2>
      <div role="radiogroup" aria-label="Group Habits">
        {options.map(([id, icon, label, hint]) => (
          <button key={id} role="radio" aria-checked={view === id} className="quiet-row menu-row" onClick={() => pick(id)}>
            <Icon name={icon} size={20} />
            <span className="menu-label">{label}<small>{hint}</small></span>
            {view === id && <Icon name="tick" size={18} />}
          </button>
        ))}
      </div>
    </section>
  )
}

function SpotifyRow({ guest }: { guest: boolean }) {
  const spotify = useSpotify(false)
  return (
    <div className="set-row set-row-wrap">
      <span className="set-label">Spotify<small>{spotify.connected ? 'Connected. Controls show while you train.' : 'Control your music from the workout player.'}</small></span>
      {spotify.connected
        ? <button className="btn btn-muted set-btn" onClick={spotify.disconnect}>Disconnect</button>
        : <button className="btn btn-ink set-btn" onClick={spotify.connect} disabled={guest}><Icon name="music" size={16} />Connect</button>}
      {spotify.error && !spotify.connected && <p className="empty-line">{spotify.error}</p>}
    </div>
  )
}

/** Pick the weekdays walking or workouts happen on. On the other days they simply don't show on Habits. */
function DaysRow({ store, kind }: { store: Store; kind: 'WALK' | 'WORKOUT' }) {
  const mask = store.activityDays[kind] ?? ALL_DAYS
  const toggle = (bit: number) => void store.setActivityDays(kind, mask ^ (1 << bit))
  const walk = kind === 'WALK'
  return (
    <div className="set-row set-row-stack">
      <span className="set-label">Days<small>{daysHint(mask)}</small></span>
      <div className="chips day-chips workout-days" role="group" aria-label={walk ? 'Walking days' : 'Workout days'}>
        {WEEK.map(([name, bit]) => (
          <button type="button" key={name} aria-label={FULL[name]} aria-pressed={(mask & (1 << bit)) !== 0}
            className={mask & (1 << bit) ? 'chip on' : 'chip'} onClick={() => toggle(bit)}>{LETTER[name]}</button>
        ))}
      </div>
    </div>
  )
}
