import React from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import RegisterTreatment from '../page'
import { apiFetch } from '@/app/_functions/apiFetch'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))

jest.mock('@/app/_functions/apiFetch', () => ({
  apiFetch: jest.fn(),
}))

jest.mock('sweetalert2', () => ({
  fire: jest.fn().mockResolvedValue({ isConfirmed: true }),
}))

jest.mock('../../../_functions/userRole', () => ({
  canManageFrontDesk: () => true,
  getUserRole: () => 'admin',
}))

jest.mock('../../../_components/datePicker', () => ({
  __esModule: true,
  default: ({ id }: { id: string }) => (
    <input id={id} defaultValue="2026-12-15" readOnly />
  ),
}))

jest.mock('@/app/_components/timepicker', () => ({
  __esModule: true,
  default: ({ id }: { id: string }) => (
    <input id={id} defaultValue="15:00" readOnly />
  ),
}))

jest.mock('@/app/_components/selectTreatmentCondition', () => ({
  TreatmentConditionMultiSelect: () => null,
}))

jest.mock('../../../_components/footer', () => ({
  __esModule: true,
  default: () => null,
}))

jest.mock('../../../_components/selectTherapist', () => ({
  ControlledSelect: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange('7')}>
      pilih terapis
    </button>
  ),
}))

describe('RegisterTreatment page', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('a double click on DAFTAR sends the treatment only once', async () => {
    let resolveRequest: (value: unknown) => void = () => {}
    ;(apiFetch as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve
        })
    )

    render(<RegisterTreatment />)
    fireEvent.click(screen.getByText('pilih terapis'))

    const button = document.getElementById('registerTreatmentButton')!
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1))
    expect(apiFetch).toHaveBeenCalledWith(
      '/treatment',
      expect.objectContaining({ method: 'POST' })
    )
    await waitFor(() => expect(button).toBeDisabled())

    await act(async () => {
      resolveRequest({ ok: true, json: async () => ({}) })
    })

    // Once the request has finished the form can be submitted again (a
    // successful save clears the form, so the therapist is picked again).
    await waitFor(() => expect(button).not.toBeDisabled())
    fireEvent.click(screen.getByText('pilih terapis'))
    fireEvent.click(button)
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2))
  })
})
