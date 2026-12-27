import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chips, Field, Notice, Pending, Screen, T, Toggle } from '@/components/ui';
import { backend } from '@/data';
import type { AccountRequest, Child, LinkInput, Relation } from '@/data/types';
import { useI18n } from '@/i18n';
import { useAction, useLoad } from '@/lib/useLoad';

export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s } = useI18n();
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [requests, children] = await Promise.all([backend.requests(), backend.children()]);
    return { request: requests.find((r) => r.id === id) ?? null, children: children.filter((c) => !c.left_on) };
  }, [id]));
  return (
    <Screen>
      {data === null || error ? <Pending error={error} onRetry={reload} />
        : data.request ? <Request request={data.request} children_={data.children} /> : <Notice text={s.common.notFound} />}
    </Screen>
  );
}

const RELATIONS: Relation[] = ['parent', 'guardian', 'authorized_adult'];

function Request({ request, children_: children }: { request: AccountRequest; children_: Child[] }) {
  const { s } = useI18n();
  const router = useRouter();
  const [links, setLinks] = useState<LinkInput[]>([]);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();
  const { person } = request;
  const open = request.status === 'pending' || request.status === 'needs_info';
  const change = (id: string, patch: Partial<LinkInput>) => setLinks(links.map((l) => (l.child_id === id ? { ...l, ...patch } : l)));
  const shown = children.filter((c) => links.some((l) => l.child_id === c.id) || `${c.first_name} ${c.last_name}`.toLowerCase().includes(query.trim().toLowerCase()));
  const finish = (work: () => Promise<void>) => run(async () => { await work(); router.back(); });

  return (
    <>
      <Stack.Screen options={{ title: `${person.first_name} ${person.last_name}` }} />
      <Card>
        <T kind="strong">{s.admin.requestStatus[request.status]}</T>
        <View><T kind="label">{s.admin.announced}</T><T>{request.children_names}</T></View>
        <View><T kind="label">{s.auth.email}</T><T selectable>{person.email}</T></View>
        <View><T kind="label">{s.auth.phone}</T><T selectable>{person.phone}</T></View>
        {request.message ? <View><T kind="label">{s.auth.message}</T><T>{request.message}</T></View> : null}
        {request.admin_note ? <Notice text={request.admin_note} /> : null}
      </Card>
      {!open ? null : (
        <>
          <Notice text={s.admin.acceptWarning} />
          {children.length === 0 ? <T>{s.admin.noChildYet}</T> : (
            <>
              {children.length > 8 ? <Field label={s.admin.search} value={query} onChangeText={setQuery} inputMode="search" autoCorrect={false} /> : null}
              <Chips
                label={s.admin.linkTo} value={links.map((l) => l.child_id)}
                options={shown.map((c) => ({ value: c.id, label: `${c.first_name} ${c.last_name}` }))}
                onChange={(id) => setLinks(links.some((l) => l.child_id === id)
                  ? links.filter((l) => l.child_id !== id) : [...links, { child_id: id, relation: 'parent', parental_authority: true }])}
              />
            </>
          )}
          {links.map((l) => {
            const child = children.find((c) => c.id === l.child_id)!;
            return (
              <Card key={l.child_id}>
                <T kind="heading">{child.first_name} {child.last_name}</T>
                <Chips<Relation>
                  label={s.admin.relationLabel} value={l.relation} options={RELATIONS.map((r) => ({ value: r, label: s.relation[r] }))}
                  onChange={(relation) => change(l.child_id, { relation, parental_authority: relation !== 'authorized_adult' })}
                />
                <Toggle label={s.admin.authority} value={l.parental_authority} onChange={(parental_authority) => change(l.child_id, { parental_authority })} />
              </Card>
            );
          })}
          <Button title={s.admin.accept} busy={busy} disabled={links.length === 0} onPress={() => finish(() => backend.acceptRequest(request.id, links))} />
          <Card>
            <Field label={s.admin.noteLabel} value={note} onChangeText={setNote} multiline />
            <Button kind="secondary" title={s.admin.askInfo} busy={busy} disabled={!note.trim()} onPress={() => finish(() => backend.answerRequest(request.id, 'needs_info', note.trim()))} />
            <Button kind="danger" title={s.admin.refuse} busy={busy} disabled={!note.trim()} onPress={() => finish(() => backend.answerRequest(request.id, 'refused', note.trim()))} />
          </Card>
          {error ? <Notice tone="error" text={error} /> : null}
        </>
      )}
    </>
  );
}
