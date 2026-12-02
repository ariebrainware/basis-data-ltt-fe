import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import Swal from 'sweetalert2'
import LeavePage from '../leave/page'
import * as hrService from '../../_functions/hrService'
import { validateLeaveForm } from '../../_components/leaveDialog'

jest.mock(
  '../../_components/megaMenu',
  () =>
    function MockMegaMenu() {
      return <nav />
    }
)
jest.mock('sweetalert2', () => ({ fire: jest.fn() }))
jest.mock('../../_functions/hrService', () => {
  class UnauthorizedError extends Error {}
  return {
    UnauthorizedError,
    fetchLeaveBalance: jest.fn(),
    fetchLeaves: jest.fn(),
    fetchAllEmployees: jest.fn(),
    createLeave: jest.fn(),
    deleteLeave: jest.fn(),
  }
})

const svc = hrService as jest.Mocked<typeof hrService>
const year = new Date().getFullYear()

describe('LeavePage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(Swal.fire as jest.Mock).mockResolvedValue({ isConfirmed: true })
    svc.fetchLeaveBalance.mockResolvedValue([
      {
        employee_id: 7,
        full_name: 'Eric Santoso',
        year,
        eligible: true,
        eligible_from: '2025-01-01',
        quota: 12,
        used: 3,
        remaining: 9,
        sick_days: 1,
        unpaid_days: 0,
      },
      {
        employee_id: 8,
        full_name: 'Fara',
        year,
        eligible: false,
        eligible_from: `${year + 1}-02-13`,
        quota: 0,
        used: 0,
        remaining: 0,
        sick_days: 0,
        unpaid_days: 0,
      },
    ])
    svc.fetchLeaves.mockResolvedValue([
      {
        ID: 5,
        employee_id: 7,
        employee_name: 'Eric Santoso',
        type: 'annual',
        start_date: `${year}-03-02`,
        end_date: `${year}-03-04`,
        days: 3,
        reason: 'Pulang kampung',
      },
    ])
    svc.fetchAllEmployees.mockResolvedValue([
      { ID: 7, full_name: 'Eric Santoso' },
      { ID: 8, full_name: 'Fara' },
    ] as never)
  })

  it('shows balances and leave history for the year', async () => {
    render(<LeavePage />)
    expect(await screen.findByText('Pulang kampung')).toBeInTheDocument()
    expect(
      screen.getByText(`Berhak mulai ${year + 1}-02-13`)
    ).toBeInTheDocument()
    expect(screen.getAllByText('Cuti Tahunan').length).toBeGreaterThan(0)
    expect(svc.fetchLeaves).toHaveBeenCalledWith({
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      type: '',
    })
  })

  it('records a leave through the dialog and reloads', async () => {
    svc.createLeave.mockResolvedValue({} as never)
    render(<LeavePage />)
    await screen.findByText('Pulang kampung')

    fireEvent.click(screen.getByText('Catat Cuti'))
    fireEvent.change(screen.getByLabelText('Karyawan'), {
      target: { value: '7' },
    })
    fireEvent.change(screen.getByLabelText('Jenis'), {
      target: { value: 'sick' },
    })
    fireEvent.change(screen.getByLabelText('Mulai'), {
      target: { value: `${year}-11-02` },
    })
    fireEvent.change(screen.getByLabelText('Keterangan'), {
      target: { value: ' Demam ' },
    })
    fireEvent.click(screen.getByText('Simpan'))

    await waitFor(() =>
      expect(svc.createLeave).toHaveBeenCalledWith({
        employee_id: 7,
        type: 'sick',
        start_date: `${year}-11-02`,
        end_date: `${year}-11-02`,
        reason: 'Demam',
      })
    )
    await waitFor(() => expect(svc.fetchLeaves).toHaveBeenCalledTimes(2))
  })

  it('shows the server error inside the dialog', async () => {
    svc.createLeave.mockRejectedValue(new Error('Not enough annual leave'))
    render(<LeavePage />)
    await screen.findByText('Pulang kampung')
    fireEvent.click(screen.getByText('Catat Cuti'))
    fireEvent.change(screen.getByLabelText('Karyawan'), {
      target: { value: '7' },
    })
    fireEvent.change(screen.getByLabelText('Mulai'), {
      target: { value: `${year}-11-02` },
    })
    fireEvent.click(screen.getByText('Simpan'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not enough annual leave'
    )
  })

  it('deletes a leave after confirmation', async () => {
    svc.deleteLeave.mockResolvedValue()
    render(<LeavePage />)
    await screen.findByText('Pulang kampung')
    fireEvent.click(
      screen.getByLabelText(`Hapus cuti Eric Santoso ${year}-03-02`)
    )
    await waitFor(() => expect(svc.deleteLeave).toHaveBeenCalledWith(5))
  })
})

describe('validateLeaveForm', () => {
  it('requires employee, type and an ordered date range', () => {
    expect(validateLeaveForm({})).toEqual({
      ok: false,
      message: 'Pilih karyawan.',
    })
    expect(
      validateLeaveForm({
        employee_id: 1,
        type: 'annual',
        start_date: '2026-11-03',
        end_date: '2026-11-02',
      })
    ).toMatchObject({ ok: false })
    expect(
      validateLeaveForm({
        employee_id: 1,
        type: 'unpaid',
        start_date: '2026-11-02',
        end_date: '2026-11-02',
        reason: '  x ',
      })
    ).toEqual({
      ok: true,
      payload: {
        employee_id: 1,
        type: 'unpaid',
        start_date: '2026-11-02',
        end_date: '2026-11-02',
        reason: 'x',
      },
    })
  })
})
