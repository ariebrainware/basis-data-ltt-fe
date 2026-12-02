import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import MegaMenuDefault from '../megaMenu'

const mockPush = jest.fn()
const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}))

jest.mock('@/app/_functions/profileService', () => ({
  fetchUserProfile: jest.fn().mockResolvedValue({ name: 'Fetched User' }),
}))

describe('MegaMenuDefault Component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    window.localStorage.clear()
  })

  test('renders brand title and home navigation', async () => {
    render(<MegaMenuDefault />)

    expect(screen.getByText('Lee Tit Tar Dashboard')).toBeInTheDocument()
    expect(screen.getAllByText('Home').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Profile').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Log Out').length).toBeGreaterThanOrEqual(1)
  })

  test('displays personalized user name when user-name is stored in localStorage', async () => {
    window.localStorage.setItem('user-name', 'Budi Pratama')
    window.localStorage.setItem('user-role', 'super_admin')

    render(<MegaMenuDefault />)

    const userProfileEls = screen.getAllByTestId('nav-user-profile')
    expect(userProfileEls.length).toBeGreaterThanOrEqual(1)
    const usernameEls = screen.getAllByTestId('nav-username')
    expect(usernameEls[0]).toHaveTextContent('Budi Pratama')
    expect(screen.getAllByText('Super Admin').length).toBeGreaterThanOrEqual(1)
  })

  test('displays role label fallback when user-name is not set', async () => {
    window.localStorage.setItem('user-role', 'therapist')

    render(<MegaMenuDefault />)

    const userProfileEls = screen.getAllByTestId('nav-user-profile')
    expect(userProfileEls.length).toBeGreaterThanOrEqual(1)
    const usernameEls = screen.getAllByTestId('nav-username')
    expect(usernameEls[0]).toHaveTextContent('Terapis')
  })

  test('renders only therapist menu items for therapist role when menu is opened', async () => {
    window.localStorage.setItem('user-role', 'therapist')

    render(<MegaMenuDefault />)

    const menuButtons = screen.getAllByText('Menu')
    fireEvent.click(menuButtons[menuButtons.length - 1])

    expect(screen.queryByText('Pasien')).not.toBeInTheDocument()
    expect(
      screen.getAllByText('Penanganan Terapis').length
    ).toBeGreaterThanOrEqual(1)
  })
})

describe('MegaMenuDefault HR group', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  test('groups Karyawan, Absensi and Cuti under HR for super admin', async () => {
    window.localStorage.setItem('user-role', 'super_admin')
    render(<MegaMenuDefault />)

    const menuButtons = screen.getAllByText('Menu')
    fireEvent.click(menuButtons[menuButtons.length - 1])

    expect(screen.getAllByText('HR').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Klinik').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Karyawan').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Absensi').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Cuti').length).toBeGreaterThanOrEqual(1)

    // HR heading comes after the clinic items and before its own items.
    const hrHeading = screen.getAllByText('HR')[0]
    const list = hrHeading.parentElement as HTMLElement
    const text = list.textContent || ''
    expect(text.indexOf('Pengeluaran')).toBeLessThan(text.indexOf('HR'))
    expect(text.indexOf('HR')).toBeLessThan(text.indexOf('Karyawan'))
  })

  test('hides group headers when the role sees a single group', async () => {
    window.localStorage.setItem('user-role', 'therapist')
    render(<MegaMenuDefault />)
    const menuButtons = screen.getAllByText('Menu')
    fireEvent.click(menuButtons[menuButtons.length - 1])
    expect(screen.queryByText('HR')).not.toBeInTheDocument()
    expect(screen.queryByText('Absensi')).not.toBeInTheDocument()
  })
})
