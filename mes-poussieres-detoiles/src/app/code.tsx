import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Field, Notice, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useAction } from '@/lib/useLoad';
import { useSession } from '@/session';

export default function Code() {
  const { s } = useI18n();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const { refresh } = useSession();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Screen>
      <T>{s.auth.codeText(email)}</T>
      <Field label={s.auth.code} value={code} onChangeText={setCode} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.auth.confirm} busy={busy} disabled={code.trim().length < 6} onPress={() => run(async () => {
        await backend.confirmEmail(email, code.trim());
        await refresh();
        router.dismissTo('/parents');
      })} />
      {resent ? <Notice text={s.auth.resent} /> : (
        <Button kind="plain" title={s.auth.resend} onPress={() => run(async () => { await backend.resendCode(email); setResent(true); })} />
      )}
    </Screen>
  );
}
