/**
 * Session state for the web app.
 *
 * The session token lives only in an HttpOnly cookie set by the API at login,
 * so page scripts (and any injected script) cannot read it. Requests send it
 * via `credentials: 'include'`. The app keeps just a non-secret marker in
 * localStorage to know, without a request, whether someone is logged in.
 */

/** localStorage key that marks this browser as logged in. Not a secret. */
export const SESSION_MARKER_KEY = 'logged-in'

/** Keys under which older versions stored the raw token. */
const LEGACY_TOKEN_KEYS = ['session-token', 'session_token', 'token']

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null
  } catch {
    return null
  }
}

/**
 * Removes raw tokens left by older versions. A browser that had one is still
 * logged in through the cookie set at that login, so it keeps the marker.
 */
function migrateLegacyToken(ls: Storage) {
  let hadToken = false
  for (const key of LEGACY_TOKEN_KEYS) {
    if (ls.getItem(key)) hadToken = true
    ls.removeItem(key)
  }
  if (hadToken) ls.setItem(SESSION_MARKER_KEY, '1')
}

/** True when this browser has logged in and not logged out since. */
export function hasSession(): boolean {
  const ls = storage()
  if (!ls) return false
  migrateLegacyToken(ls)
  return ls.getItem(SESSION_MARKER_KEY) === '1'
}

/** Records a successful login. */
export function markSessionActive() {
  storage()?.setItem(SESSION_MARKER_KEY, '1')
}

/** Forgets the login (the cookie itself is cleared by the API on logout). */
export function clearSessionMarker() {
  const ls = storage()
  if (!ls) return
  ls.removeItem(SESSION_MARKER_KEY)
  for (const key of LEGACY_TOKEN_KEYS) ls.removeItem(key)
}
