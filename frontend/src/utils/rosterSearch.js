export function filterRosterSuggestions(roster, query, limit = 6) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];

  const matches = [];
  for (const emp of roster) {
    if (
      emp.name.toLowerCase().includes(q) ||
      (emp.shift || '').toLowerCase().includes(q)
    ) {
      matches.push(emp);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

export function resolveExactEmployee(roster, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return null;
  return roster.find((emp) => emp.name.toLowerCase() === q) || null;
}
