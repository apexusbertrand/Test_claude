import { useRouter } from 'expo-router';

import { Button, Card, Notice, Pending, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { dayKey, formatDay } from '@/lib/dates';
import { useAction, useLoad } from '@/lib/useLoad';

export default function Reports() {
  const { s, locale } = useI18n();
  const router = useRouter();
  const { data, error, reload } = useLoad(backend.reports);
  const { busy, error: failure, run } = useAction();
  return (
    <Screen>
      {failure ? <Notice tone="error" text={failure} /> : null}
      {data === null || error ? <Pending error={error} onRetry={reload} /> : data.length === 0 ? <T>{s.admin.noReport}</T> : data.map((r) => (
        <Card key={r.id}>
          <T kind="small">{s.admin.reportedBy(r.author_name)}, {formatDay(dayKey(new Date(r.created_at)), locale, 'date')}</T>
          <T>{r.body}</T>
          <Button kind="secondary" title={s.admin.openConversation} onPress={() => router.push({ pathname: '/messages/conversation', params: { id: r.conversation_id } })} />
          <Button title={s.admin.closeReport} busy={busy} onPress={() => run(async () => { await backend.closeReport(r.id); await reload(); })} />
        </Card>
      ))}
    </Screen>
  );
}
