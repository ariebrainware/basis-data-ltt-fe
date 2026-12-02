import { apiFetch } from './apiFetch'
import { UnauthorizedError } from './employeeAttachmentService'
import { EmployeeType } from '../_types/employee'
import {
  AttendanceImportRecord,
  AttendanceImportResult,
  AttendanceRecord,
  AttendanceSummaryResponse,
  LeaveBalance,
  LeavePayload,
  LeaveRecord,
  LeaveType,
} from '../_types/hr'

export { UnauthorizedError }

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json()
    return body?.msg || body?.error || fallback
  } catch {
    return fallback
  }
}

async function request<T>(
  path: string,
  init: RequestInit,
  fallback: string
): Promise<T> {
  const res = await apiFetch(path, init)
  if (res.status === 401) throw new UnauthorizedError()
  if (!res.ok) throw new Error(await readError(res, fallback))
  const body = await res.json()
  return body?.data as T
}

function query(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v))
  })
  const s = q.toString()
  return s ? `?${s}` : ''
}

/** Loads every employee (the clinic has far fewer than the 100-row page size). */
export async function fetchAllEmployees(): Promise<EmployeeType[]> {
  const data = await request<EmployeeType[]>(
    '/employee?limit=100&offset=0',
    { method: 'GET' },
    'Gagal memuat data karyawan.'
  )
  return Array.isArray(data) ? data : []
}

export async function setEmployeeFingerprint(
  employeeId: number,
  fingerprintId: number
): Promise<void> {
  await request(
    `/employee/${employeeId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ fingerprint_id: fingerprintId }),
    },
    'Gagal menautkan ID mesin absensi.'
  )
}

export async function fetchAttendanceSummary(
  startDate: string,
  endDate: string
): Promise<AttendanceSummaryResponse> {
  return request(
    `/attendance/summary${query({ start_date: startDate, end_date: endDate })}`,
    { method: 'GET' },
    'Gagal memuat rekap absensi.'
  )
}

export async function fetchAttendance(
  startDate: string,
  endDate: string,
  employeeId?: number
): Promise<AttendanceRecord[]> {
  const data = await request<AttendanceRecord[]>(
    `/attendance${query({ start_date: startDate, end_date: endDate, employee_id: employeeId })}`,
    { method: 'GET' },
    'Gagal memuat detail absensi.'
  )
  return Array.isArray(data) ? data : []
}

export async function importAttendance(
  startDate: string,
  endDate: string,
  records: AttendanceImportRecord[]
): Promise<AttendanceImportResult> {
  return request(
    '/attendance/import',
    {
      method: 'POST',
      body: JSON.stringify({
        start_date: startDate,
        end_date: endDate,
        records,
      }),
    },
    'Gagal mengimpor data absensi.'
  )
}

export async function fetchLeaves(filters: {
  startDate?: string
  endDate?: string
  employeeId?: number
  type?: LeaveType | ''
}): Promise<LeaveRecord[]> {
  const data = await request<LeaveRecord[]>(
    `/leave${query({
      start_date: filters.startDate,
      end_date: filters.endDate,
      employee_id: filters.employeeId,
      type: filters.type,
      limit: 500,
    })}`,
    { method: 'GET' },
    'Gagal memuat data cuti.'
  )
  return Array.isArray(data) ? data : []
}

export async function createLeave(payload: LeavePayload): Promise<LeaveRecord> {
  return request(
    '/leave',
    { method: 'POST', body: JSON.stringify(payload) },
    'Gagal menyimpan cuti.'
  )
}

export async function deleteLeave(id: number): Promise<void> {
  await request(`/leave/${id}`, { method: 'DELETE' }, 'Gagal menghapus cuti.')
}

export async function fetchLeaveBalance(year: number): Promise<LeaveBalance[]> {
  const data = await request<LeaveBalance[]>(
    `/leave/balance${query({ year })}`,
    { method: 'GET' },
    'Gagal memuat saldo cuti.'
  )
  return Array.isArray(data) ? data : []
}
