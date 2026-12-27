// Import et export des familles (ADM-03). Une ligne par lien enfant / adulte.
// Le fichier s'ouvre dans Excel : séparateur « ; », accents conservés.

export type FamilyRow = {
  child_last_name: string;
  child_first_name: string;
  group_id: string;
  photo_consent: 'none' | 'private' | 'public' | '';
  last_name: string;
  first_name: string;
  email: string;
  phone: string;
  relation: 'parent' | 'guardian' | 'authorized_adult';
  parental_authority: boolean;
};

export type ImportIssue = { line: number; code: IssueCode; value: string; blocking: boolean };
export type IssueCode =
  | 'missing_columns' | 'missing_child' | 'unknown_group' | 'unknown_photo' | 'bad_email'
  | 'unknown_relation' | 'unknown_yes_no' | 'duplicate' | 'group_conflict' | 'same_email_two_names';

export type ImportResult = { rows: FamilyRow[]; issues: ImportIssue[] };

const COLUMNS = [
  'enfant_nom', 'enfant_prenom', 'ambiance', 'photos', 'nom', 'prenom',
  'email', 'telephone', 'qualite', 'autorite_parentale',
] as const;
type Column = (typeof COLUMNS)[number];

const GROUPS: Record<string, string> = {
  cometes: 'cometes', lescometes: 'cometes', constellations: 'constellations', lesconstellations: 'constellations',
};
const PHOTOS: Record<string, FamilyRow['photo_consent']> = { '': '', non: 'none', prive: 'private', privees: 'private', public: 'public', publiques: 'public' };
const RELATIONS: Record<string, FamilyRow['relation']> = {
  '': 'parent', parent: 'parent', tuteur: 'guardian', tutrice: 'guardian', adulteautorise: 'authorized_adult',
};
const LABELS = {
  group: { cometes: 'Les Comètes', constellations: 'Les Constellations' } as Record<string, string>,
  photo: { none: 'non', private: 'privé', public: 'public', '': '' },
  relation: { parent: 'parent', guardian: 'tuteur', authorized_adult: 'adulte autorisé' },
};

/** Minuscules, sans accent ni espace : « Les Comètes » devient « lescometes ». */
function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/** Excel enregistre souvent en Windows-1252. On essaie l'UTF-8 strict, sinon on bascule. */
export function decodeText(bytes: Uint8Array): string {
  let out = '';
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    const extra = b < 0x80 ? 0 : b >= 0xc2 && b < 0xe0 ? 1 : b >= 0xe0 && b < 0xf0 ? 2 : b >= 0xf0 && b < 0xf5 ? 3 : -1;
    if (extra < 0) return decode1252(bytes);
    let code = extra === 0 ? b : b & (0x3f >> extra);
    for (let k = 1; k <= extra; k++) {
      const next = bytes[i + k];
      if (next === undefined || (next & 0xc0) !== 0x80) return decode1252(bytes);
      code = (code << 6) | (next & 0x3f);
    }
    out += String.fromCodePoint(code);
    i += extra + 1;
  }
  return out;
}

function decode1252(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b >= 0x80 && b < 0xa0 ? CP1252[b - 0x80] : String.fromCharCode(b);
  return out;
}

/** Lecture CSV : guillemets, retours à la ligne dans les cellules, « ; » ou « , » ou tabulation. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length;
  const separator = [';', '\t', ','].reduce((best, c) => (count(c) > count(best) ? c : best), ';');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

export function readFamilies(text: string): ImportResult {
  const issues: ImportIssue[] = [];
  const rows: FamilyRow[] = [];
  const [header = [], ...lines] = parseCsv(text.replace(/^\ufeff/, ''));
  const index = new Map(header.map((h, i) => [plain(h), i]));
  const at = (column: Column) => index.get(plain(column));

  const missing = (['enfant_nom', 'enfant_prenom', 'ambiance', 'email'] as const).filter((c) => at(c) === undefined);
  if (missing.length > 0) {
    return { rows, issues: [{ line: 1, code: 'missing_columns', value: missing.join(', '), blocking: true }] };
  }

  const links = new Set<string>();
  const childGroup = new Map<string, string>();
  const emailName = new Map<string, string>();

  lines.forEach((cells, i) => {
    const line = i + 2;
    if (cells.every((c) => c.trim() === '')) return;
    const issue = (code: IssueCode, value: string, blocking = true) => issues.push({ line, code, value, blocking });
    // L'apostrophe de tête vient de notre export (voir « protect »).
    const get = (column: Column) => {
      const position = at(column);
      return (position === undefined ? '' : (cells[position] ?? '')).trim().replace(/^'(?=[=+\-@])/, '');
    };

    const child_last_name = get('enfant_nom');
    const child_first_name = get('enfant_prenom');
    if (!child_last_name || !child_first_name) issue('missing_child', `${child_first_name} ${child_last_name}`.trim());

    const group_id = GROUPS[plain(get('ambiance'))];
    if (!group_id) issue('unknown_group', get('ambiance'));

    const photo_consent = PHOTOS[plain(get('photos'))];
    if (photo_consent === undefined) issue('unknown_photo', get('photos'));

    const email = get('email').toLowerCase();
    if (email && !/^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/.test(email)) issue('bad_email', email);

    const relation = RELATIONS[plain(get('qualite'))];
    if (!relation) issue('unknown_relation', get('qualite'));

    const authority = plain(get('autorite_parentale'));
    if (!['', 'oui', 'non'].includes(authority)) issue('unknown_yes_no', get('autorite_parentale'));

    const childKey = plain(child_first_name) + '|' + plain(child_last_name);
    if (group_id) {
      const known = childGroup.get(childKey);
      if (known && known !== group_id) issue('group_conflict', `${child_first_name} ${child_last_name}`);
      childGroup.set(childKey, known ?? group_id);
    }
    if (links.has(`${childKey}|${email}`)) issue('duplicate', `${child_first_name} ${child_last_name}, ${email}`);
    links.add(`${childKey}|${email}`);

    const last_name = get('nom');
    const first_name = get('prenom');
    if (email) {
      const name = plain(first_name + last_name);
      const known = emailName.get(email);
      // Une adresse partagée par deux personnes casse la règle « un compte, une personne » (CPT-07).
      if (known !== undefined && known !== name) issue('same_email_two_names', email);
      emailName.set(email, known ?? name);
    }

    rows.push({
      child_last_name, child_first_name, group_id: group_id ?? '', photo_consent: photo_consent ?? '',
      last_name, first_name, email, phone: get('telephone'),
      relation: relation ?? 'parent',
      parental_authority: relation === 'authorized_adult' ? false : authority !== 'non',
    });
  });
  return { rows, issues };
}

/** Excel exécute une cellule qui commence par = + - @. L'apostrophe l'en empêche. */
const protect = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
const quote = (value: string) => (/[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function writeCsv(rows: string[][]): string {
  return '\ufeff' + rows.map((r) => r.map((c) => quote(protect(c))).join(';')).join('\r\n') + '\r\n';
}

type ExportedRow = Omit<FamilyRow, 'relation'> & { relation: FamilyRow['relation'] | ''; account?: string };

export function writeFamilies(rows: ExportedRow[]): string {
  return writeCsv([
    [...COLUMNS, 'compte'],
    ...rows.map((r) => [
      r.child_last_name, r.child_first_name, LABELS.group[r.group_id] ?? r.group_id, LABELS.photo[r.photo_consent],
      r.last_name, r.first_name, r.email, r.phone, r.relation && LABELS.relation[r.relation],
      // Un enfant sans adulte relié : les colonnes de l'adulte restent vides.
      !r.relation ? '' : r.parental_authority ? 'oui' : 'non', r.account ?? '',
    ]),
  ]);
}

export function familiesTemplate(): string {
  return writeFamilies([
    { child_last_name: 'Exemple', child_first_name: 'Léa', group_id: 'cometes', photo_consent: 'private', last_name: 'Exemple', first_name: 'Claire', email: 'claire@exemple.fr', phone: '06 00 00 00 01', relation: 'parent', parental_authority: true },
    { child_last_name: 'Exemple', child_first_name: 'Léa', group_id: 'cometes', photo_consent: 'private', last_name: 'Modèle', first_name: 'Marc', email: 'marc@exemple.fr', phone: '06 00 00 00 02', relation: 'parent', parental_authority: true },
  ]);
}
