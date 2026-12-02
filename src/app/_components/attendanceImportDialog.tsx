'use client'
import React, { useRef, useState } from 'react'
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline'
import {
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
} from '@material-tailwind/react'
import { EmployeeType } from '../_types/employee'
import { AttendanceImportResult } from '../_types/hr'
import {
  ParsedFingerprintReport,
  parseFingerprintFile,
} from '../_functions/fingerprintParser'
import {
  buildImportRecords,
  planFingerprintLinks,
  suggestEmployeeForFingerprint,
} from '../_functions/hrHelpers'
import {
  fetchAllEmployees,
  importAttendance,
  setEmployeeFingerprint,
} from '../_functions/hrService'

const mtProps = {
  placeholder: undefined,
  onPointerEnterCapture: undefined,
  onPointerLeaveCapture: undefined,
  onResize: undefined,
  onResizeCapture: undefined,
}

export interface AttendanceImportDialogProps {
  open: boolean
  onClose: () => void
  /** Called after a successful import with the imported period. */
  onImported: (
    result: AttendanceImportResult,
    period: { startDate: string; endDate: string }
  ) => void
  /** Called when the API returns 401. */
  onUnauthorized: (err: unknown) => boolean
}

export default function AttendanceImportDialog({
  open,
  onClose,
  onImported,
  onUnauthorized,
}: AttendanceImportDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [report, setReport] = useState<ParsedFingerprintReport | null>(null)
  const [employees, setEmployees] = useState<EmployeeType[]>([])
  const [mapping, setMapping] = useState<Record<number, number | undefined>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setFileName('')
    setReport(null)
    setMapping({})
    setError(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const handleClose = () => {
    if (busy) return
    reset()
    onClose()
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setReport(null)
    setFileName(file.name)
    setBusy(true)
    try {
      const [parsed, emps] = await Promise.all([
        file.arrayBuffer().then(parseFingerprintFile),
        fetchAllEmployees(),
      ])
      const initial: Record<number, number | undefined> = {}
      parsed.employees.forEach((u) => {
        initial[u.fingerprintId] = suggestEmployeeForFingerprint(
          u.fingerprintId,
          u.name,
          emps
        )
      })
      setEmployees(emps)
      setMapping(initial)
      setReport(parsed)
    } catch (err) {
      if (onUnauthorized(err)) return
      setError(err instanceof Error ? err.message : 'Gagal membaca file.')
    } finally {
      setBusy(false)
    }
  }

  const handleImport = async () => {
    if (!report) return
    setError(null)
    let plan
    try {
      plan = planFingerprintLinks(mapping, employees)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return
    }
    const records = buildImportRecords(report, mapping)
    if (Object.values(mapping).every((v) => !v)) {
      setError('Pilih minimal satu karyawan untuk diimpor.')
      return
    }

    setBusy(true)
    try {
      for (const id of plan.unlink) await setEmployeeFingerprint(id, 0)
      for (const l of plan.link)
        await setEmployeeFingerprint(l.employeeId, l.fingerprintId)
      const result = await importAttendance(
        report.startDate,
        report.endDate,
        records
      )
      const period = { startDate: report.startDate, endDate: report.endDate }
      reset()
      onImported(result, period)
    } catch (err) {
      if (onUnauthorized(err)) return
      setError(err instanceof Error ? err.message : 'Gagal mengimpor absensi.')
    } finally {
      setBusy(false)
    }
  }

  const mappedCount = Object.values(mapping).filter(Boolean).length

  return (
    <Dialog
      open={open}
      handler={handleClose}
      size="lg"
      className="max-h-[90vh] overflow-y-auto"
      {...mtProps}
    >
      <DialogHeader {...mtProps}>Impor Absensi dari Mesin</DialogHeader>
      <DialogBody className="space-y-4 px-4 md:px-6" {...mtProps}>
        <p className="text-sm text-blue-gray-600">
          Unggah file <strong>Laporan Absensi (.xls)</strong> dari mesin sidik
          jari. Data absensi karyawan yang dipilih pada periode file akan
          diganti dengan isi file ini.
        </p>

        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-blue-gray-300 p-4 text-sm text-blue-gray-700 hover:bg-blue-gray-50">
          <ArrowUpTrayIcon className="size-5 shrink-0" />
          <span className="truncate">
            {fileName || 'Pilih file .xls / .xlsx'}
          </span>
          <input
            ref={fileInput}
            type="file"
            accept=".xls,.xlsx"
            className="sr-only"
            data-testid="attendance-file-input"
            onChange={handleFile}
            disabled={busy}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {report && (
          <div className="space-y-2">
            <p className="text-sm text-blue-gray-700">
              Periode <strong>{report.startDate}</strong> s/d{' '}
              <strong>{report.endDate}</strong> · {report.employees.length}{' '}
              pengguna mesin
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-blue-gray-100 text-xs uppercase text-blue-gray-500">
                    <th className="py-2 pr-2">ID Mesin</th>
                    <th className="py-2 pr-2">Nama di Mesin</th>
                    <th className="py-2 pr-2 text-right">Hari Absen</th>
                    <th className="py-2">Karyawan</th>
                  </tr>
                </thead>
                <tbody>
                  {report.employees.map((u) => (
                    <tr
                      key={u.fingerprintId}
                      className="border-b border-blue-gray-50"
                    >
                      <td className="py-2 pr-2 tabular-nums">
                        {u.fingerprintId}
                      </td>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-blue-gray-900">
                          {u.name || '-'}
                        </div>
                        <div className="text-xs text-blue-gray-400">
                          {u.department}
                        </div>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {u.days.length}
                      </td>
                      <td className="py-2">
                        <select
                          aria-label={`Karyawan untuk ID mesin ${u.fingerprintId}`}
                          className="w-full rounded-md border border-blue-gray-200 bg-white px-2 py-1.5 text-sm"
                          value={mapping[u.fingerprintId] ?? ''}
                          onChange={(e) =>
                            setMapping((m) => ({
                              ...m,
                              [u.fingerprintId]: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            }))
                          }
                          disabled={busy}
                        >
                          <option value="">— Lewati —</option>
                          {employees.map((emp) => (
                            <option key={emp.ID} value={emp.ID}>
                              {emp.full_name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-blue-gray-500">
              Tautan ID mesin disimpan pada data karyawan, sehingga impor
              berikutnya otomatis terisi.
            </p>
          </div>
        )}
      </DialogBody>
      <DialogFooter className="gap-2" {...mtProps}>
        <Button
          variant="text"
          color="red"
          onClick={handleClose}
          disabled={busy}
          {...mtProps}
        >
          Batal
        </Button>
        <Button
          color="green"
          onClick={handleImport}
          disabled={!report || busy || mappedCount === 0}
          {...mtProps}
        >
          {busy ? 'Memproses…' : `Impor ${mappedCount} karyawan`}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
