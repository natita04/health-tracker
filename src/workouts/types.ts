export type SectionKey = 'warmup' | 'main' | 'cooldown'

export interface SectionConfig {
  enabled: boolean
  reps: number
  workSeconds: number
  /** Rest between reps. 0 = none. */
  restSeconds: number
  /** Exercise names, cycled through the reps (6 names over 18 reps = 3 rounds). */
  exercises: string[]
}

export interface MainSectionConfig extends SectionConfig {
  /** A long break after every N reps. 0 = off. */
  longBreakEvery: number
  longBreakSeconds: number
}

export interface WorkoutPlan {
  prepSeconds: number
  warmup: SectionConfig
  main: MainSectionConfig
  cooldown: SectionConfig
}

export interface Workout {
  id: string
  name: string
  pinned: boolean
  sortOrder: number
  plan: WorkoutPlan
  /** Reminder: minutes after midnight, or null for none. */
  notifyMinutes: number | null
  /** Reminder weekdays (days_mask bits, Monday = bit 0). */
  notifyDays: number
}

export type IntervalKind = 'prep' | 'work' | 'rest' | 'longBreak'

export interface Interval {
  kind: IntervalKind
  section: SectionKey | null
  seconds: number
  rep: number
  totalReps: number
  exercise?: string
}
