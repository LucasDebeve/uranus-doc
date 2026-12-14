import type {ProgressionEntry} from '@site/src/data/progression';

export type Period = {
  number: number;
  from: string;
  to: string;
  items: ProgressionEntry[];
  holidays?: ProgressionEntry;
};

const isHoliday = (entry: ProgressionEntry) => entry.kind === 'vacances';

const endOf = (entry: ProgressionEntry) => entry.to ?? entry.from;

/** À date égale, l'évaluation clôt le chapitre : elle est placée après. */
const chronologically = (a: ProgressionEntry, b: ProgressionEntry) =>
  a.from.localeCompare(b.from) || Number(a.kind === 'evaluation') - Number(b.kind === 'evaluation');

function shiftDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function latestEnd(entries: ProgressionEntry[]): string {
  return entries.map(endOf).reduce((latest, end) => (end > latest ? end : latest));
}

/** Découpe l'année en périodes de cours, chacune se terminant par les vacances qui la suivent. */
export function splitIntoPeriods(entries: ProgressionEntry[]): Period[] {
  const holidays = entries.filter(isHoliday).sort(chronologically);
  const lessons = entries.filter((entry) => !isHoliday(entry)).sort(chronologically);

  const buckets: ProgressionEntry[][] = Array.from({length: holidays.length + 1}, () => []);
  for (const lesson of lessons) {
    const holidaysBefore = holidays.filter((h) => h.from <= lesson.from).length;
    buckets[holidaysBefore].push(lesson);
  }

  return buckets
    .map((items, index) => ({items, previous: holidays[index - 1], next: holidays[index]}))
    .filter(({items}) => items.length > 0)
    .map(({items, previous, next}, index) => ({
      number: index + 1,
      from: previous ? shiftDays(endOf(previous), 1) : items[0].from,
      to: next ? shiftDays(next.from, -1) : latestEnd(items),
      items,
      holidays: next,
    }));
}
