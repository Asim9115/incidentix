import { BellRing, Save, Send } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  useGetMeQuery,
  useTestWebhookMutation,
  useUpdateMeMutation,
} from '../store/api/incidentixApi';
import { updateUser } from '../store/slices/consoleSlice';
import { pushToast } from '../store/slices/toastSlice';
import { formatApiError, formatTime } from '../utils/formatters';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorBanner,
  Input,
  Skeleton,
  StatusBadge,
} from '../components/ui';

function ProfileNotificationForm({ profile }) {
  const dispatch = useDispatch();
  const [updateMe, { isLoading: isSaving }] = useUpdateMeMutation();
  const [testWebhook, { isLoading: isTesting }] = useTestWebhookMutation();

  const [name, setName] = useState(profile?.name || '');
  const [discordUserId, setDiscordUserId] = useState(profile?.discord_user_id || '');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState(
    profile?.discord_webhook_url || ''
  );
  const [formError, setFormError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const res = await updateMe({
        name: name.trim(),
        discord_user_id: discordUserId.trim(),
        discord_webhook_url: discordWebhookUrl.trim(),
      }).unwrap();
      if (res?.user) {
        dispatch(updateUser(res.user));
      }
      dispatch(pushToast({ type: 'success', title: 'Profile & alert settings saved' }));
    } catch (err) {
      setFormError(formatApiError(err, 'Failed to save settings.'));
    }
  };

  const handleTestWebhook = async () => {
    try {
      await testWebhook().unwrap();
      dispatch(
        pushToast({
          type: 'success',
          title: 'Test alert delivered',
          description: 'Discord accepted your configured webhook payload.',
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Webhook test failed',
          description: formatApiError(err),
        })
      );
    }
  };

  return (
    <Card>
      <CardHeader
        action={
          <Button
            variant="secondary"
            size="xs"
            onClick={handleTestWebhook}
            isLoading={isTesting}
            disabled={!discordWebhookUrl.trim()}
          >
            <Send className="h-3 w-3" aria-hidden="true" />
            Test Discord Alert
          </Button>
        }
      >
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          <CardTitle>Profile & Discord Notification Routing</CardTitle>
        </div>
        <CardDescription>
          Save your display name, Discord mention target, and HTTPS Discord webhook URL.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Display Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
          />
          <Input
            label="Discord User ID (for @mentions)"
            value={discordUserId}
            onChange={(e) => setDiscordUserId(e.target.value)}
            placeholder="123456789012345678"
            mono
            hint="Numeric Discord user snowflake ID used to mention you in shared alert channels."
          />
          <Input
            label="Default Discord Webhook URL"
            value={discordWebhookUrl}
            onChange={(e) => setDiscordWebhookUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            mono
            hint="Validated server-side against discord.com / discordapp.com HTTPS webhook URLs."
          />

          {formError && <ErrorBanner title="Save failed" message={formError} />}

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Changes
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function SettingsPage() {
  const cachedUser = useSelector((state) => state.console.user);
  const meQ = useGetMeQuery();
  const profile = meQ.data?.user || cachedUser;
  const formKey = `${profile?.id || 'anon'}:${profile?.name || ''}:${profile?.discord_user_id || ''}:${profile?.discord_webhook_url || ''}`;

  return (
    <div className="max-w-3xl space-y-5">
      {meQ.isError && (
        <ErrorBanner
          title="Could not sync account settings"
          message={formatApiError(meQ.error)}
          onRetry={meQ.refetch}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Operator Profile</CardTitle>
          <CardDescription>Account identity and session permissions</CardDescription>
        </CardHeader>
        <CardContent>
          {meQ.isLoading && !profile ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div>
                <span className="block text-[11px] text-zinc-500">Email</span>
                <span className="font-mono text-zinc-200">{profile?.email || '—'}</span>
              </div>
              <div>
                <span className="block text-[11px] text-zinc-500">Role</span>
                <div className="mt-1">
                  <StatusBadge value={profile?.role || 'user'} />
                </div>
              </div>
              <div>
                <span className="block text-[11px] text-zinc-500">Created</span>
                <span className="font-mono text-zinc-300">
                  {formatTime(profile?.created_at)}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ProfileNotificationForm key={formKey} profile={profile} />
    </div>
  );
}
