import {
  allowedRolesFor,
  canAccessRoute,
  canManageFrontDesk,
  canViewFinance,
  getUserRole,
  normalizeRole,
} from '../userRole'

describe('normalizeRole', () => {
  test.each([
    ['Admin', 'super_admin'],
    ['Front Desk', 'front_desk'],
    ['Back Office', 'back_office'],
    ['Therapist', 'therapist'],
    ['  front-desk ', 'front_desk'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeRole(input)).toBe(expected)
  })

  test('getUserRole normalizes the stored API role name', () => {
    localStorage.setItem('user-role', 'Back Office')
    expect(getUserRole()).toBe('back_office')
    localStorage.removeItem('user-role')
  })
})

describe('role capabilities', () => {
  test('front desk tasks are for admin and front desk only', () => {
    expect(canManageFrontDesk('super_admin')).toBe(true)
    expect(canManageFrontDesk('front_desk')).toBe(true)
    expect(canManageFrontDesk('back_office')).toBe(false)
    expect(canManageFrontDesk('therapist')).toBe(false)
    expect(canManageFrontDesk(null)).toBe(false)
  })

  test('finance is for admin and back office only', () => {
    expect(canViewFinance('super_admin')).toBe(true)
    expect(canViewFinance('back_office')).toBe(true)
    expect(canViewFinance('front_desk')).toBe(false)
    expect(canViewFinance('therapist')).toBe(false)
    expect(canViewFinance(undefined)).toBe(false)
  })
})

describe('route access', () => {
  const frontDeskPages = ['/patient', '/treatment', '/treatment/register']
  // Front Desk takes payments, so both desks use the transaction page.
  const sharedPages = ['/transaction']
  const backOfficePages = [
    '/pricing',
    '/item',
    '/expense',
    '/employee',
    '/employee/12',
    '/hr/attendance',
    '/hr/leave',
  ]
  const adminOnlyPages = ['/therapist', '/disease', '/user']

  test('super admin can open every page', () => {
    for (const p of [
      ...frontDeskPages,
      ...sharedPages,
      ...backOfficePages,
      ...adminOnlyPages,
    ]) {
      expect(canAccessRoute('super_admin', p)).toBe(true)
    }
  })

  test('front desk is limited to patients, treatments and transactions', () => {
    for (const p of [...frontDeskPages, ...sharedPages]) {
      expect(canAccessRoute('front_desk', p)).toBe(true)
    }
    for (const p of [...backOfficePages, ...adminOnlyPages]) {
      expect(canAccessRoute('front_desk', p)).toBe(false)
    }
  })

  test('back office is limited to finance, stock and HR', () => {
    for (const p of [...backOfficePages, ...sharedPages]) {
      expect(canAccessRoute('back_office', p)).toBe(true)
    }
    for (const p of [...frontDeskPages, ...adminOnlyPages]) {
      expect(canAccessRoute('back_office', p)).toBe(false)
    }
  })

  test('therapist pages keep their own rules', () => {
    expect(canAccessRoute('therapist', '/therapist/treatment')).toBe(true)
    expect(canAccessRoute('therapist', '/therapist')).toBe(false)
    expect(canAccessRoute('super_admin', '/therapist/treatment')).toBe(false)
  })

  test('unrestricted pages are open to everyone', () => {
    expect(allowedRolesFor('/dashboard')).toBeNull()
    expect(allowedRolesFor('/profile')).toBeNull()
    expect(allowedRolesFor('/therapist/register')).toBeNull()
    expect(canAccessRoute('front_desk', '/dashboard')).toBe(true)
  })
})
