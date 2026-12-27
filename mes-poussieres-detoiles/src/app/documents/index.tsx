import { useRouter } from 'expo-router';
import { useState } from 'react';

import { DocumentList } from '@/components/documents';
import { Button, Field, Pending, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useLoad } from '@/lib/useLoad';
import { isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function Documents() {
  const { s } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const { data, error, reload } = useLoad(backend.documents);
  const found = (data ?? []).filter((d) => plain([...Object.values(d.title), s.documents.kinds[d.kind]].join(' ')).includes(plain(query.trim())));
  return (
    <Screen>
      {isAdmin(account) ? <Button kind="secondary" icon="add" title={s.documents.add} onPress={() => router.push('/documents/formulaire')} /> : null}
      {data === null || error ? <Pending error={error} onRetry={reload} /> : data.length === 0 ? <T>{s.documents.none}</T> : (
        <>
          <Field label={s.documents.search} value={query} onChangeText={setQuery} inputMode="search" autoCorrect={false} />
          {found.length > 0 ? <DocumentList documents={found} /> : <T>{s.documents.notFound}</T>}
        </>
      )}
    </Screen>
  );
}
