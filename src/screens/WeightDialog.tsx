import { useState } from 'react'
import { todayIso } from '../dates'
import { Icon } from '../icons'

/** Log (or edit) a weight. With `pickDate`, a date field lets you log a past day too. */
export default function WeightDialog({ initial, onClose, onSave, pickDate, title = 'Log weight', label = 'Weight (kg)', allowClear }: {
  initial?: number
  onClose: () => void
  onSave: (kg: number | null, date: string) => void
  pickDate?: boolean
  title?: string
  label?: string
  allowClear?: boolean
}) {
  const [text, setText] = useState(initial != null ? initial.toFixed(1) : '')
  const [date, setDate] = useState(todayIso())
  const kg = Number(text.replace(',', '.'))
  const valid = text.trim() !== '' && kg >= 20 && kg <= 400 && date !== '' && date <= todayIso()

  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog stack" role="dialog" aria-modal="true" aria-label={title}
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (valid) onSave(kg, date) }}>
        <div className="row">
          <h2 className="grow">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
        </div>
        {pickDate && (
          <label>Date<input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} /></label>
        )}
        <label>{label}
          <input autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 62.4" />
        </label>
        <div className="dialog-actions">
          <button className="btn btn-ink" disabled={!valid}>Save</button>
          {allowClear && initial != null && (
            <button type="button" className="btn btn-muted btn-remove" onClick={() => onSave(null, date)}>Remove</button>
          )}
        </div>
      </form>
    </div>
  )
}
