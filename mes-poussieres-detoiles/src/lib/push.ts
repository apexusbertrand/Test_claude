import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export type PushState = 'unsupported' | 'undetermined' | 'granted' | 'denied';

export async function pushState(): Promise<PushState> {
  if (Platform.OS === 'web') return 'unsupported';
  return (await Notifications.getPermissionsAsync()).status;
}

/** Demande l'autorisation si `ask`, puis renvoie le jeton du téléphone. */
export async function pushToken(ask: boolean): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'École', importance: AndroidImportance.DEFAULT });
    await Notifications.setNotificationChannelAsync('urgent', { name: 'Urgent', importance: AndroidImportance.MAX });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (ask && status === 'undetermined') ({ status } = await Notifications.requestPermissionsAsync());
  const projectId = Constants.easConfig?.projectId;
  // Pas de projet EAS relié (développement) : pas de jeton.
  if (status !== 'granted' || !projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}
