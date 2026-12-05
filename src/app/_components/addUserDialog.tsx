'use client'
import React, { useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
} from '@material-tailwind/react'
import { apiFetch } from '../_functions/apiFetch'

const mtProps = {
  placeholder: undefined,
  onPointerEnterCapture: undefined,
  onPointerLeaveCapture: undefined,
  onResize: undefined,
  onResizeCapture: undefined,
}

/**
 * Roles a Super Admin can create an account for (backend model/role.go).
 * Therapist accounts come from therapist registration instead.
 */
export const CREATABLE_ROLES = [
  { id: 6, label: 'Front Desk', hint: 'Pasien & penanganan' },
  { id: 7, label: 'Back Office', hint: 'Keuangan, stok & HR' },
  { id: 1, label: 'Super Admin', hint: 'Akses penuh' },
] as const

export const MIN_PASSWORD_LENGTH = 8

export interface CreatedUser {
  ID: number
  name: string
  email: string
  role_id: number
}

export interface AddUserDialogProps {
  open: boolean
  onClose: () => void
  onCreated: (user: CreatedUser, usesDefaultPassword: boolean) => void
}

export default function AddUserDialog({
  open,
  onClose,
  onCreated,
}: AddUserDialogProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [roleId, setRoleId] = useState<number>(CREATABLE_ROLES[0].id)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setName('')
    setEmail('')
    setRoleId(CREATABLE_ROLES[0].id)
    setPassword('')
    setError(null)
  }

  const close = () => {
    if (busy) return
    reset()
    onClose()
  }

  const handleSubmit = async () => {
    if (!name.trim() || !email.trim()) {
      setError('Nama dan email wajib diisi.')
      return
    }
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`)
      return
    }

    setBusy(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim(),
        role_id: roleId,
      }
      if (password) payload.password = password
      const res = await apiFetch('/user', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.msg || 'Gagal membuat akun.')
      }
      onCreated(body?.data?.user as CreatedUser, !password)
      reset()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun.')
    } finally {
      setBusy(false)
    }
  }

  const fieldClass =
    'w-full rounded-md border border-blue-gray-200 bg-white px-2 py-2 text-sm'
  const labelClass =
    'mb-1 block text-xs uppercase tracking-wide text-blue-gray-500'

  return (
    <Dialog open={open} handler={close} size="sm" {...mtProps}>
      <DialogHeader {...mtProps}>Tambah Pengguna</DialogHeader>
      <DialogBody className="space-y-4" {...mtProps}>
        <div>
          <label htmlFor="add_user_name" className={labelClass}>
            Nama
          </label>
          <input
            id="add_user_name"
            className={fieldClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="add_user_email" className={labelClass}>
            Email
          </label>
          <input
            id="add_user_email"
            type="email"
            className={fieldClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="add_user_role" className={labelClass}>
            Peran
          </label>
          <select
            id="add_user_role"
            className={fieldClass}
            value={roleId}
            onChange={(e) => setRoleId(Number(e.target.value))}
          >
            {CREATABLE_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} — {r.hint}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="add_user_password" className={labelClass}>
            Kata sandi (opsional)
          </label>
          <input
            id="add_user_password"
            type="password"
            className={fieldClass}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          <p className="mt-1 text-xs text-blue-gray-500">
            Kosongkan untuk memakai kata sandi bawaan. Pengguna wajib
            menggantinya saat login pertama.
          </p>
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
          onClick={close}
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
