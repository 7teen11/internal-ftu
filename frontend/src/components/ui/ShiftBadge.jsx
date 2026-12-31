import React from 'react';

export function getShiftBadgeClasses(shift) {
  switch (shift?.toLowerCase()) {
    case 'morning':
      return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/70';
    case 'swing':
      return 'bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700/70';
    case 'admin':
      return 'bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700/70';
    default:
      return 'bg-surface-subtle text-ink-secondary border-line';
  }
}

export default function ShiftBadge({ shift, className = '' }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${getShiftBadgeClasses(shift)} ${className}`}
    >
      {shift}
    </span>
  );
}
