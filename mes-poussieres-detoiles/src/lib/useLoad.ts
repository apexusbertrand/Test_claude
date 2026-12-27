import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useI18n } from '@/i18n';
import { errorText } from '@/i18n/errors';

/** Charge des données à chaque retour sur l'écran. `load` doit être stable (useCallback). */
export function useLoad<T>(load: () => Promise<T>) {
  const { s } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [loaded, setLoaded] = useState(false);
  const last = useRef(0);

  const reload = useCallback(async () => {
    const run = ++last.current;
    try {
      const result = await load();
      // Une réponse lente ne remplace pas une plus récente.
      if (run !== last.current) return;
      setData(result);
      setFailure(null);
    } catch (e) {
      if (run === last.current) setFailure(e);
    } finally {
      if (run === last.current) setLoaded(true);
    }
  }, [load]);

  useFocusEffect(useCallback(() => {
    void reload();
    const counter = last;
    return () => { counter.current++; };
  }, [reload]));

  return { data, loaded, error: failure ? errorText(failure, s) : null, reload };
}

/** Lance une action une seule fois à la fois, et garde son message d'erreur. */
export function useAction() {
  const { s } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (e) {
      setFailure(e);
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error: failure ? errorText(failure, s) : null, run };
}
