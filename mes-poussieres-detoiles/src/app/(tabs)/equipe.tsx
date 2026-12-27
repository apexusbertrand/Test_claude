import { useRouter } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, List, Screen, T } from '@/components/ui';
import { useI18n } from '@/i18n';
import { contact } from '@/i18n/pages';
import { useSession } from '@/session';
import { colors, fonts, space } from '@/theme';

export default function Team() {
  const { s } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const page = s.pages.equipe;
  const people = page.blocks.flatMap((b) => (b.type === 'facts' ? b.items : []));
  const canWrite = account?.status === 'active' && account.children.some((c) => c.see_messages);
  return (
    <Screen top>
      <T kind="title">{page.title}</T>
      <T>{page.intro}</T>
      <List>
        {people.map(({ label, value }) => (
          <View key={label} style={styles.person}>
            <View style={styles.initials} aria-hidden>
              <Text style={styles.letters}>{label.split(' ').map((w) => w[0]).join('').slice(0, 2)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <T kind="strong">{label}</T>
              <T kind="small">{value}</T>
            </View>
          </View>
        ))}
      </List>
      {canWrite
        ? <Button title={s.messages.start} icon="chatbubble-outline" onPress={() => router.push('/messages')} />
        : <Button kind="secondary" title={s.school.email} icon="mail-outline" onPress={() => { Linking.openURL(`mailto:${contact.email}`).catch(() => {}); }} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: -1 },
  initials: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' },
  letters: { fontFamily: fonts.title, fontSize: 17, color: colors.deep },
});
