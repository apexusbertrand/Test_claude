import { Card, Pending, Screen, T } from '@/components/ui';
import { View } from 'react-native';

import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';

export default function Journal() {
  const { s, locale } = useI18n();
  const { data, error, reload } = useLoad(backend.journal);
  return (
    <Screen>
      {data === null || error ? <Pending error={error} onRetry={reload} /> : data.length === 0 ? <T>{s.admin.journalEmpty}</T> : (
        <Card>
          {data.map((e) => {
            const at = new Date(e.at);
            return (
              <View key={e.id}>
                <T kind="strong">{s.admin.action[e.action] ?? e.action}, {s.admin.entity[e.entity] ?? e.entity}</T>
                <T kind="small">{formatDay(dayKey(at), locale, 'date')}, {formatTime(at, locale)}, {e.actor ?? s.admin.system}</T>
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
