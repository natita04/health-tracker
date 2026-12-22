import type { Task } from './types'

// Small on-device preferences and the weekday filter for walking and workouts.

export type HomeView = 'time' | 'category'
const VIEW_KEY = 'tend.homeView'
export const readHomeView = (): HomeView => { try { return localStorage.getItem(VIEW_KEY) === 'category' ? 'category' : 'time' } catch { return 'time' } }
export const saveHomeView = (v: HomeView) => { try { localStorage.setItem(VIEW_KEY, v) } catch { /* private mode */ } }

/** Which weekdays (days_mask bits, Monday = bit 0) walking and workouts happen on. null = no filter. */
export type ActivityDays = { WORKOUT: number | null; WALK: number | null }
export const NO_FILTER: ActivityDays = { WORKOUT: null, WALK: null }

/** Narrow a walking or workout item to the weekdays you picked. Interval items (every N days) are left alone. */
export function withActivityDays(t: Task, days: ActivityDays): Task {
  if (t.category !== 'WORKOUT' && t.category !== 'WALK') return t
  const m = days[t.category]
  return m != null && !t.every_days ? { ...t, days_mask: t.days_mask & m } : t
}
