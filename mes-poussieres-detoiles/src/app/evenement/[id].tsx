import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

import { useSchoolText } from '@/components/events';
import { Badge, Button, Card, Chips, Notice, Pending, Screen, T, confirm } from '@/components/ui';
import { backend } from '@/data';
import type { EventResponse, SchoolEvent } from '@/data/types';
import { useI18n } from '@/i18n';
import { mapUrl } from '@/i18n/pages';
import { formatSpan } from '@/lib/dates';
import { addToPhone, canAddToPhone } from '@/lib/phoneCalendar';
import { useAction, useLoad } from '@/lib/useLoad';
import { canManageEvent } from '@/lib/visibility';
import { useSession } from '@/session';
import { space } from '@/theme';

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, locale } = useI18n();
  const text = useSchoolText();
  const { account } = useSession();
  const router = useRouter();
  const active = account?.status === 'active';
  const { data, loaded, error, reload } = useLoad(useCallback(async () => {
    const event = await backend.event(id);
    const manages = event !== null && canManageEvent(account, event);
    const [answer, answers] = event?.rsvp && active
      ? await Promise.all([backend.myResponse(id), manages ? backend.responses(id) : []])
      : [null, []];
    return event && { event, manages, answer, answers };
  }, [id, account, active]));
  const [saved, setSaved] = useState<string | null>(null);
  const action = useAction();

  if (!loaded || error) return <Screen><Pending error={error} onRetry={reload} /></Screen>;
  if (!data) return <Screen><Notice text={s.event.notFound} /></Screen>;
  const { event, manages, answer, answers } = data;
  const title = text(event.title);
  const description = text(event.description);
  const cancelled = event.cancelled_at !== null;
  const who = event.audience === 'group' ? s.groups[event.group_id ?? ''] : s.event.audience[event.audience];

  const phone = () => action.run(async () => {
    const result = await addToPhone(event, title, description);
    setSaved(result === 'saved' ? s.event.added : result === 'refused' ? s.event.calendarRefused : null);
  });
  const cancel = (following: boolean) => action.run(async () => {
    if (!(await confirm(s.event.cancelConfirm, following ? s.event.cancelSeries : s.event.cancel, s.common.back))) return;
    await backend.cancelEvent(event, following);
    await reload();
  });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {cancelled ? <Badge text={s.event.cancelled} tone="alert" /> : null}
        {event.urgent ? <Badge text={s.event.urgent} tone="alert" /> : null}
        {event.closure ? <Badge text={s.calendar.closed} /> : null}
      </View>
      <T kind="title">{title}</T>
      <T kind="strong">{formatSpan(event, locale)}</T>
      {description ? <T>{description}</T> : null}
      <Card>
        <View><T kind="label">{s.event.who}</T><T>{who}</T></View>
        {event.location ? <View><T kind="label">{s.event.where}</T><T>{event.location}</T></View> : null}
        {event.location ? <Button kind="secondary" icon="navigate-outline" title={s.event.itinerary} onPress={() => { Linking.openURL(mapUrl(event.location)).catch(() => {}); }} /> : null}
        {canAddToPhone && !cancelled ? <Button kind="secondary" icon="calendar-outline" title={s.event.addToPhone} onPress={phone} /> : null}
      </Card>
      {saved ? <Notice text={saved} /> : null}
      {action.error ? <Notice tone="error" text={action.error} /> : null}

      {event.rsvp && !cancelled && account?.children.some((c) => c.see_events) && new Date(event.ends_at) > new Date()
        ? <Answer key={event.id} event={event} answer={answer} onSaved={reload} /> : null}

      {event.rsvp && manages ? (
        <Card>
          <T kind="heading">{s.event.answers}</T>
          <T>{s.event.answersCount(answers.filter((a) => a.coming).length, answers.reduce((n, a) => n + a.headcount, 0), answers.filter((a) => !a.coming).length)}</T>
          {answers.map((a) => <T key={a.name} kind="small">{a.name} : {a.coming ? `${s.event.coming} (${a.headcount})` : s.event.notComing}</T>)}
        </Card>
      ) : null}

      {manages && !cancelled ? (
        <>
          <Button kind="secondary" icon="create-outline" title={s.event.edit} onPress={() => router.push({ pathname: '/evenement/formulaire', params: { id: event.id } })} />
          <Button kind="danger" title={s.event.cancel} busy={action.busy} onPress={() => cancel(false)} />
          {event.series_id ? <Button kind="danger" title={s.event.cancelSeries} busy={action.busy} onPress={() => cancel(true)} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

function Answer({ event, answer, onSaved }: { event: SchoolEvent; answer: EventResponse | null; onSaved: () => Promise<void> }) {
  const { s } = useI18n();
  const [coming, setComing] = useState<'yes' | 'no' | null>(answer ? (answer.coming ? 'yes' : 'no') : null);
  const [headcount, setHeadcount] = useState(answer?.headcount || 1);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const send = () => run(async () => {
    await backend.respond({ event_id: event.id, coming: coming === 'yes', headcount: coming === 'yes' ? headcount : 0 });
    setDone(true);
    await onSaved();
  });
  return (
    <Card>
      <Chips
        label={s.event.answer} options={[{ value: 'yes', label: s.event.coming }, { value: 'no', label: s.event.notComing }]}
        value={coming} onChange={(v) => { setComing(v); setDone(false); }}
      />
      {coming === 'yes' ? (
        <Chips label={s.event.headcount} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={headcount} onChange={(n) => { setHeadcount(n); setDone(false); }} />
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {done ? <Notice text={s.event.answerSaved} /> : <Button title={s.event.sendAnswer} busy={busy} disabled={!coming} onPress={send} />}
    </Card>
  );
}
