'use client'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import {
  ArrowUpTrayIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline'
import { Card, CardBody } from '@material-tailwind/react'
import MegaMenuDefault from '../../_components/megaMenu'
import AttendanceImportDialog from '../../_components/attendanceImportDialog'
import {
  AttendanceRecord,
  AttendanceSummary,
  AttendanceSummaryResponse,
  WorkSchedule,
} from '../../_types/hr'
import {
  UnauthorizedError,
  fetchAttendance,
  fetchAttendanceSummary,
} from '../../_functions/hrService'
import {
  DayFlag,
  attendanceFlags,
  currentMonth,
  describeSchedule,
  formatMinutes,
  formatShortDate,
  monthLabel,
  monthRange,
  workedMinutes,
} from '../../_functions/hrHelpers'
import { UnauthorizedAccess } from '../../_functions/unauthorized'

const cardProps = {
  placeholder: undefined,
  onPointerEnterCapture: undefined,
  onPointerLeaveCapture: undefined,
  onResize: undefined,
  onResizeCapture: undefined,
}

const FLAG_STYLE: Record<DayFlag, { label: string; className: string }> = {
  late: { label: 'Terlambat', className: 'bg-amber-50 text-amber-800' },
  early: { label: 'Pulang cepat', className: 'bg-orange-50 text-orange-800' },
  incomplete: {
    label: 'Tidak lengkap',
    className: 'bg-blue-gray-50 text-blue-gray-700',
  },
  offday: { label: 'Hari libur', className: 'bg-teal-50 text-teal-800' },
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-blue-gray-100 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-blue-gray-400">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-blue-gray-900">
        {value}
      </div>
    </div>
  )
}

function DailyDetail({
  records,
  schedule,
}: {
  records: AttendanceRecord[] | 'loading' | 'error'
  schedule: WorkSchedule
}) {
  if (records === 'loading')
    return <p className="p-3 text-sm text-blue-gray-500">Memuat detail…</p>
  if (records === 'error')
    return <p className="p-3 text-sm text-red-600">Gagal memuat detail.</p>
  if (records.length === 0)
    return (
      <p className="p-3 text-sm text-blue-gray-500">
        Tidak ada catatan absensi pada periode ini.
      </p>
    )
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="text-xs uppercase text-blue-gray-400">
          <th className="px-3 py-1.5">Tanggal</th>
          <th className="px-3 py-1.5">Masuk</th>
          <th className="px-3 py-1.5">Pulang</th>
          <th className="px-3 py-1.5">Durasi</th>
          <th className="px-3 py-1.5">Semua scan</th>
          <th className="px-3 py-1.5">Keterangan</th>
        </tr>
      </thead>
      <tbody>
        {records.map((r) => (
          <tr key={r.ID} className="border-t border-blue-gray-50">
            <td className="whitespace-nowrap px-3 py-1.5">
              {formatShortDate(r.date)}
            </td>
            <td className="px-3 py-1.5 tabular-nums">{r.check_in || '-'}</td>
            <td className="px-3 py-1.5 tabular-nums">{r.check_out || '-'}</td>
            <td className="px-3 py-1.5 tabular-nums">
              {r.check_out ? formatMinutes(workedMinutes(r)) : '-'}
            </td>
            <td className="px-3 py-1.5 tabular-nums text-blue-gray-500">
              {r.punches.split(',').join(' · ')}
            </td>
            <td className="px-3 py-1.5">
              <div className="flex flex-wrap gap-1">
                {attendanceFlags(r, schedule).map((f) => (
                  <span
                    key={f}
                    className={`rounded px-1.5 py-0.5 text-xs ${FLAG_STYLE[f].className}`}
                  >
                    {FLAG_STYLE[f].label}
                  </span>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function AttendancePage() {
  const router = useRouter()
  const [month, setMonth] = useState(currentMonth())
  const [summary, setSummary] = useState<AttendanceSummaryResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Key of the request whose result is on screen; differs from requestKey while loading.
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [details, setDetails] = useState<
    Record<number, AttendanceRecord[] | 'loading' | 'error'>
  >({})

  // Keep the callback identity stable so data effects don't re-run on re-render.
  const routerRef = useRef(router)
  useEffect(() => {
    routerRef.current = router
  }, [router])
  const handleUnauthorized = useCallback((err: unknown) => {
    if (err instanceof UnauthorizedError) {
      UnauthorizedAccess(routerRef.current)
      return true
    }
    return false
  }, [])

  useEffect(() => {
    let cancelled = false
    const key = `${month}|${reloadKey}`
    const { start, end } = monthRange(month)
    fetchAttendanceSummary(start, end)
      .then((data) => {
        if (cancelled) return
        setSummary(data)
        setError(null)
      })
      .catch((err) => {
        if (cancelled || handleUnauthorized(err)) return
        setError(err instanceof Error ? err.message : 'Gagal memuat rekap.')
      })
      .finally(() => !cancelled && setLoadedKey(key))
    return () => {
      cancelled = true
    }
  }, [month, reloadKey, handleUnauthorized])

  const loading = loadedKey !== `${month}|${reloadKey}`

  /** Switches month or reloads, dropping any expanded daily detail. */
  const showMonth = (next: string) => {
    setExpanded(null)
    setDetails({})
    if (next === month) setReloadKey((k) => k + 1)
    else setMonth(next)
  }

  const toggleRow = async (employeeId: number) => {
    if (expanded === employeeId) {
      setExpanded(null)
      return
    }
    setExpanded(employeeId)
    if (details[employeeId] && details[employeeId] !== 'error') return
    const { start, end } = monthRange(month)
    setDetails((d) => ({ ...d, [employeeId]: 'loading' }))
    try {
      const records = await fetchAttendance(start, end, employeeId)
      setDetails((d) => ({ ...d, [employeeId]: records }))
    } catch (err) {
      if (handleUnauthorized(err)) return
      setDetails((d) => ({ ...d, [employeeId]: 'error' }))
    }
  }

  const rows: AttendanceSummary[] = summary?.employees ?? []
  const totals = rows.reduce(
    (acc, r) => ({
      present: acc.present + r.present_days,
      late: acc.late + r.late_count,
      absent: acc.absent + r.absent_days,
      leave:
        acc.leave +
        r.annual_leave_days +
        r.sick_leave_days +
        r.unpaid_leave_days,
    }),
    { present: 0, late: 0, absent: 0, leave: 0 }
  )
  const unlinked = rows.filter((r) => !r.fingerprint_id).length

  return (
    <div className="min-h-screen space-y-6 bg-blue-gray-50/20 p-4 md:p-6">
      <MegaMenuDefault />

      <AttendanceImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onUnauthorized={handleUnauthorized}
        onImported={async (result, period) => {
          setImportOpen(false)
          const importedMonth = period.startDate.slice(0, 7)
          showMonth(importedMonth)
          const skipped = result.unmatched_fingerprint_ids.length
          await Swal.fire({
            icon: 'success',
            text: `${result.imported} catatan harian untuk ${result.employees} karyawan berhasil diimpor.${
              skipped ? ` ${skipped} ID mesin dilewati.` : ''
            }`,
            confirmButtonText: 'OK',
          })
        }}
      />

      <Card {...cardProps}>
        <CardBody className="space-y-6" {...cardProps}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-blue-gray-900">
                Absensi Karyawan
              </h1>
              <p className="mt-1 text-sm text-blue-gray-500">
                {summary
                  ? `Jadwal kerja: ${describeSchedule(summary.schedule)}`
                  : 'Rekap kehadiran per karyawan'}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm text-blue-gray-600">
                <span className="mb-1 block text-xs uppercase tracking-wide text-blue-gray-400">
                  Bulan
                </span>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => e.target.value && showMonth(e.target.value)}
                  className="rounded-md border border-blue-gray-200 px-2 py-1.5"
                  data-testid="attendance-month"
                />
              </label>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                <ArrowUpTrayIcon className="size-4" /> Impor dari Mesin Absensi
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Total hadir (hari)"
              value={String(totals.present)}
            />
            <StatTile label="Terlambat (kali)" value={String(totals.late)} />
            <StatTile
              label="Cuti / sakit (hari)"
              value={String(totals.leave)}
            />
            <StatTile
              label="Tanpa keterangan (hari)"
              value={String(totals.absent)}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <caption className="sr-only">
                Rekap absensi {monthLabel(month)}
              </caption>
              <thead>
                <tr className="border-b border-blue-gray-100 text-xs uppercase text-blue-gray-500">
                  <th className="py-2 pl-2 pr-3">Karyawan</th>
                  <th className="px-3 py-2 text-right">Hadir</th>
                  <th className="px-3 py-2 text-right">Terlambat</th>
                  <th className="px-3 py-2 text-right">Pulang cepat</th>
                  <th className="px-3 py-2 text-right">Tidak lengkap</th>
                  <th className="px-3 py-2 text-right">Jam kerja</th>
                  <th className="px-3 py-2 text-right">Cuti</th>
                  <th className="px-3 py-2 text-right">Sakit</th>
                  <th className="px-3 py-2 text-right">Tanpa gaji</th>
                  <th className="px-3 py-2 text-right">Tanpa ket.</th>
                </tr>
              </thead>
              <tbody>
                {loading && rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-6 text-center text-blue-gray-500"
                    >
                      Memuat rekap…
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && !error && (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-6 text-center text-blue-gray-500"
                    >
                      Belum ada data karyawan.
                    </td>
                  </tr>
                )}
                {rows.map((r) => {
                  const isOpen = expanded === r.employee_id
                  return (
                    <React.Fragment key={r.employee_id}>
                      <tr
                        className="cursor-pointer border-b border-blue-gray-50 hover:bg-blue-gray-50/50"
                        onClick={() => toggleRow(r.employee_id)}
                        aria-expanded={isOpen}
                      >
                        <td className="py-2 pl-2 pr-3">
                          <div className="flex items-center gap-2">
                            {isOpen ? (
                              <ChevronDownIcon className="size-4 text-blue-gray-400" />
                            ) : (
                              <ChevronRightIcon className="size-4 text-blue-gray-400" />
                            )}
                            <div>
                              <div className="font-medium text-blue-gray-900">
                                {r.full_name}
                              </div>
                              <div className="text-xs text-blue-gray-400">
                                {r.position}
                                {!r.fingerprint_id && (
                                  <span className="ml-1 text-amber-700">
                                    · belum tertaut ke mesin
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.present_days}
                          <span className="text-blue-gray-400">
                            /{r.work_days}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.late_count}
                          {r.late_minutes > 0 && (
                            <span className="block text-xs text-blue-gray-400">
                              {formatMinutes(r.late_minutes)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.early_leave_count}
                          {r.early_leave_minutes > 0 && (
                            <span className="block text-xs text-blue-gray-400">
                              {formatMinutes(r.early_leave_minutes)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.incomplete_count}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMinutes(r.work_minutes)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.annual_leave_days}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.sick_leave_days}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.unpaid_leave_days}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums ${
                            r.absent_days > 0
                              ? 'font-semibold text-red-700'
                              : ''
                          }`}
                        >
                          {r.absent_days}
                        </td>
                      </tr>
                      {isOpen && summary && (
                        <tr className="bg-blue-gray-50/40">
                          <td colSpan={10} className="px-2 pb-3">
                            <DailyDetail
                              records={details[r.employee_id] ?? 'loading'}
                              schedule={summary.schedule}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          {unlinked > 0 && (
            <p className="text-xs text-blue-gray-500">
              {unlinked} karyawan belum tertaut ke ID mesin absensi. Tautkan
              saat impor agar kehadirannya tercatat.
            </p>
          )}
          <p className="text-xs text-blue-gray-500">
            “Tanpa ket.” menghitung hari kerja tanpa scan dan tanpa cuti, sejak
            tanggal masuk hingga hari ini. Scan pada hari libur dihitung hadir
            tanpa penilaian terlambat.
          </p>
        </CardBody>
      </Card>
    </div>
  )
}
