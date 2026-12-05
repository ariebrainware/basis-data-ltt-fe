import { useSyncExternalStore } from 'react'

/** Normalized role keys used across the UI. */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  THERAPIST: 'therapist',
  FRONT_DESK: 'front_desk',
  BACK_OFFICE: 'back_office',
  USER: 'user',
} as const

export type RoleKey = (typeof ROLES)[keyof typeof ROLES]

/**
 * Normalize a role name from the API (e.g. "Admin", "Front Desk") to the key
 * used in the UI (e.g. "super_admin", "front_desk").
 */
export function normalizeRole(role: string): string {
  const lower = role
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
  if (lower === 'admin') return ROLES.SUPER_ADMIN
  return lower
}

/** Human-readable (Indonesian) label for a role. */
export function formatRoleLabel(role: string | null): string {
  if (!role) return 'Pengguna'
  switch (normalizeRole(role)) {
    case ROLES.SUPER_ADMIN:
      return 'Super Admin'
    case ROLES.THERAPIST:
      return 'Terapis'
    case ROLES.FRONT_DESK:
      return 'Front Desk'
    case ROLES.BACK_OFFICE:
      return 'Back Office'
    default:
      return role.charAt(0).toUpperCase() + role.slice(1)
  }
}

/**
 * Get the current user's role from localStorage
 * @returns The user role ('super_admin', 'therapist', etc.) or null if not found
 * @example
 * ```typescript
 * const role = getUserRole()
 * if (role === 'super_admin') {
 *   // Show admin features
 * }
 * ```
 */
export function getUserRole(): string | null {
  if (typeof window !== 'undefined') {
    const role = localStorage.getItem('user-role')
    if (!role) return null
    return normalizeRole(role)
  }
  return null
}

const subscribeUserRole = (callback: () => void) => {
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', callback)
    window.addEventListener('user-role-change', callback)
    return () => {
      window.removeEventListener('storage', callback)
      window.removeEventListener('user-role-change', callback)
    }
  }
  return () => {}
}

const getServerSnapshot = () => null

/**
 * Hook to safely access the current user's role without SSR hydration mismatches.
 */
export function useUserRole(): string | null {
  return useSyncExternalStore(subscribeUserRole, getUserRole, getServerSnapshot)
}

/**
 * Check if the current user has the therapist role
 * @returns true if the user is a therapist, false otherwise
 * @example
 * ```typescript
 * if (isTherapist()) {
 *   // Show therapist-specific UI
 * }
 * ```
 */
export function isTherapist(): boolean {
  return getUserRole() === 'therapist'
}

/**
 * Check if the current user has the admin role
 * @returns true if the user is a super_admin, false otherwise
 * @example
 * ```typescript
 * if (isAdmin()) {
 *   // Show admin-specific features
 * }
 * ```
 */
export function isAdmin(): boolean {
  return getUserRole() === 'super_admin'
}

/** Check if the current user is front desk staff. */
export function isFrontDesk(): boolean {
  return getUserRole() === ROLES.FRONT_DESK
}

/** Check if the current user is back office staff. */
export function isBackOffice(): boolean {
  return getUserRole() === ROLES.BACK_OFFICE
}

/** Admin and front desk may register patients and create treatment sessions. */
export function canManageFrontDesk(role: string | null | undefined): boolean {
  return role === ROLES.SUPER_ADMIN || role === ROLES.FRONT_DESK
}

/** Admin and back office may see finance data (revenue, pricing, expenses). */
export function canViewFinance(role: string | null | undefined): boolean {
  return role === ROLES.SUPER_ADMIN || role === ROLES.BACK_OFFICE
}

/**
 * Which roles may open each page. Mirrors the backend permissions
 * (basis-data-ltt main.go): Admin is the master account; Front Desk handles
 * patients, treatment sessions and payments (transactions); Back Office handles
 * finance, stock and HR.
 */
export const ROUTE_ROLES: Record<string, readonly string[]> = {
  '/patient': [ROLES.SUPER_ADMIN, ROLES.FRONT_DESK],
  '/treatment': [ROLES.SUPER_ADMIN, ROLES.FRONT_DESK],
  '/treatment/register': [ROLES.SUPER_ADMIN, ROLES.FRONT_DESK],
  '/therapist': [ROLES.SUPER_ADMIN],
  '/therapist/treatment': [ROLES.THERAPIST],
  '/disease': [ROLES.SUPER_ADMIN],
  '/pricing': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/item': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/transaction': [ROLES.SUPER_ADMIN, ROLES.FRONT_DESK, ROLES.BACK_OFFICE],
  '/expense': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/employee': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/hr/attendance': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/hr/leave': [ROLES.SUPER_ADMIN, ROLES.BACK_OFFICE],
  '/user': [ROLES.SUPER_ADMIN],
}

/**
 * Roles allowed to open `pathname`, or null when the page has no role
 * restriction. Matches the most specific route, so `/employee/12` uses the
 * `/employee` rule while `/therapist/treatment` uses its own rule.
 * `/therapist/register` is the public therapist sign-up page.
 */
export function allowedRolesFor(
  pathname: string | null
): readonly string[] | null {
  if (!pathname || pathname === '/therapist/register') return null
  let best: string | null = null
  for (const route of Object.keys(ROUTE_ROLES)) {
    if (pathname === route || pathname.startsWith(route + '/')) {
      if (!best || route.length > best.length) best = route
    }
  }
  return best ? ROUTE_ROLES[best] : null
}

/** Whether `role` may open `pathname`. */
export function canAccessRoute(role: string | null, pathname: string): boolean {
  const allowed = allowedRolesFor(pathname)
  if (!allowed) return true
  return role !== null && allowed.includes(role)
}
