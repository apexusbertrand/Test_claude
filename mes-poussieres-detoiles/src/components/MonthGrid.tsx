import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '@/i18n';
import { addMonths, dayKey, formatDay, formatMonth, monthGrid, weekdays } from '@/lib/dates';
import { colors, fonts, radius, space } from '@/theme';
import { Icon, T } from './ui';

export type DayMark = { count: number; closed: boolean };

export function MonthGrid({ month, onMonth, selected, onSelect, marks }: {
  month: string; onMonth: (month: string) => void; selected: string | null; onSelect: (day: string) => void; marks?: Map<string, DayMark>;
}) {
  const { s, locale } = useI18n();
  const today = dayKey(new Date());
  const days = monthGrid(month);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const arrow = (label: string, icon: 'chevron-back' | 'chevron-forward', by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onMonth(addMonths(month, by))} style={styles.arrow}>
      <Icon name={icon} />
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        {arrow(s.calendar.previous, 'chevron-back', -1)}
        <T kind="heading" accessibilityLiveRegion="polite">{formatMonth(month, locale)}</T>
        {arrow(s.calendar.next, 'chevron-forward', 1)}
      </View>
      <View style={styles.week} aria-hidden>
        {weekdays(locale).map((d) => <Text key={d.long} style={styles.weekday}>{d.short}</Text>)}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => {
            const mark = marks?.get(day);
            const on = day === selected;
            const label = [formatDay(day, locale), mark?.closed ? s.calendar.closed : null, mark?.count ? s.calendar.count(mark.count) : null].filter(Boolean).join(', ');
            return (
              <Pressable
                key={day} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => onSelect(day)}
                style={({ pressed }) => [styles.day, mark?.closed && styles.closed, day === today && styles.today, on && styles.on, pressed && { opacity: 0.6 }]}
              >
                <Text style={[styles.number, !day.startsWith(month) && { color: colors.soft }, on && { color: colors.white }]}>{Number(day.slice(8))}</Text>
                <View style={[styles.dot, mark?.count ? { backgroundColor: on ? colors.yellow : colors.forest } : null]} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Champ date : ouvre la grille du mois sous le champ. */
export function DayField({ label, value, onChange, error }: { label: string; value: string; onChange: (day: string) => void; error?: string | null }) {
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 7));
  return (
    <View style={{ gap: 6 }}>
      <T kind="label">{label}</T>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${label} : ${formatDay(value, locale)}`} accessibilityState={{ expanded: open }}
        onPress={() => { setMonth(value.slice(0, 7)); setOpen(!open); }} style={[styles.field, error ? { borderColor: colors.alert } : null]}
      >
        <T>{formatDay(value, locale)}</T>
        <Icon name="calendar-outline" size={20} />
      </Pressable>
      {error ? <T kind="small" color={colors.alert}>{error}</T> : null}
      {open ? <MonthGrid month={month} onMonth={setMonth} selected={value} onSelect={(day) => { onChange(day); setOpen(false); }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.white, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: space.s },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, color: colors.soft, paddingVertical: 4 },
  day: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius, borderWidth: 1.5, borderColor: 'transparent', gap: 3 },
  closed: { backgroundColor: colors.alertSoft },
  today: { borderColor: colors.forest },
  on: { backgroundColor: colors.deep, borderColor: colors.deep },
  number: { fontFamily: fonts.regular, fontSize: 17, color: colors.night },
  dot: { width: 6, height: 6, borderRadius: 3 },
  field: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, borderWidth: 1, borderColor: colors.soft,
    borderRadius: radius, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10,
  },
});
