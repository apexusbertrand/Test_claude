import { Stack, useRouter } from 'expo-router';

import { Button, Notice, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

export default function NotFound() {
  const { s } = useI18n();
  const router = useRouter();
  return (
    <Screen>
      <Stack.Screen options={{ title: s.common.notFoundTitle }} />
      <Notice text={s.common.notFound} />
      <Button title={s.tabs.home} onPress={() => router.replace('/')} />
    </Screen>
  );
}
