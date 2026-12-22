import { useEffect, useRef, type ReactNode } from 'react'
import { isOn, type Store } from '../store'
import { Badge, Icon, type IconName } from '../icons'
import { ALL_DAYS } from '../types'
import Plan, { GoalsCard, LETTER, ReminderDevice, TrackCard, WEEK } from './Plan'

export type MenuPage = 'hub' | 'track' | 'goals' | 'workouts' | 'habits' | 'notifications'

const TITLES: Record<MenuPage, string> = {
  hub: 'Settings', track: 'What I track', goals: 'Daily goals', workouts: 'Workout days', habits: 'Habits & rules', notifications: 'Notifications',
}

const FULL: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' }

/** The menu: a hub of grouped rows that drill down into one page each. */
export default function Settings({ store, page, go, back }: { store: Store; page: MenuPage; go: (p: MenuPage) => void; back: () => void }) {
  const workoutsOn = isOn(store, 'WORKOUT')
  const goalsOn = isOn(store, 'WATER') || isOn(store, 'FOOD') || isOn(store, 'WALK')
  const days = store.workoutDays ?? ALL_DAYS
  const dayCount = WEEK.filter(([, b]) => days & (1 << b)).length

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
          <Group title="Tracking">
            <Row icon="sliders" label="What I track" hint="Turn parts of the app on or off" onClick={() => go('track')} />
            {goalsOn && <Row icon="droplet" label="Daily goals" hint="Water, steps, calories, protein" onClick={() => go('goals')} />}
            {workoutsOn && <Row icon="dumbbell" label="Workout days" hint={dayCount === 7 ? 'Every day' : dayCount === 0 ? 'No days yet' : `${dayCount} days a week`} onClick={() => go('workouts')} />}
          </Group>
          <Group title="Plan">
            <Row icon="list" label="Habits & rules" hint="Supplements, beauty, lifestyle, reminders" onClick={() => go('habits')} />
            <Row icon="bell" label="Notifications" hint="Reminders on this device" onClick={() => go('notifications')} />
          </Group>
          <Group title="Account">
            <Row icon="download" label="Download backup" hint="Everything as a file" onClick={() => void store.exportBackup()} action />
            <Row icon="sparkle" label="Run setup again" onClick={() => { back(); store.restartOnboarding() }} action />
            <Row icon="logout" label={store.isGuest ? 'Exit guest view' : 'Log out'} onClick={() => void store.signOut()} action danger />
          </Group>
        </div>
      )}

      {page === 'track' && <div className="settings stack-section fade"><TrackCard store={store} /></div>}
      {page === 'goals' && <div className="settings stack-section fade"><GoalsCard store={store} /></div>}
      {page === 'workouts' && <div className="settings stack-section fade"><WorkoutDays store={store} /></div>}
      {page === 'habits' && <div className="fade"><Plan store={store} /></div>}
      {page === 'notifications' && (
        <div className="settings stack-section fade">
          <section className="section">
            <div className="section-head">
              <Badge name="bell" />
              <div>
                <h2>On this device</h2>
                <div className="sub">Reminders and item notifications arrive here.</div>
              </div>
            </div>
            <ReminderDevice store={store} empty={false} />
          </section>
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

/** Pick the weekdays you work out. Other days show as rest days on Habits. */
function WorkoutDays({ store }: { store: Store }) {
  const mask = store.workoutDays ?? ALL_DAYS
  const toggle = (bit: number) => void store.setWorkoutDays(mask ^ (1 << bit))
  const n = WEEK.filter(([, b]) => mask & (1 << b)).length
  return (
    <section className="section">
      <div className="section-head">
        <Badge name="dumbbell" />
        <div>
          <h2>Which days do you work out?</h2>
          <div className="sub">{n === 7 ? 'Every day' : n === 0 ? 'No workouts planned' : `${n} day${n === 1 ? '' : 's'} a week`}</div>
        </div>
      </div>
      <div className="notify-body">
        <div className="chips day-chips workout-days" role="group" aria-label="Workout days">
          {WEEK.map(([name, bit]) => (
            <button type="button" key={name} aria-label={FULL[name]} aria-pressed={(mask & (1 << bit)) !== 0}
              className={mask & (1 << bit) ? 'chip on' : 'chip'} onClick={() => toggle(bit)}>{LETTER[name]}</button>
          ))}
        </div>
        <p className="empty-line">On the other days Habits shows a rest day instead of a workout.</p>
      </div>
    </section>
  )
}
