import * as SecureStore from 'expo-secure-store';

// iOS refuse parfois les valeurs de plus de 2048 octets, et une session Supabase
// peut dépasser. On la découpe donc en morceaux dans le trousseau.
const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const safe = (key: string) => key.replace(/[^\w.-]/g, '_');

async function chunkCount(key: string): Promise<number> {
  return Number((await SecureStore.getItemAsync(`${safe(key)}.n`, options)) ?? 0);
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await chunkCount(key);
    if (count === 0) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${safe(key)}.${i}`, options)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    const before = await chunkCount(key);
    // Le JSON d'une session est en ASCII, sauf un prénom accentué : on l'encode pour compter juste.
    const text = value.replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const count = Math.max(1, Math.ceil(text.length / CHUNK));
    for (let i = 0; i < count; i++) {
      await SecureStore.setItemAsync(`${safe(key)}.${i}`, text.slice(i * CHUNK, (i + 1) * CHUNK), options);
    }
    await SecureStore.setItemAsync(`${safe(key)}.n`, String(count), options);
    for (let i = count; i < before; i++) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`, options);
  },
  async removeItem(key: string): Promise<void> {
    const count = await chunkCount(key);
    await SecureStore.deleteItemAsync(`${safe(key)}.n`, options);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`, options);
  },
};
