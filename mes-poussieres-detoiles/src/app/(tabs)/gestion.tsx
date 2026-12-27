import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { List, Notice, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useLoad } from '@/lib/useLoad';

export default function Admin() {
  const { s } = useI18n();
  const router = useRouter();
  const { data, error } = useLoad(useCallback(async () => {
    const [requests, reports] = await Promise.all([backend.requests(), backend.reports()]);
    return { requests: requests.filter((r) => r.status === 'pending').length, reports: reports.length };
  }, []));
  const count = (n?: number) => (n ? String(n) : undefined);
  return (
    <Screen top>
      <T kind="title">{s.admin.title}</T>
      {error ? <Notice tone="error" text={error} /> : null}
      <List>
        <Row icon="person-add-outline" title={s.admin.requests} badge={count(data?.requests)} onPress={() => router.push('/gestion/demandes')} />
        <Row icon="flag-outline" title={s.admin.reports} badge={count(data?.reports)} onPress={() => router.push('/gestion/signalements')} />
      </List>
      <List>
        <Row icon="calendar-outline" title={s.admin.newEvent} onPress={() => router.push('/evenement/formulaire')} />
        <Row icon="newspaper-outline" title={s.documents.add} onPress={() => router.push('/documents/formulaire')} />
      </List>
      <List>
        <Row icon="people-outline" title={s.admin.families} onPress={() => router.push('/gestion/familles')} />
        <Row icon="briefcase-outline" title={s.admin.team} onPress={() => router.push('/gestion/equipe')} />
        <Row icon="swap-vertical-outline" title={s.admin.importExport} onPress={() => router.push('/gestion/echanges')} />
        <Row icon="list-outline" title={s.admin.journal} onPress={() => router.push('/gestion/journal')} />
      </List>
    </Screen>
  );
}
