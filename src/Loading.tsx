import { Logo } from './Logo'

/** The app mark, gently breathing, while the app gets ready. */
export default function Loading() {
  return (
    <div className="loading" role="status" aria-live="polite">
      <Logo size={56} beat />
      <span className="loading-sub">Getting your day ready</span>
    </div>
  )
}
