// Mode démonstration : données fictives en mémoire, perdues à la fermeture.
// Il sert à montrer et à tester les écrans sans base de données.
import { addDays, dayKey, fromParis, teamIsAvailable } from '@/lib/dates';
import { canSeeEvent, isAdmin } from '@/lib/visibility';
import { AppError, type Backend } from './backend';
import type {
  Account, AccountRequest, Child, ChildLink, Contact, Conversation, ConversationRole, EventInput, EventResponse, JournalEntry, Message,
  MyChild, Person, Relation, Report, RequestStatus, Rights, Role, SchoolDocument, SchoolEvent,
} from './types';

type User = Person & {
  locale: string; reminders: boolean; status: Account['status']; roles: Role[]; groups: string[];
  request: (NonNullable<Account['request']> & { id: string; created_at: string }) | null;
};

const allRights: Rights = { see_events: true, see_photos: true, see_messages: true, see_documents: true };
const today = dayKey(new Date());
/** Premier jour d'école à partir d'aujourd'hui + n (ni mercredi, ni week-end). */
const schoolDay = (n: number) => {
  let day = addDays(today, n);
  while ([0, 3, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) day = addDays(day, 1);
  return day;
};
let counter = 0;
const newId = () => `demo-${++counter}`;

export const demoUsers = [
  { email: 'claire@demo.test', label: { fr: 'Claire, maman de Léa', en: 'Claire, Léa’s mum' } },
  { email: 'marc@demo.test', label: { fr: 'Marc, papa de Léa et Tom', en: 'Marc, Léa and Tom’s dad' } },
  { email: 'sophie@demo.test', label: { fr: 'Sophie, éducatrice des Comètes', en: 'Sophie, Comètes educator' } },
  { email: 'camille@demo.test', label: { fr: 'Camille, administration', en: 'Camille, administrator' } },
  { email: 'ines@demo.test', label: { fr: 'Inès, demande en attente', en: 'Inès, request pending' } },
];

function user(first: string, last: string, extra: Partial<User> = {}): User {
  const plain = first.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
  return {
    id: `u-${plain}`, first_name: first, last_name: last, email: `${plain}@demo.test`, phone: '06 00 00 00 00',
    locale: 'fr', reminders: true, status: 'active', roles: [], groups: [], request: null, ...extra,
  };
}
const request = (children_names: string, message = '', status: RequestStatus = 'pending') =>
  ({ id: newId(), created_at: new Date().toISOString(), children_names, message, status, note: '' });

const users: User[] = [
  user('Claire', 'Martin'), user('Marc', 'Petit'), user('Julie', 'Bernard'), user('Paul', 'Bernard'),
  user('Sophie', 'Durand', { roles: ['educator'], groups: ['cometes'] }),
  user('Camille', 'Roux', { roles: ['admin', 'educator'], groups: ['constellations'] }),
  user('Inès', 'Moreau', { status: 'pending', request: request('Jules Moreau', 'Jules entre chez les Comètes en janvier.') }),
];

const child = (id: string, first_name: string, last_name: string, group_id: string, photo_consent: Child['photo_consent'] = 'private') =>
  ({ id, first_name, last_name, group_id, photo_consent, left_on: null as string | null });
const children = [
  child('c-lea', 'Léa', 'Petit', 'cometes'), child('c-tom', 'Tom', 'Petit', 'constellations', 'public'),
  child('c-hugo', 'Hugo', 'Bernard', 'constellations', 'none'), child('c-jules', 'Jules', 'Moreau', 'cometes', 'none'),
];

type Link = Omit<ChildLink, 'person'> & { child_id: string; user_id: string };
const link = (child_id: string, user_id: string, relation: Relation = 'parent', parental_authority = true): Link =>
  ({ id: newId(), child_id, user_id, relation, parental_authority, ...allRights, ends_on: null, restrictions: [] });
let links: Link[] = [
  link('c-lea', 'u-claire'), link('c-lea', 'u-marc'), link('c-tom', 'u-marc'), link('c-hugo', 'u-julie'), link('c-hugo', 'u-paul'),
];
const invitations: { email: string; name: string; child_id: string }[] = [];

function event(fr: string, en: string | null, day: string, from: string, to: string, extra: Partial<SchoolEvent> = {}, lastDay = day): SchoolEvent {
  return {
    id: newId(), series_id: null, title: en ? { fr, en } : { fr }, description: {}, location: '',
    starts_at: fromParis(day, from).toISOString(), ends_at: fromParis(lastDay, to).toISOString(), all_day: false,
    audience: 'families', group_id: null, rsvp: false, urgent: false, closure: false, reminder_minutes: [10080, 1440], cancelled_at: null, ...extra,
  };
}
const school = '2738 route de Coupeau, 74310 Les Houches';
const events: SchoolEvent[] = [
  event('Sortie raquettes des Comètes', 'Comètes snowshoe walk', schoolDay(3), '09:30', '11:30',
    { audience: 'group', group_id: 'cometes', location: 'Forêt de Coupeau', description: { fr: 'Prévoir une tenue de neige et des gants de rechange.', en: 'Bring snow clothes and spare gloves.' } }),
  event('Atelier cuisine du monde', null, schoolDay(5), '14:00', '15:30', { audience: 'group', group_id: 'constellations' }),
  event('Soirée des parents', 'Parents’ evening', schoolDay(9), '18:00', '19:30',
    { rsvp: true, location: school, description: { fr: 'Présentation du trimestre dans les deux ambiances, puis buffet partagé.', en: 'Term overview in both classes, then a shared buffet.' } }),
  event('Porte ouverte', 'Open day', addDays(schoolDay(16), 1), '10:00', '12:30',
    { audience: 'public', location: school, description: { fr: 'Visite des deux ambiances et rencontre avec l’équipe.', en: 'Visit both classes and meet the team.' } }),
  event('Réunion d’équipe', 'Team meeting', schoolDay(4), '16:30', '18:00', { audience: 'team' }),
  event('Fête de l’hiver', 'Winter fair', schoolDay(-20), '15:00', '17:00',
    { audience: 'public', location: school, description: { fr: 'Chants, goûter et vente de créations des enfants.', en: 'Songs, snacks and a sale of the children’s creations.' } }),
  event('Matinée jardin avec les familles', 'Garden morning with families', schoolDay(-48), '09:00', '12:00', { location: school }),
  event('Vacances', 'School holidays', addDays(today, 30), '00:00', '23:59', { all_day: true, closure: true }, addDays(today, 43)),
];
const responses: (EventResponse & { user_id: string })[] = [
  { event_id: events[2]!.id, user_id: 'u-julie', coming: true, headcount: 2 },
  { event_id: events[2]!.id, user_id: 'u-paul', coming: false, headcount: 0 },
];

const website = 'https://www.lespoussieresdetoiles.fr';
const document = (kind: SchoolDocument['kind'], fr: string, en: string | null, days: number, extra: Partial<SchoolDocument> = {}): SchoolDocument => ({
  id: newId(), kind, title: en ? { fr, en } : { fr }, links: { fr: website }, files: {}, audience: 'families', group_id: null,
  published_on: addDays(today, -days), ...extra,
});
let documents: SchoolDocument[] = [
  document('newsletter', 'La Voie Lactée, numéro d’automne', 'La Voie Lactée, autumn issue', 12, { links: { fr: website, en: website } }),
  document('newsletter', 'Bulletin de rentrée', null, 80),
  document('rules', 'Règlement intérieur', 'School rules', 110),
  document('calendar', 'Calendrier scolaire', 'School calendar', 115),
  document('other', 'Liste de matériel des Comètes', null, 116, { audience: 'group', group_id: 'cometes' }),
];

type StoredMessage = Omit<Message, 'mine' | 'reported' | 'author_name'> & { conversation_id: string; author_id: string };
type StoredConversation = { id: string; child_id: string; parent_id: string; blocked: boolean; read: Record<string, number> };
const conversations: StoredConversation[] = [{ id: 'conv-lea-claire', child_id: 'c-lea', parent_id: 'u-claire', blocked: false, read: { 'u-claire': 2 } }];
const messages: StoredMessage[] = [
  { id: 1, author_id: 'u-claire', from_team: false, body: 'Bonjour, Léa a oublié ses gants hier. Est-ce que vous les avez retrouvés ?' },
  { id: 2, author_id: 'u-sophie', from_team: true, body: 'Oui, ils sont dans son casier.' },
  { id: 3, author_id: 'u-sophie', from_team: true, body: 'Pensez aussi à une paire de rechange pour la sortie raquettes.' },
].map((m, i) => ({ ...m, conversation_id: 'conv-lea-claire', created_at: fromParis(schoolDay(-6), `1${i}:20`).toISOString(), removed: false }));
let reports: (Report & { by: string })[] = [];

const journal: JournalEntry[] = [];
let current: User | null = null;

const pause = () => new Promise((resolve) => setTimeout(resolve, 120));
const active = (l: Link) => (!l.ends_on || l.ends_on > today) && !children.find((c) => c.id === l.child_id)?.left_on;
const person = ({ id, first_name, last_name, email, phone }: User): Person => ({ id, first_name, last_name, email, phone });
const find = (email: string) => users.find((u) => u.email === email.trim().toLowerCase());
const log = (action: string, entity: string) =>
  journal.unshift({ id: journal.length + 1, at: new Date().toISOString(), actor: current ? `${current.first_name} ${current.last_name}` : null, action, entity });

function me(): User {
  if (!current) throw new AppError('admin_required');
  return current;
}
function admin(): User {
  if (!isAdmin(toAccount(me()))) throw new AppError('admin_required');
  return me();
}
function toAccount(u: User): Account {
  const mine = links.filter((l) => l.user_id === u.id && active(l)).map((l): MyChild => {
    const c = children.find((k) => k.id === l.child_id)!;
    const { see_events, see_photos, see_messages, see_documents } = l;
    return { id: c.id, first_name: c.first_name, last_name: c.last_name, group_id: c.group_id, see_events, see_photos, see_messages, see_documents };
  });
  return { ...person(u), locale: u.locale, reminders: u.reminders, status: u.status, roles: u.roles, groups: u.groups, request: u.request, children: u.status === 'active' ? mine : [] };
}
const viewer = () => (current ? toAccount(current) : null);

const canWrite = (parentId: string, childId: string) =>
  links.some((l) => l.user_id === parentId && l.child_id === childId && l.see_messages && active(l));
function contact(childId: string, parentId: string): Contact {
  const c = children.find((k) => k.id === childId)!;
  const u = users.find((x) => x.id === parentId)!;
  return { child_id: c.id, child_name: `${c.first_name} ${c.last_name}`, group_id: c.group_id, parent_id: u.id, parent_name: `${u.first_name} ${u.last_name}` };
}
function roleFor(childId: string, parentId: string): ConversationRole | null {
  const u = me();
  if (u.id === parentId) return canWrite(parentId, childId) ? 'parent' : null;
  if (u.roles.length > 0 && u.groups.includes(children.find((c) => c.id === childId)!.group_id)) return 'team';
  return u.roles.includes('admin') ? 'direction' : null;
}

export function createDemoBackend(): Backend {
  return {
    demo: true,
    async signIn(email) {
      await pause();
      const found = find(email);
      if (!found) throw new AppError('invalid_credentials');
      current = found;
    },
    async signOut() { current = null; },
    async signUp(form) {
      if (find(form.email)) return;
      const created = user(form.first_name, form.last_name, {
        id: newId(), email: form.email.trim().toLowerCase(), phone: form.phone, locale: form.locale, status: 'pending',
        request: request(form.children_names, form.message, 'unverified'),
      });
      users.push(created);
    },
    async confirmEmail(email) {
      current = find(email) ?? null;
      if (current?.request?.status === 'unverified') current.request.status = 'pending';
    },
    async resendCode() {},
    async sendResetCode() {},
    async resetPassword(email) { await this.confirmEmail(email, ''); },

    async account() { return viewer(); },
    async updateProfile(patch) { Object.assign(me(), patch); },
    async completeRequest(children_names, message) { Object.assign(me().request!, { children_names, message, status: 'pending' }); },
    async deleteAccount() {
      if (me().roles.includes('admin') && users.filter((u) => u.roles.includes('admin')).length === 1) throw new AppError('last_admin');
      links = links.filter((l) => l.user_id !== me().id);
      users.splice(users.indexOf(me()), 1);
      current = null;
    },
    async registerPushToken() {},

    async events(from) {
      await pause();
      return events.filter((e) => new Date(e.ends_at) >= from && canSeeEvent(viewer(), e))
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((e) => ({ ...e }));
    },
    async event(id) { return events.find((e) => e.id === id && canSeeEvent(viewer(), e)) ?? null; },
    async createEvents(rows: EventInput[]) { events.push(...rows.map((r) => ({ ...r, id: newId(), cancelled_at: null }))); },
    async updateEvent(id, input) { Object.assign(events.find((e) => e.id === id)!, input); },
    async cancelEvent(target, following) {
      for (const e of events) {
        const same = following && target.series_id ? e.series_id === target.series_id && e.starts_at >= target.starts_at : e.id === target.id;
        if (same) e.cancelled_at ??= new Date().toISOString();
      }
    },
    async myResponse(eventId) { return responses.find((r) => r.event_id === eventId && r.user_id === current?.id) ?? null; },
    async respond(response) {
      const index = responses.findIndex((r) => r.event_id === response.event_id && r.user_id === me().id);
      if (index >= 0) responses.splice(index, 1);
      responses.push({ ...response, user_id: me().id });
    },
    async responses(eventId) {
      return responses.filter((r) => r.event_id === eventId).map((r) => {
        const u = users.find((x) => x.id === r.user_id);
        return { event_id: eventId, coming: r.coming, headcount: r.headcount, name: u ? `${u.first_name} ${u.last_name}` : '' };
      });
    },

    async documents() {
      await pause();
      const account = viewer();
      const reader = account && { ...account, children: account.children.map((c) => ({ ...c, see_events: c.see_documents })) };
      return documents.filter((d) => canSeeEvent(reader, d)).sort((a, b) => b.published_on.localeCompare(a.published_on));
    },
    async saveDocument(input, picked, id) {
      const files = { ...input.files, ...Object.fromEntries(Object.entries(picked).map(([locale, f]) => [locale, f.uri])) };
      if (id) Object.assign(documents.find((d) => d.id === id)!, input, { files });
      else documents.push({ ...input, files, id: newId() });
    },
    async deleteDocument(target) { documents = documents.filter((d) => d.id !== target.id); },
    async fileUrl(path) { return path; },

    async conversations() {
      await pause();
      const mine = links.filter((l) => l.user_id === me().id).map((l) => ({ child_id: l.child_id, parent_id: l.user_id }));
      const pairs = [...mine, ...conversations.filter((c) => c.parent_id !== me().id)];
      return pairs.flatMap((pair): Conversation[] => {
        const role = roleFor(pair.child_id, pair.parent_id);
        if (!role) return [];
        const conv = conversations.find((c) => c.child_id === pair.child_id && c.parent_id === pair.parent_id);
        const inside = messages.filter((m) => m.conversation_id === conv?.id);
        const unread = role === 'direction' ? 0
          : inside.filter((m) => !m.removed && m.from_team === (role === 'parent') && m.id > (conv?.read[me().id] ?? 0)).length;
        return [{
          ...contact(pair.child_id, pair.parent_id), conversation_id: conv?.id ?? null, role,
          last_at: inside.at(-1)?.created_at ?? null, unread, blocked: conv?.blocked ?? false,
        }];
      }).sort((a, b) => (b.last_at ?? '').localeCompare(a.last_at ?? '') || a.child_name.localeCompare(b.child_name));
    },
    async messages(id) {
      const conv = conversations.find((c) => c.id === id);
      const role = conv ? roleFor(conv.child_id, conv.parent_id) : null;
      if (!conv || !role) throw new AppError('conversation_not_found');
      const inside = messages.filter((m) => m.conversation_id === id);
      if (role === 'direction') log('read', 'conversations');
      else conv.read[me().id] = inside.at(-1)?.id ?? 0;
      return inside.map(({ author_id, conversation_id: _, ...m }): Message => ({
        ...m, body: m.removed ? '' : m.body, mine: author_id === me().id,
        author_name: users.find((u) => u.id === author_id)?.first_name ?? '',
        reported: reports.some((r) => r.message_id === m.id && r.by === me().id),
      }));
    },
    async sendMessage(childId, parentId, body) {
      const role = roleFor(childId, parentId);
      if (!role || !canWrite(parentId, childId)) throw new AppError('conversation_not_found');
      let conv = conversations.find((c) => c.child_id === childId && c.parent_id === parentId);
      if (!conv) conversations.push(conv = { id: newId(), child_id: childId, parent_id: parentId, blocked: false, read: {} });
      if (role === 'parent' && conv.blocked) throw new AppError('conversation_blocked');
      const now = new Date();
      messages.push({
        id: messages.length + 1, conversation_id: conv.id, author_id: me().id, from_team: role !== 'parent', body: body.trim(),
        created_at: now.toISOString(), removed: false,
      });
      return { conversation_id: conv.id, delayed: role === 'parent' && !teamIsAvailable(now) };
    },
    async removeMessage(id) { messages.find((m) => m.id === id)!.removed = true; log('delete', 'messages'); },
    async reportMessage(id, reason) {
      const m = messages.find((x) => x.id === id)!;
      const author = users.find((u) => u.id === m.author_id);
      reports.push({
        id: newId(), message_id: id, conversation_id: m.conversation_id, body: m.body, reason, created_at: new Date().toISOString(),
        author_name: author ? `${author.first_name} ${author.last_name}` : '', by: me().id,
      });
    },
    async contacts() {
      return links.filter((l) => active(l) && l.see_messages && l.user_id !== me().id && roleFor(l.child_id, l.user_id))
        .map((l) => contact(l.child_id, l.user_id)).sort((a, b) => a.child_name.localeCompare(b.child_name));
    },
    async reports() { admin(); return reports; },
    async closeReport(id) { admin(); reports = reports.filter((r) => r.id !== id); },
    async blockConversation(id, blocked) {
      admin();
      conversations.find((c) => c.id === id)!.blocked = blocked;
      log(blocked ? 'block' : 'unblock', 'conversations');
    },

    async requests() {
      admin();
      return users.filter((u) => u.request && u.request.status !== 'unverified').map((u): AccountRequest => {
        const { note, ...r } = u.request!;
        return { ...r, admin_note: note, person: person(u) };
      });
    },
    async acceptRequest(id, rows) {
      admin();
      if (rows.length === 0) throw new AppError('child_link_required');
      const target = users.find((u) => u.request?.id === id)!;
      links.push(...rows.map((r) => link(r.child_id, target.id, r.relation, r.parental_authority)));
      target.status = 'active';
      target.request!.status = 'accepted';
      log('insert', 'child_links');
    },
    async answerRequest(id, status, note) {
      admin();
      if (!note.trim()) throw new AppError('note_required');
      Object.assign(users.find((u) => u.request?.id === id)!.request!, { status, note });
    },
    async children() {
      admin();
      return children.map((c): Child => ({
        ...c,
        links: links.filter((l) => l.child_id === c.id).map(({ user_id, child_id: _, ...l }) => ({ ...l, person: person(users.find((u) => u.id === user_id)!) })),
        invited: invitations.filter((i) => i.child_id === c.id).map(({ email, name }) => ({ email, name })),
      })).sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
    },
    async addChild(input) { admin(); children.push({ ...input, id: newId() }); },
    async updateChild(id, input) { admin(); Object.assign(children.find((c) => c.id === id)!, input); },
    async setLinkRights(linkId, rights, reason) {
      admin();
      const target = links.find((l) => l.id === linkId)!;
      const limiting = (Object.keys(rights) as (keyof Rights)[]).some((r) => target[r] && !rights[r]);
      if (limiting && reason.trim().length < 3) throw new AppError('reason_required');
      Object.assign(target, rights);
      if (limiting) {
        target.restrictions.push({ reason, decided_on: today });
        log('insert', 'link_restrictions');
      }
      log('update', 'child_links');
    },
    async endLink(linkId) { admin(); links.find((l) => l.id === linkId)!.ends_on = today; log('update', 'child_links'); },
    async linkAdult(child_id, a) {
      admin();
      const adult = find(a.email);
      const known = links.find((l) => l.child_id === child_id && l.user_id === adult?.id);
      if (!adult) invitations.push({ email: a.email, name: `${a.first_name} ${a.last_name}`.trim(), child_id });
      else if (known) Object.assign(known, { ends_on: null, relation: a.relation, parental_authority: a.parental_authority });
      else links.push(link(child_id, adult.id, a.relation, a.parental_authority));
      if (adult?.status === 'pending') Object.assign(adult, { status: 'active' });
      log('insert', 'child_links');
      return adult ? 'linked' : 'invited';
    },
    async team() { admin(); return users.filter((u) => u.roles.length > 0).map((u) => ({ person: person(u), roles: u.roles, groups: u.groups })); },
    async setTeamMember(email, roles, groups) {
      admin();
      const target = find(email);
      if (!target) throw new AppError('profile_not_found');
      const next: Role[] = [...(roles.admin ? ['admin' as const] : []), ...(roles.educator ? ['educator' as const] : [])];
      if (!roles.admin && target.roles.includes('admin') && users.filter((u) => u.roles.includes('admin')).length === 1) throw new AppError('last_admin');
      Object.assign(target, { roles: next, groups: next.length > 0 ? groups : [], status: next.length > 0 ? 'active' : target.status });
      log(next.length > 0 ? 'insert' : 'delete', 'team_members');
    },
    async importFamilies(rows) {
      admin();
      const report = { children_created: 0, links_created: 0, invitations_created: 0 };
      for (const row of rows) {
        let target = children.find((c) => c.first_name.toLowerCase() === row.child_first_name.toLowerCase() && c.last_name.toLowerCase() === row.child_last_name.toLowerCase());
        if (!target) {
          target = child(newId(), row.child_first_name, row.child_last_name, row.group_id, row.photo_consent || 'none');
          children.push(target);
          report.children_created++;
        }
        const adult = find(row.email);
        if (adult && !links.some((l) => l.child_id === target.id && l.user_id === adult.id)) {
          links.push(link(target.id, adult.id, row.relation, row.parental_authority));
          report.links_created++;
        } else if (!adult && row.email) {
          if (!invitations.some((i) => i.email === row.email)) report.invitations_created++;
          invitations.push({ email: row.email, name: `${row.first_name} ${row.last_name}`.trim(), child_id: target.id });
        }
      }
      return report;
    },
    async exportFamilies() {
      admin();
      log('export', 'families');
      return links.filter(active).map((l) => {
        const c = children.find((k) => k.id === l.child_id)!;
        const u = users.find((x) => x.id === l.user_id)!;
        return {
          child_last_name: c.last_name, child_first_name: c.first_name, group_id: c.group_id, photo_consent: c.photo_consent,
          last_name: u.last_name, first_name: u.first_name, email: u.email, phone: u.phone,
          relation: l.relation, parental_authority: l.parental_authority, account: 'compte',
        };
      });
    },
    async journal() { admin(); return journal; },
  };
}
