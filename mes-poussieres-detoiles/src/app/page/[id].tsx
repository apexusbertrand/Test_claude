import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { useI18n } from '@/i18n';
import type { PageId } from '@/i18n/pages';
import NotFound from '../+not-found';

export default function PublicPage() {
  const { s } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!Object.hasOwn(s.pages, id)) return <NotFound />;
  const page = s.pages[id as PageId];
  return (
    <Screen>
      <Stack.Screen options={{ title: page.title }} />
      <T>{page.intro}</T>
      {page.blocks.map((block, i) => {
        if (block.type === 'heading') return <T key={i} kind="heading">{block.text}</T>;
        if (block.type === 'text') return <T key={i}>{block.text}</T>;
        if (block.type === 'link') return <Button key={i} kind="secondary" icon="open-outline" title={block.label} onPress={() => { Linking.openURL(block.url).catch(() => {}); }} />;
        return (
          <Card key={i}>
            {block.items.map(({ label, value }) => (
              <View key={label}>
                <T kind="label">{label}</T>
                <T>{value}</T>
              </View>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}
