import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { pushState, pushToken } from '@/lib/push';
import { useAction } from '@/lib/useLoad';
import { Button, Card, Notice, T } from './ui';

/** Propose les notifications tant que le téléphone n'a pas encore posé la question. */
export function RemindersCard() {
  const { s } = useI18n();
  const [ask, setAsk] = useState(false);
  const { busy, error, run } = useAction();
  useEffect(() => { pushState().then((state) => setAsk(state === 'undetermined'), () => {}); }, []);
  if (!ask) return null;

  const enable = () => run(async () => {
    const token = await pushToken(true);
    if (token) await backend.registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
    setAsk(false);
  });
  return (
    <Card>
      <T kind="strong">{s.home.enableNotifications}</T>
      <T kind="small">{s.home.enableNotificationsText}</T>
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.home.enableNotifications} icon="notifications-outline" busy={busy} onPress={enable} />
    </Card>
  );
}
