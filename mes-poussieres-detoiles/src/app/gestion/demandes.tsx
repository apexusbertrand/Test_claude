import { useRouter } from 'expo-router';

import { List, Pending, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import type { AccountRequest } from '@/data/types';
import { useI18n } from '@/i18n';
import { useLoad } from '@/lib/useLoad';

export default function Requests() {
  const { s } = useI18n();
  const router = useRouter();
  const { data, error, reload } = useLoad(backend.requests);
  if (data === null || error) return <Screen><Pending error={error} onRetry={reload} /></Screen>;
  const open = data.filter((r) => r.status === 'pending');
  const handled = data.filter((r) => r.status !== 'pending');
  const row = (r: AccountRequest) => (
    <Row
      key={r.id} title={`${r.person.first_name} ${r.person.last_name}`} detail={`${s.admin.requestStatus[r.status]}. ${r.children_names}`}
      onPress={() => router.push(`/gestion/demande/${r.id}`)}
    />
  );
  return (
    <Screen>
      {open.length > 0 ? <List>{open.map(row)}</List> : <T>{s.admin.noRequest}</T>}
      {handled.length > 0 ? <><T kind="heading">{s.admin.handled}</T><List>{handled.map(row)}</List></> : null}
    </Screen>
  );
}
