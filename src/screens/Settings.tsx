import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isOn, type Store } from '../store'
import { Badge, Icon, type IconName } from '../icons'
import { ALL_DAYS, isReminder } from '../types'
import { readHomeView, saveHomeView, type HomeView } from '../prefs'
import Plan, { GoalsCard, LETTER, ReminderDevice, TrackCard, WEEK } from './Plan'

export type MenuPage = 'hub' | 'track' | 'habits' | 'home' | 'goals' | 'walking' | 'workouts' | 'notifications'

const TITLES: Record<MenuPage, string> = {
  hub: 'Settings', track: 'What I track', habits: 'My habits', home: 'Home layout', goals: 'Water & food',
  walking: 'Walking', workouts: 'Workouts', notifications: 'Notifications',
}

const FULL: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' }

/** One line under each page title, so the page needs no heading of its own. */
const INTRO: Partial<Record<MenuPage, string>> = {
  track: 'Turn parts of the app on or off. Items and history are kept.',
  home: 'Water, steps and workout always stay on top.',
  goals: 'Your daily targets for water, calories and protein.',
  walking: 'Your step goal, and the days the steps tile shows.',
  workouts: 'Pick the days you work out.',
}

const countDays = (mask: number | null) => WEEK.filter(([, b]) => (mask ?? ALL_DAYS) & (1 << b)).length
const daysHint = (mask: number | null) => { const n = countDays(mask); return n === 7 ? 'Every day' : n === 0 ? 'No days yet' : `${n} day${n === 1 ? '' : 's'} a week` }

/**
 * The menu: a hub of grouped rows, one page each.
 *   Your day        what shows on Habits: what you track, your habits, how they are grouped
 *   Goals & days    amounts and weekdays for water, food, walking and workouts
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

      {INTRO[page] && <p className="page-sub">{INTRO[page]}</p>}

      {page === 'hub' && (
        <div className="settings stack-section fade">
          <Group title="Your day">
            <Row icon="sliders" label="What I track" hint="Turn parts of the app on or off" onClick={() => go('track')} />
            <Row icon="list" label="My habits" hint="Supplements, beauty, lifestyle" onClick={() => go('habits')} />
            <Row icon="layers" label="Home layout" hint={readHomeView() === 'time' ? 'Grouped by time of day' : 'Grouped by category'} onClick={() => go('home')} />
          </Group>
          {(intakeOn || isOn(store, 'WALK') || isOn(store, 'WORKOUT')) && (
            <Group title="Goals & days">
              {intakeOn && <Row icon="droplet" label="Water & food" hint="Daily goals" onClick={() => go('goals')} />}
              {isOn(store, 'WALK') && <Row icon="steps" label="Walking" hint={`Goal · ${daysHint(store.activityDays.WALK)}`} onClick={() => go('walking')} />}
              {isOn(store, 'WORKOUT') && <Row icon="dumbbell" label="Workouts" hint={daysHint(store.activityDays.WORKOUT)} onClick={() => go('workouts')} />}
            </Group>
          )}
          <Group title="Reminders">
            <Row icon="bell" label="Notifications" hint={reminders ? `${reminders} reminder${reminders === 1 ? '' : 's'}, alerts on this device` : 'Alerts on this device and your reminders'} onClick={() => go('notifications')} />
          </Group>
          <Group title="Account">
            <Row icon="download" label="Download backup" hint="Your plan, weights and meals as a file" onClick={() => void store.exportBackup()} action />
            <Row icon="sparkle" label="Run setup again" onClick={() => { back(); store.restartOnboarding() }} action />
            <Row icon="logout" label={store.isGuest ? 'Exit guest view' : 'Log out'} onClick={() => void store.signOut()} action danger />
          </Group>
        </div>
      )}

      {page === 'track' && <div className="settings stack-section fade"><TrackCard store={store} /></div>}
      {page === 'habits' && <div className="fade"><Plan store={store} mode="habits" /></div>}
      {page === 'home' && <div className="settings stack-section fade"><HomeLayout /></div>}
      {page === 'goals' && <div className="settings stack-section fade"><GoalsCard store={store} part="intake" /></div>}
      {page === 'walking' && (
        <div className="settings stack-section fade">
          <GoalsCard store={store} part="walk" />
          <DaysCard store={store} kind="WALK" />
        </div>
      )}
      {page === 'workouts' && <div className="settings stack-section fade"><DaysCard store={store} kind="WORKOUT" /></div>}
      {page === 'notifications' && (
        <div className="fade">
          <div className="settings stack-section">
            <section className="section">
              <div className="section-head">
                <Badge name="bell" />
                <div>
                  <h2>On this device</h2>
                  <div className="sub">Reminders and item alerts arrive here.</div>
                </div>
              </div>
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

/** Pick the weekdays walking or workouts happen on. On the other days they simply don't show on Habits. */
function DaysCard({ store, kind }: { store: Store; kind: 'WALK' | 'WORKOUT' }) {
  const mask = store.activityDays[kind] ?? ALL_DAYS
  const toggle = (bit: number) => void store.setActivityDays(kind, mask ^ (1 << bit))
  const walk = kind === 'WALK'
  return (
    <section className="section">
      {walk && (
        <div className="section-head">
          <Badge name="calendar" />
          <div>
            <h2>Days</h2>
            <div className="sub">{daysHint(mask)}</div>
          </div>
        </div>
      )}
      <div className="notify-body">
        <div className="chips day-chips workout-days" role="group" aria-label={walk ? 'Walking days' : 'Workout days'}>
          {WEEK.map(([name, bit]) => (
            <button type="button" key={name} aria-label={FULL[name]} aria-pressed={(mask & (1 << bit)) !== 0}
              className={mask & (1 << bit) ? 'chip on' : 'chip'} onClick={() => toggle(bit)}>{LETTER[name]}</button>
          ))}
        </div>
        <p className="empty-line">{walk ? '' : `${daysHint(mask)}. `}{walk ? 'On the other days the steps tile is left out.' : 'On the other days the workout is left out.'}</p>
      </div>
    </section>
  )
}
