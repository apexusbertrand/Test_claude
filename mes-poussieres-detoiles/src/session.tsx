import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { backend } from '@/data';
import type { Account } from '@/data/types';
import { useI18n } from '@/i18n';
import { biometricsEnabled, disableBiometrics, unlock } from '@/lib/biometrics';
import { pushToken } from '@/lib/push';

/** Au-delà de cette absence, on redemande l'empreinte ou le visage (SEC-02). */
const LOCK_AFTER_MS = 5 * 60 * 1000;

type Session = {
  ready: boolean;
  account: Account | null;
  /** « changed » : la biométrie du téléphone a changé, seul le mot de passe ouvre (SEC-04). */
  lock: 'open' | 'locked' | 'changed';
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  tryUnlock: () => Promise<void>;
};

const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { s, locale } = useI18n();
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [lock, setLock] = useState<Session['lock']>('open');
  const leftAt = useRef<number | null>(null);

  const refresh = useCallback(async () => setAccount(await backend.account()), []);

  useEffect(() => {
    (async () => {
      try {
        if (await biometricsEnabled()) setLock('locked');
        await refresh();
      } catch {
        // Sans réseau, les pages publiques restent accessibles.
      } finally {
        setReady(true);
      }
    })();
  }, [refresh]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state === 'background') leftAt.current ??= Date.now();
      if (state !== 'active' || leftAt.current === null) return;
      const away = Date.now() - leftAt.current;
      leftAt.current = null;
      if (away > LOCK_AFTER_MS && (await biometricsEnabled())) setLock((l) => (l === 'open' ? 'locked' : l));
      refresh().catch(() => {});
    });
    return () => subscription.remove();
  }, [refresh]);

  const activeId = account?.status === 'active' ? account.id : null;
  useEffect(() => {
    if (!activeId || backend.demo || Platform.OS === 'web') return;
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    pushToken(false).then((token) => (token ? backend.registerPushToken(token, platform) : undefined)).catch(() => {});
  }, [activeId]);

  // Les notifications et les mails partent dans la langue choisie dans l'application.
  useEffect(() => {
    if (account && account.locale !== locale) backend.updateProfile({ locale }).then(refresh).catch(() => {});
  }, [account, locale, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    await backend.signIn(email.trim().toLowerCase(), password);
    if (lock === 'changed') await disableBiometrics();
    await refresh();
    setLock('open');
  }, [lock, refresh]);

  const signOut = useCallback(async () => {
    const token = await pushToken(false).catch(() => null);
    await backend.signOut(token);
    await disableBiometrics();
    setAccount(null);
    setLock('open');
  }, []);

  const tryUnlock = useCallback(async () => {
    const result = await unlock(s.lock.prompt);
    if (result === 'ok') setLock('open');
    if (result === 'changed') setLock('changed');
  }, [s]);

  const value = useMemo(
    () => ({ ready, account, lock: account ? lock : 'open' as const, refresh, signIn, signOut, tryUnlock }),
    [ready, account, lock, refresh, signIn, signOut, tryUnlock],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession(): Session {
  const value = useContext(Context);
  if (!value) throw new Error('SessionProvider manquant');
  return value;
}
