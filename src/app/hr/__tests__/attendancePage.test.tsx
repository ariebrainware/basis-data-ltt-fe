import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AttendancePage from '../attendance/page'
import * as hrService from '../../_functions/hrService'
import { parseFingerprintFile } from '../../_functions/fingerprintParser'

jest.mock(
  '../../_components/megaMenu',
  () =>
    function MockMegaMenu() {
      return <nav />
    }
)
jest.mock('sweetalert2', () => ({ fire: jest.fn().mockResolvedValue({}) }))
jest.mock('../../_functions/fingerprintParser', () => ({
  parseFingerprintFile: jest.fn(),
}))
jest.mock('../../_functions/hrService', () => {
  class UnauthorizedError extends Error {}
  return {
    UnauthorizedError,
    fetchAttendanceSummary: jest.fn(),
    fetchAttendance: jest.fn(),
    fetchAllEmployees: jest.fn(),
    setEmployeeFingerprint: jest.fn(),
    importAttendance: jest.fn(),
  }
})

const svc = hrService as jest.Mocked<typeof hrService>

const summary = {
  start_date: '2026-11-01',
  end_date: '2026-11-30',
  schedule: {
    start: '08:00',
    end: '17:00',
    grace_minutes: 15,
    work_days: [1, 2, 3, 4, 5, 6],
  },
  employees: [
    {
      employee_id: 7,
      full_name: 'Eric Santoso',
      position: 'Terapis',
      fingerprint_id: 3,
      work_days: 25,
      present_days: 24,
      late_count: 2,
      late_minutes: 75,
      early_leave_count: 0,
      early_leave_minutes: 0,
      incomplete_count: 1,
      work_minutes: 600,
      annual_leave_days: 1,
      sick_leave_days: 0,
      unpaid_leave_days: 0,
      absent_days: 0,
    },
    {
      employee_id: 8,
      full_name: 'Wulan',
      position: 'Admin',
      fingerprint_id: null,
      work_days: 25,
      present_days: 0,
      late_count: 0,
      late_minutes: 0,
      early_leave_count: 0,
      early_leave_minutes: 0,
      incomplete_count: 0,
      work_minutes: 0,
      annual_leave_days: 0,
      sick_leave_days: 0,
      unpaid_leave_days: 0,
      absent_days: 25,
    },
  ],
}

describe('AttendancePage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    svc.fetchAttendanceSummary.mockResolvedValue(summary)
  })

  it('shows the recap, schedule and unlinked employees', async () => {
    render(<AttendancePage />)

    expect(await screen.findByText('Eric Santoso')).toBeInTheDocument()
    expect(
      screen.getByText(/08:00–17:00, toleransi 15 menit, Senin–Sabtu/)
    ).toBeInTheDocument()
    expect(screen.getByText('1j 15m')).toBeInTheDocument()
    expect(screen.getByText('10j')).toBeInTheDocument()
    expect(screen.getByText(/belum tertaut ke mesin/)).toBeInTheDocument()
    expect(svc.fetchAttendanceSummary).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-01$/),
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
    )
  })

  it('reloads for the chosen month and expands daily detail', async () => {
    svc.fetchAttendance.mockResolvedValue([
      {
        ID: 1,
        employee_id: 7,
        date: '2026-11-02',
        punches: '08:30,17:20',
        check_in: '08:30',
        check_out: '17:20',
        source: 'fingerprint',
      },
    ])
    render(<AttendancePage />)
    await screen.findByText('Eric Santoso')

    fireEvent.change(screen.getByTestId('attendance-month'), {
      target: { value: '2026-11' },
    })
    await waitFor(() =>
      expect(svc.fetchAttendanceSummary).toHaveBeenLastCalledWith(
        '2026-11-01',
        '2026-11-30'
      )
    )

    fireEvent.click(await screen.findByText('Eric Santoso'))
    expect(await screen.findByText('Terlambat')).toBeInTheDocument()
    expect(svc.fetchAttendance).toHaveBeenCalledWith(
      '2026-11-01',
      '2026-11-30',
      7
    )
    expect(screen.getByText('08:30 · 17:20')).toBeInTheDocument()
  })

  it('imports a machine file, linking employees first', async () => {
    ;(parseFingerprintFile as jest.Mock).mockResolvedValue({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      employees: [
        {
          fingerprintId: 3,
          name: 'ERIC',
          department: 'TERAPIS',
          days: [{ date: '2026-11-02', punches: ['08:00', '17:00'] }],
        },
        {
          fingerprintId: 11,
          name: 'WULAN',
          department: 'ADMIN',
          days: [{ date: '2026-11-02', punches: ['08:05'] }],
        },
        { fingerprintId: 99, name: 'GHOST', department: '', days: [] },
      ],
    })
    svc.fetchAllEmployees.mockResolvedValue([
      { ID: 7, full_name: 'Eric Santoso', fingerprint_id: 3 },
      { ID: 8, full_name: 'Wulan', fingerprint_id: null },
    ] as never)
    svc.setEmployeeFingerprint.mockResolvedValue()
    svc.importAttendance.mockResolvedValue({
      imported: 2,
      employees: 2,
      unmatched_fingerprint_ids: [],
    })

    render(<AttendancePage />)
    await screen.findByText('Eric Santoso')
    fireEvent.click(screen.getByText('Impor dari Mesin Absensi'))

    const file = new File(['x'], 'Laporan Absensi.xls')
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => new ArrayBuffer(1),
    })
    fireEvent.change(screen.getByTestId('attendance-file-input'), {
      target: { files: [file] },
    })

    const wulanSelect = (await screen.findByLabelText(
      'Karyawan untuk ID mesin 11'
    )) as HTMLSelectElement
    expect(wulanSelect.value).toBe('8')
    expect(
      (screen.getByLabelText('Karyawan untuk ID mesin 3') as HTMLSelectElement)
        .value
    ).toBe('7')
    expect(
      (screen.getByLabelText('Karyawan untuk ID mesin 99') as HTMLSelectElement)
        .value
    ).toBe('')

    fireEvent.click(screen.getByText('Impor 2 karyawan'))

    await waitFor(() => expect(svc.importAttendance).toHaveBeenCalled())
    expect(svc.setEmployeeFingerprint).toHaveBeenCalledTimes(1)
    expect(svc.setEmployeeFingerprint).toHaveBeenCalledWith(8, 11)
    expect(svc.importAttendance).toHaveBeenCalledWith(
      '2026-11-01',
      '2026-11-30',
      [
        { fingerprint_id: 3, date: '2026-11-02', punches: ['08:00', '17:00'] },
        { fingerprint_id: 11, date: '2026-11-02', punches: ['08:05'] },
      ]
    )
  })
})
