import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SchoolEvent } from '@/data/types';
import { useI18n } from '@/i18n';
import { dayKey, formatMonth, formatSpan } from '@/lib/dates';
import { colors, fonts, radius, space } from '@/theme';
import { Badge, List, T } from './ui';

/** Texte saisi par l'école, avec « non traduit » s'il manque dans la langue choisie (LNG-04). */
export function useSchoolText() {
  const { s, tr } = useI18n();
  return (text: SchoolEvent['title']) => {
    const { text: value, missing } = tr(text);
    return missing ? `${value} (${s.notTranslated})` : value;
  };
}

export function EventRow({ event }: { event: SchoolEvent }) {
  const { s, locale } = useI18n();
  const text = useSchoolText();
  const router = useRouter();
  const start = new Date(event.starts_at);
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'Europe/Paris' }).format(start);
  const who = event.audience === 'group' ? s.groups[event.group_id ?? ''] : event.audience === 'families' ? null : s.event.audience[event.audience];
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/evenement/${event.id}`)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <View style={[styles.day, event.closure && { backgroundColor: colors.peach }]} aria-hidden>
        <Text style={styles.number}>{Number(dayKey(start).slice(8))}</Text>
        <Text style={styles.month}>{month}</Text>
      </View>
      <View style={styles.text}>
        <T kind="strong" style={event.cancelled_at ? { textDecorationLine: 'line-through' } : null}>{text(event.title)}</T>
        <T kind="small">{formatSpan(event, locale, 'short')}</T>
        <View style={styles.badges}>
          {event.cancelled_at ? <Badge text={s.event.cancelled} tone="alert" /> : null}
          {event.urgent && !event.cancelled_at ? <Badge text={s.event.urgent} tone="alert" /> : null}
          {event.closure ? <Badge text={s.calendar.closed} /> : null}
          {who ? <Badge text={who} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Liste avec un titre par mois. */
export function EventsByMonth({ events }: { events: SchoolEvent[] }) {
  const { locale } = useI18n();
  const months = new Map<string, SchoolEvent[]>();
  for (const e of events) {
    const month = dayKey(new Date(e.starts_at)).slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), e]);
  }
  return [...months].map(([month, list]) => (
    <View key={month} style={{ gap: space.s }}>
      <T kind="heading">{formatMonth(month, locale)}</T>
      <List>{list.map((e) => <EventRow key={e.id} event={e} />)}</List>
    </View>
  ));
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.m, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: -1 },
  day: { width: 54, minHeight: 54, borderRadius: radius, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 25, color: colors.night },
  month: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 16, color: colors.night },
  text: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
