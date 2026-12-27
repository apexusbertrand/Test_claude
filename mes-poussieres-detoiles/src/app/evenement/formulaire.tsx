import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { DayField } from '@/components/MonthGrid';
import { Button, Card, Chips, Field, Notice, Pending, Screen, T, Toggle } from '@/components/ui';
import { backend } from '@/data';
import { GROUP_IDS, type Audience, type EventInput, type SchoolEvent } from '@/data/types';
import { useI18n } from '@/i18n';
import { contact } from '@/i18n/pages';
import { addMonths, dayKey, fromParis, parseTime, repeatDays, timeKey, type Repeat } from '@/lib/dates';
import { useAction, useLoad } from '@/lib/useLoad';
import { canManageEvent, isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';

const REMINDERS = [10080, 2880, 1440, 120];
const REPEATS: Repeat[] = ['none', 'weekly', 'biweekly', 'monthly'];

export default function EventForm() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const { s } = useI18n();
  const { account } = useSession();
  const { data, loaded, error, reload } = useLoad(useCallback(() => (id ? backend.event(id) : Promise.resolve(null)), [id]));
  const refused = id && loaded && (!data || !canManageEvent(account, data));
  return (
    <Screen>
      <Stack.Screen options={{ title: id ? s.eventForm.edit : s.eventForm.create }} />
      {!loaded || error ? <Pending error={error} onRetry={reload} /> : refused ? <Notice text={s.event.notFound} /> : <Form key={id ?? 'new'} event={data} day={day} />}
    </Screen>
  );
}

function Form({ event, day }: { event: SchoolEvent | null; day?: string }) {
  const { s } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const admin = isAdmin(account);
  const groups = admin ? [...GROUP_IDS] : (account?.groups ?? []);
  const first = event ? dayKey(new Date(event.starts_at)) : /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day! : dayKey(new Date());

  const [fr, setFr] = useState(event?.title.fr ?? '');
  const [en, setEn] = useState(event?.title.en ?? '');
  const [aboutFr, setAboutFr] = useState(event?.description.fr ?? '');
  const [aboutEn, setAboutEn] = useState(event?.description.en ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [startDay, setStartDay] = useState(first);
  const [endDay, setEndDay] = useState(event ? dayKey(new Date(event.ends_at)) : first);
  const [allDay, setAllDay] = useState(event?.all_day ?? false);
  const [startTime, setStartTime] = useState(event && !event.all_day ? timeKey(new Date(event.starts_at)) : '09:00');
  const [endTime, setEndTime] = useState(event && !event.all_day ? timeKey(new Date(event.ends_at)) : '10:00');
  const [audience, setAudience] = useState<Audience>(event?.audience ?? (admin ? 'families' : 'group'));
  const [group, setGroup] = useState<string | null>(event?.group_id ?? (groups.length === 1 ? groups[0]! : null));
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [until, setUntil] = useState(`${addMonths(first.slice(0, 7), 3)}-01`);
  const [reminders, setReminders] = useState(event?.reminder_minutes ?? [10080, 1440]);
  const [rsvp, setRsvp] = useState(event?.rsvp ?? false);
  const [urgent, setUrgent] = useState(event?.urgent ?? false);
  const [closure, setClosure] = useState(event?.closure ?? false);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();

  const from = allDay ? '00:00' : parseTime(startTime);
  const to = allDay ? '23:59' : parseTime(endTime);
  const span = Math.round((fromParis(endDay, '12:00').getTime() - fromParis(startDay, '12:00').getTime()) / 86_400_000);
  const days = event ? [startDay] : repeatDays(startDay, repeat, until);
  const problems = {
    title: fr.trim() ? null : s.common.required,
    from: from ? null : s.eventForm.badTime,
    to: to ? null : s.eventForm.badTime,
    order: from && to && fromParis(endDay, to) < fromParis(startDay, from) ? s.eventForm.endBeforeStart : null,
    group: audience === 'group' && !group ? s.eventForm.groupRequired : null,
  };
  const show = (problem: string | null) => (tried ? problem : null);

  const save = () => {
    setTried(true);
    if (Object.values(problems).some(Boolean) || days.length === 0) return;
    void run(async () => {
      const description: SchoolEvent['description'] = {};
      if (aboutFr.trim()) description.fr = aboutFr.trim();
      if (aboutEn.trim()) description.en = aboutEn.trim();
      const row = (d: string, series_id: string | null): EventInput => ({
        series_id, title: en.trim() ? { fr: fr.trim(), en: en.trim() } : { fr: fr.trim() }, description, location: location.trim(),
        starts_at: fromParis(d, from!).toISOString(),
        // Même durée pour chaque date de la série.
        ends_at: fromParis(dayKey(new Date(fromParis(d, '12:00').getTime() + span * 86_400_000)), to!).toISOString(),
        all_day: allDay, audience, group_id: audience === 'group' ? group : null, rsvp, urgent, closure,
        reminder_minutes: [...reminders].sort((a, b) => b - a),
      });
      if (event) await backend.updateEvent(event.id, row(startDay, event.series_id));
      else await backend.createEvents(days.map((d) => row(d, days.length > 1 ? seriesId : null)));
      router.back();
    });
  };
  const [seriesId] = useState(uuid);

  return (
    <>
      {admin && !event ? (
        <Chips
          label={s.eventForm.template} options={s.eventForm.templates.map((t, i) => ({ value: i, label: t.label }))} value={null}
          onChange={(i) => {
            const t = s.eventForm.templates[i]!;
            setFr(t.title.fr); setEn(t.title.en); setUrgent(true); setClosure(i < 2); setAllDay(true); setAudience('families'); setReminders([]);
          }}
        />
      ) : null}
      <Field label={s.eventForm.titleFr} value={fr} onChangeText={setFr} maxLength={120} error={show(problems.title)} />
      <Field label={`${s.eventForm.titleEn} (${s.common.optional})`} value={en} onChangeText={setEn} maxLength={120} />
      <Field label={`${s.eventForm.descriptionFr} (${s.common.optional})`} value={aboutFr} onChangeText={setAboutFr} multiline />
      <Field label={`${s.eventForm.descriptionEn} (${s.common.optional})`} value={aboutEn} onChangeText={setAboutEn} multiline />

      <Card>
        <Toggle label={s.eventForm.allDay} value={allDay} onChange={setAllDay} />
        <DayField label={s.eventForm.startDay} value={startDay} onChange={(d) => { setStartDay(d); if (endDay < d || endDay === startDay) setEndDay(d); }} />
        {allDay ? null : <Field label={s.eventForm.startTime} value={startTime} onChangeText={setStartTime} error={show(problems.from)} inputMode="text" maxLength={5} />}
        <DayField label={s.eventForm.endDay} value={endDay} onChange={setEndDay} error={show(problems.order)} />
        {allDay ? null : <Field label={s.eventForm.endTime} value={endTime} onChangeText={setEndTime} error={show(problems.to)} inputMode="text" maxLength={5} />}
      </Card>

      <Field label={`${s.eventForm.location} (${s.common.optional})`} value={location} onChangeText={setLocation} />
      {location ? null : <Button kind="plain" icon="location-outline" title={contact.address} onPress={() => setLocation(contact.address)} />}

      {admin ? (
        <Chips<Audience>
          label={s.eventForm.audience} value={audience} onChange={setAudience}
          options={(['families', 'group', 'public', 'team'] as const).map((a) => ({ value: a, label: s.event.audience[a] }))}
        />
      ) : null}
      {audience === 'group' ? (
        <>
          <Chips label={s.eventForm.group} value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: s.groups[g] ?? g }))} />
          {show(problems.group) ? <Notice tone="error" text={problems.group!} /> : null}
        </>
      ) : null}

      {event ? null : (
        <>
          <Chips<Repeat> label={s.eventForm.repeat} value={repeat} onChange={setRepeat} options={REPEATS.map((r) => ({ value: r, label: s.eventForm.repeats[r] }))} />
          {repeat !== 'none' ? (
            <>
              <DayField label={s.eventForm.until} value={until} onChange={setUntil} />
              <T kind="small">{s.eventForm.seriesCount(days.length)}</T>
            </>
          ) : null}
        </>
      )}
      <Chips
        label={s.eventForm.reminders} value={reminders} options={REMINDERS.map((m) => ({ value: m, label: s.eventForm.reminder[m]! }))}
        onChange={(m) => setReminders(reminders.includes(m) ? reminders.filter((x) => x !== m) : [...reminders, m])}
      />
      <Card>
        <Toggle label={s.eventForm.rsvp} help={s.eventForm.rsvpHelp} value={rsvp} onChange={setRsvp} />
        <Toggle label={s.eventForm.closure} help={s.eventForm.closureHelp} value={closure} onChange={setClosure} />
        <Toggle label={s.eventForm.urgent} help={s.eventForm.urgentHelp} value={urgent} onChange={setUrgent} />
      </Card>
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={event ? s.eventForm.save : s.eventForm.createAndNotify} busy={busy} onPress={save} />
    </>
  );
}

/** Identifiant commun aux dates d'une série. Il n'a pas besoin d'être secret. */
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}
