import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { PickedFile } from '@/data/types';

/** Ouvre le sélecteur de fichiers. Renvoie null si la personne annule. */
export async function pickFile(types: string[]): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return {
    name: asset.name,
    uri: asset.uri,
    bytes: async () => (asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : new File(asset.uri).bytes()),
  };
}

/** Propose d'enregistrer ou de partager un fichier CSV, sans en garder de copie dans l'application. */
export async function shareCsv(name: string, text: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const file = new File(Paths.cache, name);
  try {
    file.create({ overwrite: true });
    file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
  } finally {
    if (file.exists) file.delete();
  }
}
