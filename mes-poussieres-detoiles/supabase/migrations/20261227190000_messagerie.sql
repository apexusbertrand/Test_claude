-- Messagerie privée entre un parent et l'équipe (MSG-01 à MSG-10).
-- Une conversation = un parent + un enfant. L'autre parent n'en sait rien.
-- Aucune lecture directe des tables : tout passe par les fonctions ci-dessous,
-- ce qui permet d'inscrire au journal chaque lecture par la direction.

alter type public.notification_kind add value 'message';
alter type public.notification_kind add value 'message_reported';

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  blocked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (child_id, parent_id)
);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  from_team boolean not null,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index messages_conversation_idx on public.messages (conversation_id, id);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id bigint not null references public.messages (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  unique (message_id, reporter_id)
);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  last_message_id bigint not null default 0,
  primary key (conversation_id, profile_id)
);

alter table public.notifications
  add column conversation_id uuid references public.conversations (id) on delete cascade,
  add column for_team boolean not null default false;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reports enable row level security;
alter table public.conversation_reads enable row level security;
revoke all on public.conversations, public.messages, public.message_reports, public.conversation_reads from anon, authenticated;
grant all on public.conversations, public.messages, public.message_reports, public.conversation_reads to service_role;

-- Horaires de réponse : 8 h à 18 h, lundi, mardi, jeudi, vendredi (Q13) ----------

create function private.team_is_available(t timestamptz) returns boolean
language sql immutable set search_path = '' as $$
  select extract(isodow from t at time zone 'Europe/Paris') in (1, 2, 4, 5)
     and extract(hour from t at time zone 'Europe/Paris') between 8 and 17;
$$;

create function private.next_available(t timestamptz) returns timestamptz
language plpgsql immutable set search_path = '' as $$
declare
  slot timestamp;
begin
  if private.team_is_available(t) then return t; end if;
  slot := date_trunc('day', t at time zone 'Europe/Paris') + interval '8 hours';
  while slot at time zone 'Europe/Paris' < t or not private.team_is_available(slot at time zone 'Europe/Paris') loop
    slot := slot + interval '1 day';
  end loop;
  return slot at time zone 'Europe/Paris';
end;
$$;

-- Droits ----------------------------------------------------------------------

create function private.parent_can_write(p uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p) and exists (
    select 1 from private.active_links where profile_id = p and child_id = c and see_messages);
$$;

create function private.is_team_of_child(p uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.children k where k.id = c and private.in_team_group(p, k.group_id));
$$;

-- « parent », « team », « direction » (administrateur hors de cette ambiance) ou null.
create function private.conversation_role(p uuid, conv public.conversations) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when conv.parent_id = p then case when private.parent_can_write(p, conv.child_id) then 'parent' end
    when private.is_team_of_child(p, conv.child_id) then 'team'
    when private.is_admin(p) then 'direction' end;
$$;

-- Fonctions appelées par l'application ----------------------------------------

-- Conversations de l'utilisateur. Un parent voit une ligne par enfant, même sans message.
create function public.my_conversations() returns table (
  conversation_id uuid, child_id uuid, child_name text, group_id text, parent_id uuid, parent_name text,
  role text, last_at timestamptz, unread bigint, blocked boolean
)
language sql stable security definer set search_path = '' as $$
  with pairs as (
    select l.child_id, l.profile_id as parent_id, c.id as conv
      from private.active_links l
      left join public.conversations c on c.child_id = l.child_id and c.parent_id = l.profile_id
     where l.profile_id = auth.uid() and l.see_messages and private.is_active(auth.uid())
    union
    select c.child_id, c.parent_id, c.id from public.conversations c
     where private.is_team(auth.uid())
       and (private.is_admin(auth.uid()) or private.is_team_of_child(auth.uid(), c.child_id))
  )
  select p.conv, k.id, k.first_name || ' ' || k.last_name, k.group_id, p.parent_id, pr.first_name || ' ' || pr.last_name,
         case when p.parent_id = auth.uid() then 'parent'
              when private.is_team_of_child(auth.uid(), k.id) then 'team' else 'direction' end,
         (select max(m.created_at) from public.messages m where m.conversation_id = p.conv),
         case when p.parent_id = auth.uid() or private.is_team_of_child(auth.uid(), k.id) then (
           select count(*) from public.messages m
            where m.conversation_id = p.conv and m.removed_at is null
              and m.from_team = (p.parent_id = auth.uid())
              and m.id > coalesce((select r.last_message_id from public.conversation_reads r
                                    where r.conversation_id = p.conv and r.profile_id = auth.uid()), 0)) else 0 end,
         coalesce((select c.blocked_at is not null from public.conversations c where c.id = p.conv), false)
    from pairs p
    join public.children k on k.id = p.child_id
    join public.profiles pr on pr.id = p.parent_id
   order by 8 desc nulls last, 3;
$$;

create function public.conversation_messages(p_conversation uuid) returns table (
  id bigint, author_name text, from_team boolean, mine boolean, body text, created_at timestamptz, removed boolean, reported boolean
)
language plpgsql security definer set search_path = '' as $$
declare
  conv public.conversations;
  who text;
begin
  select * into conv from public.conversations c where c.id = p_conversation;
  who := private.conversation_role(auth.uid(), conv);
  if conv.id is null or who is null then
    raise exception 'conversation_not_found' using errcode = '42501';
  end if;
  if who = 'direction' then
    insert into public.audit_log (actor, action, entity, entity_id) values (auth.uid(), 'read', 'conversations', conv.id::text);
  else
    insert into public.conversation_reads (conversation_id, profile_id, last_message_id)
    values (conv.id, auth.uid(), coalesce((select max(m.id) from public.messages m where m.conversation_id = conv.id), 0))
    on conflict (conversation_id, profile_id) do update set last_message_id = excluded.last_message_id;
  end if;
  return query
    select m.id, coalesce(p.first_name, ''), m.from_team, coalesce(m.author_id = auth.uid(), false),
           case when m.removed_at is null then m.body else '' end, m.created_at, m.removed_at is not null,
           exists (select 1 from public.message_reports r where r.message_id = m.id and r.reporter_id = auth.uid())
      from public.messages m left join public.profiles p on p.id = m.author_id
     where m.conversation_id = conv.id order by m.id;
end;
$$;

-- Envoie un message et crée la conversation si besoin. « delayed » : l'équipe est
-- hors horaires, l'application affiche alors la réponse automatique (MSG-07).
create function public.send_message(p_child uuid, p_parent uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  conv public.conversations;
  by_parent boolean := p_parent = auth.uid();
  open_at timestamptz := private.next_available(now());
begin
  if by_parent then
    if not private.parent_can_write(auth.uid(), p_child) then
      raise exception 'conversation_not_found' using errcode = '42501';
    end if;
  elsif not (private.is_admin(auth.uid()) or private.is_team_of_child(auth.uid(), p_child))
     or not private.parent_can_write(p_parent, p_child) then
    raise exception 'conversation_not_found' using errcode = '42501';
  end if;

  insert into public.conversations (child_id, parent_id) values (p_child, p_parent)
  on conflict (child_id, parent_id) do nothing;
  select * into conv from public.conversations where child_id = p_child and parent_id = p_parent;
  if by_parent and conv.blocked_at is not null then
    raise exception 'conversation_blocked';
  end if;

  insert into public.messages (conversation_id, author_id, from_team, body)
  values (conv.id, auth.uid(), not by_parent, trim(p_body));

  -- Plusieurs messages d'affilée ne font qu'une notification.
  if not exists (select 1 from public.notifications n where n.conversation_id = conv.id and n.kind = 'message'
                    and n.for_team = by_parent and n.processed_at is null) then
    insert into public.notifications (kind, conversation_id, for_team, send_at)
    values ('message', conv.id, by_parent, case when by_parent then open_at else now() end);
  end if;
  return jsonb_build_object('conversation_id', conv.id, 'delayed', by_parent and open_at > now());
end;
$$;

create function public.remove_message(p_message bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set removed_at = now()
   where id = p_message and removed_at is null and (author_id = auth.uid() or private.is_admin(auth.uid()));
  if not found then
    raise exception 'message_not_found' using errcode = '42501';
  end if;
  insert into public.audit_log (actor, action, entity, entity_id) values (auth.uid(), 'delete', 'messages', p_message::text);
end;
$$;

create function public.report_message(p_message bigint, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  conv public.conversations;
begin
  select c.* into conv from public.conversations c join public.messages m on m.conversation_id = c.id where m.id = p_message;
  if conv.id is null or private.conversation_role(auth.uid(), conv) is null then
    raise exception 'message_not_found' using errcode = '42501';
  end if;
  insert into public.message_reports (message_id, reporter_id, reason)
  values (p_message, auth.uid(), left(coalesce(p_reason, ''), 1000)) on conflict do nothing;
  if found then
    insert into public.notifications (kind) values ('message_reported');
  end if;
end;
$$;

create function public.open_reports() returns table (
  id uuid, message_id bigint, conversation_id uuid, body text, author_name text, reason text, created_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select r.id, m.id, m.conversation_id, m.body, coalesce(p.first_name || ' ' || p.last_name, ''), r.reason, r.created_at
      from public.message_reports r join public.messages m on m.id = r.message_id left join public.profiles p on p.id = m.author_id
     where r.handled_at is null order by r.created_at;
end;
$$;

create function public.close_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.message_reports set handled_at = now() where id = p_report;
end;
$$;

create function public.block_conversation(p_conversation uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.conversations set blocked_at = case when p_blocked then now() end where id = p_conversation;
  insert into public.audit_log (actor, action, entity, entity_id)
  values (auth.uid(), case when p_blocked then 'block' else 'unblock' end, 'conversations', p_conversation::text);
end;
$$;

-- Personnes à qui l'équipe peut écrire : les adultes reliés aux enfants de son ambiance.
create function public.message_contacts() returns table (child_id uuid, child_name text, group_id text, parent_id uuid, parent_name text)
language sql stable security definer set search_path = '' as $$
  select k.id, k.first_name || ' ' || k.last_name, k.group_id, p.id, p.first_name || ' ' || p.last_name
    from private.active_links l
    join public.children k on k.id = l.child_id
    join public.profiles p on p.id = l.profile_id and p.status = 'active'
   where l.see_messages and (private.is_admin(auth.uid()) or private.in_team_group(auth.uid(), k.group_id))
   order by 2, 5;
$$;

-- Destinataires des notifications de messages. Le texte du message n'y figure jamais (MSG-06).
create function private.message_recipients(p_notification bigint)
returns table (profile_id uuid, locale text, email text, tokens text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.locale, p.email,
         coalesce((select array_agg(t.token) from public.push_tokens t where t.profile_id = p.id), '{}')
    from public.notifications n
    left join public.conversations c on c.id = n.conversation_id
    join public.profiles p on p.status = 'active'
   where n.id = p_notification
     and case when n.kind::text = 'message_reported' then private.is_admin(p.id)
              when n.for_team then private.is_team_of_child(p.id, c.child_id)
              else p.id = c.parent_id and private.parent_can_write(p.id, c.child_id) end;
$$;

revoke execute on function
  public.my_conversations(), public.conversation_messages(uuid), public.send_message(uuid, uuid, text),
  public.remove_message(bigint), public.report_message(bigint, text), public.open_reports(), public.close_report(uuid),
  public.block_conversation(uuid, boolean), public.message_contacts()
from public, anon;
grant execute on function
  public.my_conversations(), public.conversation_messages(uuid), public.send_message(uuid, uuid, text),
  public.remove_message(bigint), public.report_message(bigint, text), public.open_reports(), public.close_report(uuid),
  public.block_conversation(uuid, boolean), public.message_contacts()
to authenticated;
revoke execute on function
  private.team_is_available(timestamptz), private.next_available(timestamptz), private.parent_can_write(uuid, uuid),
  private.is_team_of_child(uuid, uuid), private.conversation_role(uuid, public.conversations), private.message_recipients(bigint)
from public, anon, authenticated;
