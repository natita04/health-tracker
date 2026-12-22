/** The app mark: a sage arch, a peach sun and an ink hill. With an optional label (the screen's name) beside it. Colors come from the theme tokens. */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path className="mk-arch" d="M12 26A20 20 0 0 1 52 26V56a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" />
      <circle className="mk-sun" cx="32" cy="25" r="7" />
      <path className="mk-base" d="M12 56A20 20 0 0 1 52 56a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" />
    </svg>
  )
}

export function Logo({ size = 34, label, beat }: { size?: number; label?: string; beat?: boolean }) {
  return (
    <span className={`brand ${beat ? 'beat' : ''}`}>
      <Mark size={size} />
      {label && <h1 className="brand-name">{label}</h1>}
    </span>
  )
}
