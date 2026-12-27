import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { secureStorage } from '@/lib/secureStorage';
import type { Backend } from './backend';
import { AppError } from './backend';
import type {
  Account, AccountRequest, Child, ChildLink, Contact, Conversation, EventResponse, ExportRow, ImportReport, JournalEntry, Message, Person,
  Report, Role, SchoolDocument, SchoolEvent, TeamMember,
} from './types';

const PERSON = 'id, first_name, last_name, email, phone';
const EVENT = 'id, series_id, title, description, location, starts_at, ends_at, all_day, audience, group_id, rsvp, urgent, closure, reminder_minutes, cancelled_at';

const DOCUMENT = 'id, kind, title, links, files, audience, group_id, published_on';

type Result = { data: unknown; error: { message: string; code?: string } | null };

/** Attend la réponse de Supabase, et transforme son erreur en AppError. */
async function check<T = unknown>(request: PromiseLike<Result>): Promise<T> {
  const { data, error } = await request;
  if (error) {
    // Les messages de nos fonctions SQL (« reason_required ») valent mieux que le code SQL générique.
    const own = /^(import_line_\d+|[a-z]+(_[a-z]+)+)/.exec(error.message)?.[0];
    throw new AppError(own ?? error.code ?? error.message);
  }
  return data as T;
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const client: SupabaseClient = createClient(url, key, {
    auth: {
      storage: Platform.OS === 'web' ? AsyncStorage : secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  // Le jeton se renouvelle seulement quand l'application est à l'écran.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
  }

  const rpc = <T = unknown>(name: string, args?: object) => check<T>(client.rpc(name, args));

  return {
    demo: false,

    async signIn(email, password) { await check(client.auth.signInWithPassword({ email, password })); },
    async signOut(pushToken) {
      if (pushToken) await client.from('push_tokens').delete().eq('token', pushToken);
      // « local » efface la session du téléphone même sans réseau.
      await client.auth.signOut({ scope: 'local' });
    },
    async signUp({ email, password, ...data }) { await check(client.auth.signUp({ email, password, options: { data } })); },
    async confirmEmail(email, code) { await check(client.auth.verifyOtp({ email, token: code, type: 'email' })); },
    async resendCode(email) { await check(client.auth.resend({ type: 'signup', email })); },
    async sendResetCode(email) { await check(client.auth.resetPasswordForEmail(email)); },
    async resetPassword(email, code, password) {
      await check(client.auth.verifyOtp({ email, token: code, type: 'recovery' }));
      await check(client.auth.updateUser({ password }));
    },

    async account() {
      const { data } = await client.auth.getSession();
      return data.session ? rpc<Account | null>('my_account') : null;
    },
    async updateProfile(patch) {
      const { data } = await client.auth.getSession();
      await check(client.from('profiles').update(patch).eq('id', data.session?.user.id ?? ''));
    },
    async completeRequest(children, message) { await rpc('complete_my_request', { p_children: children, p_message: message }); },
    async deleteAccount() {
      await rpc('delete_my_account');
      await client.auth.signOut({ scope: 'local' });
    },
    async registerPushToken(token, platform) { await rpc('register_push_token', { p_token: token, p_platform: platform }); },

    events: (from) => check<SchoolEvent[]>(
      client.from('events').select(EVENT).gte('ends_at', from.toISOString()).order('starts_at').limit(1000)),
    event: (id) => check<SchoolEvent | null>(client.from('events').select(EVENT).eq('id', id).maybeSingle()),
    async createEvents(rows) { await check(client.from('events').insert(rows)); },
    async updateEvent(id, input) { await check(client.from('events').update(input).eq('id', id)); },
    async cancelEvent(event, following) {
      const update = client.from('events').update({ cancelled_at: new Date().toISOString() }).is('cancelled_at', null);
      await check(following && event.series_id
        ? update.eq('series_id', event.series_id).gte('starts_at', event.starts_at)
        : update.eq('id', event.id));
    },
    async myResponse(eventId) {
      const { data } = await client.auth.getSession();
      return check<EventResponse | null>(client.from('event_responses').select('event_id, coming, headcount')
        .eq('event_id', eventId).eq('profile_id', data.session?.user.id ?? '').maybeSingle());
    },
    async respond(response) {
      const { data } = await client.auth.getSession();
      await check(client.from('event_responses').upsert({ ...response, profile_id: data.session?.user.id }));
    },
    async responses(eventId) {
      const rows = await check<(EventResponse & { profiles: Person | null })[]>(
        client.from('event_responses').select('event_id, coming, headcount, profiles(first_name, last_name)').eq('event_id', eventId));
      return rows.map(({ profiles: p, ...r }) => ({ ...r, name: p ? `${p.first_name} ${p.last_name}` : '' }));
    },

    documents: () => check<SchoolDocument[]>(
      client.from('documents').select(DOCUMENT).order('published_on', { ascending: false }).order('id')),
    async saveDocument(input, picked, id) {
      const files = { ...input.files };
      const folder = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      for (const [locale, file] of Object.entries(picked)) {
        const path = `${folder}/${locale}.pdf`;
        await check(client.storage.from('documents').upload(path, await file.bytes(), { contentType: 'application/pdf' }));
        files[locale] = path;
      }
      const row = { ...input, files };
      await check(id ? client.from('documents').update(row).eq('id', id) : client.from('documents').insert(row));
    },
    async deleteDocument(document) {
      await check(client.from('documents').delete().eq('id', document.id));
      const paths = Object.values(document.files).filter((p) => p !== undefined);
      // Un fichier sans document n'est plus lisible par personne, même si ce ménage échoue.
      if (paths.length > 0) await client.storage.from('documents').remove(paths);
    },
    async fileUrl(path) {
      const { signedUrl } = await check<{ signedUrl: string } | null>(client.storage.from('documents').createSignedUrl(path, 300)) ?? { signedUrl: '' };
      if (!signedUrl) throw new AppError('generic');
      return signedUrl;
    },

    conversations: () => rpc<Conversation[]>('my_conversations'),
    messages: (id) => rpc<Message[]>('conversation_messages', { p_conversation: id }),
    sendMessage: (child, parent, body) =>
      rpc<{ conversation_id: string; delayed: boolean }>('send_message', { p_child: child, p_parent: parent, p_body: body }),
    async removeMessage(id) { await rpc('remove_message', { p_message: id }); },
    async reportMessage(id, reason) { await rpc('report_message', { p_message: id, p_reason: reason }); },
    contacts: () => rpc<Contact[]>('message_contacts'),
    reports: () => rpc<Report[]>('open_reports'),
    async closeReport(id) { await rpc('close_report', { p_report: id }); },
    async blockConversation(id, blocked) { await rpc('block_conversation', { p_conversation: id, p_blocked: blocked }); },

    requests: () => check<AccountRequest[]>(
      client.from('account_requests')
        .select(`id, children_names, message, status, admin_note, created_at, person:profiles!account_requests_profile_id_fkey(${PERSON})`)
        .neq('status', 'unverified').order('created_at', { ascending: false })),
    async acceptRequest(id, links) { await rpc('accept_account_request', { p_request: id, p_links: links }); },
    async answerRequest(id, status, note) { await rpc('answer_account_request', { p_request: id, p_status: status, p_note: note }); },

    async children() {
      type Row = Omit<Child, 'links' | 'invited'> & {
        links: ChildLink[];
        invitation_links: { invitations: { email: string; first_name: string; last_name: string; accepted_at: string | null } }[];
      };
      const rows = await check<Row[]>(
        client.from('children').select(`
          id, first_name, last_name, group_id, photo_consent, left_on,
          links:child_links(id, relation, parental_authority, see_events, see_photos, see_messages, see_documents, ends_on,
            person:profiles(${PERSON}), restrictions:link_restrictions(reason, decided_on)),
          invitation_links(invitations(email, first_name, last_name, accepted_at))`).order('last_name').order('first_name'));
      return rows.map(({ invitation_links, ...child }) => ({
        ...child,
        invited: invitation_links.map((l) => l.invitations).filter((i) => !i.accepted_at)
          .map((i) => ({ email: i.email, name: `${i.first_name} ${i.last_name}`.trim() })),
      }));
    },
    async addChild(input) { await check(client.from('children').insert(input)); },
    async updateChild(id, input) { await check(client.from('children').update(input).eq('id', id)); },
    async setLinkRights(linkId, rights, reason) {
      await rpc('set_link_rights', {
        p_link: linkId, p_events: rights.see_events, p_photos: rights.see_photos,
        p_messages: rights.see_messages, p_documents: rights.see_documents, p_reason: reason,
      });
    },
    async endLink(linkId) { await rpc('end_child_link', { p_link: linkId }); },
    linkAdult: (childId, a) => rpc<'linked' | 'invited'>('link_adult', {
      p_child: childId, p_email: a.email, p_first_name: a.first_name, p_last_name: a.last_name, p_relation: a.relation, p_authority: a.parental_authority,
    }),

    async team() {
      const rows = await check<{ role: Role; person: Person & { team_groups: { group_id: string }[] } }[]>(
        client.from('team_members').select(`role, person:profiles(${PERSON}, team_groups(group_id))`));
      const members = new Map<string, TeamMember>();
      for (const { role, person: { team_groups, ...person } } of rows) {
        const member = members.get(person.id) ?? { person, roles: [], groups: team_groups.map((g) => g.group_id) };
        member.roles.push(role);
        members.set(person.id, member);
      }
      return [...members.values()].sort((a, b) => a.person.last_name.localeCompare(b.person.last_name));
    },
    async setTeamMember(email, roles, groups) {
      await rpc('set_team_member', { p_email: email, p_educator: roles.educator, p_admin: roles.admin, p_groups: groups });
    },
    importFamilies: (rows) => rpc<ImportReport>('import_families', { p_rows: rows }),
    exportFamilies: () => rpc<ExportRow[]>('export_families'),
    async journal() {
      const rows = await check<{ id: number; at: string; actor: string | null; action: string; entity: string }[]>(
        client.from('audit_log').select('id, at, actor, action, entity').order('id', { ascending: false }).limit(100));
      const ids = [...new Set(rows.map((r) => r.actor).filter((a) => a !== null))];
      const people = ids.length === 0 ? [] : await check<Person[]>(client.from('profiles').select(PERSON).in('id', ids));
      const names = new Map(people.map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
      return rows.map((r): JournalEntry => ({ ...r, actor: r.actor ? (names.get(r.actor) ?? '') : null }));
    },
  };
}
