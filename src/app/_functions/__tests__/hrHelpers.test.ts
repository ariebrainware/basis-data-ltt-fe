import {
  attendanceFlags,
  buildImportRecords,
  countWorkDays,
  currentMonth,
  describeSchedule,
  formatMinutes,
  monthRange,
  planFingerprintLinks,
  suggestEmployeeForFingerprint,
  workedMinutes,
} from '../hrHelpers'
import { EmployeeType } from '../../_types/employee'
import { AttendanceRecord, WorkSchedule } from '../../_types/hr'

const schedule: WorkSchedule = {
  start: '08:00',
  end: '17:00',
  grace_minutes: 15,
  work_days: [1, 2, 3, 4, 5, 6],
}

function emp(
  ID: number,
  full_name: string,
  fingerprint_id?: number | null
): EmployeeType {
  return {
    ID,
    full_name,
    fingerprint_id,
    nik: String(ID),
    gender: 'Male',
    address: '',
    religion: '',
    phone_number: '',
    email: '',
    joined_date: '2024-01-01',
    position: 'Staff',
    base_salary: 0,
    lunch_money: 0,
  }
}

function rec(date: string, check_in: string, check_out = ''): AttendanceRecord {
  return {
    ID: 1,
    employee_id: 1,
    date,
    punches: [check_in, check_out].filter(Boolean).join(','),
    check_in,
    check_out,
    source: 'fingerprint',
  }
}

describe('date helpers', () => {
  it('computes month ranges including leap years', () => {
    expect(monthRange('2026-11')).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
    })
    expect(monthRange('2028-02')).toEqual({
      start: '2028-02-01',
      end: '2028-02-29',
    })
    expect(currentMonth(new Date(2026, 0, 15))).toBe('2026-01')
  })

  it('counts work days', () => {
    // Sun 1 .. Sat 7 Nov 2026
    expect(countWorkDays('2026-11-01', '2026-11-07', schedule)).toBe(6)
    expect(countWorkDays('2026-11-08', '2026-11-08', schedule)).toBe(0)
    expect(countWorkDays('2026-11-07', '2026-11-01', schedule)).toBe(0)
  })

  it('formats minutes and schedules', () => {
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(45)).toBe('45m')
    expect(formatMinutes(120)).toBe('2j')
    expect(formatMinutes(135)).toBe('2j 15m')
    expect(describeSchedule(schedule)).toBe(
      '08:00–17:00, toleransi 15 menit, Senin–Sabtu'
    )
  })
})

describe('attendanceFlags', () => {
  it('flags late, early and incomplete days like the backend recap', () => {
    expect(
      attendanceFlags(rec('2026-11-02', '08:00', '17:20'), schedule)
    ).toEqual([])
    expect(
      attendanceFlags(rec('2026-11-02', '08:15', '17:00'), schedule)
    ).toEqual([])
    expect(
      attendanceFlags(rec('2026-11-02', '08:16', '16:59'), schedule)
    ).toEqual(['late', 'early'])
    expect(attendanceFlags(rec('2026-11-02', '08:00'), schedule)).toEqual([
      'incomplete',
    ])
  })

  it('does not judge days off', () => {
    expect(
      attendanceFlags(rec('2026-11-01', '10:00', '12:00'), schedule)
    ).toEqual(['offday'])
    expect(workedMinutes(rec('2026-11-01', '10:00', '12:30'))).toBe(150)
    expect(workedMinutes(rec('2026-11-01', '10:00'))).toBe(0)
  })
})

describe('suggestEmployeeForFingerprint', () => {
  const employees = [
    emp(1, 'Arie Brainware', 1),
    emp(2, 'Eric Santoso'),
    emp(3, 'Erica Lim'),
    emp(4, 'Wulan'),
    emp(5, 'Wulan Sari'),
  ]

  it('prefers an existing link', () => {
    expect(suggestEmployeeForFingerprint(1, 'SOMEONE', employees)).toBe(1)
  })

  it('matches a unique first-name token, case-insensitively', () => {
    expect(suggestEmployeeForFingerprint(3, 'ERIC', employees)).toBe(2)
  })

  it('returns undefined when ambiguous or unknown', () => {
    expect(
      suggestEmployeeForFingerprint(11, 'WULAN', employees)
    ).toBeUndefined()
    expect(
      suggestEmployeeForFingerprint(12, 'ROBERT', employees)
    ).toBeUndefined()
    expect(suggestEmployeeForFingerprint(13, '', employees)).toBeUndefined()
  })
})

describe('planFingerprintLinks', () => {
  it('links new employees and leaves unchanged links alone', () => {
    const employees = [emp(1, 'A', 1), emp(2, 'B')]
    expect(planFingerprintLinks({ 1: 1, 2: 2 }, employees)).toEqual({
      unlink: [],
      link: [{ employeeId: 2, fingerprintId: 2 }],
    })
  })

  it('unlinks before relinking when IDs swap', () => {
    const employees = [emp(1, 'A', 1), emp(2, 'B', 2)]
    expect(planFingerprintLinks({ 1: 2, 2: 1 }, employees)).toEqual({
      unlink: [1, 2],
      link: [
        { employeeId: 1, fingerprintId: 2 },
        { employeeId: 2, fingerprintId: 1 },
      ],
    })
  })

  it('releases a machine ID that was explicitly skipped or moved', () => {
    const employees = [emp(1, 'A', 1), emp(2, 'B', 9)]
    // 1 skipped; employee 2's ID 9 is not in this file, so it is untouched.
    expect(planFingerprintLinks({ 1: undefined }, employees)).toEqual({
      unlink: [1],
      link: [],
    })
  })

  it('rejects one employee chosen twice', () => {
    expect(() =>
      planFingerprintLinks({ 1: 2, 3: 2 }, [emp(2, 'Budi')])
    ).toThrow(/Budi dipilih untuk lebih dari satu/)
  })
})

describe('buildImportRecords', () => {
  it('includes only mapped machine users', () => {
    const report = {
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      employees: [
        {
          fingerprintId: 1,
          name: 'A',
          department: '',
          days: [{ date: '2026-11-02', punches: ['08:00', '17:00'] }],
        },
        {
          fingerprintId: 2,
          name: 'B',
          department: '',
          days: [{ date: '2026-11-02', punches: ['08:00'] }],
        },
      ],
    }
    expect(buildImportRecords(report, { 1: 10, 2: undefined })).toEqual([
      { fingerprint_id: 1, date: '2026-11-02', punches: ['08:00', '17:00'] },
    ])
  })
})
