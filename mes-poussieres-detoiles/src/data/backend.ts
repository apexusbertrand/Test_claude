import type {
  Account, AccountRequest, AdultInput, Child, ChildInput, Contact, Conversation, DocumentInput, EventInput, EventResponse, ExportRow, ImportReport,
  JournalEntry, LinkInput, Message, NamedResponse, PickedFile, Report, Rights, SchoolDocument, SchoolEvent, SignUpForm, TeamMember,
} from './types';
import type { FamilyRow } from '@/lib/familiesCsv';

/** Codes d'erreur traduits par `errorText`. Les codes de la base passent tels quels. */
export class AppError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export interface Backend {
  readonly demo: boolean;

  signIn(email: string, password: string): Promise<void>;
  signOut(pushToken: string | null): Promise<void>;
  signUp(form: SignUpForm): Promise<void>;
  confirmEmail(email: string, code: string): Promise<void>;
  resendCode(email: string): Promise<void>;
  sendResetCode(email: string): Promise<void>;
  resetPassword(email: string, code: string, password: string): Promise<void>;

  account(): Promise<Account | null>;
  updateProfile(patch: Partial<Pick<Account, 'first_name' | 'last_name' | 'phone' | 'locale' | 'reminders'>>): Promise<void>;
  completeRequest(children: string, message: string): Promise<void>;
  deleteAccount(): Promise<void>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>;

  /** Événements qui se terminent après `from`, dans l'ordre. */
  events(from: Date): Promise<SchoolEvent[]>;
  event(id: string): Promise<SchoolEvent | null>;
  createEvents(rows: EventInput[]): Promise<void>;
  updateEvent(id: string, input: EventInput): Promise<void>;
  cancelEvent(event: SchoolEvent, following: boolean): Promise<void>;
  myResponse(eventId: string): Promise<EventResponse | null>;
  respond(response: EventResponse): Promise<void>;
  responses(eventId: string): Promise<NamedResponse[]>;

  /** Du plus récent au plus ancien. */
  documents(): Promise<SchoolDocument[]>;
  /** Crée le document, ou le modifie si `id` est fourni. Les PDF choisis remplacent ceux de la même langue. */
  saveDocument(input: DocumentInput, picked: Record<string, PickedFile>, id?: string): Promise<void>;
  deleteDocument(document: SchoolDocument): Promise<void>;
  /** Adresse à ouvrir pour un PDF. Elle expire au bout de quelques minutes. */
  fileUrl(path: string): Promise<string>;

  conversations(): Promise<Conversation[]>;
  /** Lire une conversation la marque comme lue, ou inscrit la lecture au journal pour la direction. */
  messages(conversationId: string): Promise<Message[]>;
  /** `delayed` : l'équipe est hors horaires, elle sera prévenue à la reprise (MSG-07). */
  sendMessage(childId: string, parentId: string, body: string): Promise<{ conversation_id: string; delayed: boolean }>;
  removeMessage(id: number): Promise<void>;
  reportMessage(id: number, reason: string): Promise<void>;
  /** Adultes à qui l'équipe peut écrire. */
  contacts(): Promise<Contact[]>;
  reports(): Promise<Report[]>;
  closeReport(id: string): Promise<void>;
  blockConversation(id: string, blocked: boolean): Promise<void>;

  requests(): Promise<AccountRequest[]>;
  acceptRequest(id: string, links: LinkInput[]): Promise<void>;
  answerRequest(id: string, status: 'refused' | 'needs_info', note: string): Promise<void>;
  children(): Promise<Child[]>;
  addChild(input: ChildInput): Promise<void>;
  updateChild(id: string, input: ChildInput): Promise<void>;
  setLinkRights(linkId: string, rights: Rights, reason: string): Promise<void>;
  endLink(linkId: string): Promise<void>;
  /** « linked » si la personne a un compte vérifié, sinon elle est invitée. */
  linkAdult(childId: string, adult: AdultInput): Promise<'linked' | 'invited'>;
  team(): Promise<TeamMember[]>;
  setTeamMember(email: string, roles: { educator: boolean; admin: boolean }, groups: string[]): Promise<void>;
  importFamilies(rows: FamilyRow[]): Promise<ImportReport>;
  exportFamilies(): Promise<ExportRow[]>;
  journal(): Promise<JournalEntry[]>;
}
