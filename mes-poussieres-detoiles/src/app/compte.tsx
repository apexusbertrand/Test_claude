import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, Card, Chips, Field, Notice, Screen, T, Toggle, confirm } from '@/components/ui';
import { backend } from '@/data';
import { localeList, useI18n } from '@/i18n';
import { biometricsEnabled, canUseBiometrics, disableBiometrics, enableBiometrics } from '@/lib/biometrics';
import { useAction } from '@/lib/useLoad';
import { useSession } from '@/session';
import { space } from '@/theme';

export default function AccountScreen() {
  const { s, locale, setLocale } = useI18n();
  const { account, refresh, signOut } = useSession();
  const [firstName, setFirstName] = useState(account?.first_name ?? '');
  const [lastName, setLastName] = useState(account?.last_name ?? '');
  const [phone, setPhone] = useState(account?.phone ?? '');
  const [saved, setSaved] = useState(false);
  const [biometrics, setBiometrics] = useState(false);
  const profile = useAction();
  const other = useAction();
  useEffect(() => { biometricsEnabled().then(setBiometrics, () => {}); }, []);
  if (!account) return null;
  const available = canUseBiometrics();

  const save = () => profile.run(async () => {
    await backend.updateProfile({ first_name: firstName.trim(), last_name: lastName.trim(), phone: phone.trim() });
    await refresh();
    setSaved(true);
  });
  const edit = (set: (v: string) => void) => (value: string) => { set(value); setSaved(false); };
  const toggleBiometrics = (on: boolean) => other.run(async () => {
    if (on) setBiometrics(await enableBiometrics(s.lock.prompt));
    else { await disableBiometrics(); setBiometrics(false); }
  });
  const remove = () => other.run(async () => {
    if (!(await confirm(s.account.deleteConfirm, s.account.delete, s.common.cancel))) return;
    await backend.deleteAccount();
    await signOut();
  });

  return (
    <Screen>
      <Card>
        <T kind="heading">{s.account.profile}</T>
        <Field label={s.auth.firstName} value={firstName} onChangeText={edit(setFirstName)} autoComplete="given-name" />
        <Field label={s.auth.lastName} value={lastName} onChangeText={edit(setLastName)} autoComplete="family-name" />
        <Field label={s.auth.phone} value={phone} onChangeText={edit(setPhone)} inputMode="tel" autoComplete="tel" />
        <View><T kind="label">{s.auth.email}</T><T>{account.email}</T><T kind="small">{s.account.emailChange}</T></View>
        {profile.error ? <Notice tone="error" text={profile.error} /> : null}
        {saved ? <Notice text={s.account.saved} /> : <Button title={s.common.save} busy={profile.busy} disabled={!firstName.trim() || !lastName.trim()} onPress={save} />}
      </Card>

      {account.status === 'active' ? (
        <Card>
          <T kind="heading">{s.account.children}</T>
          {account.children.length === 0 ? <T>{s.account.noChild}</T> : account.children.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
              <T kind="strong">{c.first_name} {c.last_name}</T>
              <Badge text={s.groups[c.group_id] ?? c.group_id} />
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Chips label={s.account.language} options={localeList.map((l) => ({ value: l.id, label: l.label }))} value={locale} onChange={setLocale} />
        <Toggle
          label={s.account.reminders} help={s.account.remindersHelp} value={account.reminders} disabled={other.busy}
          onChange={(reminders) => other.run(async () => { await backend.updateProfile({ reminders }); await refresh(); })}
        />
        <Toggle
          label={s.account.biometrics} help={available ? s.account.biometricsHelp : s.account.biometricsMissing} value={biometrics}
          disabled={!available || other.busy} onChange={toggleBiometrics}
        />
      </Card>
      <Card>
        <T kind="heading">{s.account.privacy}</T>
        <T kind="small">{s.account.privacyText}</T>
      </Card>
      {other.error ? <Notice tone="error" text={other.error} /> : null}
      <Button kind="secondary" icon="log-out-outline" title={s.account.signOut} onPress={() => other.run(signOut)} />
      <Button kind="danger" title={s.account.delete} busy={other.busy} onPress={remove} />
    </Screen>
  );
}
