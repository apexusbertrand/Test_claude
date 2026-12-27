import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { backend } from '@/data';
import type { SchoolDocument } from '@/data/types';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { useAction } from '@/lib/useLoad';
import { isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useSchoolText } from './events';
import { Icon, List, Notice, Row } from './ui';

/** Langues disponibles : la langue choisie d'abord, puis le français. */
function versions(document: SchoolDocument, locale: string): string[] {
  const all = [...new Set([...Object.keys(document.files), ...Object.keys(document.links)])].filter((l) => document.files[l] || document.links[l]);
  const rank = (l: string) => (l === locale ? 0 : l === 'fr' ? 1 : 2);
  return all.sort((a, b) => rank(a) - rank(b));
}

export function DocumentList({ documents, showKind = true }: { documents: SchoolDocument[]; showKind?: boolean }) {
  const { s, locale } = useI18n();
  const text = useSchoolText();
  const router = useRouter();
  const { account } = useSession();
  const { error, run } = useAction();

  const open = (document: SchoolDocument) => run(async () => {
    const version = versions(document, locale)[0];
    if (!version) return;
    const file = document.files[version];
    await WebBrowser.openBrowserAsync(file ? await backend.fileUrl(file) : document.links[version]!);
  });

  return (
    <View style={{ gap: 8 }}>
      {error ? <Notice tone="error" text={error} /> : null}
      <List>
        {documents.map((d) => {
          const details = [
            showKind ? s.documents.kinds[d.kind] : null, formatDay(d.published_on, locale, 'date'),
            d.audience === 'group' ? s.groups[d.group_id ?? ''] : null, versions(d, locale).map((l) => l.toUpperCase()).join(' '),
          ];
          return (
            <View key={d.id} style={styles.line}>
              <View style={{ flex: 1 }}>
                <Row
                  title={text(d.title)} detail={details.filter(Boolean).join(', ')} trailing="open-outline"
                  icon={d.kind === 'newsletter' ? 'newspaper-outline' : 'document-text-outline'} onPress={() => open(d)}
                />
              </View>
              {isAdmin(account) ? (
                <Pressable
                  accessibilityRole="button" accessibilityLabel={`${s.documents.edit} : ${text(d.title)}`} style={styles.edit}
                  onPress={() => router.push({ pathname: '/documents/formulaire', params: { id: d.id } })}
                >
                  <Icon name="create-outline" size={20} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </List>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row' },
  edit: { width: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: -1 },
});
