import { clearSessionMarker } from './sessionToken'

export function UnauthorizedAccess(router?: {
  replace?: (p: string) => void
  push?: (p: string) => void
}) {
  try {
    const isE2E =
      typeof window !== 'undefined' &&
      window.localStorage.getItem('__E2E_TEST__') === '1'
    // Always clear session-related storage
    try {
      clearSessionMarker()
      localStorage.removeItem('user-role')
      localStorage.removeItem('user-name')
      localStorage.removeItem('user-id')
      localStorage.removeItem('therapist-id')
      localStorage.removeItem('therapist-commission')
      localStorage.removeItem('must-change-password')
    } catch {}

    // During E2E tests we skip the redirect to allow tests to control navigation
    if (!isE2E) {
      if (router && typeof router.replace === 'function') {
        router.replace('/login')
      } else if (router && typeof router.push === 'function') {
        router.push('/login')
      } else if (typeof window !== 'undefined') {
        window.location.replace('/login')
      }
    }
  } catch (err) {
    // If localStorage isn't available or other errors occur, attempt best-effort redirect
    try {
      if (router && typeof router.replace === 'function') {
        router.replace('/login')
      } else if (router && typeof router.push === 'function') {
        router.push('/login')
      } else if (typeof window !== 'undefined') {
        window.location.replace('/login')
      }
    } catch {
      // no-op
    }
  }
}
