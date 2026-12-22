import { useState } from 'react'
import { NO_FILTER, withActivityDays, type ActivityDays } from './prefs'
import { newSince, UPGRADES } from './defaults'
import { addDays, todayIso } from './dates'
import { tasksFor, type Store, type Thought } from './store'
import { areaOf } from './types'
import { KCAL_GOAL, PROTEIN_GOAL, WATER_MAX, WATER_PORTION_L, WATER_PORTIONS, type Area, type FoodEntry, type FoodGoals, type SavedFood, type Task, type Weight } from './types'

// Guest preview: same screens, made-up data kept in memory only. Nothing is read from or written to Supabase.

const SAMPLE: Partial<Record<string, Partial<Task>>> = {
  beauty_plate_light: { details: '', day_part: 'morning' },
  beauty_dry_brush: { details: 'Long strokes toward the heart, before the shower.', day_part: 'evening' },
  beauty_castor_oil: { details: '', day_part: 'evening' },
  beauty_legs_wall: { details: '', day_part: 'evening' },
  beauty_face: { details: 'Cleanse, mask for 15 min, rinse, moisturiser.' },
  med_eltroxin: { title: 'Vitamin D', details: 'With breakfast.', time_minutes: 8 * 60 },
  med_iron: { title: 'Probiotic', details: 'Before lunch.', time_minutes: 12 * 60 },
  med_lunch: { title: 'Omega 3', details: 'With lunch, fat in the meal helps absorption.', time_minutes: 13 * 60 + 30 },
  med_magnesium: { title: 'Magnesium', details: 'Evening, helps you wind down.', time_minutes: 21 * 60 },
}

function demoTasks(): Task[] {
  const map = new Map<string, Task>(newSince(0).map((t) => [t.id, { ...t, archived: false }]))
  for (const u of Object.values(UPGRADES)) {
    u.archive?.forEach((id) => { const t = map.get(id); if (t) t.archived = true })
    u.update?.forEach(({ id, set }) => { const t = map.get(id); if (t) Object.assign(t, set) })
  }
  // Show everything right away in the preview: no start/end dates, one steady walk goal.
  return [...map.values()]
    .filter((t) => !t.archived && !['walk_5000', 'walk_6500', 'walk_8000'].includes(t.id))
    .map((t) => ({ ...t, ...SAMPLE[t.id], start_date: null, end_date: null, created_at: addDays(todayIso(), -30) }))
}

/** Deterministic "random" so the preview looks the same every time. */
const pseudo = (n: number) => { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x) }

function demoData(tasks: Task[]) {
  const today = todayIso()
  const done: Record<string, Set<string>> = {}
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i)
    const s = new Set<string>()
    tasksFor(tasks, d).forEach((t, j) => {
      if (t.category === 'WATER') {
        // Somewhere between 1.5 and 4.5 L, so the average sits under the 4 L goal.
        const n = 3 + Math.floor(pseudo(i * 31 + j) * 7)
        for (let k = 1; k <= n; k++) s.add(`${t.id}#${k}`)
        if (n >= WATER_PORTIONS) s.add(t.id)
      } else if (pseudo(i * 31 + j) < 0.75) s.add(t.id)
    })
    done[d] = s
  }
  // A couple of things already done today.
  done[today] = new Set(tasksFor(tasks, today).filter((t) => t.category === 'MEDS').slice(0, 2).map((t) => t.id))
  ;['water_4l#1', 'water_4l#2', 'water_4l#3'].forEach((id) => done[today].add(id))

  const weights: Weight[] = []
  for (let i = 60; i >= 1; i -= 3) {
    weights.push({ date: addDays(today, -i), kg: Math.round((66.2 - (60 - i) * 0.045 + (pseudo(i) - 0.5) * 0.5) * 10) / 10 })
  }
  // Two months of moods: a gentle upward drift with ordinary ups and downs, a few days not logged.
  const moods: Record<string, number> = {}
  for (let i = 0; i <= 70; i++) {
    if (i > 0 && pseudo(i * 5) < 0.12) continue
    moods[addDays(today, -i)] = Math.max(1, Math.min(5, Math.round(3.2 + (70 - i) * 0.012 + (pseudo(i * 3) - 0.5) * 2.4)))
  }
  const t = (date: string, text: string, n: number): Thought => ({ id: `demo-${date}-${n}`, date, text, created_at: `${date}T20:0${n}:00Z` })
  const thoughts: Record<string, Thought[]> = {
    [today]: [t(today, 'A slow coffee in the sun', 1), t(today, 'A long call with an old friend', 2)],
    [addDays(today, -1)]: [t(addDays(today, -1), 'Finished the week strong', 1)],
  }
  const meal = (name: string, kcal: number, protein: number, carbs: number, fat: number, n: number) => ({ name, kcal, protein, carbs, fat, n })
  const meals = [
    meal('יוגורט חלבון עם גרנולה ותותים', 290, 24, 32, 8, 1),
    meal('שקשוקה 2 ביצים + פרוסת לחם מלא', 380, 18, 28, 20, 2),
    meal('חזה עוף 150 גרם עם אורז וסלט', 520, 48, 55, 12, 3),
    meal('קפה הפוך עם חלב דל', 90, 6, 9, 3, 4),
    meal('טוסט גבינה צהובה', 340, 19, 26, 18, 5),
  ]
  const food: FoodEntry[] = meals.slice(0, 3).map((m) => ({
    id: `demo-food-${m.n}`, date: today, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat,
    created_at: new Date(`${today}T${['08:10', '13:30', '19:45'][m.n - 1]}`).toISOString(), // local times
  }))
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i)
    if (pseudo(i * 7) < 0.15) continue // some days not logged
    const kcal = Math.round(1450 + pseudo(i * 13) * 650)
    const protein = Math.round(85 + pseudo(i * 17) * 50)
    food.push({ id: `demo-day-${i}`, date: d, name: 'Logged meals', kcal, protein, carbs: Math.round(kcal * 0.4 / 4), fat: Math.round(kcal * 0.3 / 9), created_at: `${d}T12:00:00Z` })
  }
  const savedFoods: SavedFood[] = meals.map((m) => ({
    id: `demo-saved-${m.n}`, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, last_used: `${today}T0${9 - m.n}:00:00Z`,
  }))
  return { done, weights, thoughts, moods, food, savedFoods }
}

export function useDemoStore(onExit: () => void): Store {
  const [tasks, setTasks] = useState<Task[]>(demoTasks)
  const [initial] = useState(() => demoData(tasks))
  const [done, setDone] = useState(initial.done)
  const [weights, setWeights] = useState(initial.weights)
  const [thoughts, setThoughts] = useState(initial.thoughts)
  const [moods, setMoods] = useState(initial.moods)
  const [activityDays, setActivityDaysState] = useState<ActivityDays>(NO_FILTER)
  const [goal, setGoalState] = useState<number | null>(60)
  const [food, setFood] = useState(initial.food)
  const [savedFoods, setSavedFoods] = useState(initial.savedFoods)
  const [foodGoals, setFoodGoals] = useState<FoodGoals>({ kcal: KCAL_GOAL, protein: PROTEIN_GOAL })
  const [hidden, setHidden] = useState<Area[]>([])
  const [waterGoal, setWaterGoal] = useState(WATER_PORTIONS * WATER_PORTION_L)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const visible = tasks
    .filter((t) => { const a = areaOf(t.category); return !t.archived && !(a && hidden.includes(a)) })
    .map((t) => withActivityDays(t, activityDays))

  const setIds = (date: string, ids: string[], on: boolean) =>
    setDone((p) => {
      const s = new Set(p[date] ?? [])
      ids.forEach((id) => (on ? s.add(id) : s.delete(id)))
      return { ...p, [date]: s }
    })

  return {
    userId: 'guest', isGuest: true,
    signOut: async () => onExit(),
    tasks: visible, allTasks: tasks.filter((t) => !t.archived), done, weights, thoughts, thoughtsReady: true, moods, moodsReady: true, activityDays, goal, food, savedFoods, foodReady: true, foodGoals,
    hidden, waterGoal, needsOnboarding,
    setHidden: async (a, off) => setHidden((p) => (off ? [...new Set([...p, a])] : p.filter((x) => x !== a))),
    setWaterGoal: async (l) => setWaterGoal(l),
    finishOnboarding: async (o) => {
      setTasks((p) => [...p.filter((t) => !o.tasks.some((n) => n.id === t.id)), ...o.tasks])
      setHidden(o.hidden)
      if (o.food) setFoodGoals(o.food)
      if (o.waterGoal) setWaterGoal(o.waterGoal)
      if (o.goalKg !== undefined) setGoalState(o.goalKg)
      setNeedsOnboarding(false)
    },
    restartOnboarding: () => setNeedsOnboarding(true),
    loading: false, error: null, clearError: () => {}, reload: async () => {},
    toggle: async (date, task, on) => setIds(date, [task.id], on),
    setWater: async (date, task, count) => {
      const all = Array.from({ length: WATER_MAX }, (_, i) => `${task.id}#${i + 1}`)
      setIds(date, [...all, task.id], false)
      setIds(date, [...all.slice(0, count), ...(count >= Math.round(waterGoal / WATER_PORTION_L) ? [task.id] : [])], true)
    },
    addThought: async (date, text) =>
      setThoughts((p) => ({ ...p, [date]: [...(p[date] ?? []), { id: `g-${Date.now()}`, date, text, created_at: new Date().toISOString() }] })),
    removeThought: async (date, id) => setThoughts((p) => ({ ...p, [date]: (p[date] ?? []).filter((t) => t.id !== id) })),
    setMood: async (date, score) => setMoods((p) => { const n = { ...p }; if (score == null) delete n[date]; else n[date] = score; return n }),
    setActivityDays: async (kind, mask) => setActivityDaysState((p) => ({ ...p, [kind]: mask })),
    setGoal: async (kg) => setGoalState(kg),
    saveWeight: async (date, kg) =>
      setWeights((p) => [...p.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date))),
    deleteWeight: async (date) => setWeights((p) => p.filter((w) => w.date !== date)),
    saveTask: async (task) => setTasks((p) => [...p.filter((t) => t.id !== task.id), task].sort((a, b) => a.sort_order - b.sort_order)),
    archiveTask: async (task) => setTasks((p) => p.map((t) => (t.id === task.id ? { ...t, archived: true } : t))),
    exportBackup: async () => alert("Backups aren't available in the guest preview."),
    addFood: async (date, f, remember) => {
      const now = new Date().toISOString()
      setFood((p) => [...p, { id: `g-${crypto.randomUUID()}`, date, ...f, created_at: now }])
      if (remember) setSavedFoods((p) => [{ id: `g-saved-${crypto.randomUUID()}`, ...f, last_used: now }, ...p.filter((x) => x.name !== f.name)])
    },
    updateFood: async (entry) => setFood((p) => p.map((x) => (x.id === entry.id ? entry : x))),
    removeFood: async (id) => setFood((p) => p.filter((x) => x.id !== id)),
    updateSavedFood: async (saved) => setSavedFoods((p) => p.map((x) => (x.id === saved.id ? saved : x))),
    removeSavedFood: async (id) => setSavedFoods((p) => p.filter((x) => x.id !== id)),
    // Made-up numbers so the preview flow works without the real estimate function.
    setFoodGoals: async (g) => setFoodGoals(g),
    suggestFood: async (_kcalLeft, _proteinLeft, meals) => {
      await new Promise((r) => setTimeout(r, 700))
      return [
        ...meals.filter((m) => m.protein >= 15).slice(0, 2).map((m) => ({ ...m, mine: true })),
        { name: 'קוטג׳ 5% עם מלפפון', kcal: 230, protein: 27, carbs: 12, fat: 9, mine: false },
        { name: 'שייק חלבון עם מים', kcal: 120, protein: 24, carbs: 3, fat: 1, mine: false },
      ]
    },
    estimateFood: async (text, photo) => {
      await new Promise((r) => setTimeout(r, 700))
      if (photo && !text) text = 'סלט, חזה עוף, אורז'
      const items = text.split(/,|\+| עם | and /).map((x) => x.trim()).filter(Boolean).map((name) => ({
        name, kcal: 60 + Math.round(pseudo(name.length) * 30) * 10, protein: Math.round(pseudo(name.length + 1) * 25),
        carbs: Math.round(pseudo(name.length + 2) * 40), fat: Math.round(pseudo(name.length + 3) * 15),
      }))
      return { name: text, kcal: items.reduce((s, i) => s + i.kcal, 0), protein: items.reduce((s, i) => s + i.protein, 0),
        carbs: items.reduce((s, i) => s + i.carbs, 0), fat: items.reduce((s, i) => s + i.fat, 0), items }
    },
  }
}
