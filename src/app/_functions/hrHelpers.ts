import { EmployeeType } from '../_types/employee'
import {
  AttendanceImportRecord,
  AttendanceRecord,
  WorkSchedule,
} from '../_types/hr'
import { ParsedFingerprintReport } from './fingerprintParser'

const DAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
]
const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

/** Current month as YYYY-MM. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** First and last day (YYYY-MM-DD) of a YYYY-MM month. */
export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(last).padStart(2, '0')}`,
  }
}

/** "Mei 2026"-style label for a YYYY-MM month. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** 135 -> "2j 15m", 45 -> "45m", 0 -> "0m". */
export function formatMinutes(total: number): string {
  const mins = Math.max(0, Math.round(total || 0))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}j` : `${h}j ${m}m`
}

/** "Sen, 02 Nov" for a YYYY-MM-DD date. */
export function formatShortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return date
  const day = DAY_SHORT[d.getUTCDay()]
  const label = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  })
  return `${day}, ${label}`
}

/** "08:00–17:00, toleransi 15 menit, Senin–Sabtu". */
export function describeSchedule(s: WorkSchedule): string {
  const days = [...s.work_days].sort((a, b) => a - b)
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1)
  const dayText =
    days.length === 0
      ? '-'
      : contiguous && days.length > 2
        ? `${DAY_NAMES[days[0]]}–${DAY_NAMES[days[days.length - 1]]}`
        : days.map((d) => DAY_NAMES[d]).join(', ')
  return `${s.start}–${s.end}, toleransi ${s.grace_minutes} menit, ${dayText}`
}

function clockToMinutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export type DayFlag = 'late' | 'early' | 'incomplete' | 'offday'

/** Flags for one attendance day, mirroring the backend's recap rules. */
export function attendanceFlags(
  record: AttendanceRecord,
  schedule: WorkSchedule
): DayFlag[] {
  const d = new Date(`${record.date}T00:00:00Z`)
  if (!schedule.work_days.includes(d.getUTCDay())) {
    return record.check_out ? ['offday'] : ['offday', 'incomplete']
  }
  const flags: DayFlag[] = []
  const start = clockToMinutes(schedule.start) ?? 0
  const end = clockToMinutes(schedule.end) ?? 0
  const checkIn = clockToMinutes(record.check_in)
  const checkOut = clockToMinutes(record.check_out)
  if (checkIn !== null && checkIn > start + schedule.grace_minutes)
    flags.push('late')
  if (checkOut === null) flags.push('incomplete')
  else if (checkOut < end) flags.push('early')
  return flags
}

/** Worked minutes between check-in and check-out, or 0 when incomplete. */
export function workedMinutes(record: AttendanceRecord): number {
  const a = clockToMinutes(record.check_in)
  const b = clockToMinutes(record.check_out)
  return a !== null && b !== null && b > a ? b - a : 0
}

function normalizeName(v: string): string {
  return v
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Picks the employee a fingerprint user most likely is: an existing link wins,
 * otherwise a unique name match (machine names are short, e.g. "ERIC" for
 * "Eric Santoso"). Returns undefined when there is no confident match.
 */
export function suggestEmployeeForFingerprint(
  fingerprintId: number,
  machineName: string,
  employees: EmployeeType[]
): number | undefined {
  const linked = employees.find((e) => e.fingerprint_id === fingerprintId)
  if (linked) return linked.ID

  const name = normalizeName(machineName)
  if (!name) return undefined
  const candidates = employees.filter((e) => {
    if (e.fingerprint_id) return false
    const full = normalizeName(e.full_name)
    return full === name || full.split(' ').includes(name)
  })
  return candidates.length === 1 ? candidates[0].ID : undefined
}

export interface FingerprintLinkPlan {
  /** Employees whose current link must be cleared first (fingerprint_id = 0). */
  unlink: number[]
  /** Employees to link: employee ID -> fingerprint ID. */
  link: { employeeId: number; fingerprintId: number }[]
}

/**
 * Works out which employee links to change so that `mapping`
 * (fingerprint ID -> employee ID) holds, without hitting the unique constraint.
 * Throws when one employee is chosen for two fingerprint IDs.
 */
export function planFingerprintLinks(
  mapping: Record<number, number | undefined>,
  employees: EmployeeType[]
): FingerprintLinkPlan {
  const desiredByEmployee = new Map<number, number>()
  Object.entries(mapping).forEach(([fp, empId]) => {
    if (!empId) return
    if (desiredByEmployee.has(empId)) {
      const emp = employees.find((e) => e.ID === empId)
      throw new Error(
        `${emp?.full_name ?? 'Karyawan'} dipilih untuk lebih dari satu ID mesin.`
      )
    }
    desiredByEmployee.set(empId, Number(fp))
  })

  const mappedFingerprints = new Set(Object.keys(mapping).map(Number))
  const unlink: number[] = []
  const link: FingerprintLinkPlan['link'] = []

  employees.forEach((e) => {
    const current = e.fingerprint_id ?? null
    const desired = desiredByEmployee.get(e.ID)
    if (desired !== undefined) {
      if (current !== desired) {
        if (current !== null) unlink.push(e.ID)
        link.push({ employeeId: e.ID, fingerprintId: desired })
      }
      return
    }
    // Not chosen: release its link only if that machine ID now belongs to someone else
    // or was explicitly skipped in this import.
    if (current !== null && mappedFingerprints.has(current)) {
      const newOwner = mapping[current]
      if (newOwner !== e.ID) unlink.push(e.ID)
    }
  })

  return { unlink, link }
}

/** Flattens a parsed report into import rows for the mapped fingerprint IDs only. */
export function buildImportRecords(
  report: ParsedFingerprintReport,
  mapping: Record<number, number | undefined>
): AttendanceImportRecord[] {
  return report.employees
    .filter((e) => mapping[e.fingerprintId])
    .flatMap((e) =>
      e.days.map((d) => ({
        fingerprint_id: e.fingerprintId,
        date: d.date,
        punches: d.punches,
      }))
    )
}

/** Number of work days (per schedule) in an inclusive YYYY-MM-DD range. */
export function countWorkDays(
  start: string,
  end: string,
  schedule: Pick<WorkSchedule, 'work_days'>
): number {
  const s = new Date(`${start}T00:00:00Z`)
  const e = new Date(`${end}T00:00:00Z`)
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0
  let n = 0
  for (let d = s; d <= e; d = new Date(d.getTime() + 86400000)) {
    if (schedule.work_days.includes(d.getUTCDay())) n++
  }
  return n
}
