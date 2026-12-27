// Counting for the Administrator dashboard pie charts.
// A document has one process row per hand-over, so it is counted once, under the status of its
// latest row (the highest id = the row added last).

// Order here is the order of the slices and the legend. The colour belongs to the category,
// so "Released" and "Archived" look the same in both charts.
export const FAD_CATEGORIES = [
  { label: 'Pending', color: '#2a78d6', statuses: ['Pending', 'Pending in Releasing', 'Accepted'] },
  { label: 'Processed End', color: '#eb6834', statuses: ['Process End', 'Processed End'] },
  { label: 'Released', color: '#1baf7a', statuses: ['Released'] },
  { label: 'Archived', color: '#eda100', statuses: ['Archived'] }
];

export const TECHNICAL_CATEGORIES = [
  {
    label: 'Pending',
    color: '#2a78d6',
    statuses: ['Pending', 'Pending-Returned', 'Forwarded', 'Returned', 'Accepted']
  },
  { label: 'Released', color: '#1baf7a', statuses: ['Released'] },
  { label: 'Archived', color: '#eda100', statuses: ['Archived'] }
];

const OTHER = { label: 'Other status', color: '#8a8a8a' };

const normalize = (status) => String(status ?? '').trim().toLowerCase();

// Every row of the documents that have ever been assigned to this person (now or before).
// All rows of those documents are kept, so their latest status is still the document's latest.
export const rowsOfDocumentsAssignedTo = (rows, userId) => {
  const mine = new Set(rows.filter((r) => r.owner_id === userId).map((r) => r.scoreboard_id));
  return rows.filter((r) => mine.has(r.scoreboard_id));
};

// Every row of the documents that have, or had, a row at one of these levels, whoever the owner is.
export const rowsOfDocumentsAtLevels = (rows, levels) => {
  const wanted = new Set(levels.map(normalize));
  const found = new Set(rows.filter((r) => wanted.has(normalize(r.level))).map((r) => r.scoreboard_id));
  return rows.filter((r) => found.has(r.scoreboard_id));
};

// scoreboard_id -> status of its latest row
export const latestStatusByDocument = (rows) => {
  const latest = new Map();
  for (const row of rows) {
    if (row.scoreboard_id == null) continue;
    const current = latest.get(row.scoreboard_id);
    if (!current || Number(row.id) > Number(current.id)) latest.set(row.scoreboard_id, row);
  }
  return new Map([...latest].map(([documentId, row]) => [documentId, row.status]));
};

// [{ label, color, value }] for the pie chart. A status outside every category is shown as
// "Other status" (only when there is one), so no document silently disappears from the total.
export const countByCategory = (rows, categories) => {
  const counts = categories.map((c) => ({ label: c.label, color: c.color, value: 0 }));
  const indexOf = new Map();
  categories.forEach((c, i) => c.statuses.forEach((s) => indexOf.set(normalize(s), i)));

  let other = 0;
  for (const status of latestStatusByDocument(rows).values()) {
    const i = indexOf.get(normalize(status));
    if (i === undefined) other++;
    else counts[i].value++;
  }
  if (other) counts.push({ ...OTHER, value: other });
  return counts;
};

// Reads every row of a process table. Supabase returns a limited number of rows per request
// (1,000 by default), so keep asking until a request comes back empty.
export const fetchProcessRows = async (client, table) => {
  const rows = [];
  for (;;) {
    const { data, error } = await client
      .from(table)
      .select('id, scoreboard_id, status, owner_id, level')
      .order('id', { ascending: true })
      .range(rows.length, rows.length + 999);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
  }
};
