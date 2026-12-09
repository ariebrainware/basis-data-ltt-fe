import { getApiHost } from './apiHost'
import { clearSessionMarker } from './sessionToken'

/**
 * Perform logout by calling the logout API endpoint and cleaning up local storage.
 * NOTE: This function does NOT perform navigation. The caller must redirect to the login page
 * using Next.js router after calling this function.
 * @returns Promise that resolves when logout is complete
 * @example
 * ```typescript
 * await logout()
 * router.push('/login')
 * ```
 */
export async function logout(): Promise<void> {
  try {
    const response = await fetch(`${getApiHost()}/logout`, {
      method: 'DELETE',
      mode: 'cors',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    })
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`)
    }
    console.log('Logged out successfully')
  } catch (error) {
    console.error('Logout error:', error)
  }

  // Clear local storage
  clearSessionMarker()
  localStorage.removeItem('user-role')
  localStorage.removeItem('user-name')
  localStorage.removeItem('user-id')
  localStorage.removeItem('therapist-id')
  localStorage.removeItem('therapist-commission')
  localStorage.removeItem('must-change-password')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('user-name-change'))
  }
  // Do not perform navigation here; caller should redirect using Next.js router.
}
