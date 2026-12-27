import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canCreateEvent, canManageEvent, canSeeEvent } from './visibility.ts';

const child = (group_id: string, see_events = true) => ({
  id: group_id, first_name: '', last_name: '', group_id, see_events, see_photos: true, see_messages: true, see_documents: true,
});
const parent = (...children: ReturnType<typeof child>[]) => ({ status: 'active' as const, roles: [], groups: [], children });
const educator = { status: 'active' as const, roles: ['educator' as const], groups: ['cometes'], children: [] };
const admin = { status: 'active' as const, roles: ['admin' as const], groups: [], children: [] };
const events = {
  public: { audience: 'public' as const, group_id: null },
  families: { audience: 'families' as const, group_id: null },
  cometes: { audience: 'group' as const, group_id: 'cometes' },
  constellations: { audience: 'group' as const, group_id: 'constellations' },
  team: { audience: 'team' as const, group_id: null },
};
const seen = (who: Parameters<typeof canSeeEvent>[0]) => Object.entries(events).filter(([, e]) => canSeeEvent(who, e)).map(([k]) => k).join(' ');

test('mêmes règles que la base', () => {
  assert.equal(seen(null), 'public');
  assert.equal(seen({ ...parent(child('cometes')), status: 'pending' }), 'public');
  assert.equal(seen(parent(child('cometes'))), 'public families cometes');
  assert.equal(seen(parent(child('cometes'), child('constellations'))), 'public families cometes constellations');
  assert.equal(seen(parent(child('cometes', false))), 'public');
  assert.equal(seen(educator), 'public families cometes team');
  assert.equal(seen(admin), 'public families cometes constellations team');
});

test('publication', () => {
  assert.ok(canManageEvent(educator, events.cometes));
  assert.ok(!canManageEvent(educator, events.constellations) && !canManageEvent(educator, events.families));
  assert.ok(canManageEvent(admin, events.team));
  assert.ok(!canCreateEvent(parent(child('cometes'))) && !canCreateEvent(null) && canCreateEvent(educator));
});
