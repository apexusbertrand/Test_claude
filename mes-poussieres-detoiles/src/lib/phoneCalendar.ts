import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';

import type { SchoolEvent } from '@/data/types';

export const canAddToPhone = Platform.OS !== 'web';

/** Ouvre la fiche du calendrier du téléphone, déjà remplie (CAL-09). */
export async function addToPhone(event: SchoolEvent, title: string, notes: string): Promise<'saved' | 'canceled' | 'refused'> {
  const permission = await Calendar.requestCalendarPermissions(true);
  if (!permission.granted) return 'refused';
  const result = await Calendar.getDefaultCalendarSync().addEventWithForm({
    title, notes, location: event.location, allDay: event.all_day,
    startDate: new Date(event.starts_at), endDate: new Date(event.ends_at),
  });
  // Android répond toujours « done », sans dire si la personne a enregistré.
  return result.action === 'saved' ? 'saved' : 'canceled';
}
