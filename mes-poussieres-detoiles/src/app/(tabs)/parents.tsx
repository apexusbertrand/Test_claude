import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { RemindersCard } from '@/components/RemindersCard';
import { SignInCard } from '@/components/SignInCard';
import { Badge, Button, Card, Field, List, Notice, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import type { Account } from '@/data/types';
import { useI18n } from '@/i18n';
import { useAction, useLoad } from '@/lib/useLoad';
import { isTeam } from '@/lib/visibility';
import { useSession } from '@/session';
import { space } from '@/theme';

export default function Parents() {
  const { s } = useI18n();
  const { account } = useSession();
  return (
    <Screen top>
      <T kind="title">{s.parents.title}</T>
      {!account ? (
        <>
          <T>{s.parents.intro}</T>
          <SignInCard title={s.home.parentSpace} text={`${s.home.parentSpaceText} ${s.parents.accepted}`} />
        </>
      ) : account.status === 'active' ? <Space account={account} /> : <Waiting account={account} />}
    </Screen>
  );
}

function Space({ account }: { account: Account }) {
  const { s } = useI18n();
  const router = useRouter();
  const team = isTeam(account);
  const { data: conversations } = useLoad(backend.conversations);
  const unread = (conversations ?? []).reduce((n, c) => n + c.unread, 0);
  return (
    <>
      {account.children.length > 0 ? (
        <Card>
          {account.children.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
              <T kind="strong">{c.first_name}</T>
              <Badge text={s.groups[c.group_id] ?? c.group_id} />
            </View>
          ))}
        </Card>
      ) : null}
      <RemindersCard />
      <List>
        <Row icon="calendar-outline" title={s.parents.agenda} detail={s.parents.agendaHelp} onPress={() => router.push('/agenda')} />
        <Row
          icon="chatbubbles-outline" title={s.parents.messages} detail={team ? s.parents.messagesTeam : s.parents.messagesHelp}
          badge={unread > 0 ? s.messages.unread(unread) : undefined} onPress={() => router.push('/messages')}
        />
        <Row icon="folder-open-outline" title={s.parents.documents} detail={s.parents.documentsHelp} onPress={() => router.push('/documents')} />
        <Row icon="footsteps-outline" title={s.pages.adaptation.title} detail={s.parents.adaptationHelp} onPress={() => router.push('/page/adaptation')} />
        <Row icon="person-outline" title={s.account.title} detail={s.parents.accountHelp} onPress={() => router.push('/compte')} />
      </List>
    </>
  );
}

/** Compte pas encore accepté : état de la demande, et réponse à l'école si elle a une question. */
function Waiting({ account }: { account: Account }) {
  const { s } = useI18n();
  const { refresh, signOut } = useSession();
  const router = useRouter();
  const request = account.request;
  const [children, setChildren] = useState(request?.children_names ?? '');
  const [message, setMessage] = useState('');
  const { busy, error, run } = useAction();
  const status = request?.status ?? 'pending';
  const title = { unverified: s.status.unverifiedTitle, needs_info: s.status.needsInfoTitle, refused: s.status.refusedTitle }[status as string] ?? s.status.pendingTitle;
  return (
    <>
      <Card>
        <T kind="heading">{title}</T>
        {status === 'pending' ? <T>{s.status.pending}</T> : null}
        {request?.note ? <Notice text={request.note} /> : null}
        {status === 'needs_info' ? (
          <>
            <Field label={s.auth.childrenNames} value={children} onChangeText={setChildren} />
            <Field label={s.auth.message} value={message} onChangeText={setMessage} multiline />
          </>
        ) : null}
        {error ? <Notice tone="error" text={error} /> : null}
        {status === 'needs_info' ? (
          <Button
            title={s.status.answer} busy={busy} disabled={!children.trim() || !message.trim()}
            onPress={() => run(async () => { await backend.completeRequest(children.trim(), message.trim()); await refresh(); })}
          />
        ) : <Button title={s.status.refresh} icon="refresh" busy={busy} onPress={() => run(refresh)} />}
      </Card>
      <List>
        <Row icon="person-outline" title={s.account.title} onPress={() => router.push('/compte')} />
        <Row icon="log-out-outline" title={s.account.signOut} onPress={() => run(signOut)} />
      </List>
    </>
  );
}
