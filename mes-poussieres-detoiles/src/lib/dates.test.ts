import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMonths, dayKey, eventDays, formatSpan, fromParis, monthGrid, parseTime, repeatDays, teamIsAvailable, timeKey,
} from './dates.ts';

test('heure de Paris, hiver et été', () => {
  assert.equal(fromParis('2027-01-14', '18:00').toISOString(), '2027-01-14T17:00:00.000Z');
  assert.equal(fromParis('2027-06-14', '18:00').toISOString(), '2027-06-14T16:00:00.000Z');
});

test('horaires de réponse de l’équipe', () => {
  const at = (day: string, time: string) => teamIsAvailable(fromParis(day, time));
  assert.deepEqual([at('2027-01-14', '08:00'), at('2027-01-14', '17:59'), at('2027-01-15', '12:00')], [true, true, true]);
  assert.deepEqual([at('2027-01-14', '07:59'), at('2027-01-14', '18:00'), at('2027-01-13', '10:00'), at('2027-01-16', '10:00')], [false, false, false, false]);
});

test('changement d’heure du 28 mars et du 31 octobre 2027', () => {
  assert.equal(fromParis('2027-03-28', '00:00').toISOString(), '2027-03-27T23:00:00.000Z');
  assert.equal(fromParis('2027-03-28', '08:30').toISOString(), '2027-03-28T06:30:00.000Z');
  assert.equal(fromParis('2027-10-31', '08:30').toISOString(), '2027-10-31T07:30:00.000Z');
});

test('un événement tard le soir reste sur le bon jour', () => {
  const late = new Date('2027-01-14T23:30:00Z');
  assert.equal(dayKey(late), '2027-01-15');
  assert.equal(timeKey(late), '00:30');
});

test('grille du mois, du lundi au dimanche', () => {
  const january = monthGrid('2027-01');
  assert.equal(january[0], '2026-12-28');
  assert.equal(january.length % 7, 0);
  assert.equal(january.at(-1), '2027-01-31');
  assert.equal(monthGrid('2027-02').length, 28);
  assert.equal(addMonths('2026-12', 1), '2027-01');
});

test('saisie de l’heure', () => {
  for (const [text, expected] of [['18:30', '18:30'], ['18h30', '18:30'], ['8h', '08:00'], ['1830', '18:30'], ['9', '09:00'], ['930', '09:30'], ['24:00', null], ['18:75', null], ['midi', null], ['', null]] as const) {
    assert.equal(parseTime(text), expected, text);
  }
});

test('répétitions', () => {
  assert.deepEqual(repeatDays('2027-01-14', 'none', '2027-12-31'), ['2027-01-14']);
  assert.deepEqual(repeatDays('2027-01-14', 'weekly', '2027-01-28'), ['2027-01-14', '2027-01-21', '2027-01-28']);
  assert.deepEqual(repeatDays('2027-01-14', 'biweekly', '2027-02-11'), ['2027-01-14', '2027-01-28', '2027-02-11']);
  assert.deepEqual(repeatDays('2027-01-31', 'monthly', '2027-05-31'), ['2027-01-31', '2027-03-31', '2027-05-31']);
  assert.equal(repeatDays('2027-01-01', 'weekly', '2099-01-01').length, 60);
});

test('jours couverts et affichage', () => {
  const holiday = { starts_at: fromParis('2027-02-06', '00:00').toISOString(), ends_at: fromParis('2027-02-08', '23:59').toISOString(), all_day: true };
  assert.deepEqual(eventDays(holiday), ['2027-02-06', '2027-02-07', '2027-02-08']);
  const meeting = { starts_at: fromParis('2027-01-14', '18:00').toISOString(), ends_at: fromParis('2027-01-14', '19:30').toISOString(), all_day: false };
  assert.equal(formatSpan(meeting, 'fr'), 'jeudi 14 janvier 2027, 18:00 – 19:30');
  assert.match(formatSpan(meeting, 'en'), /Thursday/);
});
