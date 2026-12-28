import { useEffect, useState } from 'react'
import { ErrorBanner } from '../components/common/ErrorBanner'
import {
  useTestWebhookMutation,
  useUpdateMeMutation,
} from '../store/api/incidentixApi'

export function SettingsPage({ user }) {
  const [name, setName] = useState('')
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('')
  const [discordUserId, setDiscordUserId] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  const [updateMe, { isLoading: isSaving, error: saveError }] = useUpdateMeMutation()
  const [testWebhook, { isLoading: isTesting, error: testError }] =
    useTestWebhookMutation()

  useEffect(() => {
    if (!user) return
    setName(user.name || '')
    setDiscordWebhookUrl(user.discord_webhook_url || '')
    setDiscordUserId(user.discord_user_id || '')
  }, [user])

  const handleSave = async (e) => {
    e.preventDefault()
    setStatusMessage('')
    try {
      await updateMe({
        name: name.trim(),
        discord_webhook_url: discordWebhookUrl.trim(),
        discord_user_id: discordUserId.trim(),
      }).unwrap()
      setStatusMessage('Settings saved.')
    } catch {
      // Handled via saveError
    }
  }

  const handleTest = async () => {
    setStatusMessage('')
    try {
      await testWebhook().unwrap()
      setStatusMessage('Test alert sent to Discord.')
    } catch {
      // Handled via testError
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-sm border border-line bg-surface p-5">
        <div className="border-b border-line pb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-fg">
            Account &amp; Discord Alerts
          </h2>
          <p className="mt-1 text-xs text-fg-secondary">
            Alerts are sent privately to your own Discord channel webhook whenever one of your servers opens or resolves an incident.
          </p>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label htmlFor="settings-email" className="block font-mono text-[11px] uppercase tracking-wider text-fg-muted">
              Email
            </label>
            <input
              id="settings-email"
              type="email"
              value={user?.email || ''}
              disabled
              className="mt-1.5 w-full rounded-sm border border-line bg-canvas px-3 py-2 font-mono text-xs text-fg-muted"
            />
          </div>

          <div>
            <label htmlFor="settings-name" className="block font-mono text-[11px] uppercase tracking-wider text-fg-muted">
              Display Name
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="mt-1.5 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="settings-webhook" className="block font-mono text-[11px] uppercase tracking-wider text-fg-muted">
              Discord Webhook URL
            </label>
            <input
              id="settings-webhook"
              type="url"
              value={discordWebhookUrl}
              onChange={(e) => setDiscordWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="mt-1.5 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-fg-muted">
              In Discord: private channel → Edit Channel → Integrations → Webhooks → New Webhook → Copy URL.
            </p>
          </div>

          <div>
            <label htmlFor="settings-discord-id" className="block font-mono text-[11px] uppercase tracking-wider text-fg-muted">
              Discord User ID (Optional Mention)
            </label>
            <input
              id="settings-discord-id"
              type="text"
              inputMode="numeric"
              value={discordUserId}
              onChange={(e) => setDiscordUserId(e.target.value)}
              placeholder="e.g. 123456789012345678"
              className="mt-1.5 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-fg-muted">
              Enable Discord Developer Mode → right-click your profile → Copy User ID. Leave blank for channel-only messages.
            </p>
          </div>

          {saveError ? <ErrorBanner error={saveError} /> : null}
          {testError ? <ErrorBanner error={testError} /> : null}

          {statusMessage ? (
            <div role="status" className="rounded-sm border border-zinc-700 bg-surface-inset px-3 py-2 font-mono text-xs text-emerald-400">
              {statusMessage}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-sm bg-zinc-100 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-white disabled:opacity-40 cursor-pointer"
            >
              {isSaving ? 'Saving…' : 'Save Settings'}
            </button>
            <button
              type="button"
              disabled={isTesting || !user?.discord_webhook_url}
              onClick={handleTest}
              className="rounded-sm border border-line-strong bg-surface-elevated px-4 py-2 font-mono text-xs font-medium text-fg transition-colors hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              {isTesting ? 'Sending…' : 'Send Test Alert'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
