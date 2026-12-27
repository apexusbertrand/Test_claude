import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeText, familiesTemplate, parseCsv, readFamilies, writeFamilies, type FamilyRow } from './familiesCsv.ts';

const header = 'enfant_nom;enfant_prenom;ambiance;photos;nom;prenom;email;telephone;qualite;autorite_parentale\n';
const codes = (text: string) => readFamilies(header + text).issues.map((i) => `${i.line}:${i.code}`);

test('le modèle fourni s’importe sans erreur', () => {
  const result = readFamilies(familiesTemplate());
  assert.deepEqual(result.issues, []);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0]!.group_id, 'cometes');
});

test('export puis import : rien ne change, même avec des caractères pièges', () => {
  const rows: FamilyRow[] = [{
    child_last_name: 'D’Arc; "Junior"', child_first_name: 'Zoé', group_id: 'constellations', photo_consent: 'public',
    last_name: '=1+1', first_name: 'Ève', email: 'eve@exemple.fr', phone: '+33 6 00 00 00 00', relation: 'authorized_adult', parental_authority: false,
  }];
  const csv = writeFamilies(rows);
  assert.ok(csv.includes("'=1+1") && csv.includes("'+33"), 'formules neutralisées');
  assert.deepEqual(readFamilies(csv).rows, rows);
});

test('fichier Excel en Windows-1252', () => {
  const bytes = Uint8Array.from([...'Zo'].map((c) => c.charCodeAt(0)).concat(0xe9, 0x20, 0x80));
  assert.equal(decodeText(bytes), 'Zoé €');
  assert.equal(decodeText(new TextEncoder().encode('\ufeffZoé 🌟')), 'Zoé 🌟');
});

test('séparateur virgule et tabulation', () => {
  assert.deepEqual(parseCsv('a,b\n"1,5",2'), [['a', 'b'], ['1,5', '2']]);
  assert.deepEqual(parseCsv('a\tb\r\n1\t2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('erreurs signalées avec leur ligne', () => {
  assert.deepEqual(codes('Test;;Les Comètes;;A;A;a@exemple.fr;;parent;oui'), ['2:missing_child']);
  assert.deepEqual(codes('Test;Léa;Soleils;peut-être;A;A;a@exemple;;voisin;bof'),
    ['2:unknown_group', '2:unknown_photo', '2:bad_email', '2:unknown_relation', '2:unknown_yes_no']);
  assert.deepEqual(codes('Test;Léa;cometes;;A;A;a@exemple.fr;;;\n\nTest;LEA;Comètes;;A;A;A@exemple.fr;;;'), ['4:duplicate']);
  assert.deepEqual(codes('Test;Léa;cometes;;A;A;a@exemple.fr;;;\nTest;Léa;constellations;;B;B;b@exemple.fr;;;'), ['3:group_conflict']);
  assert.deepEqual(codes('Test;Léa;cometes;;A;A;a@exemple.fr;;;\nTest;Tom;cometes;;B;B;a@exemple.fr;;;'), ['3:same_email_two_names']);
});

test('colonnes manquantes', () => {
  assert.equal(readFamilies('nom;prenom\nA;B').issues[0]!.code, 'missing_columns');
});

test('un adulte autorisé n’a jamais l’autorité parentale', () => {
  assert.equal(readFamilies(header + 'Test;Léa;cometes;;A;A;a@exemple.fr;;Adulte autorisé;oui').rows[0]!.parental_authority, false);
});

test('un enfant sans adulte s’exporte et se réimporte', () => {
  const csv = writeFamilies([{
    child_last_name: 'Seule', child_first_name: 'Ana', group_id: 'cometes', photo_consent: 'none',
    last_name: '', first_name: '', email: '', phone: '', relation: '', parental_authority: false, account: '',
  }]);
  assert.match(csv, /Seule;Ana;Les Comètes;non;;;;;;;/);
  const { rows, issues } = readFamilies(csv);
  assert.deepEqual(issues.filter((i) => i.blocking), []);
  assert.equal(rows[0]?.email, '');
});
