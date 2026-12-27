// Mêmes noms que dans la base (supabase/migrations).
import type { FamilyRow } from '@/lib/familiesCsv';

export type Localized = { fr?: string; en?: string } & Record<string, string | undefined>;
export type Role = 'educator' | 'admin';
export type Relation = 'parent' | 'guardian' | 'authorized_adult';
export type PhotoConsent = 'none' | 'private' | 'public';
export type Audience = 'public' | 'families' | 'group' | 'team';
export type RequestStatus = 'unverified' | 'pending' | 'needs_info' | 'accepted' | 'refused';

export const GROUP_IDS = ['cometes', 'constellations'] as const;
export const RIGHTS = ['see_events', 'see_photos', 'see_messages', 'see_documents'] as const;
export type Rights = Record<(typeof RIGHTS)[number], boolean>;

export type MyChild = Rights & { id: string; first_name: string; last_name: string; group_id: string };

export type Account = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  locale: string;
  reminders: boolean;
  status: 'pending' | 'active' | 'closed';
  roles: Role[];
  groups: string[];
  children: MyChild[];
  request: { status: RequestStatus; note: string; children_names: string; message: string } | null;
};

export type SchoolEvent = {
  id: string;
  series_id: string | null;
  title: Localized;
  description: Localized;
  location: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  audience: Audience;
  group_id: string | null;
  rsvp: boolean;
  urgent: boolean;
  closure: boolean;
  reminder_minutes: number[];
  cancelled_at: string | null;
};
export type EventInput = Omit<SchoolEvent, 'id' | 'cancelled_at'>;

export type EventResponse = { event_id: string; coming: boolean; headcount: number };
export type NamedResponse = EventResponse & { name: string };

export const DOCUMENT_KINDS = ['newsletter', 'rules', 'calendar', 'guide', 'minutes', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export type SchoolDocument = {
  id: string;
  kind: DocumentKind;
  title: Localized;
  /** Lien par langue, par exemple une page Canva. */
  links: Localized;
  /** Chemin du PDF par langue, dans l'espace de fichiers privé. */
  files: Localized;
  audience: Audience;
  group_id: string | null;
  published_on: string;
};
export type DocumentInput = Omit<SchoolDocument, 'id'>;
/** PDF choisi sur l'appareil, à déposer. */
export type PickedFile = { name: string; uri: string; bytes: () => Promise<Uint8Array> };

export type AccountRequest = {
  id: string;
  children_names: string;
  message: string;
  status: RequestStatus;
  admin_note: string;
  created_at: string;
  person: Person;
};
export type Person = { id: string; first_name: string; last_name: string; email: string; phone: string };

export type ChildLink = Rights & {
  id: string;
  relation: Relation;
  parental_authority: boolean;
  ends_on: string | null;
  person: Person;
  restrictions: { reason: string; decided_on: string }[];
};
export type Child = {
  id: string;
  first_name: string;
  last_name: string;
  group_id: string;
  photo_consent: PhotoConsent;
  left_on: string | null;
  links: ChildLink[];
  invited: { email: string; name: string }[];
};
export type ChildInput = Pick<Child, 'first_name' | 'last_name' | 'group_id' | 'photo_consent' | 'left_on'>;
export type AdultInput = { email: string; first_name: string; last_name: string; relation: Relation; parental_authority: boolean };
export type LinkInput = { child_id: string; relation: Relation; parental_authority: boolean };

export type TeamMember = { person: Person; roles: Role[]; groups: string[] };
export type JournalEntry = { id: number; at: string; actor: string | null; action: string; entity: string };
export type ImportReport = { children_created: number; links_created: number; invitations_created: number };
/** `relation` est vide pour un enfant qui n'a encore aucun adulte relié. */
export type ExportRow = Omit<FamilyRow, 'relation'> & { relation: Relation | ''; account: string };

/** « direction » : administrateur hors de l'ambiance de l'enfant. Sa lecture est inscrite au journal (MSG-10). */
export type ConversationRole = 'parent' | 'team' | 'direction';
export type Contact = { child_id: string; child_name: string; group_id: string; parent_id: string; parent_name: string };
/** Un parent a une ligne par enfant, sans `conversation_id` tant qu'aucun message n'est parti. */
export type Conversation = Contact & {
  conversation_id: string | null;
  role: ConversationRole;
  last_at: string | null;
  unread: number;
  blocked: boolean;
};
export type Message = {
  id: number;
  author_name: string;
  from_team: boolean;
  mine: boolean;
  body: string;
  created_at: string;
  removed: boolean;
  reported: boolean;
};
export type Report = {
  id: string;
  message_id: number;
  conversation_id: string;
  body: string;
  author_name: string;
  reason: string;
  created_at: string;
};

export type SignUpForm = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  children_names: string;
  message: string;
  locale: string;
};
