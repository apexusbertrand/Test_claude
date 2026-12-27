-- Vérifie les règles d'accès sur la famille recomposée du cahier des charges.
--   Parent A : Léa. Parent B : Léa et Tom. Parent C : Tom.
-- Toutes les données sont fictives.

\set ON_ERROR_STOP on
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.id(who text) returns uuid language sql immutable as $$ select md5(who)::uuid $$;

create function tests.login(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '', false);
    perform set_config('role', 'anon', false);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', tests.id(who))::text, false);
    perform set_config('role', 'authenticated', false);
  end if;
end $$;

create function tests.ok(label text, condition boolean) returns void language plpgsql as $$
begin
  if condition is not true then raise exception 'ECHEC : %', label; end if;
  raise notice 'ok   %', label;
end $$;

-- Vérifie qu'une commande est refusée, et pour la bonne raison.
create function tests.refused(label text, command text, expected text) returns void language plpgsql as $$
begin
  begin
    execute command;
  exception when others then
    if sqlerrm not ilike '%' || expected || '%' then
      raise exception 'ECHEC : % (refus inattendu : %)', label, sqlerrm;
    end if;
    raise notice 'ok   %', label;
    return;
  end;
  raise exception 'ECHEC : % (accepté)', label;
end $$;

create function tests.signup(who text, verified boolean) returns void language sql as $$
  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
  values (tests.id(who), who || '@exemple.test',
          json_build_object('first_name', who, 'last_name', 'Test', 'children_names', 'Léa', 'locale', 'fr')::jsonb,
          case when verified then now() end);
$$;
grant execute on all functions in schema tests to anon, authenticated;

-- Mise en place --------------------------------------------------------------
select tests.signup('admin', true);
select private.bootstrap_admin('admin@exemple.test');
select tests.refused('un seul amorçage d''administrateur', $$select private.bootstrap_admin('admin@exemple.test')$$, 'an_admin_already_exists');

select tests.signup('a', false);
select tests.signup('b', true);
select tests.signup('curieux', true);
select tests.signup('educ', true);

insert into public.children (id, first_name, last_name, group_id, photo_consent) values
  (tests.id('lea'), 'Léa', 'Test', 'cometes', 'public'),
  (tests.id('tom'), 'Tom', 'Test', 'constellations', 'none');
insert into public.events (id, title, starts_at, ends_at, audience, group_id, rsvp) values
  (tests.id('e-public'), '{"fr":"Porte ouverte"}', now() + interval '20 days', now() + interval '20 days', 'public', null, false),
  (tests.id('e-familles'), '{"fr":"Fête","en":"Party"}', now() + interval '20 days', now() + interval '20 days', 'families', null, true),
  (tests.id('e-cometes'), '{"fr":"Sortie"}', now() + interval '20 days', now() + interval '20 days', 'group', 'cometes', true),
  (tests.id('e-constel'), '{"fr":"Bivouac"}', now() + interval '20 days', now() + interval '20 days', 'group', 'constellations', false),
  (tests.id('e-equipe'), '{"fr":"Réunion"}', now() + interval '20 days', now() + interval '20 days', 'team', null, false);

insert into public.documents (id, kind, title, links, files, audience, group_id) values
  (tests.id('d-journal'), 'newsletter', '{"fr":"Journal"}', '{}', '{"fr":"journal/fr.pdf"}', 'families', null),
  (tests.id('d-cometes'), 'other', '{"fr":"Liste de matériel"}', '{"fr":"https://exemple.test/liste"}', '{}', 'group', 'cometes'),
  (tests.id('d-public'), 'guide', '{"fr":"Plaquette"}', '{"fr":"https://exemple.test/plaquette"}', '{}', 'public', null);
insert into storage.objects (bucket_id, name) values ('documents', 'journal/fr.pdf'), ('documents', 'orphelin.pdf');
select tests.refused('un document sans lien ni fichier est refusé', $$insert into public.documents (title) values ('{"fr":"X"}')$$, 'check constraint');
select tests.refused('un journal ne peut pas être public', $$insert into public.documents (kind, title, links, audience) values ('newsletter', '{"fr":"X"}', '{"fr":"https://exemple.test"}', 'public')$$, 'check constraint');
select tests.refused('un lien non sécurisé est refusé', $$insert into public.documents (title, links) values ('{"fr":"X"}', '{"fr":"javascript:alert(1)"}')$$, 'check constraint');

-- Comptes --------------------------------------------------------------------
select tests.login('anon');
select tests.ok('visiteur : seulement les événements publics', (select array_agg(title ->> 'fr') from public.events) = '{Porte ouverte}');
select tests.ok('visiteur : seulement les documents publics', (select array_agg(title ->> 'fr') from public.documents) = '{Plaquette}');
select tests.ok('visiteur : aucun fichier privé', (select count(*) from storage.objects) = 0);
select tests.refused('visiteur : aucun enfant', 'select * from public.children', 'permission denied');
select tests.refused('visiteur : aucun profil', 'select * from public.profiles', 'permission denied');
select tests.refused('visiteur : pas d''export', 'select * from public.export_families()', 'permission denied');

select tests.login('b');
select tests.ok('compte en attente : seulement le public', (select count(*) from public.events) = 1);
select tests.ok('compte en attente : statut visible', public.my_account() ->> 'status' = 'pending');
select tests.refused('un compte ne s''active pas lui-même', $$update public.profiles set status = 'active'$$, 'permission denied');
select tests.refused('un parent ne se nomme pas administrateur', $$insert into public.team_members values (tests.id('b'), 'admin')$$, 'permission denied');
select tests.refused('un parent n''accepte pas une demande',
  $$select public.accept_account_request(gen_random_uuid(), '[{}]')$$, 'admin_required');

select tests.login('admin');
select tests.ok('une adresse non vérifiée n''arrive pas chez l''administrateur',
  not exists (select 1 from public.account_requests where profile_id = tests.id('a')));
reset role;
update auth.users set email_confirmed_at = now() where id = tests.id('a');
select tests.login('admin');
select tests.ok('une fois vérifiée, elle arrive',
  (select status from public.account_requests where profile_id = tests.id('a')) = 'pending');
select tests.refused('accepter sans enfant est impossible',
  format('select public.accept_account_request(%L, %L)', (select id from public.account_requests where profile_id = tests.id('a')), '[]'),
  'child_link_required');
select public.accept_account_request((select id from public.account_requests where profile_id = tests.id('a')),
  jsonb_build_array(jsonb_build_object('child_id', tests.id('lea'))));
select public.accept_account_request((select id from public.account_requests where profile_id = tests.id('b')),
  jsonb_build_array(jsonb_build_object('child_id', tests.id('lea')), jsonb_build_object('child_id', tests.id('tom'))));
select tests.refused('refuser demande un motif',
  format('select public.answer_account_request(%L, %L, %L)', (select id from public.account_requests where profile_id = tests.id('curieux')), 'refused', ' '),
  'note_required');
select public.answer_account_request((select id from public.account_requests where profile_id = tests.id('curieux')), 'needs_info', 'Quel enfant ?');
select tests.login('curieux');
select public.complete_my_request('Aucun', 'Je voulais voir');
select tests.ok('le demandeur complète sa demande', public.my_account() -> 'request' ->> 'status' = 'pending');
select tests.login('admin');
select public.answer_account_request((select id from public.account_requests where profile_id = tests.id('curieux')), 'refused', 'Pas de lien avec l''école');
select tests.login('curieux');
select tests.ok('refusé : rien de réservé', (select count(*) from public.events) = 1 and (select count(*) from public.children) = 0);

-- Import, avec invitation du parent C -----------------------------------------
select tests.login('admin');
select tests.ok('import : un enfant existant, une invitation',
  public.import_families(jsonb_build_array(
    jsonb_build_object('child_first_name','tom','child_last_name','TEST','group_id','constellations','photo_consent','private',
      'first_name','c','last_name','Autre','email','C@exemple.test','phone','0600000000','relation','parent','parental_authority',true)))
  = '{"children_created":0,"links_created":0,"invitations_created":1}');
select tests.ok('import : l''autorisation de photo est reprise',
  (select photo_consent from public.children where id = tests.id('tom')) = 'private');
select tests.refused('import : une ligne fausse annule tout et donne son numéro',
  $$select public.import_families('[{"child_first_name":"Zoé","child_last_name":"X","group_id":"cometes"},{"child_first_name":"Max","child_last_name":"X","group_id":"inconnu"}]')$$, 'import_line_2');
select tests.ok('import : rien n''a été créé à moitié', not exists (select 1 from public.children where first_name = 'Zoé'));
reset role;
select tests.signup('c', false);
select tests.login('c');
select tests.ok('invité non vérifié : pas encore ouvert', public.my_account() ->> 'status' = 'pending');
reset role;
update auth.users set email_confirmed_at = now() where id = tests.id('c');
select tests.login('c');
select tests.ok('invité vérifié : compte ouvert et relié à Tom',
  public.my_account() ->> 'status' = 'active' and public.my_account() -> 'children' -> 0 ->> 'first_name' = 'Tom');

-- Parents séparés --------------------------------------------------------------
select tests.login('a');
select tests.ok('A voit Léa seulement', (select array_agg(first_name) from public.children) = '{Léa}');
select tests.ok('A voit public, familles et Comètes',
  (select array_agg(title ->> 'fr' order by title ->> 'fr') from public.events) = '{Fête,Porte ouverte,Sortie}');
select tests.ok('A lit le journal et le document des Comètes', (select count(*) from public.documents) = 3);
select tests.ok('A ouvre le PDF du journal, pas un fichier isolé', (select array_agg(name) from storage.objects) = '{journal/fr.pdf}');
select tests.refused('A ne dépose pas de fichier', $$insert into storage.objects (bucket_id, name) values ('documents', 'x.pdf')$$, 'row-level security');
select tests.ok('A ne voit que son lien', (select count(*) from public.child_links) = 1);
select tests.ok('A ne voit que son profil', (select count(*) from public.profiles) = 1);
insert into public.event_responses (event_id, coming, headcount) values (tests.id('e-familles'), true, 2);
select tests.refused('A ne répond pas à la place de B',
  $$insert into public.event_responses (event_id, profile_id, coming) values (tests.id('e-familles'), tests.id('b'), true)$$, 'row-level security');
select tests.refused('A ne répond pas à un événement sans réponse demandée',
  $$insert into public.event_responses (event_id, coming) values (tests.id('e-public'), true)$$, 'row-level security');

select tests.login('b');
select tests.ok('B voit Léa et Tom', (select count(*) from public.children) = 2);
select tests.ok('B voit les quatre événements des familles', (select count(*) from public.events) = 4);
select tests.ok('B ne voit pas la réponse de A', (select count(*) from public.event_responses) = 0);
insert into public.event_responses (event_id, coming, headcount) values (tests.id('e-familles'), false, 0);
select tests.refused('B ne crée pas d''événement',
  $$insert into public.events (title, starts_at, ends_at) values ('{"fr":"X"}', now(), now())$$, 'row-level security');

-- Équipe -----------------------------------------------------------------------
select tests.login('admin');
select public.set_team_member('educ@exemple.test', true, false, '{cometes}');
select tests.login('educ');
select tests.ok('l''éducateur voit les enfants de son ambiance', (select array_agg(first_name) from public.children) = '{Léa}');
select tests.ok('l''éducateur ne voit pas les réponses d''un événement de toute l''école',
  (select count(*) from public.event_responses) = 0);
insert into public.events (title, starts_at, ends_at, audience, group_id) values ('{"fr":"Atelier"}', now() + interval '9 days', now() + interval '9 days', 'group', 'cometes');
select tests.refused('l''éducateur ne publie pas pour l''autre ambiance',
  $$insert into public.events (title, starts_at, ends_at, audience, group_id) values ('{"fr":"X"}', now(), now(), 'group', 'constellations')$$, 'row-level security');
select tests.refused('l''éducateur ne change pas les droits d''un parent',
  $$select public.set_link_rights(gen_random_uuid(), true, true, true, true, '')$$, 'admin_required');
select tests.ok('l''éducateur ne lit aucun motif', (select count(*) from public.link_restrictions) = 0);

select tests.login('admin');
select tests.ok('l''administrateur voit les deux réponses', (select count(*) from public.event_responses) = 2);

-- Limitation des droits ---------------------------------------------------------
create temp table lien as select id from public.child_links where profile_id = tests.id('a');
select tests.refused('limiter demande un motif',
  format('select public.set_link_rights(%L, false, false, false, false, %L)', (select id from lien), ''), 'reason_required');
reset role;
create temp table avant as select id from public.notifications where event_id = tests.id('e-cometes') and kind = 'event_reminder' limit 1;
select tests.ok('rappel : A et B avant la limitation',
  (select array_agg(email order by email) from private.notification_recipients((select id from avant)))
  = '{a@exemple.test,admin@exemple.test,b@exemple.test,educ@exemple.test}');
grant select on lien to authenticated;
select tests.login('admin');
select public.set_link_rights((select id from lien), false, false, false, false, 'Décision de l''école');
select tests.login('a');
select tests.ok('A limité : plus que le public', (select array_agg(title ->> 'fr') from public.events) = '{Porte ouverte}');
select tests.ok('A limité : plus de journal ni de PDF', (select count(*) from public.documents) = 1 and (select count(*) from storage.objects) = 0);
select tests.ok('A limité : ne lit pas le motif', (select count(*) from public.link_restrictions) = 0);
select tests.refused('A limité : ne lève pas la limitation', 'update public.child_links set see_events = true', 'permission denied');
select tests.login('b');
select tests.ok('B : rien ne change (4 familles + atelier)', (select count(*) from public.events) = 5);
select tests.ok('B : ne voit pas que A est limité', (select count(*) from public.link_restrictions) = 0 and (select bool_and(see_events) from public.child_links));
reset role;
select tests.ok('rappel déjà programmé : A n''est plus destinataire',
  not exists (select 1 from private.notification_recipients((select id from avant)) where email = 'a@exemple.test'));
select tests.ok('le journal garde la limitation et son auteur',
  exists (select 1 from public.audit_log where entity = 'link_restrictions' and actor = tests.id('admin')));

-- Notifications ------------------------------------------------------------------
select tests.ok('création : un avis et deux rappels',
  (select array_agg(kind order by kind) from public.notifications where event_id = tests.id('e-familles')) = '{event_created,event_reminder,event_reminder}');
update public.events set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = tests.id('e-familles');
select tests.ok('déplacement : rappels recalés',
  (select count(*) from public.notifications n join public.events e on e.id = n.event_id
    where n.event_id = tests.id('e-familles') and n.kind = 'event_reminder' and n.send_at in (e.starts_at - interval '7 days', e.starts_at - interval '1 day')) = 2);
update public.events set cancelled_at = now() where id = tests.id('e-familles');
select tests.ok('annulation : plus aucun rappel',
  (select array_agg(kind) from public.notifications where event_id = tests.id('e-familles') and processed_at is null) = '{event_cancelled}');
insert into public.events (title, starts_at, ends_at, audience, series_id)
  select '{"fr":"Chorale"}', now() + n * interval '7 days', now() + n * interval '7 days', 'families', tests.id('serie') from generate_series(2, 5) n;
select tests.ok('série : un seul avis de création',
  (select count(*) from public.notifications n join public.events e on e.id = n.event_id where e.series_id = tests.id('serie') and n.kind = 'event_created') = 1);

select tests.ok('journal publié : les familles sont prévenues, pas A limité',
  (select array_agg(d.email order by d.email) from public.notifications n, private.notification_recipients(n.id) d where n.document_id = tests.id('d-journal'))
  = '{admin@exemple.test,b@exemple.test,c@exemple.test,educ@exemple.test}');
select tests.login('b');
update public.profiles set reminders = false where id = tests.id('b');
reset role;
insert into public.events (id, title, starts_at, ends_at, audience, urgent) values
  (tests.id('e-neige'), '{"fr":"École fermée, neige"}', now() + interval '2 days', now() + interval '2 days', 'families', true);
select tests.ok('rappels coupés : B ne reçoit plus les rappels',
  not exists (select 1 from public.notifications n, private.notification_recipients(n.id) d
               where n.event_id = tests.id('e-neige') and n.kind = 'event_reminder' and d.email = 'b@exemple.test'));
select tests.ok('rappels coupés : B reçoit quand même l''alerte urgente',
  exists (select 1 from public.notifications n, private.notification_recipients(n.id) d
           where n.event_id = tests.id('e-neige') and n.kind = 'event_urgent' and d.email = 'b@exemple.test'));

-- Relier un adulte depuis la fiche de l'enfant ------------------------------------------
select tests.login('admin');
select tests.ok('adulte sans compte : invité', public.link_adult(tests.id('tom'), ' Nounou@Exemple.test', 'Nora', 'Test', 'authorized_adult', true) = 'invited');
select tests.ok('adulte autorisé : jamais d''autorité parentale',
  (select not l.parental_authority from public.invitation_links l join public.invitations i on i.id = l.invitation_id where i.email = 'nounou@exemple.test'));
select public.end_child_link((select id from public.child_links where child_id = tests.id('tom') and profile_id = tests.id('c')));
select tests.login('c');
select tests.ok('lien retiré : C perd Tom', (select count(*) from public.children) = 0);
select tests.login('admin');
select tests.ok('adulte avec compte : relié', public.link_adult(tests.id('tom'), 'c@exemple.test', '', '', 'parent', true) = 'linked');
select tests.refused('adresse mal écrite refusée', $$select public.link_adult(tests.id('tom'), 'c@exemple', '', '', 'parent', true)$$, 'email_address_invalid');
select tests.login('c');
select tests.ok('lien remis : C retrouve Tom', (select count(*) from public.children) = 1);
select tests.refused('un parent ne relie personne', $$select public.link_adult(tests.id('tom'), 'x@exemple.test', '', '', 'parent', true)$$, 'admin_required');

-- Départs -------------------------------------------------------------------------
select tests.login('admin');
update public.children set left_on = current_date where id = tests.id('tom');
select tests.login('c');
select tests.ok('enfant parti : C ne voit plus que le public', (select count(*) from public.events) = 1 and (select count(*) from public.children) = 0);
select tests.login('b');
select tests.ok('enfant parti : B garde Léa', (select array_agg(first_name) from public.children) = '{Léa}');
select tests.login('admin');
select tests.ok('export : une ligne par lien en cours', (select count(*) from public.export_families()) = 2);
insert into public.children (id, first_name, last_name, group_id) values (tests.id('seul'), 'Ana', 'Seule', 'cometes');
select tests.ok('export : un enfant sans adulte y figure', (select count(*) from public.export_families() where child_first_name = 'Ana' and email = '') = 1);
delete from public.children where id = tests.id('seul');
select tests.refused('le dernier administrateur ne peut pas partir', 'select public.delete_my_account()', 'last_admin');
select tests.login('b');
select public.delete_my_account();
reset role;
select tests.ok('compte supprimé : plus aucune trace de B',
  not exists (select 1 from public.profiles where id = tests.id('b')) and not exists (select 1 from public.child_links where profile_id = tests.id('b')));
select tests.login('anon');
select tests.refused('visiteur : fonctions internes fermées', $$select private.accept_profile(tests.id('curieux'))$$, 'permission denied');
