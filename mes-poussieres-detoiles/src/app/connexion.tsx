import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Field, List, Notice, Row, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { AppError } from '@/data/backend';
import { demoUsers } from '@/data/demo';
import { useI18n } from '@/i18n';
import { useAction } from '@/lib/useLoad';
import { useSession } from '@/session';

export default function SignIn() {
  const { s, locale } = useI18n();
  const { signIn } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();

  const enter = (address: string, secret: string) => run(async () => {
    try {
      await signIn(address, secret);
    } catch (e) {
      if (e instanceof AppError && e.code === 'email_not_confirmed') {
        router.push({ pathname: '/code', params: { email: address.trim().toLowerCase() } });
        return;
      }
      throw e;
    }
    router.dismissTo('/parents');
  });

  return (
    <Screen>
      {backend.demo ? (
        <Card>
          <T kind="heading">{s.auth.demoTitle}</T>
          <T kind="small">{s.auth.demoText}</T>
          <List>{demoUsers.map((u) => <Row key={u.email} title={u.label[locale]} onPress={() => enter(u.email, '')} />)}</List>
        </Card>
      ) : null}
      <Field label={s.auth.email} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
      <Field label={s.auth.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.auth.signIn} busy={busy} disabled={!email.trim() || !password} onPress={() => enter(email, password)} />
      <Button kind="plain" title={s.auth.forgot} onPress={() => router.push({ pathname: '/mot-de-passe', params: { email: email.trim() } })} />
      <Button kind="plain" title={s.auth.noAccount} onPress={() => router.push('/demande')} />
    </Screen>
  );
}
