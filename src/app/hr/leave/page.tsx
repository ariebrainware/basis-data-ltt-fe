'use client'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { Card, CardBody } from '@material-tailwind/react'
import MegaMenuDefault from '../../_components/megaMenu'
import LeaveDialog from '../../_components/leaveDialog'
import { EmployeeType } from '../../_types/employee'
import {
  LEAVE_TYPES,
  LEAVE_TYPE_LABELS,
  LeaveBalance,
  LeavePayload,
  LeaveRecord,
  LeaveType,
} from '../../_types/hr'
import {
  UnauthorizedError,
  createLeave,
  deleteLeave,
  fetchAllEmployees,
  fetchLeaveBalance,
  fetchLeaves,
} from '../../_functions/hrService'
import { formatShortDate } from '../../_functions/hrHelpers'
import { UnauthorizedAccess } from '../../_functions/unauthorized'

/** Matches the backend's default schedule (Mon–Sat); the server's day count is authoritative. */
const DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5, 6]

const cardProps = {
  placeholder: undefined,
  onPointerEnterCapture: undefined,
  onPointerLeaveCapture: undefined,
  onResize: undefined,
  onResizeCapture: undefined,
}

const TYPE_BADGE: Record<LeaveType, string> = {
  annual: 'bg-blue-50 text-blue-800',
  sick: 'bg-amber-50 text-amber-800',
  unpaid: 'bg-blue-gray-50 text-blue-gray-700',
}

export default function LeavePage() {
  const router = useRouter()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [typeFilter, setTypeFilter] = useState<LeaveType | ''>('')
  const [balances, setBalances] = useState<LeaveBalance[]>([])
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeType[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  // Remounts the dialog on each open so its form starts empty.
  const [dialogKey, setDialogKey] = useState(0)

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
    const key = `${year}|${typeFilter}|${reloadKey}`
    Promise.all([
      fetchLeaveBalance(year),
      fetchLeaves({
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        type: typeFilter,
      }),
    ])
      .then(([b, l]) => {
        if (cancelled) return
        setBalances(b)
        setLeaves(l)
        setError(null)
      })
      .catch((err) => {
        if (cancelled || handleUnauthorized(err)) return
        setError(err instanceof Error ? err.message : 'Gagal memuat data cuti.')
      })
      .finally(() => !cancelled && setLoadedKey(key))
    return () => {
      cancelled = true
    }
  }, [year, typeFilter, reloadKey, handleUnauthorized])

  const loading = loadedKey !== `${year}|${typeFilter}|${reloadKey}`

  useEffect(() => {
    fetchAllEmployees()
      .then(setEmployees)
      .catch((err) => handleUnauthorized(err))
  }, [handleUnauthorized])

  const handleCreate = async (payload: LeavePayload) => {
    try {
      await createLeave(payload)
    } catch (err) {
      if (handleUnauthorized(err)) return
      throw err
    }
    setDialogOpen(false)
    setReloadKey((k) => k + 1)
    Swal.fire({
      icon: 'success',
      text: 'Cuti berhasil dicatat.',
      confirmButtonText: 'OK',
    })
  }

  const handleDelete = async (leave: LeaveRecord) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus cuti?',
      text: `${LEAVE_TYPE_LABELS[leave.type]} ${leave.employee_name ?? ''} (${leave.start_date} – ${leave.end_date}) akan dihapus.`,
      showCancelButton: true,
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#d33',
    })
    if (!confirm.isConfirmed) return
    try {
      await deleteLeave(leave.ID)
      setReloadKey((k) => k + 1)
    } catch (err) {
      if (handleUnauthorized(err)) return
      Swal.fire({
        icon: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus cuti.',
      })
    }
  }

  const years = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2]

  return (
    <div className="min-h-screen space-y-6 bg-blue-gray-50/20 p-4 md:p-6">
      <MegaMenuDefault />

      <LeaveDialog
        key={dialogKey}
        open={dialogOpen}
        employees={employees}
        balances={year === thisYear ? balances : []}
        workDays={DEFAULT_WORK_DAYS}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleCreate}
      />

      <Card {...cardProps}>
        <CardBody className="space-y-6" {...cardProps}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-blue-gray-900">
                Cuti Karyawan
              </h1>
              <p className="mt-1 text-sm text-blue-gray-500">
                Cuti tahunan 12 hari kerja per tahun, berlaku setelah 12 bulan
                masa kerja.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm text-blue-gray-600">
                <span className="mb-1 block text-xs uppercase tracking-wide text-blue-gray-400">
                  Tahun
                </span>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="rounded-md border border-blue-gray-200 bg-white px-2 py-1.5"
                  data-testid="leave-year"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  setDialogKey((k) => k + 1)
                  setDialogOpen(true)
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                <PlusIcon className="size-4" /> Catat Cuti
              </button>
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <section>
            <h2 className="mb-2 text-sm font-semibold text-blue-gray-800">
              Saldo cuti tahunan {year}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-blue-gray-100 text-xs uppercase text-blue-gray-500">
                    <th className="py-2 pl-2 pr-3">Karyawan</th>
                    <th className="px-3 py-2 text-right">Hak</th>
                    <th className="px-3 py-2 text-right">Terpakai</th>
                    <th className="px-3 py-2 text-right">Sisa</th>
                    <th className="px-3 py-2 text-right">Sakit</th>
                    <th className="px-3 py-2 text-right">Tanpa gaji</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && balances.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 text-center text-blue-gray-500"
                      >
                        Memuat…
                      </td>
                    </tr>
                  )}
                  {balances.map((b) => (
                    <tr
                      key={b.employee_id}
                      className="border-b border-blue-gray-50"
                    >
                      <td className="py-2 pl-2 pr-3">
                        <div className="font-medium text-blue-gray-900">
                          {b.full_name}
                        </div>
                        {!b.eligible && (
                          <div className="text-xs text-blue-gray-400">
                            Berhak mulai {b.eligible_from}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {b.quota}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {b.used}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {b.remaining}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {b.sick_days}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {b.unpaid_days}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-blue-gray-800">
                Riwayat cuti {year}
              </h2>
              <select
                aria-label="Filter jenis cuti"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as LeaveType | '')
                }
                className="rounded-md border border-blue-gray-200 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">Semua jenis</option>
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LEAVE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-blue-gray-100 text-xs uppercase text-blue-gray-500">
                    <th className="py-2 pl-2 pr-3">Karyawan</th>
                    <th className="px-3 py-2">Jenis</th>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2 text-right">Hari</th>
                    <th className="px-3 py-2">Keterangan</th>
                    <th className="px-3 py-2">
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && leaves.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 text-center text-blue-gray-500"
                      >
                        Belum ada cuti tercatat.
                      </td>
                    </tr>
                  )}
                  {leaves.map((l) => (
                    <tr key={l.ID} className="border-b border-blue-gray-50">
                      <td className="py-2 pl-2 pr-3 font-medium text-blue-gray-900">
                        {l.employee_name || '-'}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs ${TYPE_BADGE[l.type]}`}
                        >
                          {LEAVE_TYPE_LABELS[l.type]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {l.start_date === l.end_date
                          ? formatShortDate(l.start_date)
                          : `${formatShortDate(l.start_date)} – ${formatShortDate(l.end_date)}`}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {l.days}
                      </td>
                      <td className="px-3 py-2 text-blue-gray-600">
                        {l.reason || '-'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(l)}
                          aria-label={`Hapus cuti ${l.employee_name ?? ''} ${l.start_date}`}
                          className="rounded p-1 text-blue-gray-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <TrashIcon className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </CardBody>
      </Card>
    </div>
  )
}
