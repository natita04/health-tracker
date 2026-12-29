import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { DEFAULT_PLAN } from './timeline'
import type { SectionConfig, SectionKey, Workout, WorkoutPlan } from './types'

const KINDS: SectionKey[] = ['warmup', 'main', 'cooldown']

interface Row { [k: string]: unknown }
const missingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message ?? ''))

const uuid = () => crypto.randomUUID()
export const clonePlan = (p: WorkoutPlan): WorkoutPlan => JSON.parse(JSON.stringify(p))
export const newPlan = (): WorkoutPlan => ({
  prepSeconds: 10,
  warmup: { enabled: true, reps: 1, workSeconds: 120, restSeconds: 0, exercises: [] },
  main: { ...DEFAULT_PLAN.main, reps: 8, workSeconds: 40, restSeconds: 20, longBreakEvery: 4, longBreakSeconds: 60, exercises: [] },
  cooldown: { enabled: true, reps: 1, workSeconds: 120, restSeconds: 0, exercises: [] },
})

const ordered = (list: Workout[]) =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.sortOrder - b.sortOrder)

const SAMPLE: Workout[] = [
  { id: 'demo-1', name: 'Full body', pinned: true, sortOrder: 0, notifyMinutes: null, notifyDays: 127, plan: { ...newPlan(), main: { ...newPlan().main, reps: 8, exercises: ['Goblet squat', 'Deadlift', 'Reverse lunge', 'Overhead press'] } } },
  { id: 'demo-2', name: 'Short workout', pinned: false, sortOrder: 1, notifyMinutes: null, notifyDays: 127, plan: { ...newPlan(), main: { ...newPlan().main, reps: 6, longBreakEvery: 0, exercises: ['Push-up', 'Dead bug', 'Plank'] } } },
]

/** Everything about your workouts: library, plans and history. Guests get an in-memory copy. */
export function useWorkouts(userId: string, guest: boolean) {
  const [items, setItems] = useState<Workout[]>(guest ? SAMPLE : [])
  const [library, setLibrary] = useState<string[]>([])
  const [loading, setLoading] = useState(!guest)
  const [ready, setReady] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const libIds = useRef<Map<string, string>>(new Map()) // lowercase name -> id

  const fail = (e: unknown) => { setError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e)); return false }

  const load = useCallback(async () => {
    if (guest) return
    try {
      const [ex, wo, se, sx] = await Promise.all([
        supabase.from('exercises').select('id,name').order('name'),
        supabase.from('workouts').select('*').order('sort_order'),
        supabase.from('workout_sections').select('*'),
        supabase.from('workout_section_exercises').select('workout_id,kind,position,exercise_id').order('position'),
      ])
      for (const r of [ex, wo, se, sx]) {
        if (missingTable(r.error)) { setReady(false); return }
        if (r.error) throw r.error
      }
      setReady(true)
      const names = new Map<string, string>()
      libIds.current = new Map()
      for (const e of ex.data as Row[]) { names.set(e.id as string, e.name as string); libIds.current.set((e.name as string).toLowerCase(), e.id as string) }
      setLibrary([...names.values()])
      const exMap = new Map<string, string[]>()
      for (const r of sx.data as Row[]) {
        const k = `${r.workout_id}:${r.kind}`
        exMap.set(k, [...(exMap.get(k) ?? []), names.get(r.exercise_id as string) ?? ''])
      }
      const secs = new Map<string, Row>()
      for (const r of se.data as Row[]) secs.set(`${r.workout_id}:${r.kind}`, r)
      setItems((wo.data as Row[]).map((w) => {
        const section = (kind: SectionKey): SectionConfig & { longBreakEvery: number; longBreakSeconds: number } => {
          const r = secs.get(`${w.id}:${kind}`)
          return {
            enabled: r ? (r.enabled as boolean) : false,
            reps: r ? (r.reps as number) : 1,
            workSeconds: r ? (r.work_seconds as number) : 30,
            restSeconds: r ? (r.rest_seconds as number) : 0,
            longBreakEvery: r ? (r.long_break_every as number) : 0,
            longBreakSeconds: r ? (r.long_break_seconds as number) : 0,
            exercises: (exMap.get(`${w.id}:${kind}`) ?? []).filter(Boolean),
          }
        }
        return {
          id: w.id as string, name: w.name as string, pinned: w.pinned as boolean, sortOrder: w.sort_order as number,
          notifyMinutes: (w.notify_minutes as number | null) ?? null, notifyDays: (w.notify_days as number | null) ?? 127,
          plan: { prepSeconds: w.prep_seconds as number, warmup: section('warmup'), main: section('main'), cooldown: section('cooldown') },
        }
      }))
      setError(null)
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [guest])

  useEffect(() => { void load() }, [load, userId])

  /** Library ids for these names, adding the ones you don't have yet. */
  const ensureExercises = async (names: string[]) => {
    const missing: string[] = []
    for (const n of names) if (!libIds.current.has(n.toLowerCase()) && !missing.some((m) => m.toLowerCase() === n.toLowerCase())) missing.push(n)
    if (missing.length) {
      const { data, error: e } = await supabase.from('exercises').insert(missing.map((name) => ({ user_id: userId, name }))).select('id,name')
      if (e) throw e
      for (const r of data as Row[]) libIds.current.set((r.name as string).toLowerCase(), r.id as string)
    }
    return libIds.current
  }

  const persist = async (w: Workout) => {
    const clean = clonePlan(w.plan)
    for (const k of KINDS) clean[k].exercises = clean[k].exercises.map((n) => n.trim()).filter(Boolean)
    const ids = await ensureExercises(KINDS.flatMap((k) => clean[k].exercises))
    const a = await supabase.from('workouts').upsert({
      id: w.id, user_id: userId, name: w.name, pinned: w.pinned, sort_order: w.sortOrder,
      prep_seconds: clean.prepSeconds, notify_minutes: w.notifyMinutes, notify_days: w.notifyDays, updated_at: new Date().toISOString(),
    })
    if (a.error) throw a.error
    const b = await supabase.from('workout_sections').upsert(KINDS.map((k) => ({
      workout_id: w.id, user_id: userId, kind: k, enabled: true, reps: clean[k].reps,
      work_seconds: clean[k].workSeconds, rest_seconds: clean[k].restSeconds,
      long_break_every: k === 'main' ? clean.main.longBreakEvery : 0,
      long_break_seconds: k === 'main' ? clean.main.longBreakSeconds : 0,
    })), { onConflict: 'workout_id,kind' })
    if (b.error) throw b.error
    const c = await supabase.from('workout_section_exercises').delete().eq('workout_id', w.id)
    if (c.error) throw c.error
    const rows = KINDS.flatMap((k) => clean[k].exercises.map((n, position) => ({
      workout_id: w.id, user_id: userId, kind: k, position, exercise_id: ids.get(n.toLowerCase()),
    })))
    if (rows.length) {
      const d = await supabase.from('workout_section_exercises').insert(rows)
      if (d.error) throw d.error
    }
  }

  /** Creates or updates a workout. Returns its id, or null on failure. */
  const save = async (w: Omit<Workout, 'id' | 'sortOrder' | 'pinned' | 'notifyMinutes' | 'notifyDays'> & Partial<Pick<Workout, 'id' | 'sortOrder' | 'pinned' | 'notifyMinutes' | 'notifyDays'>>) => {
    const existing = items.find((x) => x.id === w.id)
    const full: Workout = {
      id: w.id ?? (guest ? `demo-${uuid()}` : uuid()), name: w.name.trim() || 'Workout', plan: w.plan,
      pinned: w.pinned ?? existing?.pinned ?? false,
      notifyMinutes: w.notifyMinutes !== undefined ? w.notifyMinutes : existing?.notifyMinutes ?? null,
      notifyDays: w.notifyDays ?? existing?.notifyDays ?? 127,
      sortOrder: w.sortOrder ?? existing?.sortOrder ?? (items.reduce((m, x) => Math.max(m, x.sortOrder), -1) + 1),
    }
    if (guest) {
      setItems((cur) => (cur.some((x) => x.id === full.id) ? cur.map((x) => (x.id === full.id ? full : x)) : [...cur, full]))
      return full.id
    }
    try { await persist(full); await load(); return full.id } catch (e) { fail(e); return null }
  }

  const remove = async (id: string) => {
    if (guest) return void setItems((c) => c.filter((x) => x.id !== id))
    const { error: e } = await supabase.from('workouts').delete().eq('id', id)
    if (e) fail(e); else await load()
  }

  const patchRows = async (changes: { id: string; set: Row }[]) => {
    if (guest) return
    for (const c of changes) {
      const { error: e } = await supabase.from('workouts').update(c.set).eq('id', c.id)
      if (e) { fail(e); break }
    }
    await load()
  }

  const togglePin = async (id: string) => {
    const w = items.find((x) => x.id === id)
    if (!w) return
    setItems((c) => c.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)))
    await patchRows([{ id, set: { pinned: !w.pinned } }])
  }

  /** Moves a workout up or down within its group (pinned / other). */
  const move = async (id: string, dir: -1 | 1) => {
    const w = items.find((x) => x.id === id)
    if (!w) return
    const group = ordered(items).filter((x) => x.pinned === w.pinned)
    const i = group.findIndex((x) => x.id === id)
    const j = i + dir
    if (j < 0 || j >= group.length) return
    ;[group[i], group[j]] = [group[j], group[i]]
    const base = items.length
    const order = new Map(group.map((x, n) => [x.id, (w.pinned ? 0 : base) + n]))
    setItems((c) => c.map((x) => (order.has(x.id) ? { ...x, sortOrder: order.get(x.id)! } : x)))
    await patchRows(group.map((x) => ({ id: x.id, set: { sort_order: order.get(x.id)! } })))
  }

  const duplicate = async (id: string) => {
    const w = items.find((x) => x.id === id)
    if (!w) return null
    return save({ name: `${w.name} copy`, plan: clonePlan(w.plan), notifyMinutes: null })
  }

  const logSession = async (w: Workout, seconds: number) => {
    if (guest) return
    const { error: e } = await supabase.from('workout_sessions').insert({ user_id: userId, workout_id: w.id, name: w.name, seconds })
    if (e && !missingTable(e)) fail(e)
  }

  return {
    items: ordered(items), library: [...new Set([...library, ...items.flatMap((w) => KINDS.flatMap((k) => w.plan[k].exercises))])].sort((a, b) => a.localeCompare(b)),
    userId, loading, ready, error, clearError: () => setError(null),
    save, remove, togglePin, move, duplicate, logSession,
  }
}

export type Workouts = ReturnType<typeof useWorkouts>
