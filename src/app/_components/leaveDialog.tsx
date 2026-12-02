'use client'
import React, { useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
} from '@material-tailwind/react'
import { EmployeeType } from '../_types/employee'
import {
  LEAVE_TYPES,
  LEAVE_TYPE_LABELS,
  LeaveBalance,
  LeavePayload,
  LeaveType,
} from '../_types/hr'
import { countWorkDays } from '../_functions/hrHelpers'

const mtProps = {
  placeholder: undefined,
  onPointerEnterCapture: undefined,
  onPointerLeaveCapture: undefined,
  onResize: undefined,
  onResizeCapture: undefined,
}

export interface LeaveDialogProps {
  open: boolean
  employees: EmployeeType[]
  balances: LeaveBalance[]
  workDays: number[]
  onClose: () => void
  onSubmit: (payload: LeavePayload) => Promise<void>
}

export function validateLeaveForm(
  values: Partial<LeavePayload>
): { ok: true; payload: LeavePayload } | { ok: false; message: string } {
  if (!values.employee_id) return { ok: false, message: 'Pilih karyawan.' }
  if (!values.type || !LEAVE_TYPES.includes(values.type))
    return { ok: false, message: 'Pilih jenis cuti.' }
  if (!values.start_date || !values.end_date)
    return { ok: false, message: 'Tanggal mulai dan selesai wajib diisi.' }
  if (values.end_date < values.start_date)
    return {
      ok: false,
      message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
    }
  return {
    ok: true,
    payload: {
      employee_id: values.employee_id,
      type: values.type,
      start_date: values.start_date,
      end_date: values.end_date,
      reason: (values.reason || '').trim(),
    },
  }
}

export default function LeaveDialog({
  open,
  employees,
  balances,
  workDays,
  onClose,
  onSubmit,
}: LeaveDialogProps) {
  const [employeeId, setEmployeeId] = useState<number | ''>('')
  const [type, setType] = useState<LeaveType>('annual')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const days =
    startDate && endDate
      ? countWorkDays(startDate, endDate, { work_days: workDays })
      : 0
  const balance = balances.find((b) => b.employee_id === employeeId)

  const handleSubmit = async () => {
    const result = validateLeaveForm({
      employee_id: employeeId || undefined,
      type,
      start_date: startDate,
      end_date: endDate,
      reason,
    })
    if (!result.ok) {
      setError(result.message)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(result.payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan cuti.')
    } finally {
      setBusy(false)
    }
  }

  const fieldClass =
    'w-full rounded-md border border-blue-gray-200 bg-white px-2 py-2 text-sm'
  const labelClass =
    'mb-1 block text-xs uppercase tracking-wide text-blue-gray-500'

  return (
    <Dialog
      open={open}
      handler={() => !busy && onClose()}
      size="sm"
      {...mtProps}
    >
      <DialogHeader {...mtProps}>Catat Cuti</DialogHeader>
      <DialogBody className="space-y-4" {...mtProps}>
        <div>
          <label htmlFor="leave_employee" className={labelClass}>
            Karyawan
          </label>
          <select
            id="leave_employee"
            className={fieldClass}
            value={employeeId}
            onChange={(e) =>
              setEmployeeId(e.target.value ? Number(e.target.value) : '')
            }
          >
            <option value="">Pilih karyawan</option>
            {employees.map((e) => (
              <option key={e.ID} value={e.ID}>
                {e.full_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="leave_type" className={labelClass}>
            Jenis
          </label>
          <select
            id="leave_type"
            className={fieldClass}
            value={type}
            onChange={(e) => setType(e.target.value as LeaveType)}
          >
            {LEAVE_TYPES.map((t) => (
              <option key={t} value={t}>
                {LEAVE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="leave_start" className={labelClass}>
              Mulai
            </label>
            <input
              id="leave_start"
              type="date"
              className={fieldClass}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                if (!endDate || e.target.value > endDate)
                  setEndDate(e.target.value)
              }}
            />
          </div>
          <div>
            <label htmlFor="leave_end" className={labelClass}>
              Selesai
            </label>
            <input
              id="leave_end"
              type="date"
              className={fieldClass}
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label htmlFor="leave_reason" className={labelClass}>
            Keterangan
          </label>
          <textarea
            id="leave_reason"
            rows={2}
            maxLength={1000}
            className={fieldClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="rounded-md bg-blue-gray-50 px-3 py-2 text-sm text-blue-gray-700">
          <div>
            Durasi: <strong className="tabular-nums">{days}</strong> hari kerja
          </div>
          {type === 'annual' && balance && (
            <div className="mt-0.5">
              {balance.eligible
                ? `Sisa cuti tahunan ${balance.year}: ${balance.remaining} dari ${balance.quota} hari`
                : `Belum berhak cuti tahunan (mulai ${balance.eligible_from})`}
            </div>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </DialogBody>
      <DialogFooter className="gap-2" {...mtProps}>
        <Button
          variant="text"
          color="red"
          onClick={onClose}
          disabled={busy}
          {...mtProps}
        >
          Batal
        </Button>
        <Button
          color="green"
          onClick={handleSubmit}
          disabled={busy}
          {...mtProps}
        >
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
