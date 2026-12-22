import { useState } from 'react'
import type { Store } from '../store'
import { addDays, fromIso, todayIso } from '../dates'
import { Badge, Icon, type IconName } from '../icons'
import { MOOD_LABELS } from '../types'

const face = (n: number) => `mood-${n}` as IconName

/** How did the day feel: five faces, one tap, tap again to clear. */
export function MoodPicker({ store, date }: { store: Store; date: string }) {
  const current = store.moods[date]
  return (
    <section className="section tone-butter mood-bare">
      <div className="section-head">
        <Badge name={current ? face(current) : 'mood-3'} />
        <div>
          <h2>{date === todayIso() ? 'How are you today?' : 'How was this day?'}</h2>
          <div className="sub" aria-live="polite">{current ? MOOD_LABELS[current - 1] : 'Tap a face'}</div>
        </div>
      </div>
      {store.moodsReady ? (
        <div className="mood-faces" role="group" aria-label="Mood">
          {MOOD_LABELS.map((label, i) => (
            <button key={label} aria-pressed={current === i + 1} aria-label={label} className="mood-face"
              onClick={() => void store.setMood(date, current === i + 1 ? null : i + 1)}>
              <Icon name={face(i + 1)} size={30} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty-line">Mood can't be saved yet: the database needs its one-time update (the SQL from setup).</p>
      )}
    </section>
  )
}

type Range = '1W' | '1M' | '3M' | '1Y' | 'All'
const RANGES: { id: Range; days: number | null; title: string }[] = [
  { id: '1W', days: 7, title: 'Last 7 days' },
  { id: '1M', days: 30, title: 'Last 30 days' },
  { id: '3M', days: 90, title: 'Last 3 months' },
  { id: '1Y', days: 365, title: 'Last year' },
  { id: 'All', days: null, title: 'All time' },
]
const dayNum = (s: string) => fromIso(s).getTime() / 86_400_000
const avg = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null)

/** Mood over time, like the weight chart: daily dots and a smoothed trend line (7-day average). */
export function MoodTrend({ store }: { store: Store }) {
  const [range, setRange] = useState<Range>('1M')
  const today = todayIso()
  const all = Object.entries(store.moods).map(([date, score]) => ({ date, score })).sort((a, b) => a.date.localeCompare(b.date))
  if (all.length === 0) return null
  const r = RANGES.find((x) => x.id === range)!
  const from = r.days ? addDays(today, -r.days + 1) : all[0].date
  const points = all.filter((p) => p.date >= from)
  // Smoothed: each point averages the logged days in the week up to it.
  const trend = points.map((p) => ({
    date: p.date,
    v: avg(all.filter((q) => q.date <= p.date && q.date > addDays(p.date, -7)).map((q) => q.score))!,
  }))
  const mean = avg(points.map((p) => p.score))
  const span = r.days
  const prev = span ? avg(all.filter((p) => p.date < from && p.date >= addDays(from, -span)).map((p) => p.score)) : null
  const delta = mean != null && prev != null ? mean - prev : null

  return (
    <section className="card">
      <div className="card-head">
        <h2>Mood trend</h2>
        {mean != null && <span className="unit">Average {mean.toFixed(1)} · {MOOD_LABELS[Math.round(mean) - 1]}</span>}
      </div>
      {delta != null && Math.abs(delta) >= 0.1 && (
        <span className="change-pill">{delta > 0 ? 'Up' : 'Down'} {Math.abs(delta).toFixed(1)} on the {r.days === 7 ? 'week' : r.days === 30 ? 'month' : 'period'} before</span>
      )}
      <Chart points={points} trend={trend} from={from} to={today} title={r.title} />
      <div className="segmented" role="group" aria-label="Chart range">
        {RANGES.map((x) => <button key={x.id} aria-pressed={range === x.id} onClick={() => setRange(x.id)}>{x.id}</button>)}
      </div>
    </section>
  )
}

function Chart({ points, trend, from, to, title }: {
  points: { date: string; score: number }[]; trend: { date: string; v: number }[]; from: string; to: string; title: string
}) {
  const W = 320, H = 170, X0 = 22, X1 = 300, Y0 = 150, Y1 = 20
  const d0 = dayNum(from)
  const span = Math.max(dayNum(to) - d0, 1)
  const x = (d: string) => X0 + ((dayNum(d) - d0) / span) * (X1 - X0)
  const y = (v: number) => Y0 - ((v - 1) / 4) * (Y0 - Y1)
  const line = trend.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const last = trend[trend.length - 1]
  const label = points.length
    ? `Mood trend, ${title.toLowerCase()}, ${points.length} day${points.length === 1 ? '' : 's'} logged, latest trend ${last.v.toFixed(1)} of 5`
    : `Mood trend, ${title.toLowerCase()}, nothing logged`
  const text = last ? last.v.toFixed(1) : ''
  const bw = text.length * 8.5 + 20, bh = 30
  const bx = last ? Math.min(Math.max(x(last.date) - bw / 2, 0), W - bw) : 0
  const by = last ? (y(last.v) - 16 - bh < 0 ? y(last.v) + 16 : y(last.v) - 16 - bh) : 0
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((v) => (
        <g key={v}>
          <line className="grid" x1={X0} x2={W} y1={y(v)} y2={y(v)} />
          <text className="axis-text" x={0} y={y(v) + 4}>{v}</text>
        </g>
      ))}
      {points.length === 0 ? (
        <text className="empty" x={W / 2} y={H / 2 + 5} textAnchor="middle">Nothing logged in this range</text>
      ) : (
        <>
          {points.map((p) => <circle key={p.date} className="dot" cx={x(p.date)} cy={y(p.score)} r={3.5} />)}
          {trend.length > 1 && <path className="line" d={line} />}
          <circle className="last" cx={x(last.date)} cy={y(last.v)} r={7} />
          <rect className="bubble" x={bx} y={by} width={bw} height={bh} rx={12} />
          <text className="bubble-text" x={bx + bw / 2} y={by + bh / 2 + 5} textAnchor="middle">{text}</text>
        </>
      )}
    </svg>
  )
}
