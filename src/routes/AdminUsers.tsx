import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../lib/authContext.ts'
import { supabase } from '../lib/supabase.ts'

type ProfileRow = {
  id: string
  handle: string | null
  full_name: string | null
  avatar_url: string | null
  university: string | null
  course: string | null
  year: number | null
  status: 'onboarding' | 'applied' | 'active' | 'rejected' | 'suspended'
  global_role: 'student' | 'lead' | 'exec_pm' | 'admin'
}

type ActionKind = 'status' | 'role'

const STATUS_COLORS: Record<ProfileRow['status'], string> = {
  onboarding: 'text-[var(--color-muted)] bg-[#f3f4f6]',
  applied: 'text-[var(--color-primary)] bg-[#efefef]',
  active: 'text-[var(--color-success)] bg-[#f0fdf4]',
  rejected: 'text-[var(--color-danger)] bg-[#fef2f2]',
  suspended: 'text-[var(--color-muted)] bg-[#f3f4f6]',
}

const STATUS_LABELS: Record<ProfileRow['status'], string> = {
  onboarding: 'Onboarding',
  applied: 'Applied',
  active: 'Active',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

const ROLE_LABELS: Record<ProfileRow['global_role'], string> = {
  student: 'Student',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

const inputClass =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]'

function statusBadge(status: ProfileRow['status']) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded font-medium ${STATUS_COLORS[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}

export default function AdminUsers() {
  const { session, profile } = useAuth()
  const navigate = useNavigate()

  const [users, setUsers] = useState<ProfileRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; kind: ActionKind; value: string } | null>(
    null,
  )

  useEffect(() => {
    let cancelled = false
    void supabase
      .from('profiles')
      .select(
        'id, handle, full_name, avatar_url, university, course, year, status, global_role',
      )
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return
        if (fetchError) {
          setError(fetchError.message)
          setLoading(false)
          return
        }
        setUsers(data as ProfileRow[])
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!session || profile?.global_role !== 'admin') {
    navigate('/status', { replace: true })
    return null
  }

  async function changeStatus(targetId: string, newStatus: ProfileRow['status']) {
    const { error: rpcError } = await supabase.rpc('admin_set_status', {
      target_user: targetId,
      new_status: newStatus,
    })
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === targetId ? { ...u, status: newStatus } : u)),
    )
    setSuccess(`Status changed to ${STATUS_LABELS[newStatus]}.`)
  }

  async function changeRole(targetId: string, newRole: ProfileRow['global_role']) {
    const { error: rpcError } = await supabase.rpc('admin_set_role', {
      target_user: targetId,
      new_role: newRole,
    })
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === targetId ? { ...u, global_role: newRole } : u)),
    )
    setSuccess(`Role changed to ${ROLE_LABELS[newRole]}.`)
  }

  function openConfirm(targetId: string, kind: ActionKind, value: string) {
    setConfirmTarget({ id: targetId, kind, value })
    setConfirmOpen(true)
    setError(null)
    setSuccess(null)
  }

  function closeConfirm() {
    setConfirmOpen(false)
    setConfirmTarget(null)
  }

  async function handleConfirm() {
    if (!confirmTarget) return
    closeConfirm()
    if (confirmTarget.kind === 'status') {
      await changeStatus(confirmTarget.id, confirmTarget.value as ProfileRow['status'])
    } else {
      await changeRole(confirmTarget.id, confirmTarget.value as ProfileRow['global_role'])
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-muted)]">
        Loading…
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh bg-[var(--color-bg)] px-4 py-10 font-[var(--font-sans)] text-[var(--color-text)]">
      <div className="w-full max-w-5xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <h1 className="text-2xl font-semibold">Admin: Users</h1>
            <p className="text-sm text-[var(--color-muted)]">
              Manage account status and global role for all members.
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-[var(--radius-sm)] border border-[var(--color-danger)] p-3 text-sm mb-4">
              {error}
            </p>
          )}
          {success && (
            <p role="alert" className="rounded-[var(--radius-sm)] border border-[var(--color-success)] p-3 text-sm mb-4">
              {success}
            </p>
          )}

          <table className="w-full border rounded-[var(--radius-md)] overflow-hidden">
            <thead>
              <tr className="bg-[#f3f4f6]">
                <th className="border-b p-3 text-left text-sm font-medium">Handle</th>
                <th className="border-b p-3 text-left text-sm font-medium">Full name</th>
                <th className="border-b p-3 text-left text-sm font-medium">University</th>
                <th className="border-b p-3 text-left text-sm font-medium">Course</th>
                <th className="border-b p-3 text-left text-sm font-medium">Year</th>
                <th className="border-b p-3 text-left text-sm font-medium">Status</th>
                <th className="border-b p-3 text-left text-sm font-medium">Role</th>
                <th className="border-b p-3 text-right text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className="border-b transition-colors hover:bg-[#f3f4f6]"
                >
                  <td className="p-3">
                    {user.handle ?? '—'}
                  </td>
                  <td className="p-3">{user.full_name ?? '—'}</td>
                  <td className="p-3">{user.university ?? '—'}</td>
                  <td className="p-3">{user.course ?? '—'}</td>
                  <td className="p-3">{user.year ?? '—'}</td>
                  <td className="p-3">{statusBadge(user.status)}</td>
                  <td className="p-3">{ROLE_LABELS[user.global_role]}</td>
                  <td className="p-3 text-right">
                    <div className="flex gap-2 justify-end">
                      <select
                        defaultValue={user.status}
                        onChange={(e) => {
                          const val = e.target.value
                          if (
                            val === 'rejected' ||
                            val === 'suspended'
                          ) {
                            openConfirm(user.id, 'status', val)
                          } else {
                            changeStatus(user.id, val as ProfileRow['status'])
                          }
                        }}
                        className={inputClass}
                      >
                        <option value="onboarding">Onboarding</option>
                        <option value="applied">Applied</option>
                        <option value="active">Active</option>
                        <option value="rejected">Reject</option>
                        <option value="suspended">Suspend</option>
                      </select>
                      <select
                        defaultValue={user.global_role}
                        onChange={(e) => {
                          const val = e.target.value
                          changeRole(user.id, val as ProfileRow['global_role'])
                        }}
                        className={inputClass}
                      >
                        <option value="student">Student</option>
                        <option value="lead">Lead</option>
                        <option value="exec_pm">EPM</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {users.length === 0 && (
            <p className="text-sm text-[var(--color-muted)] mt-4">No users found.</p>
          )}
        </div>

        {confirmOpen && confirmTarget && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
            <div
              className="bg-[var(--color-surface)] rounded-[var(--radius-md)] p-6 w-full max-w-md mx-4 shadow-xl"
            >
              <h2 className="text-xl font-semibold mb-2">Confirm action</h2>
              <p className="text-sm text-[var(--color-muted)] mb-4">
                {confirmTarget.kind === 'status'
                  ? `Change ${confirmTarget.id.slice(0, 8)}… to <strong>${STATUS_LABELS[confirmTarget.value as ProfileRow['status']]}</strong>?`
                  : `Change role of ${confirmTarget.id.slice(0, 8)}… to <strong>${ROLE_LABELS[confirmTarget.value as ProfileRow['global_role']]}</strong>?`}
              </p>
              <p className="text-xs text-[var(--color-danger)] mb-4">
                {confirmTarget.kind === 'status' &&
                (confirmTarget.value === 'rejected' || confirmTarget.value === 'suspended')
                  ? 'This action cannot be undone from this screen.'
                  : ''}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={handleConfirm}
                  className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-text)]"
                >
                  Confirm
                </button>
                <button
                  onClick={closeConfirm}
                  className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-4 py-2 text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
  )
}
