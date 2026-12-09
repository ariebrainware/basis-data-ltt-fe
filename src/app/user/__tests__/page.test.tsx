import '@testing-library/jest-dom'
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import Swal from 'sweetalert2'
import UserManagement from '../page'
import { apiFetch } from '../../_functions/apiFetch'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))
jest.mock('../../_components/megaMenu', () => ({
  __esModule: true,
  default: () => <div data-testid="mega-menu" />,
}))
jest.mock('../../_functions/apiFetch', () => ({ apiFetch: jest.fn() }))
jest.mock('../../_functions/userRole', () => ({
  useUserRole: jest.fn(() => 'super_admin'),
}))
jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: { fire: jest.fn() },
}))

const mockApiFetch = apiFetch as jest.Mock
const mockFire = Swal.fire as jest.Mock

const users = [
  {
    ID: 1,
    name: 'Eddy Lee',
    email: 'eddy@example.com',
    role_id: 1,
    deactivated_at: null,
  },
  {
    ID: 2,
    name: 'Wulan',
    email: 'wulan@example.com',
    role_id: 6,
    deactivated_at: null,
  },
  {
    ID: 3,
    name: 'Old Staff',
    email: 'old@example.com',
    role_id: 7,
    deactivated_at: '2026-12-01T10:00:00Z',
  },
]

function jsonResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 400, json: async () => body }
}

async function renderPage() {
  render(<UserManagement />)
  await screen.findByText('Wulan')
}

describe('User management page', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.setItem('user-id', '1')
    mockApiFetch.mockImplementation(async (path: string) =>
      path.startsWith('/user?')
        ? jsonResponse({ data: { users } })
        : jsonResponse({ data: {} })
    )
    mockFire.mockResolvedValue({ isConfirmed: true, value: '' })
  })

  test('shows status and hides actions on your own account', async () => {
    await renderPage()

    expect(screen.getAllByText('Aktif')).toHaveLength(2)
    expect(screen.getByText('Nonaktif')).toBeInTheDocument()
    // Two other users each have a reset button; the signed-in admin does not.
    expect(screen.getAllByText('Reset Kata Sandi')).toHaveLength(2)
    expect(screen.getByLabelText('Peran Eddy Lee')).toBeDisabled()
    expect(screen.getByText('Aktifkan')).toBeInTheDocument()
  })

  test('deactivates a user after confirmation', async () => {
    await renderPage()
    mockApiFetch.mockResolvedValueOnce(
      jsonResponse({
        data: { ...users[1], deactivated_at: '2026-12-03T08:00:00Z' },
      })
    )

    fireEvent.click(screen.getByText('Nonaktifkan'))

    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/user/2/status', {
        method: 'PATCH',
        body: JSON.stringify({ active: false }),
      })
    )
    await waitFor(() => expect(screen.getAllByText('Nonaktif')).toHaveLength(2))
  })

  test('does nothing when deactivation is cancelled', async () => {
    await renderPage()
    mockFire.mockResolvedValueOnce({ isConfirmed: false })

    fireEvent.click(screen.getByText('Nonaktifkan'))

    await waitFor(() => expect(mockFire).toHaveBeenCalled())
    expect(mockApiFetch).not.toHaveBeenCalledWith(
      '/user/2/status',
      expect.anything()
    )
  })

  test('resets to the default password when no password is entered', async () => {
    await renderPage()
    mockFire.mockResolvedValueOnce({ isConfirmed: true, value: '' })

    fireEvent.click(screen.getAllByText('Reset Kata Sandi')[0])

    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/user/2/reset-password', {
        method: 'POST',
        body: '{}',
      })
    )
  })

  test('sends a typed password and shows backend errors', async () => {
    await renderPage()
    mockFire.mockResolvedValueOnce({ isConfirmed: true, value: 'temporary123' })
    mockApiFetch.mockResolvedValueOnce(
      jsonResponse({ msg: 'User not found' }, false)
    )

    fireEvent.click(screen.getAllByText('Reset Kata Sandi')[0])

    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/user/2/reset-password', {
        method: 'POST',
        body: JSON.stringify({ password: 'temporary123' }),
      })
    )
    await waitFor(() =>
      expect(mockFire).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'error', text: 'User not found' })
      )
    )
  })
})
