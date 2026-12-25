import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../lib/authContext.ts'

function initials(name: string | null): string {
  if (!name) return '?'
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function roleColor(role: string): string {
  switch (role) {
    case 'admin':
      return 'bg-[var(--color-danger)] text-[var(--color-primary-text)]'
    case 'exec_pm':
      return 'bg-[#3b82f6] text-white'
    case 'lead':
      return 'bg-[#8b5cf6] text-white'
    default:
      return 'bg-[var(--color-primary)] text-[var(--color-primary-text)]'
  }
}

export default function Profile() {
  const { profile, session, signOut } = useAuth()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)

  if (!profile) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] px-4 font-[var(--font-sans)] text-[var(--color-text)]">
        <p className="text-sm text-[var(--color-muted)]">Loading profile…</p>
      </main>
    )
  }

  async function copyShareLink() {
    if (!profile) return
    const link = `${window.location.origin}/u/${profile.handle}`
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <main className="flex min-h-dvh bg-[var(--color-bg)] px-4 py-8 font-[var(--font-sans)] text-[var(--color-text)]">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <button
            onClick={() => void navigate(-1)}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2.5 py-1.5 text-sm text-[var(--color-muted)] hover:bg-[#f3f4f6]"
          >
            ← Back
          </button>
          <h1 className="text-2xl font-semibold">Profile</h1>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <div className="flex flex-col md:flex-row md:items-start gap-6">
            <div className="flex-shrink-0">
              <div className="flex items-center gap-2">
                <div
                  className={`rounded-full flex items-center justify-center w-20 h-20 font-bold text-[var(--color-primary-text)] ${roleColor(profile.global_role)}`}
                >
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt=""
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    initials(profile.full_name)
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-semibold">{profile.full_name ?? 'No name'}</h2>
                  <p className="text-sm text-[var(--color-muted)]">
                    @{profile.handle ?? 'member'}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-sm text-[var(--color-muted)]">
                Member since{' '}
                <span className="font-[var(--font-mono)]">
                  {new Date(profile.created_at).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                  })}
                </span>
              </p>
            </div>

            <div className="flex-1 space-y-4">
              <div className="border-b border-[var(--color-border)] pb-3">
                <h3 className="text-sm font-semibold text-[var(--color-muted)] mb-2">Role</h3>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded font-medium ${roleColor(profile.global_role)}`}
                >
                  {profile.global_role.replace('_', ' ')}
                </span>
              </div>

              <div className="border-b border-[var(--color-border)] pb-3">
                <h3 className="text-sm font-semibold text-[var(--color-muted)] mb-2">Contact & links</h3>
                <p className="text-sm">{session?.user.email ?? 'No email'}</p>
                {profile.linkedin_url && (
                  <a
                    href={profile.linkedin_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-[var(--color-primary)] underline"
                  >
                    LinkedIn
                  </a>
                )}
                {profile.github_url && (
                  <a
                    href={profile.github_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-[var(--color-primary)] underline mt-1 block"
                  >
                    GitHub
                  </a>
                )}
                {!profile.linkedin_url && !profile.github_url && (
                  <p className="text-sm text-[var(--color-muted)]">No links added.</p>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[var(--color-muted)] mb-2">Status</h3>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded font-medium ${
                    profile.status === 'active'
                      ? 'bg-[#f0fdf4] text-[var(--color-success)]'
                      : 'bg-[#f3f4f6] text-[var(--color-muted)]'
                  }`}
                >
                  {profile.status}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              onClick={() => void navigate('/onboarding')}
              className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-text)]"
            >
              Edit profile
            </button>
            <button
              onClick={copyShareLink}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-4 py-2 text-sm font-medium"
            >
              {copied ? 'Copied!' : 'Share profile'}
            </button>
            <button
              onClick={handleSignOut}
              className="text-sm underline text-[var(--color-danger)]"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
