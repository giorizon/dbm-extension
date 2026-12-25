// Helpers for choosing a report period: a quarter of a year (the original way) or a custom
// From / To date range. Dates are plain 'YYYY-MM-DD' strings, the value of <input type="date">.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const pad = (n) => String(n).padStart(2, '0');

// 'YYYY-MM-DD' that is a real calendar date (rejects 2026-02-30)
export const isValidDateString = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

// '2026-12-25' -> 'December 25, 2026'
export const formatDateLabel = (value) => {
  if (!isValidDateString(value)) return '';
  const [y, m, d] = value.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

// ('2026-12-01', '2026-12-25') -> 'December 1, 2026 to December 25, 2026'
export const formatRangeLabel = (from, to) =>
  isValidDateString(from) && isValidDateString(to)
    ? `${formatDateLabel(from)} to ${formatDateLabel(to)}`
    : '--';

// Returns an error message, or '' when the range can be used
export const validateRange = (from, to) => {
  if (!from || !to) return 'Please select both a From date and a To date before generating the report.';
  if (!isValidDateString(from) || !isValidDateString(to)) return 'Please enter valid From and To dates.';
  if (from > to) return 'The From date must not be later than the To date.';
  return '';
};

// '2026-12-31' -> '2027-01-01'
export const nextDay = (value) => {
  const [y, m, d] = value.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};

export const quarterDateRange = (year, quarter) => {
  const ranges = {
    1: [`${year}-01-01`, `${year}-03-31`],
    2: [`${year}-04-01`, `${year}-06-30`],
    3: [`${year}-07-01`, `${year}-09-30`],
    4: [`${year}-10-01`, `${year}-12-31`]
  };
  return ranges[quarter];
};

// What to ask the database for: from `start` up to, but not including, `end` (the day after the
// last day), so the whole last day counts even though released dates carry a time of day.
// A quarter ends the day after its last day; a custom range ends the day after "To".
export const resolvePeriod = ({ quarter, year, range }) => {
  if (range) return { start: range.from, end: nextDay(range.to) };
  const [start, end] = quarterDateRange(year, quarter);
  return { start, end: nextDay(end) };
};

export const applyPeriodFilter = (query, column, period) =>
  query.gte(column, period.start).lt(column, period.end);

// ---- Monitoring Tool tables (Q1-Q4 columns of one year) ----

const QUARTER_BOUNDS = [
  ['01-01', '03-31'],
  ['04-01', '06-30'],
  ['07-01', '09-30'],
  ['10-01', '12-31']
];

// Splits a custom range by quarter. Each quarter the range touches gets the part of that
// quarter inside the range: { '1': { start: '2026-02-10', end: '2026-04-01' }, ... } where
// end is the day AFTER the last included day. Quarters outside the range are left out.
// Returns { slices } or { error } (with a message to show the user).
export const quarterSlices = (from, to) => {
  const error = validateRange(from, to);
  if (error) return { error };
  const year = from.slice(0, 4);
  if (to.slice(0, 4) !== year) {
    return { error: 'The date range must stay within one calendar year, because the table has Q1 to Q4 columns of a single year.' };
  }
  const slices = {};
  QUARTER_BOUNDS.forEach(([first, last], index) => {
    const quarterStart = `${year}-${first}`;
    const quarterEnd = `${year}-${last}`;
    const start = from > quarterStart ? from : quarterStart;
    const lastDay = to < quarterEnd ? to : quarterEnd;
    if (start <= lastDay) slices[String(index + 1)] = { start, end: nextDay(lastDay) };
  });
  return { slices };
};

// Limits a Monitoring Tool view query to one quarter column. Without slices it is the original
// filter (quarter + year). With slices (a custom range) it keeps only the released dates that
// fall inside that quarter's slice of the range.
export const applyQuarterFilter = (query, quarter, year, slices) => {
  if (!slices) return query.eq('quarter', quarter).eq('year', year);
  const slice = slices[quarter];
  if (!slice) throw new Error(`Quarter ${quarter} is outside the selected date range.`);
  return query.gte('date_released', slice.start).lt('date_released', slice.end);
};
