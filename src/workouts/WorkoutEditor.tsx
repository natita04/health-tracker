import { useState } from 'react'
import { formatTime as clock, parseTime } from '../dates'
import { Icon } from '../icons'
import { enablePush, readPush } from '../push'
import { LETTER, WEEK } from '../screens/Plan'
import { clonePlan, newPlan } from './data'
import { formatTime, sectionIntervals, SECTION_LABELS } from './timeline'
import type { MainSectionConfig, SectionConfig, SectionKey, Workout, WorkoutPlan } from './types'

/** Seconds step by 5 under a minute and by 15 above. */
const stepSec = (v: number, dir: 1 | -1) => (dir > 0 ? v + (v >= 60 ? 15 : 5) : v - (v > 60 ? 15 : 5))

function Stepper({ label, value, onChange, min, max, seconds }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; seconds?: boolean
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const text = seconds ? (value === 0 ? 'Off' : formatTime(value)) : value === 0 ? 'Off' : String(value)
  return (
    <div className="wk-step">
      <span>{label}</span>
      <button type="button" className="round-btn" aria-label={`Less ${label}`} disabled={value <= min}
        onClick={() => onChange(clamp(seconds ? stepSec(value, -1) : value - 1))}><Icon name="minus" size={18} /></button>
      <strong>{text}</strong>
      <button type="button" className="round-btn" aria-label={`More ${label}`} disabled={value >= max}
        onClick={() => onChange(clamp(seconds ? stepSec(value, 1) : value + 1))}><Icon name="plus" size={18} /></button>
    </div>
  )
}

function Section({ kind, cfg, onChange, library, prep }: {
  kind: SectionKey; cfg: SectionConfig | MainSectionConfig; onChange: (c: SectionConfig | MainSectionConfig) => void; library: string[]
  /** Warm-up only: the countdown before the workout starts. */
  prep?: { value: number; onChange: (v: number) => void }
}) {
  const [draft, setDraft] = useState('')
  const set = (p: Partial<MainSectionConfig>) => onChange({ ...cfg, ...p })
  const setEx = (list: string[]) => set({ exercises: list })
  const add = () => { const n = draft.trim(); if (n) { setEx([...cfg.exercises, n]); setDraft('') } }
  const move = (i: number, d: -1 | 1) => {
    const l = [...cfg.exercises]; const j = i + d
    if (j < 0 || j >= l.length) return
    ;[l[i], l[j]] = [l[j], l[i]]; setEx(l)
  }
  const main = kind === 'main' ? (cfg as MainSectionConfig) : null
  const names = cfg.exercises.length
  const total = sectionIntervals(kind, cfg).reduce((s, i) => s + i.seconds, 0)
  const listId = `wk-lib-${kind}`
  return (
    <section className="wk-sec">
      {prep && <Stepper label="Get ready" value={prep.value} min={0} max={600} seconds onChange={prep.onChange} />}
      <div className="row">
        <h3 className="grow">{SECTION_LABELS[kind]}</h3>
        <span className="label">{formatTime(total)}</span>
      </div>
      <>
          <Stepper label="Rounds" value={cfg.reps} min={1} max={200} onChange={(reps) => set({ reps })} />
          <Stepper label="Work" value={cfg.workSeconds} min={5} max={3600} seconds onChange={(workSeconds) => set({ workSeconds })} />
          <Stepper label="Rest" value={cfg.restSeconds} min={0} max={3600} seconds onChange={(restSeconds) => set({ restSeconds })} />
          {main && <>
            <Stepper label="Long break every" value={main.longBreakEvery} min={0} max={200} onChange={(longBreakEvery) => set({ longBreakEvery })} />
            {main.longBreakEvery > 0 && <Stepper label="Long break" value={main.longBreakSeconds} min={5} max={3600} seconds onChange={(longBreakSeconds) => set({ longBreakSeconds })} />}
          </>}
          <p className="label">Exercises</p>
          {cfg.exercises.map((n, i) => (
            <div className="wk-ex" key={i}>
              <input value={n} aria-label={`Exercise ${i + 1}`} list={listId} onChange={(e) => setEx(cfg.exercises.map((x, k) => (k === i ? e.target.value : x)))} />
              <button type="button" className="round-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevron-up" size={18} /></button>
              <button type="button" className="round-btn" aria-label="Move down" disabled={i === names - 1} onClick={() => move(i, 1)}><Icon name="chevron-down" size={18} /></button>
              <button type="button" className="round-btn" aria-label="Remove" onClick={() => setEx(cfg.exercises.filter((_, k) => k !== i))}><Icon name="x" size={18} /></button>
            </div>
          ))}
          <div className="wk-ex">
            <input value={draft} placeholder="Add exercise" list={listId} aria-label="Add exercise"
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
            <button type="button" className="round-btn round-ink" aria-label="Add" disabled={!draft.trim()} onClick={add}><Icon name="plus" size={18} /></button>
          </div>
          <datalist id={listId}>{library.map((n) => <option key={n} value={n} />)}</datalist>
          {names > 0 && cfg.reps >= names && (
            <p className="label">Goes through the list {Math.round((cfg.reps / names) * 10) / 10} {cfg.reps === names ? 'time' : 'times'} over {cfg.reps} rounds.</p>
          )}
          {names > cfg.reps && <p className="label">{names - cfg.reps} exercises won’t be reached: add rounds.</p>}
      </>
    </section>
  )
}

const SECTIONS: SectionKey[] = ['warmup', 'main', 'cooldown']

/** Create or edit a workout. */
export default function WorkoutEditor({ workout, library, userId, guest, onClose, onSave, onStart, onPin, onMove, onDuplicate, onDelete }: {
  workout: Workout | null
  library: string[]
  userId: string
  guest: boolean
  onClose: () => void
  onSave: (name: string, plan: WorkoutPlan, notify: { notifyMinutes: number | null; notifyDays: number }) => Promise<string | null>
  onStart: (name: string, plan: WorkoutPlan) => void
  onPin?: () => void
  onMove?: (dir: -1 | 1) => void
  onDuplicate?: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(workout?.name ?? '')
  const [plan, setPlan] = useState<WorkoutPlan>(() => (workout ? clonePlan(workout.plan) : newPlan()))
  const [saving, setSaving] = useState(false)
  const [remind, setRemind] = useState(workout?.notifyMinutes != null)
  const [time, setTime] = useState(clock(workout?.notifyMinutes ?? 8 * 60))
  const [days, setDays] = useState(workout?.notifyDays ?? 127)
  const [remindMsg, setRemindMsg] = useState<string | null>(null)
  const timeOk = parseTime(time) != null
  const toggleRemind = async (on: boolean) => {
    setRemindMsg(null)
    if (!on) return setRemind(false)
    if (guest) { setRemindMsg('Reminders are off in the guest preview.'); return }
    try {
      // Turning it on asks this device for permission the first time.
      const status = (await readPush()) === 'on' ? 'on' : await enablePush(userId)
      if (status === 'on') setRemind(true)
      else setRemindMsg(status === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser settings.' : status === 'unsupported' ? 'This browser can’t show notifications. On iPhone, add the app to your home screen first.' : 'Notifications weren’t turned on.')
    } catch (e) { setRemindMsg(`Something went wrong: ${(e as Error).message}`) }
  }
  const [sure, setSure] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const setSec = (k: SectionKey) => (c: SectionConfig | MainSectionConfig) => setPlan({ ...plan, [k]: c })
  const [tab, setTab] = useState<SectionKey>('main')
  const secTotal = (k: SectionKey) => sectionIntervals(k, plan[k]).reduce((sum, i) => sum + i.seconds, 0)
  const valid = name.trim() !== '' && (!remind || (timeOk && days !== 0))

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog sheet-tall" role="dialog" aria-modal="true" aria-label={workout ? 'Edit workout' : 'New workout'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-body stack" onClick={() => setMenuOpen(false)}>
          <div className="row">
            <h2 className="grow">{workout ? 'Edit workout' : 'New workout'}</h2>
            {workout && (
              <div className="wk-more" onClick={(e) => e.stopPropagation()}>
                <button className="round-btn" aria-label="More actions" aria-haspopup="menu" aria-expanded={menuOpen}
                  onClick={() => { setMenuOpen(!menuOpen); setSure(false) }}><Icon name="dots" size={20} /></button>
                {menuOpen && (
                  <div className="wk-menu" role="menu">
                    {onPin && <button role="menuitem" onClick={onPin}><Icon name="pin" size={18} />{workout.pinned ? 'Unpin' : 'Pin to top'}</button>}
                    {onMove && <>
                      <button role="menuitem" onClick={() => onMove(-1)}><Icon name="chevron-up" size={18} />Move up</button>
                      <button role="menuitem" onClick={() => onMove(1)}><Icon name="chevron-down" size={18} />Move down</button>
                    </>}
                    {onDuplicate && <button role="menuitem" onClick={onDuplicate}><Icon name="copy" size={18} />Duplicate</button>}
                    {onDelete && (sure
                      ? <button role="menuitem" className="danger" onClick={onDelete}><Icon name="trash" size={18} />Really delete?</button>
                      : <button role="menuitem" className="danger" onClick={() => setSure(true)}><Icon name="trash" size={18} />Delete</button>)}
                  </div>
                )}
              </div>
            )}
            <button className="round-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
          </div>
          <label>Name<input value={name} autoFocus={!workout} onChange={(e) => setName(e.target.value)} /></label>
          <div className="wk-timeline" aria-hidden="true">
            {SECTIONS.map((k) => {
              const t = secTotal(k)
              return t > 0 ? <span key={k} className={`seg seg-${k} ${tab === k ? 'on' : ''}`} style={{ flexGrow: t }} /> : null
            })}
          </div>
          <div className="wk-tabs" role="tablist">
            {SECTIONS.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={`wk-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
                <span>{SECTION_LABELS[k]}</span>
                <small>{formatTime(secTotal(k))}</small>
              </button>
            ))}
          </div>
          <Section key={tab} kind={tab} cfg={plan[tab]} onChange={setSec(tab)} library={library}
            prep={tab === 'warmup' ? { value: plan.prepSeconds, onChange: (prepSeconds) => setPlan({ ...plan, prepSeconds }) } : undefined} />
          <section className="wk-sec">
            <label className="check-line">
              <input type="checkbox" checked={remind} onChange={(e) => void toggleRemind(e.target.checked)} />
              <span className="check-text"><Icon name="bell" size={16} />Remind me with a notification</span>
            </label>
            {remind && (
              <>
                <label>At<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={timeOk ? '' : 'invalid'} /></label>
                <div className="chips day-chips">
                  {WEEK.map(([n, b]) => (
                    <button type="button" key={n} aria-label={n} aria-pressed={(days & (1 << b)) !== 0}
                      className={days & (1 << b) ? 'chip on' : 'chip'} onClick={() => setDays(days ^ (1 << b))}>{LETTER[n]}</button>
                  ))}
                </div>
              </>
            )}
            {remindMsg && <p className="label" role="status">{remindMsg}</p>}
          </section>
        </div>
        <div className="sheet-footer wk-footer">
          <button className="btn btn-muted" disabled={!valid} onClick={() => onStart(name, plan)}><Icon name="play" size={18} />Start now</button>
          <button className="btn btn-ink" disabled={!valid || saving} onClick={async () => {
            setSaving(true)
            const id = await onSave(name, plan, { notifyMinutes: remind ? parseTime(time) : null, notifyDays: days })
            setSaving(false)
            if (id) onClose()
          }}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  )
}
