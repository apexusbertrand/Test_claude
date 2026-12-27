-- Suite de 10_regles.sql, sur une famille neuve : D et E sont séparés, parents de Zoé (Comètes).
\set ON_ERROR_STOP on
reset role;
select tests.signup('d', true), tests.signup('e', true), tests.signup('educ2', true);
insert into public.children (id, first_name, last_name, group_id) values (tests.id('zoe'), 'Zoé', 'Test', 'cometes');
select tests.login('admin');
select public.accept_account_request(r.id, jsonb_build_array(jsonb_build_object('child_id', tests.id('zoe'))))
  from public.account_requests r where r.profile_id in (tests.id('d'), tests.id('e'));
select public.set_team_member('educ2@exemple.test', true, false, '{constellations}');

select tests.login('d');
select tests.ok('D : une ligne par enfant avant tout message', (select count(*) from public.my_conversations()) = 1);
create temp table conv as select (public.send_message(tests.id('zoe'), tests.id('d'), ' Bonjour ') ->> 'conversation_id')::uuid as id;
grant select on conv to authenticated;
select public.send_message(tests.id('zoe'), tests.id('d'), 'Encore moi');
select tests.ok('D relit ses messages', (select array_agg(body order by id) from public.conversation_messages((select id from conv))) = '{Bonjour,"Encore moi"}');
select tests.refused('pas de lecture directe des messages', 'select * from public.messages', 'permission denied');
select tests.refused('message vide refusé', $$select public.send_message(tests.id('zoe'), tests.id('d'), '  ')$$, 'check constraint');

select tests.login('e');
select tests.ok('E : sa propre ligne, sans message ni trace de D', (select bool_and(parent_id = tests.id('e') and last_at is null) and count(*) = 1 from public.my_conversations()));
select tests.refused('E ne lit pas la conversation de D', 'select * from public.conversation_messages((select id from conv))', 'conversation_not_found');
select tests.refused('E n''écrit pas à la place de D', $$select public.send_message(tests.id('zoe'), tests.id('d'), 'x')$$, 'conversation_not_found');

select tests.login('educ2');
select tests.ok('éducateur d''une autre ambiance : rien', (select count(*) from public.my_conversations()) = 0 and (select count(*) from public.message_contacts()) = 0);
select tests.refused('éducateur d''une autre ambiance : lecture refusée', 'select * from public.conversation_messages((select id from conv))', 'conversation_not_found');

select tests.login('educ');
select tests.ok('l''éducateur a deux messages non lus', (select unread from public.my_conversations() where conversation_id = (select id from conv)) = 2);
select tests.ok('l''éducateur les ouvre', (select count(*) from public.conversation_messages((select id from conv))) = 2);
select tests.ok('ils sont lus', (select unread from public.my_conversations() where conversation_id = (select id from conv)) = 0);
select public.send_message(tests.id('zoe'), tests.id('d'), 'Réponse');
select tests.refused('l''éducateur ne retire pas le message d''un parent', $$select public.remove_message((select min(id) from public.conversation_messages((select id from conv))))$$, 'message_not_found');
select tests.login('d');
select tests.ok('D a une réponse non lue', (select unread from public.my_conversations()) = 1);
select public.report_message((select max(id) from public.conversation_messages((select id from conv))), 'Test');

-- Direction
reset role;
select count(*) as avant from public.audit_log where entity = 'conversations' and action = 'read' \gset
select tests.login('admin');
select tests.ok('la direction lit la conversation', (select count(*) from public.conversation_messages((select id from conv))) = 3);
select tests.ok('sa lecture est au journal', (select count(*) from public.audit_log where entity = 'conversations' and action = 'read') = :avant + 1);
select tests.ok('le signalement lui arrive', (select count(*) from public.open_reports()) = 1);
select public.close_report((select id from public.open_reports()));
select tests.ok('signalement traité', (select count(*) from public.open_reports()) = 0);
select public.remove_message((select max(id) from public.conversation_messages((select id from conv))));
select public.block_conversation((select id from conv), true);
select tests.login('d');
select tests.ok('message retiré : la mention reste, le texte disparaît', (select removed and body = '' from public.conversation_messages((select id from conv)) order by id desc limit 1));
select tests.refused('D bloqué n''écrit plus', $$select public.send_message(tests.id('zoe'), tests.id('d'), 'x')$$, 'conversation_blocked');
select tests.refused('D ne se débloque pas', 'select public.block_conversation((select id from conv), false)', 'admin_required');

-- Notifications et horaires
reset role;
select tests.ok('deux messages d''affilée : une seule notification pour l''équipe',
  (select count(*) from public.notifications where conversation_id = (select id from conv) and for_team) = 1);
select tests.ok('elle va à l''éducateur de l''ambiance',
  (select array_agg(r.email) from public.notifications n, private.message_recipients(n.id) r where n.conversation_id = (select id from conv) and n.for_team) = '{educ@exemple.test}');
select tests.ok('la réponse prévient D, pas E',
  (select array_agg(r.email) from public.notifications n, private.message_recipients(n.id) r where n.conversation_id = (select id from conv) and not n.for_team) = '{d@exemple.test}');
select tests.ok('jeudi 10 h : tout de suite', private.next_available('2027-01-14 10:00 Europe/Paris') = '2027-01-14 10:00 Europe/Paris');
select tests.ok('jeudi 18 h : vendredi 8 h', private.next_available('2027-01-14 18:00 Europe/Paris') = '2027-01-15 08:00 Europe/Paris');
select tests.ok('mardi soir : jeudi 8 h, pas mercredi', private.next_available('2027-01-12 19:00 Europe/Paris') = '2027-01-14 08:00 Europe/Paris');
select tests.ok('vendredi soir : lundi 8 h', private.next_available('2027-01-15 20:00 Europe/Paris') = '2027-01-18 08:00 Europe/Paris');
select tests.ok('lundi 6 h : 8 h le jour même', private.next_available('2027-01-11 06:00 Europe/Paris') = '2027-01-11 08:00 Europe/Paris');

-- Limitation
select tests.login('admin');
select public.set_link_rights((select id from public.child_links where profile_id = tests.id('d')), true, true, false, true, 'Décision de l''école');
select tests.login('d');
select tests.ok('messagerie coupée pour D, le reste continue', (select count(*) from public.my_conversations()) = 0 and (select count(*) from public.events) > 1);
select tests.refused('D ne relit plus la conversation', 'select * from public.conversation_messages((select id from conv))', 'conversation_not_found');
select tests.login('e');
select tests.ok('E écrit toujours', public.send_message(tests.id('zoe'), tests.id('e'), 'Bonjour') ? 'delayed');
select tests.login('anon');
select tests.refused('visiteur : pas de messagerie', 'select * from public.my_conversations()', 'permission denied');
