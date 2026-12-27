import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Field, Notice, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useAction } from '@/lib/useLoad';
import { useSession } from '@/session';

export default function ResetPassword() {
  const { s } = useI18n();
  const params = useLocalSearchParams<{ email?: string }>();
  const { refresh } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState(params.email ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const address = email.trim().toLowerCase();
  return (
    <Screen>
      <T>{sent ? s.auth.codeText(address) : s.auth.resetText}</T>
      {sent ? (
        <>
          <Field label={s.auth.code} value={code} onChangeText={setCode} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} />
          <Field label={s.auth.newPassword} help={s.auth.passwordHelp} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        </>
      ) : (
        <Field label={s.auth.email} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      )}
      {error ? <Notice tone="error" text={error} /> : null}
      {sent ? (
        <Button title={s.auth.confirm} busy={busy} disabled={code.trim().length < 6 || password.length < 10} onPress={() => run(async () => {
          await backend.resetPassword(address, code.trim(), password);
          await refresh();
          router.dismissTo('/parents');
        })} />
      ) : (
        <Button title={s.auth.sendCode} busy={busy} disabled={!address} onPress={() => run(async () => { await backend.sendResetCode(address); setSent(true); })} />
      )}
    </Screen>
  );
}
