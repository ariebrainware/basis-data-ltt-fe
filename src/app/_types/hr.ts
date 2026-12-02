export interface WorkSchedule {
  start: string
  end: string
  grace_minutes: number
  /** 0 = Sunday ... 6 = Saturday */
  work_days: number[]
}

export interface AttendanceRecord {
  ID: number
  employee_id: number
  date: string
  /** Comma-separated HH:MM values */
  punches: string
  check_in: string
  check_out: string
  source: string
}

export interface AttendanceSummary {
  employee_id: number
  full_name: string
  position: string
  fingerprint_id: number | null
  work_days: number
  present_days: number
  late_count: number
  late_minutes: number
  early_leave_count: number
  early_leave_minutes: number
  incomplete_count: number
  work_minutes: number
  annual_leave_days: number
  sick_leave_days: number
  unpaid_leave_days: number
  absent_days: number
}

export interface AttendanceSummaryResponse {
  start_date: string
  end_date: string
  schedule: WorkSchedule
  employees: AttendanceSummary[]
}

export interface AttendanceImportRecord {
  fingerprint_id: number
  date: string
  punches: string[]
}

export interface AttendanceImportResult {
  imported: number
  employees: number
  unmatched_fingerprint_ids: number[]
}

export type LeaveType = 'annual' | 'sick' | 'unpaid'

export const LEAVE_TYPES: LeaveType[] = ['annual', 'sick', 'unpaid']

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: 'Cuti Tahunan',
  sick: 'Sakit',
  unpaid: 'Cuti Tanpa Gaji',
}

export interface LeaveRecord {
  ID: number
  CreatedAt?: string
  employee_id: number
  employee_name?: string
  type: LeaveType
  start_date: string
  end_date: string
  days: number
  reason: string
}

export interface LeavePayload {
  employee_id: number
  type: LeaveType
  start_date: string
  end_date: string
  reason: string
}

export interface LeaveBalance {
  employee_id: number
  full_name: string
  year: number
  eligible: boolean
  eligible_from: string
  quota: number
  used: number
  remaining: number
  sick_days: number
  unpaid_days: number
}
