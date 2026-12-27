// Copie côté application des règles de la base, pour le mode démonstration
// et le filtre par enfant. La base reste seule juge des droits (SEC-07).
import type { Account, SchoolEvent } from '../data/types.ts';

type Viewer = Pick<Account, 'status' | 'roles' | 'groups' | 'children'> | null;

export const isAdmin = (a: Viewer) => a?.status === 'active' && a.roles.includes('admin');
export const isTeam = (a: Viewer) => a?.status === 'active' && a.roles.length > 0;

export function canSeeEvent(a: Viewer, e: Pick<SchoolEvent, 'audience' | 'group_id'>): boolean {
  if (e.audience === 'public') return true;
  if (a?.status !== 'active') return false;
  const child = a.children.some((c) => c.see_events && (e.audience !== 'group' || c.group_id === e.group_id));
  if (e.audience === 'team') return isTeam(a);
  if (e.audience === 'families') return isTeam(a) || child;
  return isAdmin(a) || (isTeam(a) && a.groups.includes(e.group_id!)) || child;
}

export function canManageEvent(a: Viewer, e: Pick<SchoolEvent, 'audience' | 'group_id'>): boolean {
  return isAdmin(a) || (isTeam(a) && e.audience === 'group' && a!.groups.includes(e.group_id!));
}

export const canCreateEvent = (a: Viewer) => isAdmin(a) || (isTeam(a) && a!.groups.length > 0);

/** Vrai si l'événement concerne cet enfant (filtre CAL-03). */
export const concerns = (e: Pick<SchoolEvent, 'audience' | 'group_id'>, groupId: string) =>
  e.audience !== 'group' || e.group_id === groupId;
