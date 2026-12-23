import type { Area, Category } from './types'

// Line icons, 24x24, stroke-based (see redesign handoff, section 4).
const PATHS = {
  'check-circle': <><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="9" /></>,
  scale: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 10a3.5 3.5 0 0 1 7 0" /><path d="M12 10l1.5-1.5" /></>,
  chart: <><path d="M4 4v16h16" /><path d="M8 14l3-3 3 2 5-6" /></>,
  download: <><path d="M12 4v11" /><path d="M7.5 11L12 15.5 16.5 11" /><path d="M5 20h14" /></>,
  logout: <><path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4" /><path d="M14 8l4 4-4 4M18 12H9" /></>,
  send: <><path d="M20 4L10 14" /><path d="M20 4l-6.5 16-3.5-6-6-3.5z" /></>,
  sliders: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  dumbbell: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />,
  pill: <><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)" /><path d="M9.5 9.5l5 5" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M18 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></>,
  'chevron-left': <path d="M15 6l-6 6 6 6" />,
  'chevron-right': <path d="M9 6l6 6-6 6" />,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  tick: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  // Extra icons in the same style for categories the handoff didn't cover.
  droplet: <path d="M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />,
  steps: <><path d="M8 3.5c1.7 0 2.5 1.8 2.5 4s-.8 4.5-2.5 4.5S5.5 9.7 5.5 7.5 6.3 3.5 8 3.5z" /><path d="M6 15h4.2v1.5a2.1 2.1 0 0 1-4.2 0z" /><path d="M16 8.5c1.7 0 2.5 1.8 2.5 4s-.8 4.5-2.5 4.5-2.5-2.3-2.5-4.5.8-4 2.5-4z" /><path d="M14 20h4.2v-.5" /></>,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3" />,
  'skip-back': <><path d="M6 5v14" /><path d="M18 5.5v13L8.5 12z" /></>,
  'skip-forward': <><path d="M18 5v14" /><path d="M6 5.5v13L15.5 12z" /></>,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7" /><path d="M6.5 7l.8 12.5h9.4L17.5 7" /></>,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" /></>,
  pin: <><path d="M9 4h6l-1 6 3 3H7l3-3z" /><path d="M12 13v7" /></>,
  'chevron-up': <path d="M6 15l6-6 6 6" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  music: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
  upload: <><path d="M12 15V4" /><path d="M7.5 8L12 3.5 16.5 8" /><path d="M5 20h14" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  apple: <><path d="M12 7.5c-1.4-1.1-3-1.4-4.4-.9C5.2 7.4 4.1 9.9 4.6 13c.7 4.3 3.5 7.5 5.4 7.5.8 0 1.2-.4 2-.4s1.2.4 2 .4c1.9 0 4.7-3.2 5.4-7.5.5-3.1-.6-5.6-3-6.4-1.4-.5-3-.2-4.4.9z" /><path d="M12 7.5c0-2 .9-3.4 2.8-4" /></>,
  sunrise: <><path d="M3 18h18" /><path d="M7 18a5 5 0 0 1 10 0" /><path d="M12 6v3M5.6 10.6l1.5 1.5M18.4 10.6l-1.5 1.5M2.5 14.5h2M19.5 14.5h2" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  moon: <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" />,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  pencil: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  camera: <><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.4-2h4.6l1.4 2h1.8A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.5" r="3.5" /></>,
  image: <><rect x="4" y="5" width="16" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.5" /><path d="M20 15.5l-4.5-4.5L7 19" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5h4v5" /></>,
  book: <><path d="M12 6.5C10.3 5.2 7.9 4.7 5 5v13c2.9-.3 5.3.2 7 1.5 1.7-1.3 4.1-1.8 7-1.5V5c-2.9-.3-5.3.2-7 1.5z" /><path d="M12 6.5v13" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  dots: <><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  layers: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  'mood-1': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01" strokeWidth="3" /><path d="M8.5 16.5c1-1.4 2.2-2 3.5-2s2.5.6 3.5 2" /></>,
  'mood-2': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01" strokeWidth="3" /><path d="M9 15.5c1-.6 2-.9 3-.9s2 .3 3 .9" /></>,
  'mood-3': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01" strokeWidth="3" /><path d="M9 15h6" /></>,
  'mood-4': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01" strokeWidth="3" /><path d="M8.5 14c1 1.3 2.2 1.9 3.5 1.9s2.5-.6 3.5-1.9" /></>,
  'mood-5': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01" strokeWidth="3" /><path d="M8 13.5c.5 2.6 2.2 4 4 4s3.5-1.4 4-4z" /></>,
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, strokeWidth, className = '' }: {
  name: IconName; size?: number; strokeWidth?: number; className?: string
}) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      focusable="false" style={strokeWidth ? { strokeWidth } : undefined}>
      {PATHS[name]}
    </svg>
  )
}

export type Tone = 'sky' | 'sage' | 'lilac' | 'peach' | 'butter' | 'rose' | 'sand' | 'plain'

/**
 * Each area owns one color family and an icon, used everywhere it shows (Habits, Food,
 * Thoughts, History tiles, sections and insights). Weight stays neutral.
 */
export const CAT_STYLE: Record<Category | 'THANKS' | 'FOOD', { tone: Tone; icon: IconName }> = {
  WEIGH: { tone: 'plain', icon: 'scale' },
  WALK: { tone: 'sage', icon: 'steps' },
  WATER: { tone: 'sky', icon: 'droplet' },
  WORKOUT: { tone: 'rose', icon: 'dumbbell' },
  MEDS: { tone: 'sand', icon: 'pill' },
  BEAUTY: { tone: 'lilac', icon: 'sparkle' },
  LIFESTYLE: { tone: 'butter', icon: 'book' },
  FOOD: { tone: 'peach', icon: 'apple' },
  CHORE: { tone: 'plain', icon: 'bell' },
  THANKS: { tone: 'butter', icon: 'heart' },
}

/** Style of a part of the app (see AREAS); weight shares the weigh-in look. */
export const areaStyle = (a: Area) => CAT_STYLE[a === 'WEIGHT' ? 'WEIGH' : a]

export function Badge({ name }: { name: IconName }) {
  return <span className="badge"><Icon name={name} /></span>
}
