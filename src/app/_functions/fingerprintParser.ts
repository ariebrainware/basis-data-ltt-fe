/**
 * Parser for the fingerprint machine's attendance export ("Laporan Absensi.xls").
 *
 * The export contains several sheets; the "Catatan Absensi" sheet lists every
 * punch per user and day, in repeating 4-row blocks:
 *
 *   ID | | 3 | ... | Nama | | ERIC | ... | Dept. | | TERAPIS ERIC
 *   1  | 2 | 3 | ... (day of month)
 *   Mg.| Sen. | ... (weekday)
 *   "08:11\n20:18" | "" | ... (punches, newline separated)
 *
 * The period comes from the "Tanggal | | 2026-11-01 ~ 2026-11-30" row.
 */

export const ATTENDANCE_SHEET_NAME = 'Catatan Absensi'

export interface ParsedAttendanceDay {
  date: string // YYYY-MM-DD
  punches: string[] // HH:MM, sorted and de-duplicated
}

export interface ParsedFingerprintEmployee {
  fingerprintId: number
  name: string
  department: string
  days: ParsedAttendanceDay[]
}

export interface ParsedFingerprintReport {
  startDate: string
  endDate: string
  employees: ParsedFingerprintEmployee[]
}

export class FingerprintParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FingerprintParseError'
  }
}

const PERIOD_RE = /(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/
const PUNCH_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/

function cell(row: unknown[] | undefined, idx: number): string {
  if (!row || idx < 0 || idx >= row.length) return ''
  const v = row[idx]
  return v === null || v === undefined ? '' : String(v).trim()
}

/** Returns the first non-empty cell after the label cell in a row. */
function valueAfterLabel(row: unknown[], label: string): string {
  const idx = row.findIndex(
    (v) =>
      String(v ?? '')
        .trim()
        .toLowerCase() === label.toLowerCase()
  )
  if (idx < 0) return ''
  for (let i = idx + 1; i < row.length; i++) {
    const v = cell(row, i)
    if (v) return v
  }
  return ''
}

function parseIsoDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Splits a punch cell ("08:00\n17:20") into sorted, unique HH:MM values. */
export function parsePunchCell(value: string): string[] {
  const seen = new Set<string>()
  for (const part of value.split(/[\n\r,;\s]+/)) {
    const m = PUNCH_RE.exec(part.trim())
    if (!m) continue
    const h = Number(m[1])
    const min = Number(m[2])
    if (h > 23 || min > 59) continue
    seen.add(`${String(h).padStart(2, '0')}:${m[2]}`)
  }
  return Array.from(seen).sort()
}

function findPeriod(rows: unknown[][]): { start: Date; end: Date } {
  for (const row of rows.slice(0, 10)) {
    for (const v of row) {
      const m = PERIOD_RE.exec(String(v ?? ''))
      if (m) {
        const start = parseIsoDate(m[1])
        const end = parseIsoDate(m[2])
        if (start && end && start <= end) return { start, end }
      }
    }
  }
  throw new FingerprintParseError(
    'Periode tanggal tidak ditemukan pada file absensi.'
  )
}

/**
 * Maps each day column to its date. Columns follow the period day by day, so
 * column i is start + i days; the day-of-month header is used as a check.
 */
function columnDates(dayRow: unknown[], start: Date, end: Date): string[] {
  const dates: string[] = []
  for (let i = 0; i < dayRow.length; i++) {
    const label = cell(dayRow, i)
    if (!label) break
    const d = new Date(start.getTime() + i * 86400000)
    if (d > end) break
    if (Number.parseInt(label, 10) !== d.getUTCDate()) {
      throw new FingerprintParseError(
        `Kolom tanggal ke-${i + 1} (${label}) tidak sesuai dengan periode file.`
      )
    }
    dates.push(formatIsoDate(d))
  }
  return dates
}

/** Parses the rows of the "Catatan Absensi" sheet (as an array of arrays). */
export function parseAttendanceRows(
  rows: unknown[][]
): ParsedFingerprintReport {
  const { start, end } = findPeriod(rows)
  const employees: ParsedFingerprintEmployee[] = []

  for (let r = 0; r < rows.length; r++) {
    const header = rows[r] ?? []
    if (cell(header, 0).toUpperCase() !== 'ID') continue

    const fingerprintId = Number.parseInt(valueAfterLabel(header, 'ID'), 10)
    if (!Number.isFinite(fingerprintId) || fingerprintId <= 0) continue

    const dayRow = rows[r + 1] ?? []
    const punchRow = rows[r + 3] ?? []
    const dates = columnDates(dayRow, start, end)

    const days: ParsedAttendanceDay[] = []
    dates.forEach((date, i) => {
      const punches = parsePunchCell(cell(punchRow, i))
      if (punches.length > 0) days.push({ date, punches })
    })

    employees.push({
      fingerprintId,
      name: valueAfterLabel(header, 'Nama'),
      department: valueAfterLabel(header, 'Dept.'),
      days,
    })
    r += 3
  }

  if (employees.length === 0) {
    throw new FingerprintParseError(
      'Tidak ada data karyawan pada sheet "Catatan Absensi".'
    )
  }

  return {
    startDate: formatIsoDate(start),
    endDate: formatIsoDate(end),
    employees,
  }
}

/** Reads an .xls/.xlsx export from the fingerprint machine. */
export async function parseFingerprintFile(
  data: ArrayBuffer
): Promise<ParsedFingerprintReport> {
  const XLSX = await import('xlsx')
  let workbook
  try {
    workbook = XLSX.read(new Uint8Array(data), { type: 'array' })
  } catch {
    throw new FingerprintParseError('File tidak dapat dibaca sebagai Excel.')
  }
  const sheetName =
    workbook.SheetNames.find(
      (n) => n.trim().toLowerCase() === ATTENDANCE_SHEET_NAME.toLowerCase()
    ) ?? null
  if (!sheetName) {
    throw new FingerprintParseError(
      `Sheet "${ATTENDANCE_SHEET_NAME}" tidak ditemukan. Pastikan file berasal dari mesin absensi.`
    )
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    raw: false,
    defval: '',
  })
  return parseAttendanceRows(rows)
}
