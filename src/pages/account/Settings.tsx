import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Factor, UserIdentity } from '@supabase/supabase-js'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { GitHubIcon, GoogleIcon } from '@/components/icons/NavIcons.tsx'
import { ListSkeleton } from '@/components/ui/Skeletons.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'

type TotpEnrollment = {
  id: string
  qrCode: string
  secret: string
}

const PROVIDERS = [
  { id: 'github' as const, label: 'GitHub' },
  { id: 'google' as const, label: 'Google' },
]

export default function Settings() {
  const { session, signOut } = useAuth()
  const navigate = useNavigate()
  const showToast = useToast()

  const [identitiesOverride, setIdentitiesOverride] = useState<UserIdentity[] | null>(null)
  const [identityBusy, setIdentityBusy] = useState<string | null>(null)
  const identities = identitiesOverride ?? session?.user.identities ?? []

  const [factors, setFactors] = useState<Factor[]>([])
  const [mfaLoading, setMfaLoading] = useState(true)
  const [enrollData, setEnrollData] = useState<TotpEnrollment | null>(null)
  const [totpCode, setTotpCode] = useState('')
  const [mfaBusy, setMfaBusy] = useState(false)

  const [exportBusy, setExportBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)

  const [notifPrefs, setNotifPrefs] = useState({
    in_app_project_opened: true,
    email_project_opened: true,
    email_application_updates: true,
  })
  const [notifPrefsBusy, setNotifPrefsBusy] = useState(false)

  const [error, setError] = useState<string | null>(null)

  async function refreshFactors() {
    setMfaLoading(true)
    const { data, error: listError } = await supabase.auth.mfa.listFactors()
    if (!listError && data) {
      setFactors(data.totp ?? [])
    }
    setMfaLoading(false)
  }

  useEffect(() => {
    let cancelled = false
    void supabase.auth.mfa.listFactors().then(({ data, error: listError }) => {
      if (cancelled) return
      if (!listError && data) {
        setFactors(data.totp ?? [])
      }
      setMfaLoading(false)
    })

    const uid = session?.user.id
    if (uid) {
      void supabase
        .from('notification_preferences')
        .select('in_app_project_opened, email_project_opened, email_application_updates')
        .eq('user_id', uid)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled || !data) return
          setNotifPrefs({
            in_app_project_opened: Boolean(data.in_app_project_opened),
            email_project_opened: Boolean(data.email_project_opened),
            email_application_updates: Boolean(data.email_application_updates),
          })
        })
    }

    return () => {
      cancelled = true
    }
  }, [session?.user.id])

  async function updateNotifPref(
    key: 'in_app_project_opened' | 'email_project_opened' | 'email_application_updates',
    nextVal: boolean,
  ) {
    const uid = session?.user.id
    if (!uid) return
    const prev = notifPrefs
    const updated = { ...notifPrefs, [key]: nextVal }
    setNotifPrefs(updated)
    setNotifPrefsBusy(true)
    try {
      const { error: upsertErr } = await supabase
        .from('notification_preferences')
        .upsert({ user_id: uid, ...updated, updated_at: new Date().toISOString() })
      if (upsertErr) {
        setNotifPrefs(prev)
        showToast({ body: upsertErr.message, type: 'error', uniqueID: 'notif-pref' })
        return
      }
      showToast({ body: 'Notification preferences saved', uniqueID: 'notif-pref' })
    } finally {
      setNotifPrefsBusy(false)
    }
  }

  async function handleLinkProvider(provider: 'github' | 'google') {
    setError(null)
    setIdentityBusy(provider)
    try {
      const { error: linkError } = await supabase.auth.linkIdentity({ provider })
      if (linkError) {
        setError(linkError.message)
      }
    } finally {
      setIdentityBusy(null)
    }
  }

  async function handleUnlinkIdentity(identity: UserIdentity) {
    setError(null)
    setIdentityBusy(identity.provider)
    try {
      const { error: unlinkError } = await supabase.auth.unlinkIdentity(identity)
      if (unlinkError) {
        setError(unlinkError.message)
        showToast({ body: unlinkError.message, type: 'error', uniqueID: 'identity-unlink' })
        return
      }
      const { data } = await supabase.auth.getUser()
      if (data.user?.identities) {
        setIdentitiesOverride(data.user.identities)
      } else {
        setIdentitiesOverride(identities.filter((item) => item.id !== identity.id))
      }
      showToast({ body: `Disconnected ${identity.provider}`, uniqueID: 'identity-unlink' })
    } finally {
      setIdentityBusy(null)
    }
  }

  async function handleEnrollTotp() {
    setError(null)
    setMfaBusy(true)
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
      })
      if (enrollError || !data) {
        const message = enrollError?.message ?? 'Could not start two-factor enrollment.'
        setError(message)
        showToast({ body: message, type: 'error', uniqueID: 'mfa-action' })
        return
      }
      setEnrollData({
        id: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      })
      setTotpCode('')
    } finally {
      setMfaBusy(false)
    }
  }

  async function handleVerifyTotp() {
    if (!enrollData || totpCode.trim().length !== 6) return
    setError(null)
    setMfaBusy(true)
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.id,
        code: totpCode.trim(),
      })
      if (verifyError) {
        setError(verifyError.message)
        showToast({ body: verifyError.message, type: 'error', uniqueID: 'mfa-action' })
        return
      }
      setEnrollData(null)
      setTotpCode('')
      await refreshFactors()
      showToast({ body: 'Two-factor authentication enabled', uniqueID: 'mfa-action' })
    } finally {
      setMfaBusy(false)
    }
  }

  async function handleCancelEnroll() {
    if (!enrollData) return
    const factorId = enrollData.id
    setEnrollData(null)
    setTotpCode('')
    await supabase.auth.mfa.unenroll({ factorId })
  }

  async function handleUnenrollFactor(factorId: string) {
    setError(null)
    setMfaBusy(true)
    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId })
      if (unenrollError) {
        setError(unenrollError.message)
        showToast({ body: unenrollError.message, type: 'error', uniqueID: 'mfa-action' })
        return
      }
      await refreshFactors()
      showToast({ body: 'Authenticator app removed', uniqueID: 'mfa-action' })
    } finally {
      setMfaBusy(false)
    }
  }

  async function handleExportData() {
    setError(null)
    setExportBusy(true)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('export-my-data')
      if (fnError || !data) {
        const message = fnError?.message ?? 'Could not export your data.'
        setError(message)
        showToast({ body: message, type: 'error', uniqueID: 'data-export' })
        return
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'decbricks-export.json'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      showToast({ body: 'Data export downloaded', uniqueID: 'data-export' })
    } finally {
      setExportBusy(false)
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== 'DELETE') return
    setError(null)
    setDeleteBusy(true)
    try {
      const { error: fnError } = await supabase.functions.invoke('delete-my-account', {
        body: { confirm: 'DELETE' },
      })
      if (fnError) {
        setError(fnError.message)
        setDeleteBusy(false)
        return
      }
      await signOut()
      navigate('/login', { replace: true })
    } catch (unexpected) {
      setError(unexpected instanceof Error ? unexpected.message : 'Could not delete account.')
      setDeleteBusy(false)
    }
  }

  const verifiedFactors = factors.filter((f) => f.status === 'verified')

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <VStack gap={1}>
          <Heading level={1}>Settings</Heading>
          <Text color="secondary">
            Manage connected login providers, two-factor authentication, and your account data.
          </Text>
        </VStack>

        {error && (
          <Banner
            status="error"
            title={error}
            isDismissable
            onDismiss={() => setError(null)}
          />
        )}

        <Section padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Connected identities</Heading>
            <Text color="secondary">
              Link GitHub or Google to sign in with multiple providers. At least one login method
              must remain connected.
            </Text>
            <List hasDividers edge="flush">
              {PROVIDERS.map(({ id, label }) => {
                const identity = identities.find((item) => item.provider === id)
                const isOnlyIdentity = identities.length <= 1
                return (
                  <ListItem
                    key={id}
                    label={label}
                    startContent={id === 'github' ? <GitHubIcon /> : <GoogleIcon />}
                    description={
                      identity
                        ? (identity.identity_data?.email as string | undefined) ??
                          (identity.identity_data?.user_name as string | undefined) ??
                          'Connected'
                        : 'Not connected'
                    }
                    endContent={
                      <HStack gap={2} vAlign="center">
                        <Badge
                          variant={identity ? 'success' : 'neutral'}
                          label={identity ? 'Connected' : 'Not connected'}
                        />
                        {identity ? (
                          <Button
                            label="Disconnect"
                            size="sm"
                            variant="secondary"
                            isDisabled={isOnlyIdentity}
                            isLoading={identityBusy === id}
                            onClick={() => void handleUnlinkIdentity(identity)}
                          />
                        ) : (
                          <Button
                            label={`Connect ${label}`}
                            size="sm"
                            variant="primary"
                            isLoading={identityBusy === id}
                            onClick={() => void handleLinkProvider(id)}
                          />
                        )}
                      </HStack>
                    }
                  />
                )
              })}
            </List>
          </VStack>
        </Section>

        <Section padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Two-factor authentication</Heading>
            <Text color="secondary">
              Protect your account with a time-based one-time password (TOTP) authenticator app.
            </Text>

            {mfaLoading ? (
              <ListSkeleton rows={2} />
            ) : verifiedFactors.length > 0 ? (
              <List hasDividers edge="flush">
                {verifiedFactors.map((factor) => (
                  <ListItem
                    key={factor.id}
                    label={factor.friendly_name ?? 'Authenticator app (TOTP)'}
                    description="Active two-factor device"
                    endContent={
                      <HStack gap={2} vAlign="center">
                        <Badge variant="success" label="Enabled" />
                        <Button
                          label="Remove"
                          size="sm"
                          variant="destructive"
                          isLoading={mfaBusy}
                          onClick={() => void handleUnenrollFactor(factor.id)}
                        />
                      </HStack>
                    }
                  />
                ))}
              </List>
            ) : enrollData ? (
              <VStack gap={4}>
                <Text>
                  Scan this QR code with your authenticator app, or enter the setup key manually,
                  then enter the 6-digit code below.
                </Text>
                <img
                  src={enrollData.qrCode}
                  alt="Authenticator QR code"
                  className="h-44 w-44 rounded-lg bg-white p-2"
                />
                <VStack gap={1}>
                  <Text type="label" color="secondary">
                    Setup key
                  </Text>
                  <Text type="code" hasTabularNumbers>
                    {enrollData.secret}
                  </Text>
                </VStack>
                <HStack gap={2} vAlign="end" wrap="wrap">
                  <TextInput
                    label="6-digit verification code"
                    inputMode="numeric"
                    placeholder="123456"
                    value={totpCode}
                    onChange={setTotpCode}
                    onEnter={() => void handleVerifyTotp()}
                  />
                  <Button
                    label="Verify and enable"
                    variant="primary"
                    isDisabled={totpCode.trim().length !== 6}
                    isLoading={mfaBusy}
                    onClick={() => void handleVerifyTotp()}
                  />
                  <Button
                    label="Cancel"
                    variant="secondary"
                    isDisabled={mfaBusy}
                    onClick={() => void handleCancelEnroll()}
                  />
                </HStack>
              </VStack>
            ) : (
              <HStack>
                <Button
                  label="Enable authenticator app"
                  variant="primary"
                  isLoading={mfaBusy}
                  onClick={() => void handleEnrollTotp()}
                />
              </HStack>
            )}
          </VStack>
        </Section>

        <Section padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Notification preferences</Heading>
            <Text color="secondary">
              Control which project and application updates you receive. Project announcements never
              include confidential brief content.
            </Text>
            <Switch
              label="In-app alerts when matching projects open"
              description="Notify me when an open project matches one or more of my listed skills."
              value={notifPrefs.in_app_project_opened}
              isDisabled={notifPrefsBusy}
              onChange={(val) => void updateNotifPref('in_app_project_opened', val)}
            />
            <Switch
              label="Email alerts for open projects"
              value={notifPrefs.email_project_opened}
              isDisabled={notifPrefsBusy}
              onChange={(val) => void updateNotifPref('email_project_opened', val)}
            />
            <Switch
              label="Email updates for application decisions"
              value={notifPrefs.email_application_updates}
              isDisabled={notifPrefsBusy}
              onChange={(val) => void updateNotifPref('email_application_updates', val)}
            />
          </VStack>
        </Section>

        <Section padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Export my data</Heading>
            <Text color="secondary">
              Download a JSON archive containing your profile, skills, consents, resume metadata,
              notifications, and participation records.
            </Text>
            <HStack>
              <Button
                label="Download my data"
                variant="secondary"
                isLoading={exportBusy}
                onClick={() => void handleExportData()}
              />
            </HStack>
          </VStack>
        </Section>

        <Divider />

        <Section padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Delete account</Heading>
            <Text color="secondary">
              Permanently delete your Decbricks account, profile, and resume. This cannot be undone.
            </Text>
            <HStack>
              <Button
                label="Delete my account"
                variant="destructive"
                onClick={() => {
                  setDeleteConfirm('')
                  setDeleteOpen(true)
                }}
              />
            </HStack>
          </VStack>
        </Section>
      </VStack>

      <Dialog
        isOpen={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) {
            setDeleteOpen(false)
            setDeleteConfirm('')
          }
        }}
        purpose="form"
        width={460}
        padding={5}
      >
        <VStack gap={4}>
          <DialogHeader
            title="Delete your account?"
            subtitle="This permanently deletes your login, profile, and uploaded resume."
            onOpenChange={(open) => {
              if (!open && !deleteBusy) {
                setDeleteOpen(false)
                setDeleteConfirm('')
              }
            }}
          />

          <TextInput
            label="Type DELETE to confirm"
            value={deleteConfirm}
            onChange={setDeleteConfirm}
            placeholder="DELETE"
          />

          <HStack gap={2} hAlign="end">
            <Button
              label="Cancel"
              variant="secondary"
              isDisabled={deleteBusy}
              onClick={() => {
                setDeleteOpen(false)
                setDeleteConfirm('')
              }}
            />
            <Button
              label="Permanently delete"
              variant="destructive"
              isDisabled={deleteConfirm !== 'DELETE'}
              isLoading={deleteBusy}
              onClick={() => void handleDeleteAccount()}
            />
          </HStack>
        </VStack>
      </Dialog>
    </Section>
  )
}
