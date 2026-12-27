import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Chips, Field, List, Notice, Pending, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { GROUP_IDS, type PhotoConsent } from '@/data/types';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { useAction, useLoad } from '@/lib/useLoad';

const CONSENTS: PhotoConsent[] = ['none', 'private', 'public'];

export default function Families() {
  const { s, locale } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useLoad(backend.children);
  const wanted = query.trim().toLowerCase();
  const found = (data ?? []).filter((c) =>
    [`${c.first_name} ${c.last_name}`, ...c.links.map((l) => `${l.person.first_name} ${l.person.last_name}`)].join(' ').toLowerCase().includes(wanted));
  return (
    <Screen>
      {adding ? <AddChild onDone={async () => { setAdding(false); await reload(); }} onCancel={() => setAdding(false)} />
        : <Button kind="secondary" icon="add" title={s.admin.addChild} onPress={() => setAdding(true)} />}
      {data === null || error ? <Pending error={error} onRetry={reload} /> : (
        <>
          <Field label={s.admin.search} value={query} onChangeText={setQuery} inputMode="search" autoCorrect={false} />
          {[...GROUP_IDS, null].map((g) => {
            const list = found.filter((c) => (g ? c.group_id === g && !c.left_on : c.left_on));
            if (list.length === 0) return null;
            return (
              <List key={g ?? 'left'}>
                {list.map((c) => {
                  const adults = c.links.filter((l) => !l.ends_on).map((l) => l.person.first_name).join(', ');
                  return (
                    <Row
                      key={c.id} title={`${c.first_name} ${c.last_name}`} onPress={() => router.push(`/gestion/enfant/${c.id}`)}
                      detail={`${c.left_on ? s.admin.leftOn(formatDay(c.left_on, locale, 'date')) : s.groups[c.group_id]}. ${adults || s.admin.noAdult}`}
                    />
                  );
                })}
              </List>
            );
          })}
          {found.length === 0 ? <T>{s.admin.noChildFound}</T> : null}
        </>
      )}
    </Screen>
  );
}

function AddChild({ onDone, onCancel }: { onDone: () => Promise<void>; onCancel: () => void }) {
  const { s } = useI18n();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [consent, setConsent] = useState<PhotoConsent>('none');
  const { busy, error, run } = useAction();
  return (
    <Card>
      <Field label={s.admin.childFirstName} value={first} onChangeText={setFirst} />
      <Field label={s.admin.childLastName} value={last} onChangeText={setLast} />
      <Chips label={s.admin.group} value={group} onChange={setGroup} options={GROUP_IDS.map((g) => ({ value: g, label: s.groups[g]! }))} />
      <Chips<PhotoConsent> label={s.admin.photoConsent} value={consent} onChange={setConsent} options={CONSENTS.map((c) => ({ value: c, label: s.consent[c] }))} />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.admin.addChild} busy={busy} disabled={!first.trim() || !last.trim() || !group} onPress={() => run(async () => {
        await backend.addChild({ first_name: first.trim(), last_name: last.trim(), group_id: group!, photo_consent: consent, left_on: null });
        await onDone();
      })} />
      <Button kind="plain" title={s.common.cancel} onPress={onCancel} />
    </Card>
  );
}
