'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { canAccessRoute, useUserRole } from '../_functions/userRole'

/**
 * Sends signed-in users back to the dashboard when their role may not open
 * the current page (e.g. Front Desk opening /pricing). The backend enforces
 * the same rules; this keeps staff away from pages that would only error.
 */
export default function RoleRouteGuard() {
  const pathname = usePathname()
  const router = useRouter()
  const role = useUserRole()

  useEffect(() => {
    // No role yet means not signed in; the login flow handles that.
    if (role === null || !pathname) return
    if (!canAccessRoute(role, pathname)) {
      router.replace('/dashboard')
    }
  }, [pathname, role, router])

  return null
}
