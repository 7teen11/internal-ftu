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

function parseTimestamp(isoString) {
  if (!isoString) return null;
  const normalized =
    typeof isoString === 'string' && !isoString.includes('T')
      ? isoString.replace(' ', 'T') + 'Z'
      : isoString;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatConversationTime(isoString) {
  const date = parseTimestamp(isoString);
  if (!date) return '';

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

export function formatDateDivider(isoString) {
  const date = parseTimestamp(isoString);
  if (!date) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}
