import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import logo from '../../assets/logo.png';
import { useI18n } from '@/i18n';
import { useAction } from '@/lib/useLoad';
import { useSession } from '@/session';
import { colors, maxWidth, space } from '@/theme';
import { Button, Field, Notice, T } from './ui';

/** Recouvre toute l'application tant que l'empreinte, le visage ou le mot de passe ne l'a pas ouverte. */
export function LockScreen() {
  const { s } = useI18n();
  const { account, lock, signIn, signOut, tryUnlock } = useSession();
  const [password, setPassword] = useState('');
  const [typing, setTyping] = useState(false);
  const { busy, error, run } = useAction();
  const withPassword = typing || lock === 'changed';

  useEffect(() => { if (lock === 'locked') void tryUnlock(); }, [lock, tryUnlock]);

  return (
    <View style={styles.cover} accessibilityViewIsModal>
      <Image source={logo} style={styles.logo} resizeMode="contain" accessible={false} />
      <T kind="heading" style={{ textAlign: 'center' }}>{s.lock.title}</T>
      {lock === 'changed' ? <Notice text={s.lock.changed} /> : null}
      {withPassword ? (
        <>
          <Field label={s.auth.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" error={error} />
          <Button title={s.auth.signIn} busy={busy} disabled={!password} onPress={() => run(() => signIn(account?.email ?? '', password))} />
        </>
      ) : (
        <>
          <Button title={s.lock.unlock} icon="finger-print-outline" onPress={() => void tryUnlock()} />
          <Button kind="plain" title={s.lock.usePassword} onPress={() => setTyping(true)} />
        </>
      )}
      <Button kind="plain" title={s.lock.signOut} onPress={() => run(signOut)} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.cream, justifyContent: 'center', padding: space.l, gap: space.m, width: '100%', maxWidth, alignSelf: 'center' },
  logo: { height: 150, width: '100%' },
});
