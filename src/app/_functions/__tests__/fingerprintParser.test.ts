import * as XLSX from 'xlsx'
import {
  FingerprintParseError,
  parseAttendanceRows,
  parseFingerprintFile,
  parsePunchCell,
} from '../fingerprintParser'

function block(
  id: number,
  name: string,
  dept: string,
  days: number[],
  punches: string[]
): string[][] {
  const header = [
    'ID',
    '',
    String(id),
    '',
    '',
    'Nama',
    '',
    name,
    '',
    'Dept.',
    '',
    dept,
  ]
  return [header, days.map(String), days.map(() => 'X'), punches]
}

const sampleRows = (): string[][] => [
  ['Catatan Absensi'],
  ['Tanggal', '', '2026-11-01 ~ 2026-11-03'],
  ...block(1, 'ARIE', 'PROGRAMMER', [1, 2, 3], ['07:46\n08:02', '', '08:03']),
  ...block(
    3,
    'ERIC',
    'TERAPIS ERIC',
    [1, 2, 3],
    ['', '17:48\n08:08\n01:17', '']
  ),
]

describe('parsePunchCell', () => {
  it('splits, normalizes, de-duplicates and sorts punches', () => {
    expect(parsePunchCell('17:20\n8:00\n08:00\n')).toEqual(['08:00', '17:20'])
    expect(parsePunchCell('08:00:59')).toEqual(['08:00'])
    expect(parsePunchCell('foo\n25:00\n12:61')).toEqual([])
    expect(parsePunchCell('')).toEqual([])
  })
})

describe('parseAttendanceRows', () => {
  it('reads the period and every employee block', () => {
    const report = parseAttendanceRows(sampleRows())
    expect(report.startDate).toBe('2026-11-01')
    expect(report.endDate).toBe('2026-11-03')
    expect(report.employees).toEqual([
      {
        fingerprintId: 1,
        name: 'ARIE',
        department: 'PROGRAMMER',
        days: [
          { date: '2026-11-01', punches: ['07:46', '08:02'] },
          { date: '2026-11-03', punches: ['08:03'] },
        ],
      },
      {
        fingerprintId: 3,
        name: 'ERIC',
        department: 'TERAPIS ERIC',
        days: [{ date: '2026-11-02', punches: ['01:17', '08:08', '17:48'] }],
      },
    ])
  })

  it('handles periods that cross a month boundary', () => {
    const rows = [
      ['Tanggal', '', '2026-10-30 ~ 2026-11-01'],
      ...block(
        5,
        'NOFIANTO',
        'TERAPIS',
        [30, 31, 1],
        ['08:00', '', '09:00\n21:00']
      ),
    ]
    const report = parseAttendanceRows(rows)
    expect(report.employees[0].days.map((d) => d.date)).toEqual([
      '2026-10-30',
      '2026-11-01',
    ])
  })

  it('rejects files without a period or employees', () => {
    expect(() => parseAttendanceRows([['Catatan Absensi']])).toThrow(
      FingerprintParseError
    )
    expect(() =>
      parseAttendanceRows([['Tanggal', '', '2026-11-01 ~ 2026-11-30']])
    ).toThrow(/Tidak ada data karyawan/)
  })

  it('rejects day columns that do not match the period', () => {
    const rows = [
      ['Tanggal', '', '2026-11-01 ~ 2026-11-03'],
      ...block(1, 'ARIE', 'X', [2, 3, 4], ['08:00', '', '']),
    ]
    expect(() => parseAttendanceRows(rows)).toThrow(/tidak sesuai/)
  })
})

describe('parseFingerprintFile', () => {
  function workbookBuffer(sheetName: string, rows: string[][]): ArrayBuffer {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([['x']]),
      'Daftar Jadwal Shift'
    )
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), sheetName)
    // biff8 is the legacy .xls format the machine produces.
    const out = XLSX.write(wb, {
      bookType: 'biff8',
      type: 'array',
    }) as ArrayBuffer
    return out
  }

  it('parses a legacy .xls workbook', async () => {
    const report = await parseFingerprintFile(
      workbookBuffer('Catatan Absensi', sampleRows())
    )
    expect(report.employees).toHaveLength(2)
    expect(report.employees[1].days[0].punches).toEqual([
      '01:17',
      '08:08',
      '17:48',
    ])
  })

  it('reports a missing attendance sheet', async () => {
    await expect(
      parseFingerprintFile(workbookBuffer('Other', sampleRows()))
    ).rejects.toThrow(/Catatan Absensi/)
  })
})
