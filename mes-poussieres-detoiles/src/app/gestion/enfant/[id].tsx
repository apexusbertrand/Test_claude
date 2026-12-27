import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, Card, Chips, Field, Notice, Pending, Screen, T, Toggle, confirm } from '@/components/ui';
import { backend } from '@/data';
import { GROUP_IDS, RIGHTS, type Child, type ChildInput, type ChildLink, type PhotoConsent, type Relation, type Rights } from '@/data/types';
import { useI18n } from '@/i18n';
import { dayKey, formatDay } from '@/lib/dates';
import { useAction, useLoad } from '@/lib/useLoad';

const RELATIONS: Relation[] = ['parent', 'guardian', 'authorized_adult'];
const CONSENTS: PhotoConsent[] = ['none', 'private', 'public'];

export default function ChildScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s } = useI18n();
  const { data, loaded, error, reload } = useLoad(useCallback(async () => (await backend.children()).find((c) => c.id === id) ?? null, [id]));
  if (!loaded || error) return <Screen><Pending error={error} onRetry={reload} /></Screen>;
  if (!data) return <Screen><Notice text={s.common.notFound} /></Screen>;
  return <ChildDetails child={data} reload={reload} />;
}

function ChildDetails({ child, reload }: { child: Child; reload: () => Promise<void> }) {
  const { s, locale } = useI18n();
  const { busy, error, run } = useAction();
  const { first_name, last_name, group_id, photo_consent, left_on } = child;
  const save = (patch: Partial<ChildInput>) => run(async () => {
    await backend.updateChild(child.id, { first_name, last_name, group_id, photo_consent, left_on, ...patch });
    await reload();
  });
  const leave = async () => {
    if (await confirm(s.admin.markLeftConfirm, s.admin.markLeft, s.common.cancel)) await save({ left_on: dayKey(new Date()) });
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: `${first_name} ${last_name}` }} />
      <Card>
        {left_on ? <Badge text={s.admin.leftOn(formatDay(left_on, locale, 'date'))} tone="alert" /> : null}
        <Chips label={s.admin.group} value={group_id} onChange={(g) => save({ group_id: g })} options={GROUP_IDS.map((g) => ({ value: g as string, label: s.groups[g]! }))} />
        <Chips<PhotoConsent> label={s.admin.photoConsent} value={photo_consent} onChange={(c) => save({ photo_consent: c })} options={CONSENTS.map((c) => ({ value: c, label: s.consent[c] }))} />
        {left_on
          ? <Button kind="secondary" title={s.admin.backToSchool} busy={busy} onPress={() => save({ left_on: null })} />
          : <Button kind="danger" title={s.admin.markLeft} busy={busy} onPress={leave} />}
        {error ? <Notice tone="error" text={error} /> : null}
      </Card>
      <T kind="heading">{s.admin.adults}</T>
      {child.links.length + child.invited.length === 0 ? <T>{s.admin.noAdult}</T> : null}
      {child.links.map((l) => <LinkCard key={l.id} link={l} reload={reload} />)}
      {child.invited.map((i) => (
        <Card key={i.email}><T kind="strong">{i.name || i.email}</T><T kind="small">{i.email}</T><Badge text={s.admin.invited} /></Card>
      ))}
      {left_on ? null : <AddAdult childId={child.id} reload={reload} />}
    </Screen>
  );
}

/** Relie un compte existant, ou invite une personne qui n'en a pas encore. */
function AddAdult({ childId, reload }: { childId: string; reload: () => Promise<void> }) {
  const { s } = useI18n();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [relation, setRelation] = useState<Relation>('parent');
  const [authority, setAuthority] = useState(true);
  const [done, setDone] = useState<'linked' | 'invited' | null>(null);
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    setDone(await backend.linkAdult(childId, {
      email: email.trim().toLowerCase(), first_name: first.trim(), last_name: last.trim(), relation, parental_authority: authority,
    }));
    setOpen(false); setEmail(''); setFirst(''); setLast('');
    await reload();
  });
  if (!open) {
    return (
      <>
        {done ? <Notice text={done === 'linked' ? s.admin.adultLinked : s.admin.adultInvited} /> : null}
        <Button kind="secondary" icon="person-add-outline" title={s.admin.addAdult} onPress={() => { setDone(null); setOpen(true); }} />
      </>
    );
  }
  return (
    <Card>
      <T kind="heading">{s.admin.addAdult}</T>
      <T kind="small">{s.admin.addAdultHelp}</T>
      <Field label={s.auth.email} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} />
      <Field label={`${s.auth.firstName} (${s.common.optional})`} value={first} onChangeText={setFirst} />
      <Field label={`${s.auth.lastName} (${s.common.optional})`} value={last} onChangeText={setLast} />
      <Chips<Relation>
        label={s.admin.relationLabel} value={relation} options={RELATIONS.map((r) => ({ value: r, label: s.relation[r] }))}
        onChange={(r) => { setRelation(r); setAuthority(r !== 'authorized_adult'); }}
      />
      {relation === 'authorized_adult' ? null : <Toggle label={s.admin.authority} value={authority} onChange={setAuthority} />}
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.admin.addAdult} busy={busy} disabled={!email.trim()} onPress={save} />
      <Button kind="plain" title={s.common.cancel} onPress={() => setOpen(false)} />
    </Card>
  );
}

function LinkCard({ link, reload }: { link: ChildLink; reload: () => Promise<void> }) {
  const { s, locale } = useI18n();
  const current: Rights = { see_events: link.see_events, see_photos: link.see_photos, see_messages: link.see_messages, see_documents: link.see_documents };
  const [rights, setRights] = useState(current);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const { person } = link;
  const changed = RIGHTS.some((r) => rights[r] !== current[r]);
  const limiting = RIGHTS.some((r) => current[r] && !rights[r]);
  const ended = link.ends_on !== null && link.ends_on <= dayKey(new Date());

  const end = () => run(async () => {
    if (!(await confirm(s.admin.endLinkConfirm, s.admin.endLink, s.common.cancel))) return;
    await backend.endLink(link.id);
    await reload();
  });
  return (
    <Card>
      <View>
        <T kind="heading">{person.first_name} {person.last_name}</T>
        <T kind="small">{s.relation[link.relation]}{link.parental_authority ? `, ${s.admin.authority.toLowerCase()}` : ''}</T>
        <T kind="small" selectable>{person.email}</T>
        <T kind="small" selectable>{person.phone}</T>
      </View>
      {ended ? <Badge text={s.admin.linkEnded} tone="alert" /> : (
        <>
          {RIGHTS.some((r) => !current[r]) ? <Badge text={s.admin.limited} tone="alert" /> : null}
          <T kind="label">{s.admin.rights}</T>
          {RIGHTS.map((r) => <Toggle key={r} label={s.admin.right[r]} value={rights[r]} onChange={(on) => setRights({ ...rights, [r]: on })} />)}
          {limiting ? (
            <>
              {link.parental_authority ? <Notice text={s.admin.legalWarning} /> : null}
              <Field label={s.admin.reason} help={s.admin.reasonHelp} value={reason} onChangeText={setReason} multiline />
            </>
          ) : null}
          {changed ? (
            <Button title={s.common.save} busy={busy} disabled={limiting && reason.trim().length < 3} onPress={() => run(async () => {
              await backend.setLinkRights(link.id, rights, reason.trim());
              setReason('');
              await reload();
            })} />
          ) : null}
          <Button kind="danger" title={s.admin.endLink} busy={busy} onPress={end} />
        </>
      )}
      {error ? <Notice tone="error" text={error} /> : null}
      {link.restrictions.map((r, i) => <T key={i} kind="small">{s.admin.decided(formatDay(r.decided_on, locale, 'date'))} : {r.reason}</T>)}
    </Card>
  );
}
