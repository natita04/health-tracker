import { useRef, useState } from 'react'
import type { Store } from '../store'
import { Icon } from '../icons'
import { Logo } from '../Logo'
import { useOpenMenu } from '../menu'
import { useWorkouts } from '../workouts/data'
import { buildTimeline, totalSeconds } from '../workouts/timeline'
import { useSpotify } from '../workouts/spotify'
import Player from '../workouts/Player'
import WorkoutEditor from '../workouts/WorkoutEditor'
import type { Workout, WorkoutPlan } from '../workouts/types'

const minutes = (plan: WorkoutPlan) => Math.max(1, Math.round(totalSeconds(buildTimeline(plan)) / 60))
const countEx = (plan: WorkoutPlan) => plan.main.exercises.length

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Your workouts: manage them, and run them. */
export default function Workouts({ store }: { store: Store }) {
  const openMenu = useOpenMenu()
  const w = useWorkouts(store.userId, store.isGuest)
  const spotify = useSpotify(true)
  const [editing, setEditing] = useState<Workout | 'new' | null>(null)
  const [running, setRunning] = useState<{ workout: Workout | null; name: string; plan: WorkoutPlan } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const pinned = w.items.filter((x) => x.pinned)
  const rest = w.items.filter((x) => !x.pinned)
  const start = (x: Workout) => setRunning({ workout: x, name: x.name, plan: x.plan })

  const row = (x: Workout) => (
    <li key={x.id} className="wk-row">
      <button className="wk-main" onClick={() => setEditing(x)} aria-label={`Edit ${x.name}`}>
        <span className="wk-name">{x.name}</span>
        <span className="wk-meta">{countEx(x.plan) ? `${countEx(x.plan)} ${countEx(x.plan) === 1 ? "exercise" : "exercises"} · ` : ''}{minutes(x.plan)} min</span>
      </button>
      <button className="round-btn round-ink" onClick={() => start(x)} aria-label={`Start ${x.name}`}><Icon name="play" size={18} /></button>
    </li>
  )

  const onFile = async (f: File | undefined) => {
    if (!f) return
    setNote(await w.importJson(await f.text()))
    if (file.current) file.current.value = ''
  }

  return (
    <>
      <header className="app-head">
        <div className="head-row">
          <Logo label="Workouts" />
          <button className="circle-btn muted-bg menu-btn" aria-label="Open menu" onClick={openMenu}><Icon name="menu" /></button>
        </div>
      </header>

      {w.error && <div className="banner row" role="alert"><span className="grow">{w.error}</span><button onClick={w.clearError}>Dismiss</button></div>}

      {!w.ready ? (
        <section className="section tone-plain">
          <div className="section-head"><h2>One setup step</h2></div>
          <p className="label pad">Workouts live in your database. Run <code>supabase/workouts.sql</code> in the Supabase SQL editor, then reload.</p>
        </section>
      ) : w.loading ? (
        <p className="label pad">Loading…</p>
      ) : (
        <>
          {w.items.length === 0 && (
            <section className="section tone-plain">
              <div className="section-head"><h2>No workouts yet</h2></div>
              <p className="label pad">Build one with the + button, or import a file from the workout timer.</p>
            </section>
          )}
          {pinned.length > 0 && (
            <section className="section tone-plain">
              <div className="section-head"><h2>Pinned</h2></div>
              <ul className="wk-list">{pinned.map(row)}</ul>
            </section>
          )}
          {rest.length > 0 && (
            <section className="section tone-plain">
              <div className="section-head"><h2>{pinned.length ? 'Other' : 'My workouts'}</h2></div>
              <ul className="wk-list">{rest.map(row)}</ul>
            </section>
          )}
        </>
      )}

      {w.ready && (
        <section className="section tone-plain">
          <div className="section-head"><h2>Music</h2></div>
          <div className="wk-row">
            <span className="wk-main static">
              <span className="wk-name">Spotify</span>
              <span className="wk-meta">{spotify.connected ? 'Connected. Controls show while you train.' : 'Control your music from the player.'}</span>
            </span>
            {spotify.connected
              ? <button className="btn btn-muted" onClick={spotify.disconnect}>Disconnect</button>
              : <button className="btn btn-ink" onClick={spotify.connect} disabled={store.isGuest}><Icon name="music" size={18} />Connect</button>}
          </div>
          {spotify.error && !spotify.connected && <p className="label pad">{spotify.error}</p>}
        </section>
      )}

      {w.ready && (
        <div className="row wrap wk-tools">
          <button className="chip" onClick={() => file.current?.click()}><Icon name="upload" size={16} />Import file</button>
          {w.items.length > 0 && <button className="chip" onClick={() => download('workouts.json', w.exportJson())}><Icon name="download" size={16} />Export all</button>}
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
      )}
      {note && <div className="banner row" role="status"><span className="grow">{note}</span><button onClick={() => setNote(null)}>Dismiss</button></div>}

      {w.ready && <button className="fab" aria-label="New workout" onClick={() => setEditing('new')}><Icon name="plus" size={26} /></button>}

      {editing && (
        <WorkoutEditor
          key={editing === 'new' ? 'new' : editing.id}
          workout={editing === 'new' ? null : editing}
          library={w.library}
          onClose={() => setEditing(null)}
          onSave={(name, plan) => w.save({ id: editing === 'new' ? undefined : editing.id, name, plan })}
          onStart={(name, plan) => { setEditing(null); setRunning({ workout: editing === 'new' ? null : editing, name, plan }) }}
          {...(editing !== 'new' && {
            onPin: () => void w.togglePin(editing.id).then(() => setEditing(null)),
            onMove: (d: -1 | 1) => void w.move(editing.id, d).then(() => setEditing(null)),
            onDuplicate: () => void w.duplicate(editing.id).then(() => setEditing(null)),
            onDelete: () => void w.remove(editing.id).then(() => setEditing(null)),
            onExport: () => download(`${editing.name}.json`, w.exportJson([editing.id])),
          })}
        />
      )}

      {running && (
        <Player
          name={running.name}
          plan={running.plan}
          spotify={spotify}
          onExit={() => setRunning(null)}
          onDone={(seconds) => { if (running.workout) void w.logSession(running.workout, seconds) }}
        />
      )}
    </>
  )
}
