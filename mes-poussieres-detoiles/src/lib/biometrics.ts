// Verrou par empreinte ou visage (SEC-01, SEC-04).
// La clé « unlock » est protégée par le système : la lire demande la biométrie,
// et elle devient illisible si les empreintes ou le visage du téléphone changent.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const FLAG = 'mpe.biometrics';
const KEY = 'mpe.unlock';

export function canUseBiometrics(): boolean {
  return Platform.OS !== 'web' && SecureStore.canUseBiometricAuthentication();
}

export async function biometricsEnabled(): Promise<boolean> {
  return Platform.OS !== 'web' && (await SecureStore.getItemAsync(FLAG)) === '1';
}

export async function enableBiometrics(prompt: string): Promise<boolean> {
  try {
    const options = { requireAuthentication: true, authenticationPrompt: prompt, keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
    await SecureStore.setItemAsync(KEY, 'ok', options);
    // iOS ne demande rien à l'écriture : on relit pour que la personne confirme tout de suite.
    if ((await SecureStore.getItemAsync(KEY, options)) !== 'ok') return false;
    await SecureStore.setItemAsync(FLAG, '1');
    return true;
  } catch {
    return false;
  }
}

export async function disableBiometrics(): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(FLAG);
  await SecureStore.deleteItemAsync(KEY);
}

/** « changed » : la biométrie du téléphone a changé, il faut le mot de passe. */
export async function unlock(prompt: string): Promise<'ok' | 'failed' | 'changed'> {
  try {
    const value = await SecureStore.getItemAsync(KEY, { requireAuthentication: true, authenticationPrompt: prompt });
    return value === 'ok' ? 'ok' : 'changed';
  } catch {
    return 'failed';
  }
}
