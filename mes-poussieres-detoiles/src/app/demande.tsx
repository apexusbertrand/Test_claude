import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Field, Notice, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { useAction } from '@/lib/useLoad';

const empty = { first_name: '', last_name: '', email: '', phone: '', password: '', children_names: '', message: '' };

export default function AskAccount() {
  const { s, locale } = useI18n();
  const router = useRouter();
  const [form, setForm] = useState(empty);
  const { busy, error, run } = useAction();
  const set = (key: keyof typeof empty) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const ready = form.first_name.trim() && form.last_name.trim() && form.phone.trim() && form.children_names.trim()
    && /^\S+@\S+\.\S+$/.test(form.email.trim()) && form.password.length >= 10;

  const send = () => run(async () => {
    const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, k === 'password' ? v : v.trim()])) as typeof empty;
    const email = trimmed.email.toLowerCase();
    await backend.signUp({ ...trimmed, email, locale });
    router.replace({ pathname: '/code', params: { email } });
  });

  return (
    <Screen>
      <T>{s.auth.askIntro}</T>
      <Notice text={s.auth.oneEach} />
      <Field label={s.auth.firstName} value={form.first_name} onChangeText={set('first_name')} autoComplete="given-name" />
      <Field label={s.auth.lastName} value={form.last_name} onChangeText={set('last_name')} autoComplete="family-name" />
      <Field label={s.auth.phone} value={form.phone} onChangeText={set('phone')} inputMode="tel" autoComplete="tel" />
      <Field label={s.auth.childrenNames} value={form.children_names} onChangeText={set('children_names')} />
      <Field label={`${s.auth.message} (${s.common.optional})`} help={s.auth.messageHelp} value={form.message} onChangeText={set('message')} multiline />
      <Field label={s.auth.email} value={form.email} onChangeText={set('email')} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      <Field label={s.auth.password} help={s.auth.passwordHelp} value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={s.auth.send} busy={busy} disabled={!ready} onPress={send} />
    </Screen>
  );
}
