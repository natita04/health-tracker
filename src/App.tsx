import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'
import { isOn, useStore, type Store } from './store'
import { useDemoStore } from './demo'
import { todayIso } from './dates'
import Login from './screens/Login'
import Landing from './screens/Landing'
import Today from './screens/Today'
import WeightScreen from './screens/Weight'
import Settings, { type MenuPage } from './screens/Settings'
import { MenuContext } from './menu'
import Food from './screens/Food'
import Thanks from './screens/Thanks'
import Workouts from './screens/Workouts'
import { finishSpotifyLogin, returningFromSpotify } from './workouts/spotify'
import { useWorkouts } from './workouts/data'
import Onboarding from './screens/Onboarding'
import { Icon, type IconName } from './icons'
import { Celebrations } from './celebrate'
import Loading from './Loading'
import type { Area } from './types'

type Tab = 'today' | 'workouts' | 'food' | 'weight' | 'thanks'
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Habits', icon: 'check-circle' },
  { id: 'food', label: 'Food', icon: 'apple' },
  { id: 'thanks', label: 'Soul', icon: 'heart' },
  { id: 'weight', label: 'Weight', icon: 'scale' },
  { id: 'workouts', label: 'Workouts', icon: 'dumbbell' },
]
/** Tabs that belong to a part of the app you can turn off. */
const TAB_AREA: Partial<Record<Tab, Area>> = { workouts: 'WORKOUT', food: 'FOOD', weight: 'WEIGHT', thanks: 'THANKS' }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [guest, setGuest] = useState(false)
  const auth = useAuthRoute()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      // Signed in: leave #login behind, so signing out lands on the front page.
      if (s && /^#(login|signup)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (guest) return <Guest onExit={() => setGuest(false)} />
  if (!configured) {
    return (
      <main className="page">
        <h1>Almost there</h1>
        <p>Supabase isn't connected yet. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see README).</p>
      </main>
    )
  }
  if (!ready) return <main className="page"><Loading /></main>
  if (!session) {
    return auth.mode
      ? <Login key={auth.mode} mode={auth.mode} onBack={auth.close} />
      : <Landing onAuth={auth.open} onGuest={() => setGuest(true)} />
  }
  return <Signed userId={session.user.id} />
}

/** The sign in screen lives at #login / #signup, so the phone's back button returns to the landing page. */
function useAuthRoute() {
  const read = () => (location.hash === '#login' ? 'in' : location.hash === '#signup' ? 'up' : null)
  const [mode, setMode] = useState<'in' | 'up' | null>(read)
  const opened = useRef(false)
  useEffect(() => {
    const on = () => { setMode(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return {
    mode,
    open: (m: 'in' | 'up') => { opened.current = true; location.hash = m === 'in' ? 'login' : 'signup' },
    // Opened from the landing page: step back in history. Arrived on #login directly: just drop the hash.
    close: () => {
      if (opened.current) { opened.current = false; history.back(); return }
      history.replaceState(null, '', location.pathname + location.search)
      setMode(null)
    },
  }
}

function Signed({ userId }: { userId: string }) {
  return <Shell store={useStore(userId)} />
}

function Guest({ onExit }: { onExit: () => void }) {
  return <Shell store={useDemoStore(onExit)} />
}

function Shell({ store }: { store: Store }) {
  // Coming back from Spotify's sign-in lands on the workouts.
  const [tab, setTab] = useState<Tab>(() => (returningFromSpotify() ? 'workouts' : 'today'))
  const [date, setDate] = useState(todayIso())
  // Workouts load once, when the app opens, and stay loaded across tabs: the tab opens with them already there.
  const workouts = useWorkouts(store.userId, store.isGuest)
  // The menu (settings) is a stack of pages on top of the tabs. Each step is a history entry, so the phone's back button walks it.
  const [menu, setMenu] = useState<MenuPage | null>(null)
  const depth = useRef(0)
  useEffect(() => {
    if (history.state?.menu) history.replaceState(null, '') // a reload starts on the tabs
    const on = (e: PopStateEvent) => {
      setMenu((e.state?.menu as MenuPage | undefined) ?? null)
      depth.current = (e.state?.depth as number | undefined) ?? 0
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const goMenu = (p: MenuPage) => {
    depth.current += 1
    history.pushState({ menu: p, depth: depth.current }, '')
    setMenu(p)
    window.scrollTo(0, 0)
  }
  const backMenu = () => {
    if (depth.current > 0) { depth.current -= 1; history.back() } else setMenu(null)
  }
  const closeMenu = () => {
    if (depth.current > 0) { const n = depth.current; depth.current = 0; history.go(-n) } else setMenu(null)
  }
  const tabs = TABS.filter((t) => { const a = TAB_AREA[t.id]; return !a || isOn(store, a) })
  // A tab you just turned off falls back to Habits.
  const shown = tabs.some((t) => t.id === tab) ? tab : 'today'

  useEffect(() => { if (!store.isGuest) void finishSpotifyLogin().catch(() => {}) }, [store.isGuest])

  // Coming back to the tab on a new day should show that day.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setDate(todayIso()) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return (
    <MenuContext.Provider value={() => goMenu('hub')}>
      <main className="page">
        {store.isGuest && (
          <div className="guest-bar row" role="status">
            <span className="grow">Guest preview · sample data, nothing is saved</span>
            <button className="text-btn" onClick={() => void store.signOut()}>Exit</button>
          </div>
        )}
        {store.error && (
          <div className="banner row" role="alert">
            <span className="grow">Something went wrong: {store.error}</span>
            <button onClick={store.clearError}>Dismiss</button>
          </div>
        )}
        {store.loading && store.tasks.length === 0 ? (
          <Loading />
        ) : store.needsOnboarding ? (
          <Onboarding store={store} onDone={() => { setTab('today'); setMenu(null) }} />
        ) : menu ? (
          <Settings store={store} page={menu} go={goMenu} back={backMenu} />
        ) : (
          <>
            {shown === 'today' && <Today store={store} date={date} setDate={setDate} onSettings={() => goMenu('habits')} />}
            {shown === 'workouts' && <Workouts w={workouts} guest={store.isGuest} />}
            {shown === 'food' && <Food store={store} date={date} setDate={setDate} />}
            {shown === 'weight' && <WeightScreen store={store} date={date} setDate={setDate} />}
            {shown === 'thanks' && <Thanks store={store} date={date} setDate={setDate} />}
          </>
        )}
      </main>
      {!store.needsOnboarding && <nav className="nav" aria-label="Main">
        {tabs.map((t) => (
          <button
            key={t.id}
            aria-label={t.label}
            aria-current={!menu && shown === t.id ? 'page' : undefined}
            onClick={() => {
              // Tapping the tab you're on jumps back to today; Food and Weight never show a future day.
              if (menu) closeMenu()
              else if (t.id === shown || date > todayIso()) setDate(todayIso())
              if (menu && date > todayIso()) setDate(todayIso())
              setTab(t.id)
            }}
          >
            <Icon name={t.icon} size={24} />
          </button>
        ))}
      </nav>}
      <Celebrations />
    </MenuContext.Provider>
  )
}
