import {
  clearSessionMarker,
  hasSession,
  markSessionActive,
  SESSION_MARKER_KEY,
} from '../sessionToken'

describe('session marker', () => {
  beforeEach(() => window.localStorage.clear())

  test('is absent until login is recorded', () => {
    expect(hasSession()).toBe(false)
    markSessionActive()
    expect(hasSession()).toBe(true)
    expect(window.localStorage.getItem(SESSION_MARKER_KEY)).toBe('1')
  })

  test('removes raw tokens stored by older versions but keeps the login', () => {
    window.localStorage.setItem('session-token', 'old-raw-token')
    window.localStorage.setItem('token', 'old-raw-token')

    expect(hasSession()).toBe(true)
    expect(window.localStorage.getItem('session-token')).toBeNull()
    expect(window.localStorage.getItem('token')).toBeNull()
  })

  test('clearSessionMarker logs out locally', () => {
    markSessionActive()
    clearSessionMarker()
    expect(hasSession()).toBe(false)
  })
})
