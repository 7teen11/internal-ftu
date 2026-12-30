export function filterConversations(items, { filterType = 'all', query = '' } = {}) {
  const q = (query || '').trim().toLowerCase();
  return items.filter((item) => {
    if (filterType !== 'all' && item.type !== filterType) return false;
    if (!q) return true;
    return (
      (item.name || '').toLowerCase().includes(q) ||
      (item.eid || '').toLowerCase().includes(q) ||
      (item.shift || '').toLowerCase().includes(q) ||
      (item.lastMessage?.preview || '').toLowerCase().includes(q)
    );
  });
}

export function matchesSavedConversation(saved, query = '') {
  if (!saved) return false;
  const q = (query || '').trim().toLowerCase();
  if (!q) return true;
  return (
    'saved messages you cloud self'.includes(q) ||
    (saved.name || '').toLowerCase().includes(q) ||
    (saved.ownerName || '').toLowerCase().includes(q) ||
    (saved.eid || '').toLowerCase().includes(q) ||
    (saved.shift || '').toLowerCase().includes(q) ||
    (saved.lastMessage?.preview || '').toLowerCase().includes(q)
  );
}

export function formatConversationTime(isoString) {
  if (!isoString) return '';
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC; normalize to ISO
  const normalized =
    typeof isoString === 'string' && !isoString.includes('T')
      ? isoString.replace(' ', 'T') + 'Z'
      : isoString;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
