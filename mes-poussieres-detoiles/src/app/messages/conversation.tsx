import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Notice, Pending, T, confirm } from '@/components/ui';
import { backend } from '@/data';
import type { Message } from '@/data/types';
import { useI18n } from '@/i18n';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { useAction, useLoad } from '@/lib/useLoad';
import { isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';
import { colors, fonts, maxWidth, radius, space } from '@/theme';

const REFRESH_MS = 15_000;

/** Conversation désignée par l'enfant et le parent, ou par son identifiant depuis un signalement. */
export default function ConversationScreen() {
  const { child, parent, id } = useLocalSearchParams<{ child?: string; parent?: string; id?: string }>();
  const { s, locale } = useI18n();
  const { account } = useSession();
  const insets = useSafeAreaInsets();
  const list = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [delayed, setDelayed] = useState(false);
  const { busy, error: failure, run } = useAction();

  const { data, loaded, error, reload } = useLoad(useCallback(async () => {
    const all = await backend.conversations();
    const known = all.find((c) => (id ? c.conversation_id === id : c.child_id === child && c.parent_id === parent));
    // L'équipe ouvre une première conversation : elle n'existe pas encore.
    const contact = known ?? (await backend.contacts()).find((c) => c.child_id === child && c.parent_id === parent);
    if (!contact) return null;
    const conversation = known ?? { ...contact, conversation_id: null, role: 'team' as const, last_at: null, unread: 0, blocked: false };
    return { conversation, messages: conversation.conversation_id ? await backend.messages(conversation.conversation_id) : [] };
  }, [child, parent, id]));

  // La direction ne relit pas toutes les 15 secondes : chaque lecture s'inscrit au journal.
  const live = data !== null && data.conversation.role !== 'direction';
  useFocusEffect(useCallback(() => {
    if (!live) return;
    const timer = setInterval(() => void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [live, reload]));

  if (!loaded || (error && !data)) return <View style={styles.padded}><Pending error={error} onRetry={reload} /></View>;
  if (!data) return <View style={styles.padded}><Notice text={s.messages.notFound} /></View>;
  const { conversation: c, messages } = data;
  const asParent = c.role === 'parent';
  const admin = isAdmin(account);

  const send = () => run(async () => {
    const result = await backend.sendMessage(c.child_id, c.parent_id, text.trim());
    setText('');
    setDelayed(result.delayed);
    await reload();
  });
  const act = (message: string, action: string, work: () => Promise<void>) => run(async () => {
    if (!(await confirm(message, action, s.common.cancel))) return;
    await work();
    setSelected(null);
    await reload();
  });

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: asParent ? s.messages.team : c.parent_name }} />
      <ScrollView
        ref={list} style={styles.flex} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
      >
        <T kind="strong" style={{ textAlign: 'center' }}>{s.messages.about(c.child_name)}, {s.groups[c.group_id] ?? ''}</T>
        <T kind="small" style={{ textAlign: 'center' }}>{asParent ? `${s.messages.otherParent} ` : ''}{s.messages.privacy}</T>
        {c.role === 'direction' ? <Notice text={s.messages.direction} /> : null}
        {messages.length === 0 ? <T style={{ textAlign: 'center' }}>{s.messages.empty}</T> : null}
        {messages.map((m, i) => {
          const day = dayKey(new Date(m.created_at));
          const newDay = i === 0 || day !== dayKey(new Date(messages[i - 1]!.created_at));
          return (
            <View key={m.id} style={{ gap: space.s }}>
              {newDay ? <T kind="small" style={{ textAlign: 'center' }}>{formatDay(day, locale)}</T> : null}
              <Bubble
                message={m} ours={m.from_team !== asParent} selected={selected === m.id}
                onPress={() => setSelected(selected === m.id ? null : m.id)}
                onRemove={m.mine || admin ? () => act(s.messages.removeConfirm, s.messages.remove, () => backend.removeMessage(m.id)) : undefined}
                onReport={!m.mine && !m.reported ? () => act(s.messages.reportConfirm, s.messages.report, () => backend.reportMessage(m.id, '')) : undefined}
              />
            </View>
          );
        })}
        {delayed ? <Notice text={s.messages.delayed} /> : null}
        {c.blocked ? <Notice text={asParent ? s.messages.blocked : s.messages.blockedTeam} /> : null}
        {admin && !asParent && c.conversation_id ? (
          <Button
            kind="plain" title={c.blocked ? s.messages.unblock : s.messages.block} busy={busy}
            onPress={() => (c.blocked
              ? run(async () => { await backend.blockConversation(c.conversation_id!, false); await reload(); })
              : act(s.messages.blockConfirm, s.messages.block, () => backend.blockConversation(c.conversation_id!, true)))}
          />
        ) : null}
        {failure || error ? <Notice tone="error" text={failure ?? error!} /> : null}
      </ScrollView>
      {asParent && c.blocked ? null : (
        <View style={[styles.composer, { paddingBottom: insets.bottom + space.s }]}>
          <TextInput
            accessibilityLabel={s.messages.write} placeholder={s.messages.write} placeholderTextColor={colors.soft} value={text} onChangeText={setText}
            multiline maxLength={4000} style={styles.input}
          />
          <Pressable
            accessibilityRole="button" accessibilityLabel={s.messages.send} accessibilityState={{ disabled: busy || !text.trim() }}
            disabled={busy || !text.trim()} onPress={send} style={[styles.send, (busy || !text.trim()) && { opacity: 0.5 }]}
          >
            <Icon name="send" size={20} color={colors.white} />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Bubble({ message: m, ours, selected, onPress, onRemove, onReport }: {
  message: Message; ours: boolean; selected: boolean; onPress: () => void; onRemove?: () => void; onReport?: () => void;
}) {
  const { s, locale } = useI18n();
  const actions = !m.removed && (onRemove || onReport);
  return (
    <View style={{ alignItems: ours ? 'flex-end' : 'flex-start' }}>
      <Pressable
        accessibilityHint={actions ? s.messages.actions : undefined} accessibilityState={{ expanded: selected }} disabled={!actions} onPress={onPress}
        style={[styles.bubble, ours ? styles.ours : styles.theirs]}
      >
        <T kind="small">{m.mine ? s.messages.you : m.author_name}, {formatTime(new Date(m.created_at), locale)}{m.reported ? `, ${s.messages.reported.toLowerCase()}` : ''}</T>
        <T style={m.removed ? { fontStyle: 'italic', color: colors.soft } : null}>{m.removed ? s.messages.removed : m.body}</T>
      </Pressable>
      {selected && actions ? (
        <View style={{ flexDirection: 'row' }}>
          {onRemove ? <Button kind="plain" icon="trash-outline" title={s.messages.remove} onPress={onRemove} /> : null}
          {onReport ? <Button kind="plain" icon="flag-outline" title={s.messages.report} onPress={onReport} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padded: { padding: space.m, width: '100%', maxWidth, alignSelf: 'center' },
  list: { padding: space.m, gap: 12, width: '100%', maxWidth, alignSelf: 'center' },
  bubble: { maxWidth: '86%', borderRadius: radius, paddingHorizontal: 14, paddingVertical: 8, gap: 2 },
  ours: { backgroundColor: '#E5EADB' },
  theirs: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: space.s, paddingHorizontal: space.m, paddingTop: space.s,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line,
  },
  input: {
    flex: 1, minHeight: 48, maxHeight: 140, borderWidth: 1, borderColor: colors.soft, borderRadius: radius, paddingHorizontal: 14, paddingVertical: 11,
    fontFamily: fonts.regular, fontSize: 17, color: colors.night,
  },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.deep, alignItems: 'center', justifyContent: 'center' },
});
