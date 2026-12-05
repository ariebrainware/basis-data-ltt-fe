import '@testing-library/jest-dom'
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AddUserDialog from '../addUserDialog'
import { apiFetch } from '../../_functions/apiFetch'

jest.mock('@material-tailwind/react', () => ({
  Dialog: ({ children, open }: { children: React.ReactNode; open: boolean }) =>
    open ? <div data-testid="add-user-dialog">{children}</div> : null,
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogBody: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Button: (props: any) => (
    <button onClick={props.onClick} disabled={props.disabled}>
      {props.children}
    </button>
  ),
}))

jest.mock('../../_functions/apiFetch', () => ({
  apiFetch: jest.fn(),
}))

const mockApiFetch = apiFetch as jest.Mock

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('AddUserDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('creates a front desk account with the default password', async () => {
    const created = {
      ID: 9,
      name: 'Wulan',
      email: 'wulan@example.com',
      role_id: 6,
    }
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: { user: created, must_change_password: true },
      }),
    })
    const onCreated = jest.fn()
    const onClose = jest.fn()
    render(<AddUserDialog open onClose={onClose} onCreated={onCreated} />)

    fill('Nama', ' Wulan ')
    fill('Email', 'wulan@example.com')
    fireEvent.click(screen.getByText('Simpan'))

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created, true))
    expect(mockApiFetch).toHaveBeenCalledWith(
      '/user',
      expect.objectContaining({ method: 'POST' })
    )
    const body = JSON.parse(mockApiFetch.mock.calls[0][1].body)
    expect(body).toEqual({
      name: 'Wulan',
      email: 'wulan@example.com',
      role_id: 6,
    })
    expect(onClose).toHaveBeenCalled()
  })

  test('sends the chosen role and password', async () => {
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          user: {
            ID: 10,
            name: 'Marcella',
            email: 'm@example.com',
            role_id: 7,
          },
        },
      }),
    })
    const onCreated = jest.fn()
    render(<AddUserDialog open onClose={jest.fn()} onCreated={onCreated} />)

    fill('Nama', 'Marcella')
    fill('Email', 'm@example.com')
    fill('Peran', '7')
    fill('Kata sandi (opsional)', 'temporary123')
    fireEvent.click(screen.getByText('Simpan'))

    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    const body = JSON.parse(mockApiFetch.mock.calls[0][1].body)
    expect(body).toEqual({
      name: 'Marcella',
      email: 'm@example.com',
      role_id: 7,
      password: 'temporary123',
    })
    expect(onCreated.mock.calls[0][1]).toBe(false)
  })

  test('only offers staff roles', () => {
    render(<AddUserDialog open onClose={jest.fn()} onCreated={jest.fn()} />)
    const values = Array.from(
      (screen.getByLabelText('Peran') as HTMLSelectElement).options
    ).map((o) => o.value)
    expect(values.sort()).toEqual(['1', '6', '7'])
  })

  test('validates required fields and password length before calling the API', () => {
    render(<AddUserDialog open onClose={jest.fn()} onCreated={jest.fn()} />)

    fireEvent.click(screen.getByText('Simpan'))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nama dan email wajib diisi.'
    )

    fill('Nama', 'Wulan')
    fill('Email', 'wulan@example.com')
    fill('Kata sandi (opsional)', 'short')
    fireEvent.click(screen.getByText('Simpan'))
    expect(screen.getByRole('alert')).toHaveTextContent('minimal 8 karakter')
    expect(mockApiFetch).not.toHaveBeenCalled()
  })

  test('shows the API error message', async () => {
    mockApiFetch.mockResolvedValue({
      ok: false,
      json: async () => ({ msg: 'Email already exists' }),
    })
    const onCreated = jest.fn()
    render(<AddUserDialog open onClose={jest.fn()} onCreated={onCreated} />)

    fill('Nama', 'Wulan')
    fill('Email', 'wulan@example.com')
    fireEvent.click(screen.getByText('Simpan'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email already exists'
    )
    expect(onCreated).not.toHaveBeenCalled()
  })
})
