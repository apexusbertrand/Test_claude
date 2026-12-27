import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { DocumentList } from '@/components/documents';
import { EventsByMonth } from '@/components/events';
import { SignInCard } from '@/components/SignInCard';
import { Button, Chips, Notice, Pending, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useLoad } from '@/lib/useLoad';
import { canCreateEvent, isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';

type View = 'upcoming' | 'past' | 'newsletters';
const YEAR_MS = 365 * 24 * 3600 * 1000;

export default function Events() {
  const { s } = useI18n();
  const { account } = useSession();
  const [view, setView] = useState<View>('upcoming');
  return (
    <Screen top>
      <T kind="title">{s.events.title}</T>
      <Chips<View>
        options={[
          { value: 'upcoming', label: s.events.upcoming }, { value: 'past', label: s.events.past }, { value: 'newsletters', label: s.events.newsletters },
        ]}
        value={view} onChange={setView}
      />
      {view !== 'newsletters' ? <EventList past={view === 'past'} />
        : account?.status === 'active' ? <Newsletters />
          : <SignInCard title={s.events.newsletters} text={s.events.newslettersLocked} />}
    </Screen>
  );
}

function EventList({ past }: { past: boolean }) {
  const { s } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const accountId = account?.id;
  const { data, error, reload } = useLoad(useCallback(async () => {
    void accountId;
    const now = new Date();
    if (!past) return backend.events(now);
    const events = await backend.events(new Date(now.getTime() - YEAR_MS));
    return events.filter((e) => new Date(e.ends_at) < now && !e.cancelled_at).reverse();
  }, [accountId, past]));

  return (
    <>
      {account?.status === 'active' ? null : <Notice text={s.events.signedOut} />}
      {canCreateEvent(account) && !past ? (
        <Button kind="secondary" icon="add" title={s.calendar.add} onPress={() => router.push('/evenement/formulaire')} />
      ) : null}
      {data === null || error ? <Pending error={error} onRetry={reload} />
        : data.length === 0 ? <T>{past ? s.events.noPast : s.home.noEvent}</T> : <EventsByMonth events={data} />}
    </>
  );
}

function Newsletters() {
  const { s } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const { data, error, reload } = useLoad(backend.documents);
  const list = (data ?? []).filter((d) => d.kind === 'newsletter');
  return (
    <>
      {isAdmin(account) ? <Button kind="secondary" icon="add" title={s.documents.add} onPress={() => router.push('/documents/formulaire')} /> : null}
      {data === null || error ? <Pending error={error} onRetry={reload} />
        : list.length === 0 ? <T>{s.events.noNewsletter}</T> : <DocumentList documents={list} showKind={false} />}
    </>
  );
}
