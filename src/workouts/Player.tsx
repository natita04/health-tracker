import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../icons'
import { vibrate, useBeeper } from './audio'
import type { SpotifyControls } from './spotify'
import { buildTimeline, formatTime, intervalLabel, totalSeconds } from './timeline'
import type { Interval, WorkoutPlan } from './types'

type Status = 'running' | 'paused' | 'done'

/** Each phase gets one of Tend's soft tones. */
function tone(i: Interval | undefined, status: Status): string {
  if (status === 'done' || !i) return 'tone-sage'
  switch (i.kind) {
    case 'prep': return 'tone-plain'
    case 'rest': return 'tone-sky'
    case 'longBreak': return 'tone-lilac'
    case 'work': return i.section === 'warmup' ? 'tone-peach' : i.section === 'cooldown' ? 'tone-butter' : 'tone-sage'
  }
}

const HEADS_UP_SECONDS = 10

function headsUpCue(i: Interval, next: Interval | undefined): string | null {
  if (i.kind !== 'work' || next?.kind !== 'work' || !next.exercise) return null
  return `Next up: ${next.exercise}`
}

/** What the voice says when an interval starts: every named exercise is announced before it begins. */
function spokenCue(i: Interval, prev: Interval | undefined, next: Interval | undefined): string | null {
  switch (i.kind) {
    case 'prep':
      return next?.exercise ? `Get ready. First up: ${next.exercise}` : null
    case 'work': {
      const parts: string[] = []
      if (i.rep === 1) {
        parts.push(i.section === 'warmup' ? 'Warm up' : i.section === 'cooldown' ? 'Wind down' : 'Start workout')
        if (!prev && i.exercise) parts.push(i.exercise)
      }
      if (i.seconds <= HEADS_UP_SECONDS) {
        const lookAhead = headsUpCue(i, next)
        if (lookAhead) parts.push(lookAhead)
      }
      return parts.length ? parts.join('. ') : null
    }
    case 'rest':
    case 'longBreak': {
      const phrase = i.kind === 'rest' ? 'Rest.' : 'Long rest.'
      return next?.exercise ? `${phrase} Next up: ${next.exercise}` : phrase
    }
  }
}

/** Keeps the screen awake while the timer runs. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
        if (cancelled) void lock.release()
      } catch { /* denied: the timer still works */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire() }
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); void lock?.release() }
  }, [active])
}

function withExtraRounds(plan: WorkoutPlan, roundSize: number, rounds: number): WorkoutPlan {
  if (rounds <= 0 || roundSize <= 0) return plan
  return { ...plan, main: { ...plan.main, reps: plan.main.reps + rounds * roundSize } }
}

/** Where a work interval sits within its round: "Rep 1 of 8, Round 1 of 2". */
function repLabel(i: Interval, plan: WorkoutPlan): string {
  const cfg = i.section ? plan[i.section] : undefined
  const size = cfg ? cfg.exercises.length || (i.section === 'main' ? plan.main.longBreakEvery : 0) : 0
  if (size < 1 || size >= i.totalReps) return `Rep ${i.rep} of ${i.totalReps}`
  const rounds = Math.ceil(i.totalReps / size)
  return `Rep ${((i.rep - 1) % size) + 1} of ${Math.min(size, i.totalReps)} - Round ${Math.floor((i.rep - 1) / size) + 1} of ${rounds}`
}

export default function Player({ name, plan: basePlan, spotify, onExit, onDone }: {
  name: string
  plan: WorkoutPlan
  spotify: SpotifyControls
  onExit: () => void
  /** Called once when the workout runs to the end, with its length in seconds. */
  onDone: (seconds: number) => void
}) {
  const beeper = useBeeper()
  const [extraRounds, setExtraRounds] = useState(0)
  const roundSize = basePlan.main.exercises.length || basePlan.main.longBreakEvery
  const plan = useMemo(() => withExtraRounds(basePlan, roundSize, extraRounds), [basePlan, roundSize, extraRounds])
  const timeline = useMemo(() => buildTimeline(plan), [plan])
  const total = useMemo(() => totalSeconds(timeline), [timeline])
  const offsets = useMemo(() => { let acc = 0; return timeline.map((i) => ((acc += i.seconds), acc - i.seconds)) }, [timeline])

  const [index, setIndex] = useState(0)
  const [status, setStatus] = useState<Status>('running')
  const [remainingMs, setRemainingMs] = useState(() => (timeline[0]?.seconds ?? 0) * 1000)
  // Deadline-based timing stays accurate when the phone throttles timers in the background.
  const endsAtRef = useRef(Date.now() + remainingMs)
  const indexRef = useRef(0)
  const lastBeepRef = useRef<number | null>(null)
  const headsUpDoneRef = useRef(false)
  const loggedRef = useRef(false)
  const [confirmExit, setConfirmExit] = useState<{ resume: boolean } | null>(null)

  const cue = useCallback((at: number) => {
    const i: Interval | undefined = timeline[at]
    if (!i) { beeper.finish(); vibrate([200, 100, 200, 100, 400]) }
    else if (i.kind === 'work' || i.kind === 'prep') { beeper.start(); vibrate(250) }
    else { beeper.rest(); vibrate([120, 80, 120]) }
    const phrase = i && spokenCue(i, timeline[at - 1], timeline[at + 1])
    if (phrase) beeper.say(phrase)
  }, [timeline, beeper])

  const goTo = useCallback((next: number, keep: Status) => {
    const i = timeline[next]
    indexRef.current = next
    lastBeepRef.current = null
    headsUpDoneRef.current = false
    setIndex(next)
    setRemainingMs(i.seconds * 1000)
    endsAtRef.current = Date.now() + i.seconds * 1000
    setStatus(keep)
    if (keep === 'running') cue(next)
  }, [timeline, cue])

  useEffect(() => {
    // Started from a tap, so audio may play.
    beeper.unlock()
    if (timeline.length === 0) setStatus('done')
    else cue(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => {
      const now = Date.now()
      let i = indexRef.current
      let left = endsAtRef.current - now
      while (left <= 0) {
        i += 1
        if (i >= timeline.length) { setStatus('done'); setRemainingMs(0); cue(i); return }
        endsAtRef.current += timeline[i].seconds * 1000
        left = endsAtRef.current - now
      }
      if (i !== indexRef.current) {
        indexRef.current = i
        lastBeepRef.current = null
        headsUpDoneRef.current = false
        setIndex(i)
        cue(i)
      }
      const secs = Math.ceil(left / 1000)
      if (secs <= HEADS_UP_SECONDS && timeline[i].seconds > HEADS_UP_SECONDS && !headsUpDoneRef.current) {
        headsUpDoneRef.current = true
        const phrase = headsUpCue(timeline[i], timeline[i + 1])
        if (phrase) beeper.say(phrase, 0)
      }
      if (secs <= 3 && timeline[i].seconds > 3 && lastBeepRef.current !== secs) {
        lastBeepRef.current = secs
        beeper.countdown(secs)
      }
      setRemainingMs(left)
    }, 200)
    return () => clearInterval(id)
  }, [status, timeline, cue, beeper])

  useWakeLock(status === 'running')

  useEffect(() => {
    if (status === 'done' && !loggedRef.current && timeline.length) { loggedRef.current = true; onDone(total) }
  }, [status, timeline.length, total, onDone])

  const pause = () => { setRemainingMs(endsAtRef.current - Date.now()); setStatus('paused') }
  const resume = () => { endsAtRef.current = Date.now() + remainingMs; setStatus('running') }
  const togglePause = () => { beeper.unlock(); if (status === 'running') pause(); else if (status === 'paused') resume() }

  const handleExit = () => {
    if (status === 'done') return onExit()
    const wasRunning = status === 'running'
    if (wasRunning) pause()
    setConfirmExit({ resume: wasRunning })
  }
  const keepGoing = () => { if (confirmExit?.resume) { beeper.unlock(); resume() } setConfirmExit(null) }

  const skipBack = () => {
    const elapsed = timeline[index].seconds * 1000 - remainingMs
    goTo(elapsed > 2000 || index === 0 ? index : index - 1, status === 'done' ? 'paused' : status)
  }
  const skipForward = () => {
    if (index + 1 >= timeline.length) { setStatus('done'); setRemainingMs(0); cue(timeline.length) }
    else goTo(index + 1, status)
  }
  const restart = () => { beeper.unlock(); loggedRef.current = false; goTo(0, 'running') }

  const current = status === 'done' ? undefined : timeline[index]
  const next = timeline[index + 1]
  const secondsLeft = Math.ceil(remainingMs / 1000)
  const elapsedTotal = status === 'done' ? total : offsets[index] + (timeline[index]?.seconds ?? 0) - remainingMs / 1000
  const rounds = roundSize > 0 ? Math.max(1, Math.ceil(plan.main.reps / roundSize)) : 1
  // Warm-up shows what's coming only in its last 10 seconds; get ready and exercises never do.
  const showNext = !!current && !!next && (
    current.kind === 'rest' || current.kind === 'longBreak'
      ? current.section !== 'warmup' || next.section === 'main'
      : current.section === 'warmup' && next.section === 'main'
  ) && (current.section !== 'warmup' || secondsLeft <= HEADS_UP_SECONDS)
  const canAddRound = status !== 'done' && basePlan.main.reps >= 1 && roundSize > 0 && current?.section !== 'cooldown'

  return (
    <div className={`player ${tone(current, status)}`} role="dialog" aria-modal="true" aria-label={`${name} workout`}>
      <header className="player-head">
        <button className="round-btn" onClick={handleExit} aria-label="Exit workout"><Icon name="x" size={20} /></button>
        <p className="player-name">{name || 'Workout'}</p>
        <span className="player-left" aria-label="Time remaining in workout">{formatTime(total - elapsedTotal)}</span>
      </header>
      <div className="player-bar" aria-hidden="true"><span style={{ width: `${(elapsedTotal / Math.max(1, total)) * 100}%` }} /></div>

      {!spotify.connected && status !== 'done' && (
        <div className="player-music" role="group" aria-label="Music">
          <Icon name="music" size={20} />
          <p className="player-kicker grow">Connect Spotify in Settings to control music here</p>
        </div>
      )}
      {spotify.connected && status !== 'done' && (
        <div className="player-music" role="group" aria-label="Music">
          <Icon name="music" size={20} />
          <div className="grow">
            <p className="player-next">{spotify.track?.name ?? 'Spotify'}</p>
            <p className="player-kicker">{spotify.error ?? spotify.track?.artist ?? ''}</p>
          </div>
          <button className="round-btn" onClick={spotify.previous} aria-label="Previous song"><Icon name="skip-back" size={16} /></button>
          <button className="round-btn" onClick={spotify.toggle} aria-label={spotify.isPlaying ? 'Pause music' : 'Play music'}>
            <Icon name={spotify.isPlaying ? 'pause' : 'play'} size={16} />
          </button>
          <button className="round-btn" onClick={spotify.next} aria-label="Next song"><Icon name="skip-forward" size={16} /></button>
        </div>
      )}

      <main className="player-main" aria-live="polite">
        {status === 'done' ? (
          <>
            <h2 className="player-title">Workout complete</h2>
            <dl className="player-stats">
              <div><dt>Total time</dt><dd>{formatTime(total)}</dd></div>
              <div><dt>Rounds</dt><dd>{rounds}</dd></div>
            </dl>
          </>
        ) : current && (
          <>
            <h2 className="player-title">{intervalLabel(current)}</h2>
            <p className="player-sub">{status === 'paused' ? 'Paused' : current.kind === 'work' ? repLabel(current, plan) : '\u00a0'}</p>
            <p className={`player-time ${status === 'running' && secondsLeft <= 3 ? 'pulse' : ''}`} role="timer">{formatTime(secondsLeft)}</p>
            <div className="player-extra">
              {showNext && next && (
                <>
                  <div className="player-card">
                    <div className="grow"><p className="player-kicker">Up next</p><p className="player-next">{intervalLabel(next)}</p></div>
                    <span className="player-next-time">{formatTime(next.seconds)}</span>
                  </div>
                  {canAddRound && (
                    <button className="btn btn-outline" onClick={() => { beeper.unlock(); setExtraRounds((n) => n + 1) }}>
                      Add round
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="player-foot">
        {status === 'done' ? (
          <>
            <button className="btn btn-white grow" onClick={restart}>Do it again</button>
            <button className="btn btn-ink grow" onClick={onExit}>Finish</button>
          </>
        ) : (
          <>
            <button className="round-btn big" onClick={skipBack} aria-label="Previous interval"><Icon name="skip-back" size={24} /></button>
            <button className="round-btn big ink" onClick={togglePause} aria-label={status === 'running' ? 'Pause' : 'Resume'}>
              <Icon name={status === 'running' ? 'pause' : 'play'} size={34} />
            </button>
            <button className="round-btn big" onClick={skipForward} aria-label="Next interval"><Icon name="skip-forward" size={24} /></button>
          </>
        )}
      </footer>

      {confirmExit && (
        <div className="overlay" onClick={keepGoing}>
          <div className="dialog stack" role="alertdialog" aria-modal="true" aria-label="End workout?" onClick={(e) => e.stopPropagation()}>
            <h2>End workout?</h2>
            <p className="label">Your place in this workout won’t be saved.</p>
            <button className="btn btn-ink" onClick={keepGoing} autoFocus>Keep going</button>
            <button className="btn btn-muted" onClick={onExit}>End workout</button>
          </div>
        </div>
      )}
    </div>
  )
}
