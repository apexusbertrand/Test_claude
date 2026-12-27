// L'école vit à l'heure de Paris : toutes les dates s'affichent et se saisissent
// dans ce fuseau, même si le téléphone est ailleurs.
const TIME_ZONE = 'Europe/Paris';

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    // Anglais britannique : heures sur 24 h, comme à l'école.
    f = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { timeZone: TIME_ZONE, ...options });
    formatters.set(key, f);
  }
  return f;
}

const pad = (n: number) => String(n).padStart(2, '0');

function parisParts(date: Date) {
  const parts: Record<string, number> = {};
  const f = formatter('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  for (const p of f.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return parts as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Jour au format AAAA-MM-JJ, à l'heure de Paris. */
export function dayKey(date: Date): string {
  const p = parisParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Heure au format HH:MM, à l'heure de Paris. */
export function timeKey(date: Date): string {
  const p = parisParts(date);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

function splitDay(key: string): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y ?? NaN, m ?? NaN, d ?? NaN];
}

/** Instant correspondant à un jour et une heure de Paris. */
export function fromParis(day: string, time: string): Date {
  const [y, m, d] = splitDay(day);
  const [h = 0, min = 0] = time.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, d, h, min);
  let guess = wanted;
  // Deux passes suffisent, y compris les jours de changement d'heure.
  for (let i = 0; i < 2; i++) {
    const p = parisParts(new Date(guess));
    guess += wanted - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return new Date(guess);
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = splitDay(key);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function addMonths(month: string, count: number): string {
  const [y, m] = splitDay(`${month}-01`);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7);
}

/** Semaines complètes (lundi à dimanche) qui couvrent le mois AAAA-MM. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const [y, m] = splitDay(first);
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((offset + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(first, i - offset));
}

/** Accepte « 18:30 », « 18h30 », « 18h », « 1830 » ou « 9 ». Renvoie HH:MM, ou null. */
export function parseTime(text: string): string | null {
  const m = /^\s*(\d{1,2})\s*(?:[:hH.]\s*(\d{2})?|(\d{2}))?\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? m[3] ?? 0);
  return h < 24 && min < 60 ? `${pad(h)}:${pad(min)}` : null;
}

export type Repeat = 'none' | 'weekly' | 'biweekly' | 'monthly';
export const MAX_REPEAT = 60;

/** Jours d'une série, premier et dernier jours compris. */
export function repeatDays(start: string, repeat: Repeat, until: string): string[] {
  if (repeat === 'none') return [start];
  const days: string[] = [];
  const [y, m, d] = splitDay(start);
  for (let i = 0; days.length < MAX_REPEAT; i++) {
    let day: string;
    if (repeat === 'monthly') {
      const date = new Date(Date.UTC(y, m - 1 + i, d));
      if (i > 0 && addMonths(start.slice(0, 7), i) > until.slice(0, 7)) break;
      // Un 31 n'existe pas tous les mois : on saute ces mois-là.
      if (date.getUTCDate() !== d) continue;
      day = date.toISOString().slice(0, 10);
    } else {
      day = addDays(start, i * (repeat === 'weekly' ? 7 : 14));
    }
    if (day > until) break;
    days.push(day);
  }
  return days;
}

type Span = { starts_at: string; ends_at: string; all_day: boolean };

/** Tous les jours touchés par un événement. */
export function eventDays(event: Span): string[] {
  const last = dayKey(new Date(event.ends_at));
  const days = [dayKey(new Date(event.starts_at))];
  while (days[days.length - 1]! < last && days.length < 370) days.push(addDays(days[days.length - 1]!, 1));
  return days;
}

const noon = (key: string) => fromParis(key, '12:00');

const dayStyles = {
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  date: { day: 'numeric', month: 'long', year: 'numeric' },
} as const;

/** « jeudi 14 janvier 2027 », « jeu. 14 janv. » ou « 14 janvier 2027 ». */
export function formatDay(key: string, locale: string, style: keyof typeof dayStyles = 'long'): string {
  return formatter(locale, dayStyles[style]).format(noon(key));
}

export function formatMonth(month: string, locale: string): string {
  return formatter(locale, { month: 'long', year: 'numeric' }).format(noon(`${month}-15`));
}

export function formatTime(date: Date, locale: string): string {
  return formatter(locale, { hour: '2-digit', minute: '2-digit' }).format(date);
}

/** L'équipe répond de 8 h à 18 h, sauf le mercredi et le week-end (Q13). */
export function teamIsAvailable(date: Date): boolean {
  const weekday = new Date(`${dayKey(date)}T12:00:00Z`).getUTCDay();
  const time = timeKey(date);
  return [1, 2, 4, 5].includes(weekday) && time >= '08:00' && time < '18:00';
}

/** Initiales des jours, à partir du lundi. */
export function weekdays(locale: string): { short: string; long: string }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = noon(addDays('2027-01-04', i));
    return {
      short: formatter(locale, { weekday: 'narrow' }).format(date),
      long: formatter(locale, { weekday: 'long' }).format(date),
    };
  });
}

/** « jeudi 14 janvier 2027, 18:00 – 19:30 », ou les deux jours si l'événement en couvre plusieurs. */
export function formatSpan(event: Span, locale: string, style: 'long' | 'short' = 'long'): string {
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const first = formatDay(dayKey(start), locale, style);
  const last = formatDay(dayKey(end), locale, style);
  if (event.all_day) return first === last ? first : `${first} – ${last}`;
  const from = formatTime(start, locale);
  const to = formatTime(end, locale);
  if (first !== last) return `${first}, ${from} – ${last}, ${to}`;
  return from === to ? `${first}, ${from}` : `${first}, ${from} – ${to}`;
}
