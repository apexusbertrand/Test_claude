import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { EventRow, EventsByMonth } from '@/components/events';
import { MonthGrid, type DayMark } from '@/components/MonthGrid';
import { Button, Chips, List, Pending, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import type { SchoolEvent } from '@/data/types';
import { useI18n } from '@/i18n';
import { addMonths, dayKey, eventDays, formatDay, fromParis } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';
import { canCreateEvent, concerns } from '@/lib/visibility';
import { useSession } from '@/session';

/** Trois mois en arrière suffisent ici, le reste est dans l'onglet Événements. */
const loadEvents = () => backend.events(fromParis(`${addMonths(dayKey(new Date()).slice(0, 7), -3)}-01`, '00:00'));

export default function Agenda() {
  const { s, locale } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const today = dayKey(new Date());
  const [view, setView] = useState<'month' | 'list'>('month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [childId, setChildId] = useState('');
  const { data, error, reload } = useLoad(loadEvents);
  const children = account?.children ?? [];
  const child = children.find((c) => c.id === childId);

  const events = useMemo(() => (data ?? []).filter((e) => !child || concerns(e, child.group_id)), [data, child]);
  const byDay = useMemo(() => {
    const map = new Map<string, SchoolEvent[]>();
    for (const e of events) for (const d of eventDays(e)) map.set(d, [...(map.get(d) ?? []), e]);
    return map;
  }, [events]);
  const marks = useMemo(() => new Map([...byDay].map(([d, list]): [string, DayMark] => {
    const kept = list.filter((e) => !e.cancelled_at);
    return [d, { count: kept.length, closed: kept.some((e) => e.closure) }];
  })), [byDay]);
  const ofDay = byDay.get(day) ?? [];
  const upcoming = events.filter((e) => dayKey(new Date(e.ends_at)) >= today);

  return (
    <Screen>
      <Chips options={[{ value: 'month', label: s.calendar.month }, { value: 'list', label: s.calendar.list }]} value={view} onChange={setView} />
      {children.length > 1 ? (
        <Chips options={[{ value: '', label: s.common.all }, ...children.map((c) => ({ value: c.id, label: c.first_name }))]} value={childId} onChange={setChildId} />
      ) : null}
      {data === null || error ? <Pending error={error} onRetry={reload} /> : view === 'list' ? (
        upcoming.length > 0 ? <EventsByMonth events={upcoming} /> : <T>{s.home.noEvent}</T>
      ) : (
        <>
          <MonthGrid month={month} onMonth={setMonth} selected={day} onSelect={(d) => { setDay(d); setMonth(d.slice(0, 7)); }} marks={marks} />
          <T kind="heading">{formatDay(day, locale)}</T>
          {ofDay.length > 0 ? <List>{ofDay.map((e) => <EventRow key={e.id} event={e} />)}</List> : <T>{s.calendar.noneThatDay}</T>}
        </>
      )}
      {canCreateEvent(account) ? (
        <Button kind="secondary" icon="add" title={s.calendar.add} onPress={() => router.push({ pathname: '/evenement/formulaire', params: { day } })} />
      ) : null}
    </Screen>
  );
}
