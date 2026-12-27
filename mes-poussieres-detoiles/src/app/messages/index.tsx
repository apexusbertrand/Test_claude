import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Field, List, Notice, Pending, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import type { Conversation } from '@/data/types';
import { useI18n } from '@/i18n';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';
import { isTeam } from '@/lib/visibility';
import { useSession } from '@/session';

export default function Messages() {
  const { s, locale } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const team = isTeam(account);
  const [choosing, setChoosing] = useState(false);
  const { data, error, reload } = useLoad(backend.conversations);
  const open = (c: { child_id: string; parent_id: string }) =>
    router.push({ pathname: '/messages/conversation', params: { child: c.child_id, parent: c.parent_id } });

  const when = (c: Conversation) => {
    if (!c.last_at) return s.messages.empty;
    const at = new Date(c.last_at);
    return dayKey(at) === dayKey(new Date()) ? formatTime(at, locale) : formatDay(dayKey(at), locale, 'date');
  };

  if (choosing) return <ChooseContact onChoose={(c) => { setChoosing(false); open(c); }} onCancel={() => setChoosing(false)} />;
  return (
    <Screen>
      {data === null || error ? <Pending error={error} onRetry={reload} /> : (
        <>
          {team ? <Button icon="create-outline" title={s.messages.newOne} onPress={() => setChoosing(true)} /> : <T kind="small">{s.messages.hours}</T>}
          {data.length === 0 ? <Notice text={team ? s.messages.none : s.messages.noRight} /> : (
            <List>
              {data.map((c) => (
                <Row
                  key={c.child_id + c.parent_id} icon="chatbubble-ellipses-outline"
                  title={c.role === 'parent' ? `${s.messages.team}, ${s.groups[c.group_id] ?? ''}` : c.parent_name}
                  detail={`${s.messages.about(c.child_name)}. ${when(c)}`}
                  badge={c.unread > 0 ? s.messages.unread(c.unread) : undefined} onPress={() => open(c)}
                />
              ))}
            </List>
          )}
        </>
      )}
    </Screen>
  );
}

function ChooseContact({ onChoose, onCancel }: { onChoose: (c: { child_id: string; parent_id: string }) => void; onCancel: () => void }) {
  const { s } = useI18n();
  const [query, setQuery] = useState('');
  const { data, error, reload } = useLoad(backend.contacts);
  const found = (data ?? []).filter((c) => `${c.child_name} ${c.parent_name}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Screen>
      <T kind="heading">{s.messages.chooseContact}</T>
      <Field label={s.admin.search} value={query} onChangeText={setQuery} inputMode="search" autoCorrect={false} />
      {data === null || error ? <Pending error={error} onRetry={reload} /> : (
        <List>{found.map((c) => <Row key={c.child_id + c.parent_id} title={c.parent_name} detail={`${c.child_name}, ${s.groups[c.group_id] ?? ''}`} onPress={() => onChoose(c)} />)}</List>
      )}
      <Button kind="plain" title={s.common.cancel} onPress={onCancel} />
    </Screen>
  );
}
