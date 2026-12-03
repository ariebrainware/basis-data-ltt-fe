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
                {['Nama', 'Email', 'Peran'].map((head) => (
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
                  <td colSpan={3} className="p-4 text-sm text-blue-gray-500">
                    Memuat data...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-4 text-sm text-blue-gray-500">
                    Tidak ada pengguna.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.ID} className="border-b border-blue-gray-50">
                    <td className="p-4 text-sm text-blue-gray-800">
                      {user.name}
                    </td>
                    <td className="p-4 text-sm text-blue-gray-600">
                      {user.email}
                    </td>
                    <td className="p-4">
                      <select
                        aria-label={`Peran ${user.name}`}
                        className="rounded-md border border-blue-gray-200 bg-white px-2 py-1 text-sm disabled:opacity-50"
                        value={user.role_id}
                        disabled={savingId === user.ID}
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
                  </tr>
                ))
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
