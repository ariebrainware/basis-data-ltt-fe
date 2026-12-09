'use client'
import { MagnifyingGlassIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
  Typography,
} from '@material-tailwind/react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import MegaMenuDefault from '../_components/megaMenu'
import AddUserDialog, { CreatedUser } from '../_components/addUserDialog'
import { apiFetch } from '../_functions/apiFetch'
import { UnauthorizedAccess } from '../_functions/unauthorized'
import { useUserRole } from '../_functions/userRole'
import { getUserId } from '../_functions/userId'
import { MIN_PASSWORD_LENGTH } from '../_components/addUserDialog'

/** Role IDs as defined by the backend (model/role.go). */
const ROLE_OPTIONS = [
  { id: 1, label: 'Super Admin', hint: 'Akses penuh' },
  { id: 6, label: 'Front Desk', hint: 'Pasien & penanganan' },
  { id: 7, label: 'Back Office', hint: 'Keuangan, stok & HR' },
  { id: 3, label: 'Terapis', hint: 'Penanganan sendiri' },
  { id: 2, label: 'User', hint: 'Tanpa akses menu' },
] as const

interface UserRow {
  ID: number
  name: string
  email: string
  role_id: number
  deactivated_at?: string | null
}

const PAGE_LIMIT = 100

export default function UserManagement() {
  const router = useRouter()
  const [users, setUsers] = useState<UserRow[]>([])
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [openAdd, setOpenAdd] = useState(false)
  // Only Super Admin may create accounts (the backend enforces this too).
  const isSuperAdmin = useUserRole() === 'super_admin'
  // Rows render only after the client-side fetch, so localStorage is available.
  const currentUserId = typeof window === 'undefined' ? null : getUserId()

  const handleUserCreated = (
    user: CreatedUser,
    usesDefaultPassword: boolean
  ) => {
    if (user) setUsers((prev) => [...prev, user])
    void Swal.fire({
      icon: 'success',
      html: usesDefaultPassword
        ? `Akun <strong>${user?.name ?? ''}</strong> berhasil dibuat dengan kata sandi bawaan.<br/><span style="font-size: 0.875rem; color: #64748b;">Pengguna wajib mengganti kata sandi saat login pertama.</span>`
        : `Akun <strong>${user?.name ?? ''}</strong> berhasil dibuat.`,
      confirmButtonText: 'OK',
    })
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        let params = `limit=${PAGE_LIMIT}`
        if (keyword.trim()) params += `&keyword=${encodeURIComponent(keyword)}`
        const res = await apiFetch(`/user?${params}`, { method: 'GET' })
        if (res.status === 401) {
          UnauthorizedAccess(router)
          return
        }
        if (!res.ok) throw new Error(`HTTP error! Status: ${res.status}`)
        const body = await res.json()
        if (!cancelled) {
          setUsers(Array.isArray(body?.data?.users) ? body.data.users : [])
        }
      } catch (error) {
        console.error('Error fetching users:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [keyword, router])

  const handleRoleChange = async (user: UserRow, roleId: number) => {
    if (roleId === user.role_id) return
    const role = ROLE_OPTIONS.find((r) => r.id === roleId)
    const confirm = await Swal.fire({
      title: 'Ubah peran?',
      html: `Ubah peran <strong>${user.name}</strong> menjadi <strong>${role?.label ?? roleId}</strong>?<br/><span style="font-size: 0.875rem; color: #64748b;">Pengguna akan keluar otomatis dan harus login kembali.</span>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ubah',
      cancelButtonText: 'Batal',
    })
    if (!confirm.isConfirmed) return

    setSavingId(user.ID)
    try {
      const res = await apiFetch(`/user/${user.ID}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role_id: roleId }),
      })
      if (res.status === 401) {
        UnauthorizedAccess(router)
        return
      }
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.msg || 'Gagal mengubah peran')
      }
      setUsers((prev) =>
        prev.map((u) => (u.ID === user.ID ? { ...u, role_id: roleId } : u))
      )
      await Swal.fire({
        text: 'Peran berhasil diubah.',
        icon: 'success',
        confirmButtonText: 'OK',
      })
    } catch (error) {
      await Swal.fire({
        text: error instanceof Error ? error.message : 'Gagal mengubah peran',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setSavingId(null)
    }
  }

  /** Sends an admin request; returns the parsed body, or null on failure. */
  const sendUserAction = async (
    path: string,
    init: RequestInit,
    fallbackError: string
  ) => {
    try {
      const res = await apiFetch(path, init)
      if (res.status === 401) {
        UnauthorizedAccess(router)
        return null
      }
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.msg || fallbackError)
      return body
    } catch (error) {
      await Swal.fire({
        text: error instanceof Error ? error.message : fallbackError,
        icon: 'error',
        confirmButtonText: 'OK',
      })
      return null
    }
  }

  const handleToggleActive = async (user: UserRow) => {
    const deactivate = !user.deactivated_at
    const confirm = await Swal.fire({
      title: deactivate ? 'Nonaktifkan akun?' : 'Aktifkan akun?',
      html: deactivate
        ? `<strong>${user.name}</strong> akan langsung keluar dan tidak bisa login sampai diaktifkan kembali. Data akun tetap tersimpan.`
        : `<strong>${user.name}</strong> akan bisa login kembali.`,
      icon: deactivate ? 'warning' : 'question',
      showCancelButton: true,
      confirmButtonText: deactivate ? 'Nonaktifkan' : 'Aktifkan',
      cancelButtonText: 'Batal',
      confirmButtonColor: deactivate ? '#dc2626' : undefined,
    })
    if (!confirm.isConfirmed) return

    setSavingId(user.ID)
    const body = await sendUserAction(
      `/user/${user.ID}/status`,
      { method: 'PATCH', body: JSON.stringify({ active: !deactivate }) },
      'Gagal mengubah status akun'
    )
    setSavingId(null)
    if (!body) return
    const deactivatedAt: string | null = body?.data?.deactivated_at ?? null
    setUsers((prev) =>
      prev.map((u) =>
        u.ID === user.ID ? { ...u, deactivated_at: deactivatedAt } : u
      )
    )
    await Swal.fire({
      text: deactivate ? 'Akun dinonaktifkan.' : 'Akun diaktifkan kembali.',
      icon: 'success',
      confirmButtonText: 'OK',
    })
  }

  const handleResetPassword = async (user: UserRow) => {
    const result = await Swal.fire({
      title: 'Reset kata sandi',
      html: `Atur ulang kata sandi <strong>${user.name}</strong>. Pengguna akan langsung keluar dan akun yang terkunci akan dibuka.<br/><span style="font-size: 0.875rem; color: #64748b;">Kosongkan untuk memakai kata sandi bawaan; pengguna wajib menggantinya saat login.</span>`,
      input: 'password',
      inputPlaceholder: 'Kata sandi baru (opsional)',
      inputAttributes: { autocomplete: 'new-password' },
      showCancelButton: true,
      confirmButtonText: 'Reset',
      cancelButtonText: 'Batal',
      inputValidator: (value) =>
        value && value.length < MIN_PASSWORD_LENGTH
          ? `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`
          : undefined,
    })
    if (!result.isConfirmed) return
    const password = typeof result.value === 'string' ? result.value : ''

    setSavingId(user.ID)
    const body = await sendUserAction(
      `/user/${user.ID}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify(password ? { password } : {}),
      },
      'Gagal mereset kata sandi'
    )
    setSavingId(null)
    if (!body) return
    await Swal.fire({
      icon: 'success',
      html: password
        ? `Kata sandi <strong>${user.name}</strong> berhasil diubah.`
        : `Kata sandi <strong>${user.name}</strong> dikembalikan ke kata sandi bawaan.<br/><span style="font-size: 0.875rem; color: #64748b;">Pengguna wajib menggantinya saat login.</span>`,
      confirmButtonText: 'OK',
    })
  }

  return (
    <div className="min-h-screen space-y-6 bg-blue-gray-50/20 p-4 md:p-6">
      <MegaMenuDefault />
      <Card
        className="h-full w-full"
        placeholder={undefined}
        onPointerEnterCapture={undefined}
        onPointerLeaveCapture={undefined}
        onResize={undefined}
        onResizeCapture={undefined}
      >
        <CardHeader
          floated={false}
          shadow={false}
          className="rounded-none"
          placeholder={undefined}
          onPointerEnterCapture={undefined}
          onPointerLeaveCapture={undefined}
          onResize={undefined}
          onResizeCapture={undefined}
        >
          <div className="mb-4 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <Typography
                variant="h5"
                color="blue-gray"
                placeholder={undefined}
                onPointerEnterCapture={undefined}
                onPointerLeaveCapture={undefined}
                onResize={undefined}
                onResizeCapture={undefined}
              >
                Pengguna &amp; Hak Akses
              </Typography>
              <Typography
                color="gray"
                className="mt-1 font-normal"
                placeholder={undefined}
                onPointerEnterCapture={undefined}
                onPointerLeaveCapture={undefined}
                onResize={undefined}
                onResizeCapture={undefined}
              >
                Front Desk mengelola pasien dan penanganan. Back Office
                mengelola harga, stok, transaksi, pengeluaran dan HR.
              </Typography>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center md:w-auto">
              {isSuperAdmin && (
                <Button
                  size="sm"
                  className="flex shrink-0 items-center gap-2"
                  onClick={() => setOpenAdd(true)}
                  placeholder={undefined}
                  onPointerEnterCapture={undefined}
                  onPointerLeaveCapture={undefined}
                  onResize={undefined}
                  onResizeCapture={undefined}
                >
                  <UserPlusIcon strokeWidth={2} className="size-4" /> Tambah
                  Pengguna
                </Button>
              )}
              <div className="w-full md:w-72">
                <Input
                  label="Cari nama atau email"
                  icon={<MagnifyingGlassIcon className="size-5" />}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const next = (e.target as HTMLInputElement).value
                      if (next !== keyword) {
                        setLoading(true)
                        setKeyword(next)
                      }
                    }
                  }}
                  crossOrigin={undefined}
                  onPointerEnterCapture={undefined}
                  onPointerLeaveCapture={undefined}
                  onResize={undefined}
                  onResizeCapture={undefined}
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardBody
          className="overflow-x-auto px-0"
          placeholder={undefined}
          onPointerEnterCapture={undefined}
          onPointerLeaveCapture={undefined}
          onResize={undefined}
          onResizeCapture={undefined}
        >
          <table className="w-full min-w-max table-auto text-left">
            <thead>
              <tr>
                {['Nama', 'Email', 'Peran', 'Status', 'Aksi'].map((head) => (
                  <th
                    key={head}
                    className="border-y border-blue-gray-100 bg-blue-gray-50/50 p-4 text-sm font-semibold text-blue-gray-700"
                  >
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-4 text-sm text-blue-gray-500">
                    Memuat data...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-sm text-blue-gray-500">
                    Tidak ada pengguna.
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const isSelf = String(user.ID) === currentUserId
                  const inactive = Boolean(user.deactivated_at)
                  const busy = savingId === user.ID
                  return (
                    <tr
                      key={user.ID}
                      className={`border-b border-blue-gray-50 ${inactive ? 'bg-blue-gray-50/40 text-blue-gray-400' : ''}`}
                    >
                      <td className="p-4 text-sm text-blue-gray-800">
                        {user.name}
                        {isSelf && (
                          <span className="ml-2 text-xs text-blue-gray-400">
                            (Anda)
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-sm text-blue-gray-600">
                        {user.email}
                      </td>
                      <td className="p-4">
                        <select
                          aria-label={`Peran ${user.name}`}
                          className="rounded-md border border-blue-gray-200 bg-white px-2 py-1 text-sm disabled:opacity-50"
                          value={user.role_id}
                          disabled={busy || isSelf}
                          onChange={(e) =>
                            void handleRoleChange(user, Number(e.target.value))
                          }
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label} — {r.hint}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-semibold ${inactive ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}
                        >
                          {inactive ? 'Nonaktif' : 'Aktif'}
                        </span>
                      </td>
                      <td className="p-4">
                        {isSelf ? (
                          <span className="text-xs text-blue-gray-400">—</span>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="rounded-md border border-blue-gray-200 px-2 py-1 text-xs font-medium text-blue-gray-700 hover:bg-blue-gray-50 disabled:opacity-50"
                              disabled={busy}
                              onClick={() => void handleResetPassword(user)}
                            >
                              Reset Kata Sandi
                            </button>
                            <button
                              type="button"
                              className={`rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-50 ${inactive ? 'border-green-200 text-green-700 hover:bg-green-50' : 'border-red-200 text-red-700 hover:bg-red-50'}`}
                              disabled={busy}
                              onClick={() => void handleToggleActive(user)}
                            >
                              {inactive ? 'Aktifkan' : 'Nonaktifkan'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </CardBody>
      </Card>
      <AddUserDialog
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        onCreated={handleUserCreated}
      />
    </div>
  )
}
