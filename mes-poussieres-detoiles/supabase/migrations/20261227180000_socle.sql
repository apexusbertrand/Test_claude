-- Mes Poussières d'Étoiles, socle du lot 1.
-- Comptes, familles, calendrier, documents et journaux, notifications, journal des actions.
--
-- Principe : un parent est relié à un enfant, jamais à l'autre parent.
-- Tous les droits sont contrôlés ici, par la base (SEC-07). L'application
-- se contente de masquer ce que la base refuse déjà.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

-- Types ----------------------------------------------------------------------

create type public.account_status as enum ('pending', 'active', 'closed');
create type public.request_status as enum ('unverified', 'pending', 'needs_info', 'accepted', 'refused');
create type public.team_role as enum ('educator', 'admin');
create type public.link_relation as enum ('parent', 'guardian', 'authorized_adult');
create type public.photo_consent as enum ('none', 'private', 'public');
create type public.audience as enum ('public', 'families', 'group', 'team');
create type public.notification_kind as enum (
  'event_created', 'event_updated', 'event_cancelled', 'event_reminder', 'event_urgent',
  'document_published', 'account_request'
);
create type public.document_kind as enum ('newsletter', 'rules', 'calendar', 'guide', 'minutes', 'other');

-- Tables ---------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  email text not null,
  phone text not null default '',
  locale text not null default 'fr' check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  status public.account_status not null default 'pending',
  -- Coupe les rappels, jamais les alertes urgentes (CAL-07).
  reminders boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

create table public.groups (
  id text primary key,
  name text not null,
  position int not null default 0
);
insert into public.groups (id, name, position) values
  ('cometes', 'Les Comètes', 1),
  ('constellations', 'Les Constellations', 2);

create table public.team_members (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.team_role not null,
  primary key (profile_id, role)
);

create table public.team_groups (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id text not null references public.groups (id) on delete cascade,
  primary key (profile_id, group_id)
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  group_id text not null references public.groups (id),
  photo_consent public.photo_consent not null default 'none',
  left_on date,
  created_at timestamptz not null default now()
);

create table public.child_links (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  relation public.link_relation not null default 'parent',
  parental_authority boolean not null default true,
  see_events boolean not null default true,
  see_photos boolean not null default true,
  see_messages boolean not null default true,
  see_documents boolean not null default true,
  starts_on date not null default current_date,
  ends_on date,
  created_at timestamptz not null default now(),
  unique (child_id, profile_id),
  check (relation <> 'authorized_adult' or not parental_authority)
);
create index child_links_profile_idx on public.child_links (profile_id);

-- Le motif d'une limitation vit à part : seul un administrateur le lit.
create table public.link_restrictions (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.child_links (id) on delete cascade,
  reason text not null check (length(trim(reason)) >= 3),
  decided_on date not null default current_date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.account_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  children_names text not null default '',
  message text not null default '',
  status public.request_status not null default 'unverified',
  admin_note text not null default '',
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and position('@' in email) > 1),
  first_name text not null default '',
  last_name text not null default '',
  phone text not null default '',
  accepted_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index invitations_email_key on public.invitations (email);

create table public.invitation_links (
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  relation public.link_relation not null default 'parent',
  parental_authority boolean not null default true,
  primary key (invitation_id, child_id),
  check (relation <> 'authorized_adult' or not parental_authority)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  series_id uuid,
  -- Un texte par langue : {"fr": "...", "en": "..."}. Le français est obligatoire.
  title jsonb not null check (length(trim(coalesce(title ->> 'fr', ''))) > 0),
  description jsonb not null default '{}'::jsonb,
  location text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  audience public.audience not null default 'families',
  group_id text references public.groups (id),
  rsvp boolean not null default false,
  urgent boolean not null default false,
  closure boolean not null default false,
  reminder_minutes int[] not null default '{10080,1440}',
  cancelled_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at),
  check ((audience = 'group') = (group_id is not null))
);
create index events_starts_at_idx on public.events (starts_at);

create table public.event_responses (
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  coming boolean not null,
  headcount int not null default 1 check (headcount between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);

-- Journaux de l'école (« La Voie Lactée ») et documents. Un lien Canva ou un PDF par langue :
--   links {"fr": "https://...", "en": "https://..."}   files {"fr": "<id>/fr.pdf"}
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  kind public.document_kind not null default 'other',
  title jsonb not null check (length(trim(coalesce(title ->> 'fr', ''))) > 0),
  links jsonb not null default '{}'::jsonb,
  files jsonb not null default '{}'::jsonb,
  audience public.audience not null default 'families',
  group_id text references public.groups (id),
  published_on date not null default current_date,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (links <> '{}'::jsonb or files <> '{}'::jsonb),
  check (not jsonb_path_exists(links, '$.* ? (!(@ starts with "https://"))')),
  -- Les journaux montrent des enfants : jamais visibles sans connexion (JRN-04).
  check (kind <> 'newsletter' or audience <> 'public'),
  check ((audience = 'group') = (group_id is not null))
);

create table public.push_tokens (
  token text primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

-- File d'attente lue par le service d'envoi. Aucun accès depuis l'application.
create table public.notifications (
  id bigint generated always as identity primary key,
  kind public.notification_kind not null,
  event_id uuid references public.events (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  send_at timestamptz not null default now(),
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_due_idx on public.notifications (send_at) where processed_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  entity text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb
);

-- Fonctions de contrôle ------------------------------------------------------
-- "security definer" évite que les règles d'une table rappellent celles d'une autre.

create function private.is_active(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p and status = 'active');
$$;

create function private.is_admin(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p)
     and exists (select 1 from public.team_members where profile_id = p and role = 'admin');
$$;

create function private.is_team(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p)
     and exists (select 1 from public.team_members where profile_id = p);
$$;

create function private.in_team_group(p uuid, g text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_team(p)
     and exists (select 1 from public.team_groups where profile_id = p and group_id = g);
$$;

-- Un lien compte seulement s'il est en cours et si l'enfant est encore à l'école.
create view private.active_links as
  select l.*, c.group_id
    from public.child_links l
    join public.children c on c.id = l.child_id
   where l.starts_on <= current_date
     and (l.ends_on is null or l.ends_on > current_date)
     and (c.left_on is null or c.left_on > current_date);

create function private.has_link(p uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p)
     and exists (select 1 from private.active_links where profile_id = p and child_id = c);
$$;

-- Même règle pour les événements et les documents, chacun avec son droit sur le lien.
create function private.can_see(p uuid, a public.audience, g text, module text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case a
    when 'public' then true
    when 'team' then private.is_team(p)
    else private.is_admin(p)
      or (a = 'families' and private.is_team(p))
      or (a = 'group' and private.in_team_group(p, g))
      or (private.is_active(p) and exists (
        select 1 from private.active_links l
         where l.profile_id = p
           and (a = 'families' or l.group_id = g)
           and case module when 'events' then l.see_events when 'documents' then l.see_documents end))
  end;
$$;

create function private.can_manage(p uuid, a public.audience, g text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p) or (a = 'group' and private.in_team_group(p, g));
$$;

create function private.can_see_child(p uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p)
      or private.has_link(p, c)
      or exists (select 1 from public.children k
                  where k.id = c and private.in_team_group(p, k.group_id));
$$;

-- Un éducateur voit les adultes reliés aux enfants de son ambiance.
create function private.can_see_profile(p uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = target
      or private.is_admin(p)
      or exists (select 1 from private.active_links l
                  where l.profile_id = target and private.in_team_group(p, l.group_id));
$$;

create function private.can_respond(p uuid, e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p) and exists (
    select 1 from public.events ev
     where ev.id = e and ev.rsvp and ev.cancelled_at is null and ev.starts_at > now()
       and private.can_see(p, ev.audience, ev.group_id, 'events'));
$$;

create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_admin(auth.uid()), false) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- Journal (FAM-09, ADM-06) ---------------------------------------------------

create function private.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  row_data jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (
    auth.uid(), lower(tg_op), tg_table_name,
    coalesce(row_data ->> 'id', row_data ->> 'profile_id', ''),
    case when tg_op = 'UPDATE'
      then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
      else row_data end
  );
  return null;
end;
$$;

create trigger audit_child_links after insert or update or delete on public.child_links
  for each row execute function private.write_audit();
create trigger audit_link_restrictions after insert or delete on public.link_restrictions
  for each row execute function private.write_audit();
create trigger audit_team_members after insert or delete on public.team_members
  for each row execute function private.write_audit();

-- Création de compte (CPT-01 à CPT-05) ---------------------------------------

create function private.accept_profile(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set status = 'active' where id = p;
  update public.account_requests
     set status = 'accepted', decided_at = now(), decided_by = auth.uid()
   where profile_id = p and status <> 'accepted';
end;
$$;

-- Une adresse vérifiée ouvre le compte si l'école l'a invitée.
-- Sinon la demande arrive chez les administrateurs.
create function private.on_email_verified(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
begin
  select i.* into inv
    from public.invitations i join public.profiles pr on lower(pr.email) = i.email
   where pr.id = p and i.accepted_at is null;

  if found then
    insert into public.child_links (child_id, profile_id, relation, parental_authority)
    select child_id, p, relation, parental_authority
      from public.invitation_links where invitation_id = inv.id
    on conflict (child_id, profile_id) do nothing;
    update public.invitations set accepted_at = now() where id = inv.id;
    perform private.accept_profile(p);
  else
    update public.account_requests set status = 'pending'
     where profile_id = p and status = 'unverified';
    if found then
      insert into public.notifications (kind) values ('account_request');
    end if;
  end if;
end;
$$;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted_locale text := coalesce(meta ->> 'locale', 'fr');
begin
  insert into public.profiles (id, first_name, last_name, email, phone, locale)
  values (
    new.id,
    left(coalesce(meta ->> 'first_name', ''), 80),
    left(coalesce(meta ->> 'last_name', ''), 80),
    new.email,
    left(coalesce(meta ->> 'phone', ''), 40),
    case when wanted_locale ~ '^[a-z]{2}(-[A-Z]{2})?$' then wanted_locale else 'fr' end
  );
  insert into public.account_requests (profile_id, children_names, message)
  values (new.id, left(coalesce(meta ->> 'children_names', ''), 500), left(coalesce(meta ->> 'message', ''), 1000));

  if new.email_confirmed_at is not null then
    perform private.on_email_verified(new.id);
  end if;
  return null;
end;
$$;

create function private.handle_user_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform private.on_email_verified(new.id);
  end if;
  return null;
end;
$$;

create trigger mpe_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
create trigger mpe_user_updated after update on auth.users
  for each row execute function private.handle_user_update();

create function public.complete_my_request(p_children text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.account_requests
     set children_names = left(coalesce(p_children, ''), 500),
         message = left(coalesce(p_message, ''), 1000),
         status = 'pending'
   where profile_id = auth.uid() and status = 'needs_info';
  if not found then
    raise exception 'no_request_to_complete';
  end if;
  insert into public.notifications (kind) values ('account_request');
end;
$$;

create function public.accept_account_request(p_request uuid, p_links jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  perform private.require_admin();
  if jsonb_typeof(p_links) is distinct from 'array' or jsonb_array_length(p_links) = 0 then
    raise exception 'child_link_required';
  end if;
  select profile_id into target from public.account_requests
   where id = p_request and status in ('pending', 'needs_info') for update;
  if target is null then
    raise exception 'request_not_open';
  end if;
  insert into public.child_links (child_id, profile_id, relation, parental_authority)
  select (l ->> 'child_id')::uuid, target,
         coalesce(l ->> 'relation', 'parent')::public.link_relation,
         coalesce((l ->> 'parental_authority')::boolean, true)
    from jsonb_array_elements(p_links) l;
  perform private.accept_profile(target);
end;
$$;

create function public.answer_account_request(p_request uuid, p_status public.request_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_status not in ('refused', 'needs_info') then
    raise exception 'invalid_status';
  end if;
  if length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'note_required';
  end if;
  update public.account_requests
     set status = p_status, admin_note = left(trim(p_note), 1000),
         decided_by = auth.uid(), decided_at = now()
   where id = p_request and status in ('pending', 'needs_info');
  if not found then
    raise exception 'request_not_open';
  end if;
end;
$$;

-- Liens familiaux (FAM-01 à FAM-04) ------------------------------------------

create function public.set_link_rights(
  p_link uuid, p_events boolean, p_photos boolean, p_messages boolean, p_documents boolean, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.child_links;
  limiting boolean;
begin
  perform private.require_admin();
  select * into l from public.child_links where id = p_link for update;
  if not found then
    raise exception 'link_not_found';
  end if;
  limiting := (l.see_events and not p_events) or (l.see_photos and not p_photos)
           or (l.see_messages and not p_messages) or (l.see_documents and not p_documents);
  if limiting and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required';
  end if;
  update public.child_links
     set see_events = p_events, see_photos = p_photos,
         see_messages = p_messages, see_documents = p_documents
   where id = p_link;
  if limiting then
    insert into public.link_restrictions (link_id, reason, created_by)
    values (p_link, left(trim(p_reason), 1000), auth.uid());
  end if;
end;
$$;

create function public.end_child_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.child_links set ends_on = current_date where id = p_link;
  if not found then
    raise exception 'link_not_found';
  end if;
end;
$$;

-- Relie un adulte à un enfant, depuis la fiche de l'enfant (CPT-05). Avec un compte vérifié,
-- l'accès s'ouvre tout de suite et la réponse est « linked ». Sinon la personne est invitée.
-- Un lien retiré redevient actif, avec les droits qu'il avait.
create function public.link_adult(
  p_child uuid, p_email text, p_first_name text, p_last_name text, p_relation public.link_relation, p_authority boolean
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  mail text := lower(trim(p_email));
  authority boolean := p_relation <> 'authorized_adult' and p_authority;
  adult uuid;
  inv uuid;
begin
  perform private.require_admin();
  if mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'email_address_invalid';
  end if;
  select p.id into adult from public.profiles p join auth.users u on u.id = p.id
   where lower(p.email) = mail and p.status <> 'closed' and u.email_confirmed_at is not null;
  if adult is not null then
    insert into public.child_links (child_id, profile_id, relation, parental_authority)
    values (p_child, adult, p_relation, authority)
    on conflict (child_id, profile_id) do update
      set ends_on = null, relation = excluded.relation, parental_authority = excluded.parental_authority;
    perform private.accept_profile(adult);
    return 'linked';
  end if;
  insert into public.invitations (email, first_name, last_name, created_by)
  values (mail, trim(p_first_name), trim(p_last_name), auth.uid())
  on conflict (email) do update set accepted_at = null
  returning id into inv;
  insert into public.invitation_links (invitation_id, child_id, relation, parental_authority)
  values (inv, p_child, p_relation, authority)
  on conflict (invitation_id, child_id) do update
    set relation = excluded.relation, parental_authority = excluded.parental_authority;
  return 'invited';
end;
$$;

-- Équipe (CPT-10) ------------------------------------------------------------

create function private.forbid_last_admin_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin'
     and not exists (select 1 from public.team_members where role = 'admin') then
    raise exception 'last_admin';
  end if;
  return null;
end;
$$;
create trigger keep_one_admin after delete on public.team_members
  for each row execute function private.forbid_last_admin_removal();

create function public.set_team_member(p_email text, p_educator boolean, p_admin boolean, p_groups text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  perform private.require_admin();
  select id into target from public.profiles where lower(email) = lower(trim(p_email));
  if target is null then
    raise exception 'profile_not_found';
  end if;
  if not exists (select 1 from auth.users where id = target and email_confirmed_at is not null) then
    raise exception 'email_not_verified';
  end if;
  if p_educator then
    insert into public.team_members values (target, 'educator') on conflict do nothing;
  else
    delete from public.team_members where profile_id = target and role = 'educator';
  end if;
  if p_admin then
    insert into public.team_members values (target, 'admin') on conflict do nothing;
  else
    delete from public.team_members where profile_id = target and role = 'admin';
  end if;
  delete from public.team_groups where profile_id = target;
  if p_educator or p_admin then
    insert into public.team_groups select target, unnest(coalesce(p_groups, '{}'));
    perform private.accept_profile(target);
  end if;
end;
$$;

-- Premier administrateur : à lancer une fois par le développeur, depuis l'éditeur SQL.
--   select private.bootstrap_admin('adresse@exemple.fr');
create function private.bootstrap_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if exists (select 1 from public.team_members where role = 'admin') then
    raise exception 'an_admin_already_exists';
  end if;
  select p.id into target from public.profiles p join auth.users u on u.id = p.id
   where lower(p.email) = lower(p_email) and u.email_confirmed_at is not null;
  if target is null then
    raise exception 'profile_not_found_or_email_not_verified';
  end if;
  insert into public.team_members values (target, 'admin');
  perform private.accept_profile(target);
end;
$$;
revoke all on function private.bootstrap_admin(text) from public;

-- Import et export (ADM-03) --------------------------------------------------
-- Une ligne par lien enfant / adulte. Un adulte sans compte reçoit une invitation :
-- son compte s'ouvre dès qu'il s'inscrit avec cette adresse et la vérifie.

create function public.import_families(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  n int := 0;
  child uuid;
  adult uuid;
  inv uuid;
  mail text;
  rel public.link_relation;
  authority boolean;
  children_created int := 0;
  links_created int := 0;
  invitations_created int := 0;
begin
  perform private.require_admin();
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    begin
      select id into child from public.children
       where lower(first_name) = lower(trim(r ->> 'child_first_name'))
         and lower(last_name) = lower(trim(r ->> 'child_last_name'));
      if child is null then
        insert into public.children (first_name, last_name, group_id, photo_consent)
        values (trim(r ->> 'child_first_name'), trim(r ->> 'child_last_name'), r ->> 'group_id',
                coalesce(nullif(r ->> 'photo_consent', ''), 'none')::public.photo_consent)
        returning id into child;
        children_created := children_created + 1;
      else
        update public.children
           set group_id = r ->> 'group_id',
               photo_consent = coalesce(nullif(r ->> 'photo_consent', '')::public.photo_consent, photo_consent)
         where id = child;
      end if;

      mail := lower(trim(coalesce(r ->> 'email', '')));
      if mail <> '' then
        rel := coalesce(nullif(r ->> 'relation', ''), 'parent')::public.link_relation;
        authority := rel <> 'authorized_adult' and coalesce((r ->> 'parental_authority')::boolean, true);
        select p.id into adult from public.profiles p join auth.users u on u.id = p.id
         where lower(p.email) = mail and p.status <> 'closed' and u.email_confirmed_at is not null;
        if adult is not null then
          insert into public.child_links (child_id, profile_id, relation, parental_authority)
          values (child, adult, rel, authority) on conflict (child_id, profile_id) do nothing;
          if found then links_created := links_created + 1; end if;
          perform private.accept_profile(adult);
        else
          select id into inv from public.invitations where email = mail;
          if inv is null then
            insert into public.invitations (email, first_name, last_name, phone, created_by)
            values (mail, trim(coalesce(r ->> 'first_name', '')), trim(coalesce(r ->> 'last_name', '')),
                    trim(coalesce(r ->> 'phone', '')), auth.uid())
            returning id into inv;
            invitations_created := invitations_created + 1;
          else
            update public.invitations set accepted_at = null where id = inv;
          end if;
          insert into public.invitation_links (invitation_id, child_id, relation, parental_authority)
          values (inv, child, rel, authority) on conflict (invitation_id, child_id) do nothing;
        end if;
      end if;
    exception when others then
      raise exception 'import_line_%: %', n, sqlerrm;
    end;
  end loop;
  return jsonb_build_object(
    'children_created', children_created,
    'links_created', links_created,
    'invitations_created', invitations_created);
end;
$$;

create function public.export_families() returns table (
  child_last_name text, child_first_name text, group_id text, photo_consent text,
  last_name text, first_name text, email text, phone text,
  relation text, parental_authority boolean, account text
)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into public.audit_log (actor, action, entity, entity_id) values (auth.uid(), 'export', 'families', '');
  return query
    select c.last_name, c.first_name, c.group_id, c.photo_consent::text,
           p.last_name, p.first_name, p.email, p.phone,
           l.relation::text, l.parental_authority, 'compte'
      from private.active_links l
      join public.children c on c.id = l.child_id
      join public.profiles p on p.id = l.profile_id
    union all
    select c.last_name, c.first_name, c.group_id, c.photo_consent::text,
           i.last_name, i.first_name, i.email, i.phone,
           il.relation::text, il.parental_authority, 'invitation'
      from public.invitation_links il
      join public.invitations i on i.id = il.invitation_id and i.accepted_at is null
      join public.children c on c.id = il.child_id
     where c.left_on is null or c.left_on > current_date
    union all
    -- Un enfant sans adulte reste dans le fichier, prêt à être complété.
    select c.last_name, c.first_name, c.group_id, c.photo_consent::text, '', '', '', '', '', false, ''
      from public.children c
     where (c.left_on is null or c.left_on > current_date)
       and not exists (select 1 from private.active_links l where l.child_id = c.id)
       and not exists (select 1 from public.invitation_links il join public.invitations i on i.id = il.invitation_id
                        where il.child_id = c.id and i.accepted_at is null)
     order by 1, 2, 5, 6;
end;
$$;

-- Compte de l'utilisateur ----------------------------------------------------

create function public.my_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email,
    'phone', p.phone, 'locale', p.locale, 'status', p.status, 'reminders', p.reminders,
    'roles', coalesce((select jsonb_agg(role order by role) from public.team_members where profile_id = p.id), '[]'),
    'groups', coalesce((select jsonb_agg(group_id order by group_id) from public.team_groups where profile_id = p.id), '[]'),
    'request', (select jsonb_build_object('status', r.status, 'note', r.admin_note,
                                          'children_names', r.children_names, 'message', r.message)
                  from public.account_requests r where r.profile_id = p.id),
    'children', case when p.status = 'active' then coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', c.id, 'first_name', c.first_name, 'last_name', c.last_name, 'group_id', c.group_id,
          'see_events', l.see_events, 'see_photos', l.see_photos,
          'see_messages', l.see_messages, 'see_documents', l.see_documents) order by c.first_name)
          from private.active_links l join public.children c on c.id = l.child_id
         where l.profile_id = p.id), '[]') else '[]' end)
    from public.profiles p where p.id = auth.uid();
$$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(auth.uid()) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, profile_id, platform)
  values (p_token, auth.uid(), p_platform)
  on conflict (token) do update
    set profile_id = excluded.profile_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Notifications (CAL-05 à CAL-07) --------------------------------------------

create function private.schedule_reminders(e public.events) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (kind, event_id, send_at)
  select 'event_reminder', e.id, e.starts_at - make_interval(mins => m)
    from unnest(e.reminder_minutes) m
   where e.cancelled_at is null and e.starts_at - make_interval(mins => m) > now();
$$;

create function private.events_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.starts_at < now() and new.cancelled_at is null and not new.urgent then
    return null;
  end if;

  if tg_op = 'INSERT' then
    -- Une série ne prévient qu'une fois, pour sa première date.
    if new.series_id is null or not exists (
      select 1 from public.events
       where series_id = new.series_id and (starts_at, id) < (new.starts_at, new.id)) then
      insert into public.notifications (kind, event_id)
      values (case when new.urgent then 'event_urgent' else 'event_created' end::public.notification_kind, new.id);
    end if;
    perform private.schedule_reminders(new);
    return null;
  end if;

  if new.cancelled_at is not null and old.cancelled_at is null then
    delete from public.notifications where event_id = new.id and processed_at is null;
    insert into public.notifications (kind, event_id) values ('event_cancelled', new.id);
  elsif new.cancelled_at is null
    and (new.starts_at, new.ends_at, new.location, new.reminder_minutes, new.audience, new.group_id)
        is distinct from (old.starts_at, old.ends_at, old.location, old.reminder_minutes, old.audience, old.group_id) then
    delete from public.notifications
     where event_id = new.id and kind = 'event_reminder' and processed_at is null;
    if (new.starts_at, new.ends_at, new.location) is distinct from (old.starts_at, old.ends_at, old.location) then
      insert into public.notifications (kind, event_id) values ('event_updated', new.id);
    end if;
    perform private.schedule_reminders(new);
  end if;
  return null;
end;
$$;
create trigger events_notify after insert or update on public.events
  for each row execute function private.events_notify();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger events_touch before update on public.events
  for each row execute function private.touch_updated_at();
create trigger documents_touch before update on public.documents
  for each row execute function private.touch_updated_at();

-- Un document nouveau, ou dont le contenu change, prévient ses lecteurs (INF-03).
create function private.documents_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.links, new.files) is distinct from (old.links, old.files) then
    delete from public.notifications where document_id = new.id and processed_at is null;
    insert into public.notifications (kind, document_id) values ('document_published', new.id);
  end if;
  return null;
end;
$$;
create trigger documents_notify after insert or update on public.documents
  for each row execute function private.documents_notify();

-- Les destinataires sont recalculés au moment de l'envoi : une limitation
-- décidée entre-temps coupe aussi les rappels déjà programmés (FAM-04).
create function private.notification_recipients(p_notification bigint)
returns table (profile_id uuid, locale text, email text, tokens text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.locale, p.email,
         coalesce((select array_agg(t.token) from public.push_tokens t where t.profile_id = p.id), '{}')
    from public.notifications n
    left join public.events e on e.id = n.event_id
    left join public.documents d on d.id = n.document_id
    join public.profiles p on p.status = 'active'
   where n.id = p_notification
     and (p.reminders or n.kind <> 'event_reminder')
     and case
       when n.kind = 'account_request' then private.is_admin(p.id)
       -- « Tout le monde » : on prévient les familles et l'équipe.
       when n.kind = 'document_published'
         then private.can_see(p.id, case d.audience when 'public' then 'families' else d.audience end, d.group_id, 'documents')
       else private.can_see(p.id, case e.audience when 'public' then 'families' else e.audience end, e.group_id, 'events')
     end;
$$;
revoke all on function private.notification_recipients(bigint) from public;

-- Droits d'accès -------------------------------------------------------------
-- On retire d'abord les droits que Supabase donne par défaut.

revoke all on
  public.profiles, public.groups, public.team_members, public.team_groups, public.children,
  public.child_links, public.link_restrictions, public.account_requests, public.invitations,
  public.invitation_links, public.events, public.event_responses, public.documents, public.push_tokens,
  public.notifications, public.audit_log
from anon, authenticated;

grant select on public.groups, public.events, public.documents to anon, authenticated;
grant select on
  public.profiles, public.team_members, public.team_groups, public.children, public.child_links,
  public.link_restrictions, public.account_requests, public.invitations, public.invitation_links,
  public.event_responses, public.audit_log
to authenticated;
grant update (first_name, last_name, phone, locale, reminders) on public.profiles to authenticated;
grant insert, update, delete on public.children, public.events, public.event_responses, public.documents to authenticated;
grant delete on public.invitations, public.push_tokens to authenticated;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.team_members enable row level security;
alter table public.team_groups enable row level security;
alter table public.children enable row level security;
alter table public.child_links enable row level security;
alter table public.link_restrictions enable row level security;
alter table public.account_requests enable row level security;
alter table public.invitations enable row level security;
alter table public.invitation_links enable row level security;
alter table public.events enable row level security;
alter table public.event_responses enable row level security;
alter table public.documents enable row level security;
alter table public.push_tokens enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;

create policy groups_read on public.groups for select using (true);

create policy profiles_read on public.profiles for select to authenticated
  using (private.can_see_profile(auth.uid(), id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy team_members_read on public.team_members for select to authenticated
  using (profile_id = auth.uid() or private.is_admin(auth.uid()));
create policy team_groups_read on public.team_groups for select to authenticated
  using (profile_id = auth.uid() or private.is_admin(auth.uid()));

create policy children_read on public.children for select to authenticated
  using (private.can_see_child(auth.uid(), id));
create policy children_admin_insert on public.children for insert to authenticated
  with check (private.is_admin(auth.uid()));
create policy children_admin_update on public.children for update to authenticated
  using (private.is_admin(auth.uid())) with check (private.is_admin(auth.uid()));
create policy children_admin_delete on public.children for delete to authenticated
  using (private.is_admin(auth.uid()));

-- Un parent lit son propre lien, jamais celui de l'autre parent (FAM-05).
create policy child_links_read on public.child_links for select to authenticated
  using (
    private.is_admin(auth.uid())
    or (profile_id = auth.uid() and private.is_active(auth.uid()))
    or exists (select 1 from public.children c
                where c.id = child_id and private.in_team_group(auth.uid(), c.group_id))
  );

create policy link_restrictions_admin on public.link_restrictions for select to authenticated
  using (private.is_admin(auth.uid()));

create policy account_requests_read on public.account_requests for select to authenticated
  using (profile_id = auth.uid() or (private.is_admin(auth.uid()) and status <> 'unverified'));

create policy invitations_admin_read on public.invitations for select to authenticated
  using (private.is_admin(auth.uid()));
create policy invitations_admin_delete on public.invitations for delete to authenticated
  using (private.is_admin(auth.uid()));
create policy invitation_links_admin_read on public.invitation_links for select to authenticated
  using (private.is_admin(auth.uid()));

create policy events_read on public.events for select to anon, authenticated
  using (audience = 'public' or private.can_see(auth.uid(), audience, group_id, 'events'));
create policy events_insert on public.events for insert to authenticated
  with check (private.can_manage(auth.uid(), audience, group_id));
create policy events_update on public.events for update to authenticated
  using (private.can_manage(auth.uid(), audience, group_id))
  with check (private.can_manage(auth.uid(), audience, group_id));
create policy events_delete on public.events for delete to authenticated
  using (private.can_manage(auth.uid(), audience, group_id));

create policy responses_read on public.event_responses for select to authenticated
  using (
    profile_id = auth.uid()
    or exists (select 1 from public.events e
                where e.id = event_id and private.can_manage(auth.uid(), e.audience, e.group_id))
  );
create policy responses_insert on public.event_responses for insert to authenticated
  with check (profile_id = auth.uid() and private.can_respond(auth.uid(), event_id));
create policy responses_update on public.event_responses for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and private.can_respond(auth.uid(), event_id));
create policy responses_delete on public.event_responses for delete to authenticated
  using (profile_id = auth.uid());

create policy documents_read on public.documents for select to anon, authenticated
  using (audience = 'public' or private.can_see(auth.uid(), audience, group_id, 'documents'));
create policy documents_insert on public.documents for insert to authenticated
  with check (private.can_manage(auth.uid(), audience, group_id));
create policy documents_update on public.documents for update to authenticated
  using (private.can_manage(auth.uid(), audience, group_id))
  with check (private.can_manage(auth.uid(), audience, group_id));
create policy documents_delete on public.documents for delete to authenticated
  using (private.can_manage(auth.uid(), audience, group_id));

-- Les PDF sont dans un espace privé. On lit un fichier seulement si on voit son document.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 52428800, '{application/pdf}');
create policy mpe_documents_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'documents' and exists (
    select 1 from public.documents d, jsonb_each_text(d.files) f where f.value = name));
create policy mpe_documents_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and private.is_team(auth.uid()));
create policy mpe_documents_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and private.is_admin(auth.uid()));

create policy push_tokens_delete_own on public.push_tokens for delete to authenticated
  using (profile_id = auth.uid());

create policy audit_admin on public.audit_log for select to authenticated
  using (private.is_admin(auth.uid()));

-- Fonctions appelables depuis l'application : connecté uniquement.
revoke execute on function
  public.complete_my_request(text, text),
  public.accept_account_request(uuid, jsonb),
  public.answer_account_request(uuid, public.request_status, text),
  public.set_link_rights(uuid, boolean, boolean, boolean, boolean, text),
  public.end_child_link(uuid),
  public.link_adult(uuid, text, text, text, public.link_relation, boolean),
  public.set_team_member(text, boolean, boolean, text[]),
  public.import_families(jsonb),
  public.export_families(),
  public.my_account(),
  public.delete_my_account(),
  public.register_push_token(text, text)
from public, anon;
grant execute on function
  public.complete_my_request(text, text),
  public.accept_account_request(uuid, jsonb),
  public.answer_account_request(uuid, public.request_status, text),
  public.set_link_rights(uuid, boolean, boolean, boolean, boolean, text),
  public.end_child_link(uuid),
  public.link_adult(uuid, text, text, text, public.link_relation, boolean),
  public.set_team_member(text, boolean, boolean, text[]),
  public.import_families(jsonb),
  public.export_families(),
  public.my_account(),
  public.delete_my_account(),
  public.register_push_token(text, text)
to authenticated;

-- Le service d'envoi des notifications passe par la clé serveur.
grant all on all tables in schema public to service_role;

-- Fonctions internes : seules celles que les règles ci-dessus appellent restent ouvertes.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.is_active(uuid), private.is_admin(uuid), private.is_team(uuid),
  private.in_team_group(uuid, text), private.can_see(uuid, public.audience, text, text),
  private.can_manage(uuid, public.audience, text), private.can_see_child(uuid, uuid),
  private.can_see_profile(uuid, uuid), private.can_respond(uuid, uuid)
to anon, authenticated;
