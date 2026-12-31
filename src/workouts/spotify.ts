
import { useCallback, useEffect, useRef, useState } from 'react'

/** Public identifier for the Spotify app (safe to ship: the PKCE flow uses no client secret). */
const CLIENT_ID = 'dbe9347a21b74a0895d56b45ce20d8a0'
const SCOPES = 'user-read-playback-state user-modify-playback-state'
const STORAGE_KEY = 'spotify-auth'
const VERIFIER_KEY = 'spotify-verifier'
const STATE_KEY = 'spotify-state'
const POLL_MS = 5000

interface Tokens {
  access: string
  refresh: string
  expiresAt: number
}

export interface SpotifyTrack {
  name: string
  artist: string
}

const readTokens = (): Tokens | null => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
}

const writeTokens = (t: Tokens | null) => {
  try {
    if (t) localStorage.setItem(STORAGE_KEY, JSON.stringify(t))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage blocked: the connection just won't persist.
  }
}

/** Must match a redirect URI registered in the Spotify dashboard exactly (no trailing slash). */
const redirectUri = () => window.location.origin

const base64Url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...Array.from(new Uint8Array(bytes))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const randomString = (length: number) => base64Url(crypto.getRandomValues(new Uint8Array(length)))

/** Spotify answered and said no (as opposed to the network failing). */
class TokenRejected extends Error {}

async function requestTokens(params: Record<string, string>, fallbackRefresh?: string): Promise<Tokens> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  })
  if (!res.ok) throw new TokenRejected()
  const data = await res.json()
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? fallbackRefresh ?? '',
    expiresAt: Date.now() + data.expires_in * 1000,
  }
}

async function getAccessToken(): Promise<string | null> {
  const tokens = readTokens()
  if (!tokens) return null
  if (tokens.expiresAt - Date.now() > 60_000) return tokens.access
  try {
    const fresh = await requestTokens({ grant_type: 'refresh_token', refresh_token: tokens.refresh }, tokens.refresh)
    writeTokens(fresh)
    return fresh.access
  } catch (e) {
    // Only forget the connection when Spotify rejects it; a dropped signal mid-workout shouldn't sign you out.
    if (e instanceof TokenRejected) writeTokens(null)
    return null
  }
}

async function api(path: string, method = 'GET'): Promise<Response | null> {
  const token = await getAccessToken()
  if (!token) return null
  return fetch(`https://api.spotify.com/v1/me/player${path}`, { method, headers: { Authorization: `Bearer ${token}` } })
}

/** Sends the user to Spotify to approve access (authorization code flow with PKCE). */
async function startLogin() {
  const verifier = randomString(64)
  const state = randomString(16)
  const challenge = base64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  sessionStorage.setItem(VERIFIER_KEY, verifier)
  sessionStorage.setItem(STATE_KEY, state)
  const url = new URL('https://accounts.spotify.com/authorize')
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  }).toString()
  window.location.assign(url.toString())
}

/** Finishes sign-in when Spotify sends the user back with `?code=`. Returns true if tokens were stored. */
async function completeLogin(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (!code && !params.get('error')) return false
  const verifier = sessionStorage.getItem(VERIFIER_KEY)
  const expectedState = sessionStorage.getItem(STATE_KEY)
  sessionStorage.removeItem(VERIFIER_KEY)
  sessionStorage.removeItem(STATE_KEY)
  window.history.replaceState(null, '', window.location.pathname)
  if (!code || !verifier || params.get('state') !== expectedState) return false
  writeTokens(
    await requestTokens({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
    }),
  )
  return true
}

let loginDone: Promise<boolean> | null = null
/** Safe to call from several places: the return from Spotify is handled once. Call it at app start. */
export const finishSpotifyLogin = () => (loginDone ??= completeLogin())
/** True when this page load is the return from Spotify. */
export const returningFromSpotify = () => new URLSearchParams(window.location.search).has('code')

/** Spotify connection and playback controls. Polls the current track only while `poll` is true. */
export function useSpotify(poll: boolean) {
  const [connected, setConnected] = useState(false)
  const [track, setTrack] = useState<SpotifyTrack | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  useEffect(() => {
    finishSpotifyLogin()
      .catch(() => setError('Couldn’t connect to Spotify.'))
      .finally(() => setConnected(readTokens() !== null))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = await api('')
      if (!res) return setConnected(readTokens() !== null)
      if (res.status === 204) {
        setTrack(null)
        setIsPlaying(false)
        return setError('Start playing in the Spotify app first.')
      }
      if (!res.ok) return
      const data = await res.json()
      setError(null)
      setIsPlaying(Boolean(data.is_playing))
      setTrack(
        data.item
          ? {
              name: data.item.name,
              artist: (data.item.artists ?? []).map((a: { name: string }) => a.name).join(', ') || data.item.show?.name || '',
            }
          : null,
      )
    } catch {
      // Offline or blocked: keep showing the last known track.
    }
  }, [])

  useEffect(() => {
    if (!poll || !connected) return
    refresh()
    const id = setInterval(refresh, POLL_MS)
    return () => clearInterval(id)
  }, [poll, connected, refresh])

  const control = useCallback(
    async (path: string, method: string) => {
      if (busy.current) return
      busy.current = true
      try {
        const res = await api(path, method)
        if (res?.status === 403) setError('Playback control needs Spotify Premium.')
        else if (res?.status === 404) setError('Start playing in the Spotify app first.')
        else setTimeout(refresh, 500)
      } catch {
        setError('Couldn’t reach Spotify.')
      } finally {
        busy.current = false
      }
    },
    [refresh],
  )

  return {
    connected,
    track,
    isPlaying,
    error,
    connect: () => startLogin().catch(() => setError('Couldn’t connect to Spotify.')),
    disconnect: () => {
      writeTokens(null)
      setConnected(false)
      setTrack(null)
      setError(null)
    },
    toggle: () => control(isPlaying ? '/pause' : '/play', 'PUT'),
    next: () => control('/next', 'POST'),
    previous: () => control('/previous', 'POST'),
  }
}

export type SpotifyControls = ReturnType<typeof useSpotify>
